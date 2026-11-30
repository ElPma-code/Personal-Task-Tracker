"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { FocusSession, Folder, MoodEntry, Task, TrashItem, Workspace } from "@/lib/domain";
import { addDays, dayKey } from "@/lib/dates";
import { useToast } from "@/components/providers/toast";

export const keys = {
  workspace: ["workspace"] as const,
  moods: ["moods"] as const,
  focus: ["focus"] as const,
  trash: ["trash"] as const,
  settings: ["settings"] as const,
};

/* ---------- reads ---------- */

export function useWorkspace() {
  return useQuery({ queryKey: keys.workspace, queryFn: () => api<Workspace>("/api/workspace"), staleTime: 20_000 });
}

export function useMoods() {
  const from = dayKey(addDays(new Date(), -120));
  return useQuery({ queryKey: keys.moods, queryFn: () => api<MoodEntry[]>(`/api/moods?from=${from}`), staleTime: 60_000 });
}

export function useFocus() {
  return useQuery({
    queryKey: keys.focus,
    queryFn: () => api<{ active: FocusSession | null; sessions: FocusSession[] }>("/api/focus?days=60"),
    staleTime: 30_000,
  });
}

export function useTrash(enabled = true) {
  return useQuery({ queryKey: keys.trash, queryFn: () => api<TrashItem[]>("/api/trash"), enabled });
}

export function useSettingsInfo() {
  return useQuery({
    queryKey: keys.settings,
    queryFn: () => api<{ timezone: string; database: string; feedUrl: string | null }>("/api/settings"),
  });
}

/* ---------- optimistic helpers ---------- */

function patchWorkspace(qc: QueryClient, fn: (ws: Workspace) => Workspace) {
  const prev = qc.getQueryData<Workspace>(keys.workspace);
  if (prev) qc.setQueryData(keys.workspace, fn(prev));
  return prev;
}

function useWorkspaceMutation<V, R>(opts: {
  mutationFn: (vars: V) => Promise<R>;
  optimistic?: (ws: Workspace, vars: V) => Workspace;
  onSuccess?: (result: R, vars: V) => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: opts.mutationFn,
    onMutate: async (vars: V) => {
      await qc.cancelQueries({ queryKey: keys.workspace });
      const prev = opts.optimistic ? patchWorkspace(qc, (ws) => opts.optimistic!(ws, vars)) : undefined;
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.workspace, ctx.prev);
      toast(err instanceof Error ? err.message : "That didn't save.");
    },
    onSuccess: (result, vars) => opts.onSuccess?.(result, vars),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.workspace });
      qc.invalidateQueries({ queryKey: keys.trash });
    },
  });
}

/* ---------- tasks ---------- */

export type TaskInput = Partial<Omit<Task, "id" | "position" | "completedAt" | "editedAt" | "createdAt" | "checklist">> & {
  checklist?: { text: string; done: boolean }[];
};

export function useCreateTask() {
  return useWorkspaceMutation({
    mutationFn: (input: TaskInput & { folderId: string; name: string }) => api<Task>("/api/tasks", { body: input }),
  });
}

export function useUpdateTask() {
  return useWorkspaceMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TaskInput }) => api<Task>(`/api/tasks/${id}`, { method: "PATCH", body: patch }),
    optimistic: (ws, { id, patch }) => ({
      ...ws,
      tasks: ws.tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              ...patch,
              checklist: patch.checklist ? patch.checklist.map((c, i) => ({ id: `tmp-${i}`, ...c })) : t.checklist,
            }
          : t,
      ),
    }),
  });
}

export function useDeleteTask() {
  const toast = useToast();
  const restore = useWorkspaceMutation({
    mutationFn: (id: string) => api<Task>(`/api/tasks/${id}/restore`, { method: "POST" }),
    onSuccess: () => toast("Brought it back."),
  });
  return useWorkspaceMutation({
    mutationFn: (task: Task) => api(`/api/tasks/${task.id}`, { method: "DELETE" }),
    optimistic: (ws, task) => ({ ...ws, tasks: ws.tasks.filter((t) => t.id !== task.id) }),
    onSuccess: (_r, task) =>
      toast(`Moved “${task.name}” to the trash.`, { action: "Undo", onAction: () => restore.mutate(task.id) }),
  });
}

/* ---------- folders ---------- */

export function useCreateFolder() {
  return useWorkspaceMutation({
    mutationFn: (input: { name: string; parentId: string | null; templateId: string | null }) =>
      api<Folder>("/api/folders", { body: input }),
  });
}

export type FolderPatch = Partial<Pick<Folder, "name" | "parentId" | "hue" | "links">> & {
  columns?: { key: string; label?: string; options?: string[] }[];
};

export function useUpdateFolder() {
  return useWorkspaceMutation({
    mutationFn: ({ id, patch }: { id: string; patch: FolderPatch; quiet?: boolean }) =>
      api<Folder>(`/api/folders/${id}`, { method: "PATCH", body: patch }),
    optimistic: (ws, { id, patch }) => ({
      ...ws,
      folders: ws.folders.map((f) =>
        f.id === id
          ? {
              ...f,
              ...(patch.name !== undefined ? { name: patch.name } : {}),
              ...(patch.parentId !== undefined ? { parentId: patch.parentId } : {}),
              ...(patch.hue !== undefined ? { hue: patch.hue } : {}),
              ...(patch.links !== undefined ? { links: patch.links } : {}),
            }
          : f,
      ),
    }),
  });
}

export function useDeleteFolder() {
  const toast = useToast();
  const restore = useWorkspaceMutation({
    mutationFn: (id: string) => api(`/api/folders/${id}/restore`, { method: "POST" }),
    onSuccess: () => toast("Folder restored."),
  });
  return useWorkspaceMutation({
    mutationFn: (folder: Folder) => api(`/api/folders/${folder.id}`, { method: "DELETE" }),
    onSuccess: (_r, folder) =>
      toast(`Moved ${folder.name} to the trash.`, { action: "Undo", onAction: () => restore.mutate(folder.id) }),
  });
}

/* ---------- moods & focus ---------- */

export function useSetMood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ day, mood }: MoodEntry) => api<MoodEntry>(`/api/moods/${day}`, { method: "PUT", body: { mood } }),
    onMutate: ({ day, mood }) => {
      const prev = qc.getQueryData<MoodEntry[]>(keys.moods) ?? [];
      qc.setQueryData(keys.moods, [...prev.filter((m) => m.day !== day), { day, mood }]);
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx && qc.setQueryData(keys.moods, ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.moods }),
  });
}

export function useFocusActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: keys.focus });
  const start = useMutation({
    mutationFn: (input: { mode: "focus" | "rest"; minutes: number; taskId?: string | null }) =>
      api<FocusSession>("/api/focus", { body: input }),
    onSettled: refresh,
  });
  const finish = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "completed" | "cancelled" }) =>
      api<FocusSession>(`/api/focus/${id}`, { method: "PATCH", body: { status } }),
    onSettled: refresh,
  });
  return { start, finish };
}
