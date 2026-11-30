"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useWorkspace } from "@/client/queries";
import { useTaskDialog } from "@/components/task/TaskDialog";
import { formatDue, parseDue } from "@/lib/dates";
import { isDone } from "@/lib/domain";
import { folderPath } from "@/lib/tree";

type Hit = { kind: "task" | "folder"; id: string; title: string; sub: string };

export function GlobalSearch({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const { data: ws } = useWorkspace();
  const { openTask } = useTaskDialog();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const hits = useMemo<Hit[]>(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!ws || !words.length) return [];
    const match = (hay: string) => words.every((w) => hay.includes(w));
    const folders: Hit[] = ws.folders
      .filter((f) => match(f.name.toLowerCase()))
      .slice(0, 3)
      .map((f) => ({ kind: "folder", id: f.id, title: f.name, sub: `Folder${f.parentId ? ` in ${folderPath(ws, f.parentId)}` : ""}` }));
    const tasks: Hit[] = ws.tasks
      .filter((t) =>
        match([t.name, t.course, t.assignee, t.type, t.description, ...t.checklist.map((c) => c.text)].join(" ").toLowerCase()),
      )
      .sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || (parseDue(b.due)?.getTime() ?? 0) - (parseDue(a.due)?.getTime() ?? 0))
      .slice(0, 10)
      .map((t) => ({
        kind: "task",
        id: t.id,
        title: t.name,
        sub: [folderPath(ws, t.folderId), t.course, t.due ? formatDue(t.due, { short: true }) : "", isDone(t) ? "done" : ""].filter(Boolean).join(", "),
      }));
    return [...folders, ...tasks];
  }, [q, ws]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const choose = (h: Hit) => {
    setOpen(false);
    setQ("");
    (document.activeElement as HTMLElement | null)?.blur();
    if (h.kind === "task") openTask(h.id);
    else router.push(`/folders/${encodeURIComponent(h.id)}`);
  };

  return (
    <div className="search" ref={boxRef}>
      <input
        ref={inputRef}
        type="search"
        value={q}
        placeholder="Search tasks and folders"
        aria-label="Search tasks and folders"
        autoComplete="off"
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setQ("");
            setOpen(false);
            e.currentTarget.blur();
          } else if (e.key === "Enter" && hits[0]) {
            choose(hits[0]);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            boxRef.current?.querySelector<HTMLButtonElement>(".search-results button")?.focus();
          }
        }}
      />
      <kbd aria-hidden="true">/</kbd>
      {open && q.trim() ? (
        <div
          className="search-results"
          onKeyDown={(e) => {
            const el = document.activeElement as HTMLElement | null;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              (el?.nextElementSibling as HTMLElement | null)?.focus();
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              ((el?.previousElementSibling as HTMLElement | null) ?? boxRef.current?.querySelector("input"))?.focus();
            } else if (e.key === "Escape") {
              setOpen(false);
              boxRef.current?.querySelector("input")?.focus();
            }
          }}
        >
          {hits.length ? (
            hits.map((h) => (
              <button type="button" key={`${h.kind}-${h.id}`} onClick={() => choose(h)}>
                <span className="sr-name">
                  {h.kind === "folder" ? <span className="sr-kind">Folder </span> : null}
                  {h.title}
                </span>
                <span className="sr-sub">{h.sub}</span>
              </button>
            ))
          ) : (
            <p className="sr-empty">Nothing matches that.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
