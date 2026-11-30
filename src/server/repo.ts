import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, max, sql } from "drizzle-orm";
import type { z } from "zod";
import { db, schema } from "@/db/client";
import type { ChecklistRow, ColumnRow, FocusRow, FolderRow, TaskRow } from "@/db/schema";
import { seedFromSheet, wipeTasks } from "@/db/seed";
import {
  DEFAULT_COLUMNS,
  FOLDER_HUES,
  FREEFORM_SELECTS,
  type Column,
  type FocusSession,
  type Folder,
  type MoodEntry,
  type Task,
  type TrashItem,
  type Workspace,
} from "@/lib/domain";
import type { focusStart, folderCreate, folderPatch, taskCreate, taskPatch } from "@/lib/validators";
import { HttpError } from "./http";

const { folders, columns, tasks, checklistItems, moods, focusSessions } = schema;
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/* ---------- mapping rows to API shapes ---------- */

function toColumn(c: ColumnRow): Column {
  return { key: c.key as Column["key"], label: c.label, kind: c.kind as Column["kind"], options: c.options ?? [] };
}

function toFolder(f: FolderRow, cols: ColumnRow[]): Folder {
  return {
    id: f.id,
    name: f.name,
    parentId: f.parentId,
    position: f.position,
    hue: f.hue,
    links: f.links ?? [],
    columns: cols.filter((c) => c.folderId === f.id).sort((a, b) => a.position - b.position).map(toColumn),
    createdAt: f.createdAt.toISOString(),
  };
}

function toTask(t: TaskRow, items: ChecklistRow[]): Task {
  return {
    id: t.id,
    folderId: t.folderId,
    number: t.number,
    name: t.name,
    course: t.course,
    assignee: t.assignee,
    type: t.type,
    priority: t.priority,
    effort: t.effort,
    due: t.due,
    status: t.status,
    description: t.description,
    attachment: t.attachment,
    position: t.position,
    completedAt: iso(t.completedAt),
    editedAt: iso(t.editedAt),
    createdAt: t.createdAt.toISOString(),
    checklist: items
      .filter((i) => i.taskId === t.id)
      .sort((a, b) => a.position - b.position)
      .map((i) => ({ id: i.id, text: i.text, done: i.done })),
  };
}

function toFocus(f: FocusRow): FocusSession {
  return {
    id: f.id,
    mode: f.mode,
    minutes: f.minutes,
    taskId: f.taskId,
    startedAt: f.startedAt.toISOString(),
    endsAt: f.endsAt.toISOString(),
    endedAt: iso(f.endedAt),
    status: f.status,
  };
}

/* ---------- workspace ---------- */

export async function getWorkspace(): Promise<Workspace> {
  const liveFolders = await db.select().from(folders).where(isNull(folders.deletedAt)).orderBy(asc(folders.position), asc(folders.createdAt));
  const ids = liveFolders.map((f) => f.id);
  if (!ids.length) return { folders: [], tasks: [] };
  const [cols, liveTasks] = await Promise.all([
    db.select().from(columns).where(inArray(columns.folderId, ids)),
    db.select().from(tasks).where(and(isNull(tasks.deletedAt), inArray(tasks.folderId, ids))).orderBy(asc(tasks.position)),
  ]);
  const items = liveTasks.length
    ? await db.select().from(checklistItems).where(inArray(checklistItems.taskId, liveTasks.map((t) => t.id)))
    : [];
  return { folders: liveFolders.map((f) => toFolder(f, cols)), tasks: liveTasks.map((t) => toTask(t, items)) };
}

async function liveFolder(id: string): Promise<FolderRow> {
  const [f] = await db.select().from(folders).where(and(eq(folders.id, id), isNull(folders.deletedAt)));
  if (!f) throw new HttpError(404, "That folder doesn't exist (or it's in the trash).");
  return f;
}

async function liveTask(id: string): Promise<TaskRow> {
  const [t] = await db.select().from(tasks).where(and(eq(tasks.id, id), isNull(tasks.deletedAt)));
  if (!t) throw new HttpError(404, "That task doesn't exist (or it's in the trash).");
  return t;
}

async function taskWithChecklist(id: string): Promise<Task> {
  const [t] = await db.select().from(tasks).where(eq(tasks.id, id));
  const items = await db.select().from(checklistItems).where(eq(checklistItems.taskId, id));
  return toTask(t, items);
}

/* ---------- folders ---------- */

async function descendants(rootId: string, includeDeleted = false): Promise<string[]> {
  const all = await db
    .select({ id: folders.id, parentId: folders.parentId, deletedAt: folders.deletedAt })
    .from(folders)
    .where(includeDeleted ? undefined : isNull(folders.deletedAt));
  const out = [rootId];
  for (let i = 0; i < out.length; i++) {
    for (const f of all) if (f.parentId === out[i] && !out.includes(f.id)) out.push(f.id);
  }
  return out;
}

export async function createFolder(input: z.infer<typeof folderCreate>): Promise<Folder> {
  if (input.parentId) await liveFolder(input.parentId);
  const template = input.templateId ? await liveFolder(input.templateId) : null;
  const templateCols = template
    ? (await db.select().from(columns).where(eq(columns.folderId, template.id))).sort((a, b) => a.position - b.position).map(toColumn)
    : DEFAULT_COLUMNS;

  const siblings = await db
    .select({ n: sql<number>`count(*)` })
    .from(folders)
    .where(and(input.parentId ? eq(folders.parentId, input.parentId) : isNull(folders.parentId), isNull(folders.deletedAt)));
  const [{ n: total }] = await db.select({ n: sql<number>`count(*)` }).from(folders);

  const id = crypto.randomUUID();
  await db.insert(folders).values({
    id,
    name: input.name,
    parentId: input.parentId ?? null,
    position: siblings[0].n,
    hue: FOLDER_HUES[total % FOLDER_HUES.length],
    links: [],
  });
  await db.insert(columns).values(
    templateCols.map((c, i) => ({
      folderId: id,
      key: c.key,
      label: c.label,
      kind: c.kind,
      position: i,
      // a new semester starts with fresh courses and lecturers
      options: FREEFORM_SELECTS.includes(c.key) ? [] : c.options,
    })),
  );
  const f = await liveFolder(id);
  const cols = await db.select().from(columns).where(eq(columns.folderId, id));
  return toFolder(f, cols);
}

export async function updateFolder(id: string, patch: z.infer<typeof folderPatch>): Promise<Folder> {
  const f = await liveFolder(id);
  const set: Partial<FolderRow> = {};
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.hue !== undefined) set.hue = patch.hue;
  if (patch.links !== undefined) set.links = patch.links;
  if (patch.parentId !== undefined && patch.parentId !== f.parentId) {
    if (patch.parentId) {
      await liveFolder(patch.parentId);
      if ((await descendants(id)).includes(patch.parentId)) {
        throw new HttpError(409, `${f.name} can't go inside itself.`);
      }
    }
    set.parentId = patch.parentId;
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)` })
      .from(folders)
      .where(and(patch.parentId ? eq(folders.parentId, patch.parentId) : isNull(folders.parentId), isNull(folders.deletedAt)));
    set.position = n;
  }
  if (Object.keys(set).length) await db.update(folders).set(set).where(eq(folders.id, id));
  for (const c of patch.columns ?? []) {
    const colSet: Partial<ColumnRow> = {};
    if (c.label) colSet.label = c.label;
    if (c.options) colSet.options = [...new Set(c.options)];
    if (Object.keys(colSet).length) {
      await db.update(columns).set(colSet).where(and(eq(columns.folderId, id), eq(columns.key, c.key)));
    }
  }
  const cols = await db.select().from(columns).where(eq(columns.folderId, id));
  return toFolder(await liveFolder(id), cols);
}

export async function deleteFolder(id: string) {
  await liveFolder(id);
  const ids = await descendants(id);
  await db.update(folders).set({ deletedAt: new Date() }).where(inArray(folders.id, ids));
  return { deleted: ids.length };
}

export async function restoreFolder(id: string) {
  const [f] = await db.select().from(folders).where(eq(folders.id, id));
  if (!f?.deletedAt) throw new HttpError(404, "That folder isn't in the trash.");
  const stamp = f.deletedAt.getTime();
  const ids = await descendants(id, true);
  const inside = await db.select().from(folders).where(inArray(folders.id, ids));
  const sameBatch = inside.filter((x) => x.deletedAt && x.deletedAt.getTime() === stamp).map((x) => x.id);
  await db.update(folders).set({ deletedAt: null }).where(inArray(folders.id, sameBatch));
  // if its parent is still in the trash, bring it back at the top level
  if (f.parentId) {
    const [parent] = await db.select().from(folders).where(eq(folders.id, f.parentId));
    if (!parent || parent.deletedAt) await db.update(folders).set({ parentId: null }).where(eq(folders.id, id));
  }
  return { restored: sameBatch.length };
}

/* ---------- tasks ---------- */

type TaskValues = Partial<z.infer<typeof taskCreate>>;

/** Remembers new dropdown values (statuses, types, levels) on the folder's columns. */
async function rememberOptions(folderId: string, values: TaskValues) {
  const cols = await db.select().from(columns).where(and(eq(columns.folderId, folderId), eq(columns.kind, "select")));
  for (const c of cols) {
    if (FREEFORM_SELECTS.includes(c.key as Column["key"])) continue;
    const v = values[c.key as keyof TaskValues];
    if (typeof v !== "string" || !v.trim()) continue;
    const opts = c.options ?? [];
    if (!opts.some((o) => o.trim().toLowerCase() === v.trim().toLowerCase())) {
      await db.update(columns).set({ options: [...opts, v.trim()] }).where(eq(columns.id, c.id));
    }
  }
}

async function replaceChecklist(taskId: string, list: { text: string; done: boolean }[]) {
  await db.delete(checklistItems).where(eq(checklistItems.taskId, taskId));
  if (list.length) {
    await db.insert(checklistItems).values(list.map((item, i) => ({ taskId, text: item.text, done: item.done, position: i })));
  }
}

const isDoneStatus = (s: string | null | undefined) => (s ?? "").trim() === "Done";

export async function createTask(input: z.infer<typeof taskCreate>): Promise<Task> {
  await liveFolder(input.folderId);
  const [{ maxNo, maxPos }] = await db
    .select({ maxNo: max(tasks.number), maxPos: max(tasks.position) })
    .from(tasks)
    .where(eq(tasks.folderId, input.folderId));
  const { checklist, ...fields } = input;
  const id = crypto.randomUUID();
  const now = new Date();
  await db.insert(tasks).values({
    ...fields,
    id,
    number: fields.number ?? (maxNo ?? 0) + 1,
    position: (maxPos ?? -1) + 1,
    completedAt: isDoneStatus(fields.status) ? now : null,
    editedAt: now,
  });
  if (checklist?.length) await replaceChecklist(id, checklist);
  await rememberOptions(input.folderId, fields);
  return taskWithChecklist(id);
}

export async function updateTask(id: string, patch: z.infer<typeof taskPatch>): Promise<Task> {
  const current = await liveTask(id);
  const { checklist, ...fields } = patch;
  const set: Partial<TaskRow> = { ...fields, editedAt: new Date() };
  if (fields.folderId && fields.folderId !== current.folderId) {
    await liveFolder(fields.folderId);
    const [{ maxPos }] = await db.select({ maxPos: max(tasks.position) }).from(tasks).where(eq(tasks.folderId, fields.folderId));
    set.position = (maxPos ?? -1) + 1;
  }
  if (fields.status !== undefined) {
    const was = isDoneStatus(current.status);
    const now = isDoneStatus(fields.status);
    if (!was && now) set.completedAt = new Date();
    if (!now) set.completedAt = null;
  }
  await db.update(tasks).set(set).where(eq(tasks.id, id));
  if (checklist) await replaceChecklist(id, checklist);
  await rememberOptions(fields.folderId ?? current.folderId, fields);
  return taskWithChecklist(id);
}

export async function deleteTask(id: string) {
  await liveTask(id);
  await db.update(tasks).set({ deletedAt: new Date() }).where(eq(tasks.id, id));
  return { ok: true };
}

export async function restoreTask(id: string) {
  const [t] = await db.select().from(tasks).where(eq(tasks.id, id));
  if (!t?.deletedAt) throw new HttpError(404, "That task isn't in the trash.");
  const [f] = await db.select().from(folders).where(eq(folders.id, t.folderId));
  if (!f || f.deletedAt) throw new HttpError(409, `Restore the folder “${f?.name ?? "?"}” first; this task lives in it.`);
  await db.update(tasks).set({ deletedAt: null }).where(eq(tasks.id, id));
  return taskWithChecklist(id);
}

/* ---------- trash ---------- */

export async function listTrash(): Promise<TrashItem[]> {
  const allFolders = await db.select().from(folders);
  const byId = new Map(allFolders.map((f) => [f.id, f]));
  const path = (id: string | null): string => {
    const names: string[] = [];
    let f = id ? byId.get(id) : undefined;
    while (f) {
      names.unshift(f.name);
      f = f.parentId ? byId.get(f.parentId) : undefined;
    }
    return names.join(" / ") || "Top level";
  };
  const items: TrashItem[] = [];
  for (const f of allFolders) {
    if (!f.deletedAt) continue;
    const parent = f.parentId ? byId.get(f.parentId) : undefined;
    // only list the folder that was deleted, not everything that went with it
    if (parent?.deletedAt && parent.deletedAt.getTime() === f.deletedAt.getTime()) continue;
    const ids = await descendants(f.id, true);
    const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(tasks).where(and(inArray(tasks.folderId, ids), isNull(tasks.deletedAt)));
    items.push({ kind: "folder", id: f.id, name: f.name, where: path(f.parentId), deletedAt: f.deletedAt.toISOString(), taskCount: n });
  }
  const deletedTasks = await db.select().from(tasks).where(isNotNull(tasks.deletedAt));
  for (const t of deletedTasks) {
    items.push({ kind: "task", id: t.id, name: t.name, where: path(t.folderId), deletedAt: t.deletedAt!.toISOString() });
  }
  return items.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

/**
 * Permanently removes folders (with everything inside them) and tasks. Dependent rows are removed here
 * rather than left to ON DELETE rules, because SQLite applies those only on connections that switched
 * them on, and a hosted database reached over HTTPS opens a fresh connection for every request.
 */
async function hardDelete(folderIds: string[], taskIds: string[]) {
  const inFolders = folderIds.length
    ? (await db.select({ id: tasks.id }).from(tasks).where(inArray(tasks.folderId, folderIds))).map((r) => r.id)
    : [];
  const doomed = [...new Set([...taskIds, ...inFolders])];
  if (doomed.length) {
    await db.update(focusSessions).set({ taskId: null }).where(inArray(focusSessions.taskId, doomed));
    await db.delete(checklistItems).where(inArray(checklistItems.taskId, doomed));
    await db.delete(tasks).where(inArray(tasks.id, doomed));
  }
  if (folderIds.length) {
    await db.delete(columns).where(inArray(columns.folderId, folderIds));
    // one statement, so parent/child references are only checked once it's finished
    await db.delete(folders).where(inArray(folders.id, folderIds));
  }
}

export async function purge(items: { kind: "folder" | "task"; id: string }[] | "all") {
  if (items === "all") {
    const deadTasks = await db.select({ id: tasks.id }).from(tasks).where(isNotNull(tasks.deletedAt));
    const deadFolders = await db.select({ id: folders.id }).from(folders).where(isNotNull(folders.deletedAt));
    const folderIds = new Set<string>();
    for (const f of deadFolders) for (const id of await descendants(f.id, true)) folderIds.add(id);
    await hardDelete([...folderIds], deadTasks.map((t) => t.id));
    return { ok: true };
  }
  for (const item of items) {
    if (item.kind === "task") {
      const [t] = await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.id, item.id), isNotNull(tasks.deletedAt)));
      if (t) await hardDelete([], [t.id]);
    } else {
      const [f] = await db.select({ id: folders.id }).from(folders).where(and(eq(folders.id, item.id), isNotNull(folders.deletedAt)));
      if (f) await hardDelete(await descendants(f.id, true), []);
    }
  }
  return { ok: true };
}

/* ---------- moods ---------- */

export async function listMoods(fromDay: string): Promise<MoodEntry[]> {
  const rows = await db.select().from(moods).where(gte(moods.day, fromDay)).orderBy(asc(moods.day));
  return rows.map((r) => ({ day: r.day, mood: r.mood }));
}

export async function setMood(day: string, mood: number): Promise<MoodEntry> {
  await db.insert(moods).values({ day, mood }).onConflictDoUpdate({ target: moods.day, set: { mood, updatedAt: new Date() } });
  return { day, mood };
}

/* ---------- focus candle ---------- */

/** Sessions whose time ran out while the tab was closed count as completed. */
async function settleFocus() {
  await db
    .update(focusSessions)
    .set({ status: "completed", endedAt: sql`${focusSessions.endsAt}` })
    .where(and(eq(focusSessions.status, "running"), sql`${focusSessions.endsAt} < ${Date.now()}`));
}

export async function activeFocus(): Promise<FocusSession | null> {
  await settleFocus();
  const [row] = await db.select().from(focusSessions).where(eq(focusSessions.status, "running")).orderBy(desc(focusSessions.startedAt)).limit(1);
  return row ? toFocus(row) : null;
}

export async function listFocus(sinceDays: number): Promise<FocusSession[]> {
  await settleFocus();
  const since = new Date(Date.now() - sinceDays * 86_400_000);
  const rows = await db.select().from(focusSessions).where(gte(focusSessions.startedAt, since)).orderBy(desc(focusSessions.startedAt));
  return rows.map(toFocus);
}

export async function startFocus(input: z.infer<typeof focusStart>): Promise<FocusSession> {
  const now = new Date();
  await db.update(focusSessions).set({ status: "cancelled", endedAt: now }).where(eq(focusSessions.status, "running"));
  if (input.taskId) await liveTask(input.taskId);
  const id = crypto.randomUUID();
  await db.insert(focusSessions).values({
    id,
    mode: input.mode,
    minutes: input.minutes,
    taskId: input.taskId ?? null,
    startedAt: now,
    endsAt: new Date(now.getTime() + input.minutes * 60_000),
  });
  const [row] = await db.select().from(focusSessions).where(eq(focusSessions.id, id));
  return toFocus(row);
}

export async function finishFocus(id: string, status: "completed" | "cancelled"): Promise<FocusSession> {
  const [row] = await db.select().from(focusSessions).where(eq(focusSessions.id, id));
  if (!row) throw new HttpError(404, "That focus session doesn't exist.");
  if (row.status === "running") {
    await db.update(focusSessions).set({ status, endedAt: new Date() }).where(eq(focusSessions.id, id));
  }
  const [after] = await db.select().from(focusSessions).where(eq(focusSessions.id, id));
  return toFocus(after);
}

/* ---------- backup & reset ---------- */

export async function exportEverything() {
  const [f, c, t, ci, m, fs] = await Promise.all([
    db.select().from(folders),
    db.select().from(columns),
    db.select().from(tasks),
    db.select().from(checklistItems),
    db.select().from(moods),
    db.select().from(focusSessions),
  ]);
  return {
    app: "personal-task-tracker",
    version: 2,
    exportedAt: new Date().toISOString(),
    tables: { folders: f, columns: c, tasks: t, checklistItems: ci, moods: m, focusSessions: fs },
  };
}

type Backup = Awaited<ReturnType<typeof exportEverything>>;

const reviveDates = <T extends Record<string, unknown>>(row: T, keys: string[]): T => {
  const out: Record<string, unknown> = { ...row };
  for (const k of keys) if (out[k] != null) out[k] = new Date(out[k] as string | number);
  return out as T;
};

export async function importEverything(raw: unknown) {
  const b = raw as Partial<Backup>;
  const t = b?.tables;
  if (!t || !Array.isArray(t.folders) || !Array.isArray(t.tasks) || !Array.isArray(t.columns)) {
    throw new HttpError(400, "That file isn't a tracker backup. Pick a .json file downloaded from Settings.");
  }
  await db.delete(focusSessions);
  await db.delete(checklistItems);
  await db.delete(tasks);
  await db.delete(columns);
  await db.delete(folders);
  await db.delete(moods);
  const chunked = async <R,>(rows: R[], insert: (part: R[]) => Promise<unknown>) => {
    for (let i = 0; i < rows.length; i += 40) await insert(rows.slice(i, i + 40));
  };
  const fRows = [...t.folders]
    .map((r) => reviveDates(r, ["createdAt", "updatedAt", "deletedAt"]))
    .sort((a, c) => Number(!!a.parentId) - Number(!!c.parentId));
  // insert without parents first, then link them up, so order never matters
  await chunked(fRows, (p) => db.insert(folders).values(p.map((r) => ({ ...r, parentId: null }))));
  for (const r of fRows) if (r.parentId) await db.update(folders).set({ parentId: r.parentId }).where(eq(folders.id, r.id));
  await chunked(t.columns, (p) => db.insert(columns).values(p));
  await chunked(
    t.tasks.map((r) => reviveDates(r, ["completedAt", "editedAt", "createdAt", "updatedAt", "deletedAt"])),
    (p) => db.insert(tasks).values(p),
  );
  await chunked(t.checklistItems ?? [], (p) => db.insert(checklistItems).values(p));
  await chunked((t.moods ?? []).map((r) => reviveDates(r, ["updatedAt"])), (p) => db.insert(moods).values(p));
  await chunked(
    (t.focusSessions ?? []).map((r) => reviveDates(r, ["startedAt", "endsAt", "endedAt"])),
    (p) => db.insert(focusSessions).values(p),
  );
  return { folders: t.folders.length, tasks: t.tasks.length };
}

export async function resetToSheet() {
  await wipeTasks(db);
  return seedFromSheet(db);
}

/* ---------- lookups for exports ---------- */

export async function folderWithTasks(id: string) {
  const f = await liveFolder(id);
  const cols = await db.select().from(columns).where(eq(columns.folderId, id));
  const rows = await db.select().from(tasks).where(and(eq(tasks.folderId, id), isNull(tasks.deletedAt))).orderBy(asc(tasks.position));
  return { folder: toFolder(f, cols), tasks: rows.map((r) => toTask(r, [])) };
}

export async function calendarTasks() {
  const ws = await getWorkspace();
  const names = new Map(ws.folders.map((f) => [f.id, f.name]));
  return ws.tasks.filter((t) => t.due).map((t) => ({ ...t, folderName: names.get(t.folderId) ?? "" }));
}
