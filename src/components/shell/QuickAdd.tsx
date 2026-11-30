"use client";

import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/providers/toast";
import { useTaskDialog } from "@/components/task/TaskDialog";
import { useCreateTask, useWorkspace } from "@/client/queries";
import { parseQuickAdd } from "@/lib/quickadd";
import { formatDue, relDay } from "@/lib/dates";
import { defaultFolderId, foldersByPath } from "@/lib/tree";

export function QuickAdd({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="quickAddTitle" size="small">
      {open ? <QuickAddForm onClose={onClose} /> : null}
    </Modal>
  );
}

function QuickAddForm({ onClose }: { onClose: () => void }) {
  const { data: ws } = useWorkspace();
  const pathname = usePathname();
  const create = useCreateTask();
  const toast = useToast();
  const { newTask } = useTaskDialog();
  const [text, setText] = useState("");

  const fromPath = /^\/folders\/([^/]+)/.exec(pathname)?.[1];
  const [folderId, setFolderId] = useState(() => (fromPath ? decodeURIComponent(fromPath) : ws ? defaultFolderId(ws) : null) ?? "");

  const known = useMemo(() => {
    const courses = new Set<string>();
    const people = new Set<string>();
    ws?.tasks.forEach((t) => {
      if (t.course) courses.add(t.course);
      if (t.assignee) people.add(t.assignee);
    });
    return { courses: [...courses], people: [...people] };
  }, [ws]);

  const parsed = parseQuickAdd(text, known);
  const ready = !!parsed.name && !!folderId;

  const values = {
    name: parsed.name,
    due: parsed.due,
    priority: parsed.priority,
    course: parsed.course,
    assignee: parsed.assignee,
  };

  return (
    <form
      className="sheet small-form quick-add"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        create.mutate({ folderId, ...values }, { onSuccess: (t) => toast(`Added “${t.name}”.`) });
        onClose();
      }}
    >
      <h2 id="quickAddTitle">Quick add</h2>
      <div className="field">
        <label htmlFor="qa-text">What needs doing?</label>
        <input
          id="qa-text"
          value={text}
          autoFocus
          autoComplete="off"
          placeholder="FP ML report fri 23:59 #machine-learning !high"
          onChange={(e) => setText(e.target.value)}
        />
        <small className="hint">
          Dates like <em>tomorrow</em>, <em>fri</em>, <em>3 dec</em>, <em>5/12</em>; times like <em>23:59</em> or <em>9pm</em>; <em>#course</em>, <em>@lecturer</em>, <em>!high</em>.
        </small>
      </div>

      <dl className="qa-preview" aria-live="polite">
        <div>
          <dt>Task</dt>
          <dd>{parsed.name || <span className="hint">Type a name</span>}</dd>
        </div>
        <div>
          <dt>Due</dt>
          <dd>{parsed.due ? `${formatDue(parsed.due)} (${relDay(parsed.due)})` : <span className="hint">No date</span>}</dd>
        </div>
        {parsed.course ? (
          <div>
            <dt>Course</dt>
            <dd>{parsed.course}</dd>
          </div>
        ) : null}
        {parsed.assignee ? (
          <div>
            <dt>Assigned by</dt>
            <dd>{parsed.assignee}</dd>
          </div>
        ) : null}
        {parsed.priority ? (
          <div>
            <dt>Priority</dt>
            <dd>{parsed.priority}</dd>
          </div>
        ) : null}
      </dl>

      <div className="field">
        <label htmlFor="qa-folder">Folder</label>
        <select id="qa-folder" value={folderId} onChange={(e) => setFolderId(e.target.value)}>
          {ws
            ? foldersByPath(ws).map(({ folder, path }) => (
                <option key={folder.id} value={folder.id}>
                  {path}
                </option>
              ))
            : null}
        </select>
      </div>

      <div className="row-end">
        <button
          type="button"
          className="ghost-btn"
          disabled={!folderId}
          onClick={() => {
            onClose();
            newTask(folderId, values);
          }}
        >
          Open full form
        </button>
        <button type="submit" className="primary-btn" disabled={!ready}>
          Add task
        </button>
      </div>
    </form>
  );
}
