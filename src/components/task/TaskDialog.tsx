"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/providers/toast";
import { useCreateTask, useDeleteTask, useFocusActions, useUpdateTask, useWorkspace, type TaskInput } from "@/client/queries";
import type { Column, Folder, Task, Workspace } from "@/lib/domain";
import { FREEFORM_SELECTS, isDone } from "@/lib/domain";
import { formatStamp, joinDue, pastDueClass, pastDueLabel, pastDueOf, relDay, splitDue } from "@/lib/dates";
import { extractLinks, isUrl, linkLabel } from "@/lib/links";
import { folderPath, foldersByPath, tasksIn } from "@/lib/tree";

/* ---------- context: openTask(id) / newTask(folderId) from anywhere ---------- */

type Target = { kind: "edit"; taskId: string } | { kind: "new"; folderId: string; values: TaskInput };
type TaskDialogApi = { openTask: (id: string) => void; newTask: (folderId: string, values?: TaskInput) => void };
const TaskDialogContext = createContext<TaskDialogApi>({ openTask: () => {}, newTask: () => {} });
export const useTaskDialog = () => useContext(TaskDialogContext);

export function TaskDialogProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [nonce, setNonce] = useState(0);
  const api = useMemo<TaskDialogApi>(
    () => ({
      openTask: (taskId) => {
        setTarget({ kind: "edit", taskId });
        setNonce((n) => n + 1);
      },
      newTask: (folderId, values = {}) => {
        setTarget({ kind: "new", folderId, values });
        setNonce((n) => n + 1);
      },
    }),
    [],
  );
  const close = useCallback(() => setTarget(null), []);
  return (
    <TaskDialogContext value={api}>
      {children}
      <Modal open={!!target} onClose={close} labelledBy="taskDialogTitle">
        {target ? <TaskForm key={nonce} target={target} onClose={close} onDuplicate={(f, v) => api.newTask(f, v)} /> : null}
      </Modal>
    </TaskDialogContext>
  );
}

/* ---------- the form ---------- */

type Draft = {
  folderId: string;
  number: string;
  name: string;
  course: string;
  assignee: string;
  type: string;
  priority: string;
  effort: string;
  dueDate: string;
  dueTime: string;
  status: string;
  description: string;
  attachment: string;
  checklist: { key: string; text: string; done: boolean }[];
};

let itemSeq = 0;
const itemKey = () => `i${++itemSeq}`;

function draftFrom(t: Partial<Task> & { folderId: string }): Draft {
  const { date, time } = splitDue(t.due);
  return {
    folderId: t.folderId,
    number: t.number != null ? String(t.number) : "",
    name: t.name ?? "",
    course: t.course ?? "",
    assignee: t.assignee ?? "",
    type: t.type ?? "",
    priority: t.priority ?? "",
    effort: t.effort ?? "",
    dueDate: date,
    dueTime: time,
    status: t.status ?? "",
    description: t.description ?? "",
    attachment: t.attachment ?? "",
    checklist: (t.checklist ?? []).map((c) => ({ key: itemKey(), text: c.text, done: c.done })),
  };
}

function payload(d: Draft): TaskInput & { folderId: string; name: string } {
  const n = d.number.trim() === "" ? null : Number(d.number);
  return {
    folderId: d.folderId,
    number: Number.isFinite(n) ? n : null,
    name: d.name.trim(),
    course: d.course.trim() || null,
    assignee: d.assignee.trim() || null,
    type: d.type.trim() || null,
    priority: d.priority.trim() || null,
    effort: d.effort.trim() || null,
    due: joinDue(d.dueDate, d.dueTime),
    status: d.status.trim() || null,
    description: d.description.trim() ? d.description : null,
    attachment: d.attachment.trim() || null,
    checklist: d.checklist.filter((c) => c.text.trim()).map((c) => ({ text: c.text.trim(), done: c.done })),
  };
}

function optionGroups(col: Column, folder: Folder, ws: Workspace, current: string) {
  const seen = new Set<string>();
  const add = (v: string | null | undefined, bucket: string[]) => {
    const s = (v ?? "").trim();
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      bucket.push(s);
    }
  };
  const own: string[] = [];
  col.options.forEach((o) => add(o, own));
  tasksIn(ws, folder.id).forEach((t) => add(t[col.key as keyof Task] as string | null, own));
  add(current, own);
  if (!col.options.length) own.sort((a, b) => a.localeCompare(b));
  const others: string[] = [];
  if (FREEFORM_SELECTS.includes(col.key)) {
    ws.tasks.filter((t) => t.folderId !== folder.id).forEach((t) => add(t[col.key as keyof Task] as string | null, others));
    others.sort((a, b) => a.localeCompare(b));
  }
  return { own, others };
}

function TaskForm({
  target,
  onClose,
  onDuplicate,
}: {
  target: Target;
  onClose: () => void;
  onDuplicate: (folderId: string, values: TaskInput) => void;
}) {
  const { data: ws } = useWorkspace();
  const toast = useToast();
  const create = useCreateTask();
  const update = useUpdateTask();
  const remove = useDeleteTask();
  const { start: startFocus } = useFocusActions();
  const errorId = useId();

  const existing = target.kind === "edit" ? ws?.tasks.find((t) => t.id === target.taskId) : undefined;
  const [draft, setDraft] = useState<Draft | null>(() => {
    if (target.kind === "new") return draftFrom({ ...target.values, folderId: target.folderId } as Task);
    return existing ? draftFrom(existing) : null;
  });
  const [adding, setAdding] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [newItem, setNewItem] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!draft && existing) setDraft(draftFrom(existing));
  }, [draft, existing]);

  useEffect(() => {
    if (target.kind === "new") nameRef.current?.focus();
  }, [target.kind]);

  if (!ws || !draft) {
    return (
      <div className="sheet">
        <p className="hint">{ws ? "That task isn't here any more." : "Opening…"}</p>
        <div className="sheet-foot">
          <span className="spacer" />
          <button type="button" className="ghost-btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    );
  }

  const folder = ws.folders.find((f) => f.id === draft.folderId) ?? ws.folders[0];
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const live = payload(draft);
  const pd = pastDueOf({ due: live.due ?? null, status: live.status ?? null });
  const links = extractLinks(draft.description);
  const doneCount = draft.checklist.filter((c) => c.done).length;

  const save = () => {
    const body = payload(draft);
    if (!body.name) {
      setError("Give the task a name before saving.");
      nameRef.current?.focus();
      return;
    }
    if (target.kind === "new") {
      create.mutate(body, { onSuccess: (t) => toast(`Added “${t.name}”.`) });
    } else {
      const moved = body.folderId !== existing?.folderId ? ws.folders.find((f) => f.id === body.folderId)?.name : null;
      update.mutate({ id: target.taskId, patch: body }, { onSuccess: () => toast(moved ? `Saved and moved to ${moved}.` : "Saved.") });
    }
    onClose();
  };

  const toggleDone = () => set("status", isDone({ status: draft.status }) ? "In Progress" : "Done");

  const fieldFor = (c: Column) => {
    const id = `fld-${c.key}`;
    switch (c.kind) {
      case "number":
        return (
          <div className="field" key={c.key}>
            <label htmlFor={id}>{c.label}</label>
            <input id={id} type="number" min={0} value={draft.number} onChange={(e) => set("number", e.target.value)} />
          </div>
        );
      case "select": {
        const k = c.key as "course" | "assignee" | "type" | "priority" | "effort" | "status";
        const value = draft[k];
        const { own, others } = optionGroups(c, folder, ws, value);
        if (adding[k]) {
          return (
            <div className="field" key={c.key}>
              <label htmlFor={id}>{c.label}</label>
              <div className="with-open">
                <input id={id} value={value} placeholder={`New ${c.label.toLowerCase()}`} autoFocus onChange={(e) => set(k, e.target.value)} />
                <button type="button" className="text-btn" onClick={() => setAdding((a) => ({ ...a, [k]: false }))}>
                  List
                </button>
              </div>
            </div>
          );
        }
        return (
          <div className="field" key={c.key}>
            <label htmlFor={id}>{c.label}</label>
            <select
              id={id}
              value={value}
              onChange={(e) => {
                if (e.target.value === "__new__") {
                  set(k, "");
                  setAdding((a) => ({ ...a, [k]: true }));
                } else set(k, e.target.value);
              }}
            >
              <option value="">{k === "status" ? "Not started" : "None"}</option>
              {others.length ? (
                <>
                  <optgroup label="This folder">
                    {own.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Other folders">
                    {others.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </optgroup>
                </>
              ) : (
                own.map((o) => <option key={o}>{o}</option>)
              )}
              <option value="__new__">Add a new option…</option>
            </select>
          </div>
        );
      }
      case "datetime":
        return (
          <div className="field" key={c.key}>
            <label htmlFor={id}>{c.label}</label>
            <div className="dt">
              <input id={id} type="date" value={draft.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
              <input type="time" aria-label={`${c.label}, time`} value={draft.dueTime} onChange={(e) => set("dueTime", e.target.value)} />
            </div>
            <small className="hint">{live.due ? relDay(live.due) : "No time means the end of that day."}</small>
          </div>
        );
      case "auto":
        return (
          <div className="field" key={c.key}>
            <span className="flabel">{c.label}</span>
            <output>{pd ? <span className={`pd ${pastDueClass(pd)}`}>{pastDueLabel(pd)}</span> : <span className="hint">Appears once there is a date</span>}</output>
            <small className="hint">Worked out from the date and status, like the sheet.</small>
          </div>
        );
      case "link":
        return (
          <div className="field" key={c.key}>
            <label htmlFor={id}>{c.label}</label>
            <div className="with-open">
              <input id={id} value={draft.attachment} placeholder="Paste a link" onChange={(e) => set("attachment", e.target.value)} />
              {isUrl(draft.attachment) ? (
                <a href={draft.attachment.trim()} target="_blank" rel="noopener noreferrer">
                  Open
                </a>
              ) : null}
            </div>
          </div>
        );
      case "stamp":
        return (
          <div className="field" key={c.key}>
            <span className="flabel">{c.label}</span>
            <output>{existing?.editedAt ? formatStamp(existing.editedAt) : "Not edited here yet"}</output>
          </div>
        );
      default:
        return null;
    }
  };

  const nameCol = folder.columns.find((c) => c.kind === "text");
  const descCol = folder.columns.find((c) => c.kind === "longtext");
  const small = folder.columns.filter((c) => c.kind !== "text" && c.kind !== "longtext");

  return (
    <form
      className="sheet task-sheet"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          save();
        }
      }}
    >
      <div className="sheet-head">
        <div>
          <p className="sheet-path">
            {folderPath(ws, folder.id)}
            {target.kind === "new" ? ", new task" : ""}
          </p>
          <h2 className="sheet-title" id="taskDialogTitle">
            {draft.name.trim() || "Untitled task"}
          </h2>
        </div>
        <button type="button" className="close-x" onClick={onClose} aria-label="Close without saving">
          ×
        </button>
      </div>

      <div className="fields">
        <div className="field wide">
          <label htmlFor="fld-name">{nameCol?.label ?? "Task Name"}</label>
          <input
            id="fld-name"
            ref={nameRef}
            className="name-input"
            value={draft.name}
            autoComplete="off"
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => {
              set("name", e.target.value);
              setError("");
            }}
          />
        </div>
        {small.map(fieldFor)}
        <div className="field">
          <label htmlFor="fld-folder">Folder</label>
          <select id="fld-folder" value={draft.folderId} onChange={(e) => set("folderId", e.target.value)}>
            {foldersByPath(ws).map(({ folder: f, path }) => (
              <option key={f.id} value={f.id}>
                {path}
              </option>
            ))}
          </select>
        </div>

        <div className="field wide checklist">
          <span className="flabel">
            Checklist{draft.checklist.length ? `, ${doneCount} of ${draft.checklist.length} done` : ""}
          </span>
          {draft.checklist.length ? (
            <ul>
              {draft.checklist.map((item, i) => (
                <li key={item.key} className={item.done ? "done" : ""}>
                  <input
                    type="checkbox"
                    checked={item.done}
                    aria-label={`Done: ${item.text}`}
                    onChange={(e) => set("checklist", draft.checklist.map((c, j) => (j === i ? { ...c, done: e.target.checked } : c)))}
                  />
                  <input
                    className="item-text"
                    value={item.text}
                    aria-label="Checklist item"
                    onChange={(e) => set("checklist", draft.checklist.map((c, j) => (j === i ? { ...c, text: e.target.value } : c)))}
                  />
                  {isUrl(item.text) ? (
                    <a href={item.text} target="_blank" rel="noopener noreferrer" className="item-open">
                      Open
                    </a>
                  ) : null}
                  <button
                    type="button"
                    className="text-btn"
                    aria-label={`Remove ${item.text}`}
                    onClick={() => set("checklist", draft.checklist.filter((_, j) => j !== i))}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="with-open">
            <input
              value={newItem}
              placeholder="Add a step and press Enter"
              aria-label="New checklist item"
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) {
                  e.preventDefault();
                  if (newItem.trim()) {
                    set("checklist", [...draft.checklist, { key: itemKey(), text: newItem.trim(), done: false }]);
                    setNewItem("");
                  }
                }
              }}
            />
            {links.length > 1 && !draft.checklist.length ? (
              <button
                type="button"
                className="text-btn"
                onClick={() => set("checklist", links.map((u) => ({ key: itemKey(), text: u, done: isDone({ status: draft.status }) })))}
              >
                Make a checklist from the {links.length} links
              </button>
            ) : null}
          </div>
        </div>

        {descCol ? (
          <div className="field wide">
            <label htmlFor="fld-desc">{descCol.label}</label>
            <textarea id="fld-desc" rows={5} value={draft.description} onChange={(e) => set("description", e.target.value)} />
            {links.length ? (
              <div className="found-links">
                {links.map((u) => (
                  <a key={u} href={u} target="_blank" rel="noopener noreferrer">
                    {linkLabel(u)}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="form-error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}

      <div className="sheet-foot">
        {target.kind === "edit" && existing ? (
          <>
            <button
              type="button"
              className="ghost-btn danger"
              onClick={() => {
                remove.mutate(existing);
                onClose();
              }}
            >
              Delete
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => onDuplicate(draft.folderId, { ...payload(draft), name: `${draft.name.trim()} (copy)`, status: null, number: null })}
            >
              Duplicate
            </button>
            {!isDone(existing) ? (
              <button
                type="button"
                className="ghost-btn"
                onClick={() => {
                  startFocus.mutate({ mode: "focus", minutes: 25, taskId: existing.id });
                  window.dispatchEvent(new CustomEvent("candle:open"));
                  onClose();
                }}
              >
                Focus on this
              </button>
            ) : null}
          </>
        ) : null}
        <span className="spacer" />
        <button type="button" className="ghost-btn" onClick={toggleDone}>
          {isDone({ status: draft.status }) ? "Mark not done" : "Mark done"}
        </button>
        <button type="button" className="ghost-btn" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="primary-btn">
          {target.kind === "new" ? "Add task" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
