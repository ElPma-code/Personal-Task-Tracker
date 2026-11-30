import type { Folder, Task, Workspace } from "./domain";
import { isDone } from "./domain";
import { byDue, parseDue } from "./dates";

const byPosition = (a: Folder, b: Folder) =>
  a.position - b.position || a.name.localeCompare(b.name, undefined, { numeric: true });

export function childrenOf(ws: Workspace, parentId: string | null): Folder[] {
  return ws.folders.filter((f) => (f.parentId ?? null) === parentId).sort(byPosition);
}

export const folderById = (ws: Workspace, id: string | null | undefined) =>
  id ? ws.folders.find((f) => f.id === id) : undefined;

export function ancestors(ws: Workspace, id: string): Folder[] {
  const out: Folder[] = [];
  let f = folderById(ws, id);
  while (f?.parentId) {
    f = folderById(ws, f.parentId);
    if (!f) break;
    out.unshift(f);
  }
  return out;
}

export function descendantIds(ws: Workspace, id: string): string[] {
  const out = [id];
  for (let i = 0; i < out.length; i++) {
    for (const f of ws.folders) if (f.parentId === out[i]) out.push(f.id);
  }
  return out;
}

/** true when `candidate` is `of` or sits somewhere inside it */
export const isInside = (ws: Workspace, candidate: string, of: string) => descendantIds(ws, of).includes(candidate);

export const folderPath = (ws: Workspace, id: string) =>
  [...ancestors(ws, id), folderById(ws, id)]
    .filter(Boolean)
    .map((f) => f!.name)
    .join(" / ");

export function foldersByPath(ws: Workspace) {
  return ws.folders
    .map((f) => ({ folder: f, path: folderPath(ws, f.id) }))
    .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
}

export const tasksIn = (ws: Workspace, folderId: string) => ws.tasks.filter((t) => t.folderId === folderId);

export function folderStats(ws: Workspace, id: string) {
  const ids = new Set(descendantIds(ws, id));
  const tasks = ws.tasks.filter((t) => ids.has(t.folderId));
  const done = tasks.filter(isDone).length;
  return { total: tasks.length, done, open: tasks.length - done };
}

/** Where new tasks go when you don't say: the folder holding your next deadline, else the newest semester. */
export function defaultFolderId(ws: Workspace, now = new Date()): string | null {
  const next = ws.tasks.filter((t) => !isDone(t) && (parseDue(t.due)?.getTime() ?? 0) >= now.getTime()).sort(byDue)[0];
  if (next) return next.folderId;
  const newest = [...ws.tasks].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (newest) return newest.folderId;
  const roots = childrenOf(ws, null);
  return roots[roots.length - 1]?.id ?? null;
}

export function nextSemesterName(ws: Workspace) {
  const nums = ws.folders.map((f) => /semester\s*(\d+)/i.exec(f.name)).filter(Boolean).map((m) => Number(m![1]));
  return nums.length ? `Semester ${Math.max(...nums) + 1}` : "Semester 1";
}

export function workload(tasks: Task[], now = new Date()) {
  const open = tasks.filter((t) => !isDone(t) && parseDue(t.due));
  const overdue = open.filter((t) => parseDue(t.due)! < now).sort(byDue);
  const upcoming = open.filter((t) => parseDue(t.due)! >= now).sort(byDue);
  return { open, overdue, upcoming };
}
