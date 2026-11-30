"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { useCreateFolder, useUpdateFolder, useWorkspace } from "@/client/queries";
import { useAsk } from "@/components/providers/dialogs";
import { useToast } from "@/components/providers/toast";
import { folderAccent, type Folder, type Workspace } from "@/lib/domain";
import { childrenOf, folderById, folderStats, foldersByPath, isInside, nextSemesterName } from "@/lib/tree";

type DragState = { dragging: string | null; justDropped: () => boolean };
const DragCtx = createContext<DragState>({ dragging: null, justDropped: () => false });

export function canMoveInto(ws: Workspace, id: string, parentId: string | null) {
  if (parentId === id) return false;
  if (parentId && isInside(ws, parentId, id)) return false;
  return (folderById(ws, id)?.parentId ?? null) !== parentId;
}

/** Lets folder cards be dropped onto other folder cards or onto the path links ("Home / Semester 3"). */
export function FolderDnd({ children }: { children: ReactNode }) {
  const { data: ws } = useWorkspace();
  const update = useUpdateFolder();
  const toast = useToast();
  const [dragging, setDragging] = useState<string | null>(null);
  const droppedAt = useRef(0);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const onStart = (e: DragStartEvent) => setDragging(String(e.active.data.current?.folderId ?? ""));
  const onEnd = (e: DragEndEvent) => {
    setDragging(null);
    droppedAt.current = Date.now();
    const id = e.active.data.current?.folderId as string | undefined;
    const over = e.over?.data.current as { parentId: string | null } | undefined;
    if (!ws || !id || !over || !canMoveInto(ws, id, over.parentId)) return;
    const folder = folderById(ws, id)!;
    const from = folder.parentId;
    const target = over.parentId ? folderById(ws, over.parentId)?.name : null;
    update.mutate(
      { id, patch: { parentId: over.parentId } },
      {
        onSuccess: () =>
          toast(target ? `Moved ${folder.name} into ${target}.` : `Moved ${folder.name} back to the top.`, {
            action: "Undo",
            onAction: () => update.mutate({ id, patch: { parentId: from } }),
          }),
      },
    );
  };

  const draggedFolder = ws && dragging ? folderById(ws, dragging) : undefined;
  return (
    <DndContext sensors={sensors} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setDragging(null)}>
      <DragCtx value={{ dragging, justDropped: () => Date.now() - droppedAt.current < 300 }}>
        <div className={dragging ? "dnd-area is-dragging-folder" : "dnd-area"}>{children}</div>
      </DragCtx>
      <DragOverlay dropAnimation={null}>
        {draggedFolder && ws ? <FolderFace folder={draggedFolder} ws={ws} ghost /> : null}
      </DragOverlay>
    </DndContext>
  );
}

function FolderFace({ folder, ws, ghost }: { folder: Folder; ws: Workspace; ghost?: boolean }) {
  const { total, done, open } = folderStats(ws, folder.id);
  const kids = childrenOf(ws, folder.id);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const meta = !total ? "Empty for now" : open ? `${open} open of ${total}` : `All ${total} done`;
  return (
    <span className={`folder-face${ghost ? " ghost" : ""}`} style={{ ["--accent" as string]: folderAccent(folder.hue) }}>
      <span className="folder-tab" aria-hidden="true" />
      <span className="folder-name">{folder.name}</span>
      <span className="folder-meta">{meta}</span>
      {kids.length ? <span className="folder-kids">Inside: {kids.map((k) => k.name).join(", ")}</span> : null}
      <span className="thread" style={{ ["--p" as string]: `${pct}%` }} aria-hidden="true">
        <i />
      </span>
      <span className="drop-hint" aria-hidden="true">
        Tuck it in here
      </span>
    </span>
  );
}

export function FolderCard({ folder }: { folder: Folder }) {
  const { data: ws } = useWorkspace();
  const { dragging, justDropped } = useContext(DragCtx);
  const { setNodeRef: setDragRef, attributes, listeners } = useDraggable({ id: `drag:${folder.id}`, data: { folderId: folder.id } });
  const allowed = !!ws && !!dragging && canMoveInto(ws, dragging, folder.id);
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: `drop:${folder.id}`, data: { parentId: folder.id }, disabled: !allowed });
  if (!ws) return null;
  // keep the link's own role; dnd-kit would otherwise announce it as a button
  const { role: _role, ...dragAttrs } = attributes;
  void _role;
  return (
    <Link
      href={`/folders/${encodeURIComponent(folder.id)}`}
      ref={(el) => {
        setDragRef(el);
        setDropRef(el);
      }}
      className={[
        "folder",
        dragging === folder.id ? "is-dragging" : "",
        allowed ? "can-drop" : "",
        isOver && allowed ? "drop-ok" : "",
      ].join(" ")}
      onClick={(e) => {
        if (justDropped()) e.preventDefault();
      }}
      {...dragAttrs}
      {...listeners}
      aria-roledescription="folder, press space to pick up and move"
    >
      <FolderFace folder={folder} ws={ws} />
    </Link>
  );
}

/** A path link that also accepts a dropped folder ("Home" moves it to the top level). */
export function CrumbDrop({ parentId, href, children, current }: { parentId: string | null; href: string; children: ReactNode; current?: boolean }) {
  const { data: ws } = useWorkspace();
  const { dragging } = useContext(DragCtx);
  const allowed = !!ws && !!dragging && canMoveInto(ws, dragging, parentId);
  const { setNodeRef, isOver } = useDroppable({ id: `crumb:${parentId ?? "root"}`, data: { parentId }, disabled: !allowed });
  const cls = [allowed ? "can-drop" : "", isOver && allowed ? "drop-ok" : ""].join(" ");
  return current ? (
    <span ref={setNodeRef} aria-current="page" className={cls}>
      {children}
    </span>
  ) : (
    <Link ref={setNodeRef} href={href} className={cls}>
      {children}
    </Link>
  );
}

export function AddFolderCard({ parentId }: { parentId: string | null }) {
  const { data: ws } = useWorkspace();
  const ask = useAsk();
  const create = useCreateFolder();
  const toast = useToast();
  const router = useRouter();
  if (!ws) return null;
  const parent = parentId ? folderById(ws, parentId) : undefined;

  const onClick = async () => {
    const roots = childrenOf(ws, null);
    const template = parent?.id ?? roots[roots.length - 1]?.id ?? "";
    const res = await ask({
      title: parent ? `New folder in ${parent.name}` : "New semester",
      fields: [
        { kind: "text", name: "name", label: "Name", value: parent ? "New folder" : nextSemesterName(ws) },
        {
          kind: "select",
          name: "template",
          label: "Use the same columns as",
          value: template,
          options: [{ value: "", label: "The standard sheet columns" }, ...foldersByPath(ws).map(({ folder, path }) => ({ value: folder.id, label: path }))],
        },
      ],
      confirm: "Create folder",
    });
    if (!res?.name?.trim()) return;
    create.mutate(
      { name: res.name.trim(), parentId, templateId: res.template || null },
      {
        onSuccess: (f) =>
          toast(`Created ${f.name}.`, { action: "Open it", onAction: () => router.push(`/folders/${encodeURIComponent(f.id)}`) }),
      },
    );
  };

  return (
    <button type="button" className="folder add" onClick={onClick}>
      <span className="folder-face">
        <span className="folder-tab" aria-hidden="true" />
        <span className="plus" aria-hidden="true">
          +
        </span>
        <span className="folder-name">{parent ? "New folder" : "New semester"}</span>
      </span>
    </button>
  );
}
