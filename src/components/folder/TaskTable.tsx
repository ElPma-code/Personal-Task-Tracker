"use client";

import { useState, type ReactNode } from "react";
import { useTaskDialog } from "@/components/task/TaskDialog";
import { formatDue, formatStamp, PAST_DUE, pastDueClass, pastDueLabel, pastDueOf, parseDue, relDay } from "@/lib/dates";
import { isDone, type Column, type Folder, type Task } from "@/lib/domain";
import { isUrl } from "@/lib/links";

const slug = (v: string | null | undefined) => (v ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
const LEVEL_RANK: Record<string, number> = { high: 3, medium: 2, low: 1 };
const PD_RANK: Record<string, number> = { [PAST_DUE.late]: 4, [PAST_DUE.today]: 3, [PAST_DUE.time]: 2, [PAST_DUE.done]: 1 };

function sortValue(t: Task, c: Column): number | string | null {
  switch (c.kind) {
    case "number":
      return t.number;
    case "datetime":
      return parseDue(t.due)?.getTime() ?? null;
    case "auto":
      return PD_RANK[pastDueOf(t)] ?? null;
    case "stamp":
      return t.editedAt ? new Date(t.editedAt).getTime() : null;
    default: {
      const v = t[c.key as keyof Task] as string | null;
      if (c.key === "priority" || c.key === "effort") return LEVEL_RANK[slug(v)] ?? null;
      return v?.trim().toLowerCase() || null;
    }
  }
}

function Cell({ t, c, now }: { t: Task; c: Column; now: Date }): ReactNode {
  switch (c.kind) {
    case "auto": {
      const pd = pastDueOf(t, now);
      return pd ? <span className={`pd ${pastDueClass(pd)}`}>{pastDueLabel(pd)}</span> : null;
    }
    case "datetime":
      return t.due ? (
        <>
          {formatDue(t.due, { now })}
          {!isDone(t) ? <span className="rel">{relDay(t.due, now)}</span> : null}
        </>
      ) : null;
    case "stamp":
      return t.editedAt ? formatStamp(t.editedAt) : null;
    case "link":
      return t.attachment ? (
        isUrl(t.attachment) ? (
          <a className="cell-link" href={t.attachment} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
            open link
          </a>
        ) : (
          t.attachment
        )
      ) : null;
    case "longtext":
      return t.description ? <span className="clip">{t.description}</span> : null;
    case "text": {
      const doneItems = t.checklist.filter((i) => i.done).length;
      return (
        <>
          {t.name}
          {t.checklist.length ? (
            <span className="check-count" title={`${doneItems} of ${t.checklist.length} checklist steps done`}>
              {doneItems}/{t.checklist.length}
            </span>
          ) : null}
        </>
      );
    }
    case "select": {
      const v = t[c.key as keyof Task] as string | null;
      if (!v) return null;
      if (c.key === "status") {
        const s = slug(v);
        return <span className={`status s-${["done", "in-progress", "in-review"].includes(s) ? s : "other"}`}>{v}</span>;
      }
      if (c.key === "priority" || c.key === "effort") return <span className={`level l-${slug(v)}`}>{v}</span>;
      return v;
    }
    default: {
      const v = t[c.key as keyof Task];
      return v == null ? null : String(v);
    }
  }
}

export function TaskTable({ folder, tasks, empty }: { folder: Folder; tasks: Task[]; empty: boolean }) {
  const { openTask, newTask } = useTaskDialog();
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const now = new Date();

  let rows = tasks;
  if (sort) {
    const col = folder.columns.find((c) => c.key === sort.key);
    if (col) {
      const dir = sort.dir === "desc" ? -1 : 1;
      rows = [...tasks].sort((a, b) => {
        const va = sortValue(a, col);
        const vb = sortValue(b, col);
        if (va == null && vb == null) return 0;
        if (va == null) return 1; // empty cells always last
        if (vb == null) return -1;
        return (typeof va === "number" ? va - (vb as number) : String(va).localeCompare(String(vb), undefined, { numeric: true })) * dir;
      });
    }
  }

  if (!rows.length) {
    return (
      <div className="table-empty">
        {empty ? (
          <>
            <p>This folder is empty.</p>
            <button type="button" className="ghost-btn" onClick={() => newTask(folder.id)}>
              Add the first task
            </button>
          </>
        ) : (
          <p>No tasks match. Try another filter or clear the search.</p>
        )}
      </div>
    );
  }

  const cycle = (key: string) =>
    setSort((s) => (!s || s.key !== key ? { key, dir: "asc" } : s.dir === "asc" ? { key, dir: "desc" } : null));

  return (
    <div className="table-wrap">
      <table className="tasks-table">
        <thead>
          <tr>
            {folder.columns.map((c) => {
              const active = sort?.key === c.key;
              return (
                <th key={c.key} scope="col" className={`c-${c.key}`} aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : "none"}>
                  <button type="button" onClick={() => cycle(c.key)}>
                    {c.label}
                    <span className="sort-ind" aria-hidden="true">
                      {active ? (sort!.dir === "asc" ? "▲" : "▼") : ""}
                    </span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr
              key={t.id}
              tabIndex={0}
              className={`${isDone(t) ? "is-done" : ""} ${pastDueClass(pastDueOf(t, now))}`}
              onClick={() => openTask(t.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openTask(t.id);
                }
              }}
            >
              {folder.columns.map((c) => (
                <td key={c.key} className={`c-${c.key}`}>
                  <Cell t={t} c={c} now={now} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
