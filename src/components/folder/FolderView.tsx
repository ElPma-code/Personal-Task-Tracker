"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { useNow } from "@/client/useNow";
import { download } from "@/client/api";
import { useDeleteFolder, useUpdateFolder, useWorkspace } from "@/client/queries";
import { useAsk } from "@/components/providers/dialogs";
import { useToast } from "@/components/providers/toast";
import { useTaskDialog } from "@/components/task/TaskDialog";
import { AddFolderCard, CrumbDrop, FolderCard, FolderDnd } from "@/components/folders/FolderDnd";
import { LoadError, Loading } from "@/components/ui/States";
import { TaskTable } from "./TaskTable";
import { TaskBoard } from "./TaskBoard";
import { byDue, dayDiff, dueWords, parseDue } from "@/lib/dates";
import { folderAccent, FREEFORM_SELECTS, isDone, type Folder, type Task, type Workspace } from "@/lib/domain";
import { isUrl, linkLabel } from "@/lib/links";
import { ancestors, childrenOf, descendantIds, folderById, foldersByPath, isInside, tasksIn } from "@/lib/tree";

export type Filter = "all" | "open" | "week" | "late" | "done";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "week", label: "Due this week" },
  { id: "late", label: "Past due" },
  { id: "done", label: "Done" },
];

export function filterTest(id: Filter, t: Task, now: Date) {
  const d = parseDue(t.due);
  switch (id) {
    case "open":
      return !isDone(t);
    case "done":
      return isDone(t);
    case "late":
      return !isDone(t) && !!d && d < now;
    case "week":
      return !isDone(t) && !!d && d >= now && dayDiff(d, now) <= 7;
    default:
      return true;
  }
}

export function FolderView() {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id);
  const { data: ws, error, refetch } = useWorkspace();
  const router = useRouter();

  useEffect(() => {
    if (ws && !folderById(ws, id)) router.replace("/");
  }, [ws, id, router]);

  if (error) return <LoadError error={error} retry={refetch} />;
  if (!ws) return <Loading label="Opening the folder" />;
  const folder = folderById(ws, id);
  if (!folder) return <Loading label="That folder moved. Going home" />;
  return <FolderPage key={folder.id} ws={ws} folder={folder} />;
}

function useViewPreference(folderId: string) {
  // this page only renders in the browser, so storage can be read up front
  const [view, setView] = useState<"table" | "board">(() => {
    try {
      return localStorage.getItem(`view:${folderId}`) === "board" ? "board" : "table";
    } catch {
      return "table";
    }
  });
  const choose = (v: "table" | "board") => {
    setView(v);
    try {
      localStorage.setItem(`view:${folderId}`, v);
    } catch {
      /* ignore */
    }
  };
  return [view, choose] as const;
}

function FolderPage({ ws, folder }: { ws: Workspace; folder: Folder }) {
  const { newTask } = useTaskDialog();
  const [view, setView] = useViewPreference(folder.id);
  const [filter, setFilter] = useState<Filter>("all");
  const [course, setCourse] = useState("");
  const [q, setQ] = useState("");

  // reset transient filters when this page is hidden by navigation
  useLayoutEffect(() => () => setQ(""), []);

  const tasks = tasksIn(ws, folder.id);
  const now = useNow();
  const done = tasks.filter(isDone).length;
  const next = tasks.filter((t) => !isDone(t) && (parseDue(t.due)?.getTime() ?? 0) >= now.getTime()).sort(byDue)[0];
  const late = tasks.filter((t) => filterTest("late", t, now)).length;
  const courses = [...new Set(tasks.map((t) => (t.course ?? "").trim()).filter(Boolean))].sort();
  const { openTask } = useTaskDialog();

  const visible = tasks.filter((t) => {
    if (!filterTest(filter, t, now)) return false;
    if (course && (t.course ?? "").trim() !== course) return false;
    if (q.trim()) {
      const hay = [t.name, t.course, t.assignee, t.type, t.description, t.status, t.attachment, ...t.checklist.map((c) => c.text)]
        .join(" ")
        .toLowerCase();
      if (!q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))) return false;
    }
    return true;
  });

  return (
    <div className="folder-view" style={{ ["--accent" as string]: folderAccent(folder.hue) }}>
      <FolderDnd>
        <nav className="path" aria-label="Folder path">
          <CrumbDrop parentId={null} href="/">
            Home
          </CrumbDrop>
          {ancestors(ws, folder.id).map((a) => (
            <span key={a.id} className="path-step">
              <span className="sep" aria-hidden="true">
                /
              </span>
              <CrumbDrop parentId={a.id} href={`/folders/${encodeURIComponent(a.id)}`}>
                {a.name}
              </CrumbDrop>
            </span>
          ))}
          <span className="path-step">
            <span className="sep" aria-hidden="true">
              /
            </span>
            <CrumbDrop parentId={folder.id} href="#" current>
              {folder.name}
            </CrumbDrop>
          </span>
        </nav>

        <section className="folder-head">
          <div>
            <h1 className="folder-title" data-text={folder.name}>
              {folder.name}
            </h1>
            <p className="fh-stats">
              {tasks.length ? `${done} of ${tasks.length} done.` : "No tasks yet. Press New task to add the first one."}
              {next ? (
                <>
                  {" "}
                  Next up:{" "}
                  <button type="button" className="inline-task" onClick={() => openTask(next.id)}>
                    {next.name}
                  </button>
                  , {dueWords(next.due!, now)}.
                </>
              ) : null}
              {late ? <span className="late"> {late} past due.</span> : null}
            </p>
            {folder.links.length ? (
              <p className="fh-links">
                {folder.links.map((l) => (
                  <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">
                    {l.label}
                  </a>
                ))}
              </p>
            ) : null}
          </div>
          <FolderActions ws={ws} folder={folder} />
        </section>

        <section className="subfolders" aria-label={`Folders inside ${folder.name}`}>
          <div className="folder-grid small">
            {childrenOf(ws, folder.id).map((f) => (
              <FolderCard key={f.id} folder={f} />
            ))}
            <AddFolderCard parentId={folder.id} />
          </div>
        </section>
      </FolderDnd>

      <section className="panel tasks-panel" aria-label={`Tasks in ${folder.name}`}>
        <div className="toolbar">
          <div className="seg view-toggle" role="group" aria-label="View">
            <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>
              Table
            </button>
            <button type="button" aria-pressed={view === "board"} onClick={() => setView("board")}>
              Board
            </button>
          </div>
          <div className="seg" role="group" aria-label="Show">
            {FILTERS.map((f) => (
              <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
                <span className="count">{tasks.filter((t) => filterTest(f.id, t, now)).length}</span>
              </button>
            ))}
          </div>
          {courses.length ? (
            <select aria-label="Filter by course" value={course} onChange={(e) => setCourse(e.target.value)}>
              <option value="">All courses</option>
              {courses.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          ) : null}
          <input type="search" placeholder="Search this folder" aria-label="Search this folder" value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="button" className="primary-btn" onClick={() => newTask(folder.id)}>
            New task
          </button>
        </div>
        {view === "table" ? (
          <TaskTable folder={folder} tasks={visible} empty={tasks.length === 0} />
        ) : (
          <TaskBoard folder={folder} tasks={visible} />
        )}
      </section>
    </div>
  );
}

function FolderActions({ ws, folder }: { ws: Workspace; folder: Folder }) {
  const ask = useAsk();
  const update = useUpdateFolder();
  const remove = useDeleteFolder();
  const toast = useToast();
  const router = useRouter();

  const rename = async () => {
    const res = await ask({ title: "Rename folder", fields: [{ kind: "text", name: "name", label: "Name", value: folder.name }], confirm: "Rename" });
    if (res?.name?.trim()) update.mutate({ id: folder.id, patch: { name: res.name.trim() } }, { onSuccess: () => toast("Renamed.") });
  };

  const move = async () => {
    const options = [
      { value: "", label: "Top level, next to the semesters" },
      ...foldersByPath(ws)
        .filter(({ folder: f }) => !isInside(ws, f.id, folder.id))
        .map(({ folder: f, path }) => ({ value: f.id, label: path })),
    ];
    const res = await ask({
      title: `Move ${folder.name}`,
      body: <p>You can also drag folders onto each other.</p>,
      fields: [{ kind: "select", name: "parent", label: "Put it inside", value: folder.parentId ?? "", options }],
      confirm: "Move folder",
    });
    if (!res) return;
    const parentId = res.parent || null;
    if (parentId === folder.parentId) return;
    update.mutate(
      { id: folder.id, patch: { parentId } },
      { onSuccess: () => toast(parentId ? `Moved into ${folderById(ws, parentId)?.name}.` : "Moved to the top level.") },
    );
  };

  const links = async () => {
    const res = await ask({
      title: "Links for this folder",
      body: <p>One per line, written as name | link. They show under the folder title.</p>,
      fields: [
        {
          kind: "textarea",
          name: "links",
          label: "Links",
          value: folder.links.map((l) => `${l.label} | ${l.url}`).join("\n"),
          placeholder: "ML linktree | https://linktr.ee/...",
        },
      ],
      confirm: "Save links",
    });
    if (!res) return;
    const parsed = res.links
      .split("\n")
      .map((line) => {
        const [a, b] = line.split("|").map((s) => s.trim());
        if (b && isUrl(b)) return { label: a || linkLabel(b), url: b };
        if (isUrl(a)) return { label: linkLabel(a), url: a };
        return null;
      })
      .filter((x): x is { label: string; url: string } => !!x);
    update.mutate({ id: folder.id, patch: { links: parsed } }, { onSuccess: () => toast("Links saved.") });
  };

  const dropdowns = async () => {
    const cols = folder.columns.filter((c) => c.kind === "select" && !FREEFORM_SELECTS.includes(c.key));
    const res = await ask({
      title: "Dropdown lists",
      body: <p>One option per line. Courses and lecturers fill themselves in from your tasks, so they aren&apos;t listed here.</p>,
      fields: cols.map((c) => ({ kind: "textarea" as const, name: c.key, label: c.label, value: c.options.join("\n") })),
      confirm: "Save lists",
    });
    if (!res) return;
    update.mutate(
      {
        id: folder.id,
        patch: {
          columns: cols.map((c) => ({
            key: c.key,
            options: (res[c.key] ?? "")
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
          })),
        },
      },
      { onSuccess: () => toast("Dropdown lists saved.") },
    );
  };

  const del = async () => {
    const ids = descendantIds(ws, folder.id);
    const nTasks = ws.tasks.filter((t) => ids.includes(t.folderId)).length;
    const nKids = ids.length - 1;
    const what = [nTasks ? `${nTasks} task${nTasks === 1 ? "" : "s"}` : "", nKids ? `${nKids} folder${nKids === 1 ? "" : "s"} inside it` : ""]
      .filter(Boolean)
      .join(" and ");
    const res = await ask({
      title: `Delete ${folder.name}?`,
      body: <p>{what ? `It goes to the trash with ${what}. You can restore it from Settings.` : "It goes to the trash. You can restore it from Settings."}</p>,
      confirm: "Move to trash",
      danger: true,
    });
    if (!res) return;
    router.push(folder.parentId ? `/folders/${encodeURIComponent(folder.parentId)}` : "/");
    remove.mutate(folder);
  };

  return (
    <div className="fh-actions">
      <button type="button" className="ghost-btn" onClick={rename}>
        Rename
      </button>
      <button type="button" className="ghost-btn" onClick={move}>
        Move
      </button>
      <button type="button" className="ghost-btn" onClick={links}>
        Edit links
      </button>
      <button type="button" className="ghost-btn" onClick={dropdowns}>
        Dropdown lists
      </button>
      <button type="button" className="ghost-btn" onClick={() => download(`/api/folders/${encodeURIComponent(folder.id)}/export`)}>
        Export CSV
      </button>
      <button type="button" className="ghost-btn danger" onClick={del}>
        Delete
      </button>
    </div>
  );
}
