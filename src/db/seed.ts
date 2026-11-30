/* Seeds the database from the Google Sheet export. Used by `npm run setup`, `npm run db:reset`
   and the "Start over from the sheet data" button. Takes the db as an argument so plain Node
   scripts can use it too. */
import { count } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import sheet from "../../data/seed/sheet-2026-11-30.json";
import * as schema from "./schema";
import type { Column } from "../lib/domain";

type DB = LibSQLDatabase<typeof schema>;

type SeedTask = {
  id: string;
  folderId: string;
  position: number;
  number?: number;
  name: string;
  course?: string;
  assignee?: string;
  type?: string;
  priority?: string;
  effort?: string;
  due?: string;
  status?: string;
  description?: string;
  attachment?: string;
};

type SeedFolder = {
  id: string;
  name: string;
  parentId: string | null;
  position: number;
  hue: number;
  links: { label: string; url: string }[];
  columns: Column[];
};

const data = sheet as unknown as { folders: SeedFolder[]; tasks: SeedTask[] };

function chunk<T>(rows: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

export async function isEmpty(db: DB): Promise<boolean> {
  const [row] = await db.select({ n: count() }).from(schema.folders);
  return row.n === 0;
}

/** Removes folders, columns, tasks and checklists. Moods and focus history are kept. */
export async function wipeTasks(db: DB) {
  await db.update(schema.focusSessions).set({ taskId: null });
  await db.delete(schema.checklistItems);
  await db.delete(schema.tasks);
  await db.delete(schema.columns);
  // one statement, so parent/child references are only checked once it's finished
  await db.delete(schema.folders);
}

export async function seedFromSheet(db: DB) {
  const now = new Date();
  const ordered = [...data.folders].sort((a, b) => Number(!!a.parentId) - Number(!!b.parentId));
  for (const f of ordered) {
    await db.insert(schema.folders).values({
      id: f.id,
      name: f.name,
      parentId: f.parentId,
      position: f.position,
      hue: f.hue,
      links: f.links,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.columns).values(
      f.columns.map((c, i) => ({
        folderId: f.id,
        key: c.key,
        label: c.label,
        kind: c.kind,
        position: i,
        options: c.options ?? [],
      })),
    );
  }

  const rows = data.tasks.map((t) => ({
    id: t.id,
    folderId: t.folderId,
    position: t.position,
    number: t.number ?? null,
    name: t.name,
    course: t.course ?? null,
    assignee: t.assignee ?? null,
    type: t.type ?? null,
    priority: t.priority ?? null,
    effort: t.effort ?? null,
    due: t.due ?? null,
    status: t.status ?? null,
    description: t.description ?? null,
    attachment: t.attachment ?? null,
    createdAt: now,
    updatedAt: now,
  }));
  for (const part of chunk(rows, 40)) await db.insert(schema.tasks).values(part);

  return { folders: data.folders.length, tasks: rows.length };
}
