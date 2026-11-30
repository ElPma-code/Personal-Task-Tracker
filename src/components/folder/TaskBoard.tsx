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
} from "@dnd-kit/core";
import { useState } from "react";
import { useUpdateTask } from "@/client/queries";
import { useToast } from "@/components/providers/toast";
import { useTaskDialog } from "@/components/task/TaskDialog";
import { byDue, countdown, pastDueClass, pastDueOf } from "@/lib/dates";
import { STATUS_OPTIONS, type Folder, type Task } from "@/lib/domain";

const NOT_STARTED = "";

function lanesFor(folder: Folder, tasks: Task[]): string[] {
  const statusCol = folder.columns.find((c) => c.key === "status");
  const extra = [...(statusCol?.options ?? []), ...tasks.map((t) => (t.status ?? "").trim())].filter(
    (s) => s && !STATUS_OPTIONS.includes(s),
  );
  return [NOT_STARTED, "In Progress", "In Review", ...new Set(extra), "Done"];
}

/** Kanban by status: drag a card to another column to change its status. */
export function TaskBoard({ folder, tasks }: { folder: Folder; tasks: Task[] }) {
  const update = useUpdateTask();
  const toast = useToast();
  const [dragging, setDragging] = useState<Task | null>(null);
  const [showAllDone, setShowAllDone] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );
  const lanes = lanesFor(folder, tasks);
  const now = new Date();

  const onEnd = (e: DragEndEvent) => {
    setDragging(null);
    const task = e.active.data.current?.task as Task | undefined;
    const lane = e.over?.data.current?.lane as string | undefined;
    if (!task || lane === undefined || (task.status ?? "").trim() === lane) return;
    const before = task.status;
    update.mutate(
      { id: task.id, patch: { status: lane || null } },
      {
        onSuccess: () =>
          toast(`“${task.name}” is now ${lane || "not started"}.`, {
            action: "Undo",
            onAction: () => update.mutate({ id: task.id, patch: { status: before } }),
          }),
      },
    );
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setDragging((e.active.data.current?.task as Task) ?? null)}
      onDragEnd={onEnd}
      onDragCancel={() => setDragging(null)}
    >
      <div className="board">
        {lanes.map((lane) => {
          let items = tasks.filter((t) => (t.status ?? "").trim() === lane);
          const isDoneLane = lane === "Done";
          items = isDoneLane
            ? items.sort((a, b) => (b.completedAt ?? b.due ?? "").localeCompare(a.completedAt ?? a.due ?? ""))
            : items.sort(byDue);
          const shown = isDoneLane && !showAllDone ? items.slice(0, 12) : items;
          return (
            <Lane key={lane || "not-started"} lane={lane} count={items.length}>
              {shown.map((t) => (
                <Card key={t.id} task={t} now={now} />
              ))}
              {isDoneLane && items.length > shown.length ? (
                <button type="button" className="text-btn lane-more" onClick={() => setShowAllDone(true)}>
                  Show {items.length - shown.length} more
                </button>
              ) : null}
              {!items.length ? <p className="lane-empty">Drop a card here</p> : null}
            </Lane>
          );
        })}
      </div>
      <DragOverlay dropAnimation={null}>{dragging ? <CardFace task={dragging} now={now} lifted /> : null}</DragOverlay>
    </DndContext>
  );
}

function Lane({ lane, count, children }: { lane: string; count: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `lane:${lane || "none"}`, data: { lane } });
  const label = lane || "Not started";
  return (
    <section
      ref={setNodeRef}
      className={`lane lane-${(lane || "not-started").toLowerCase().replace(/[^a-z0-9]+/g, "-")}${isOver ? " drop-ok" : ""}`}
      aria-label={`${label}, ${count} tasks`}
    >
      <h3>
        {label} <span className="count">{count}</span>
      </h3>
      <div className="lane-cards">{children}</div>
    </section>
  );
}

function Card({ task, now }: { task: Task; now: Date }) {
  const { openTask } = useTaskDialog();
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: `card:${task.id}`, data: { task } });
  return (
    <div
      ref={setNodeRef}
      className={`card-wrap${isDragging ? " is-dragging" : ""}`}
      {...attributes}
      {...listeners}
      aria-roledescription="task card, press space to pick up"
      onClick={() => openTask(task.id)}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e);
        if (e.key === "Enter") openTask(task.id);
      }}
    >
      <CardFace task={task} now={now} />
    </div>
  );
}

function CardFace({ task, now, lifted }: { task: Task; now: Date; lifted?: boolean }) {
  const pd = pastDueOf(task, now);
  const doneItems = task.checklist.filter((c) => c.done).length;
  return (
    <article className={`card ${pastDueClass(pd)}${lifted ? " lifted" : ""}`}>
      <p className="card-name">{task.name}</p>
      <p className="card-meta">
        {task.course ? <span>{task.course}</span> : null}
        {task.due && pd !== "✅ Completed" ? <span className="card-when">{countdown(task.due, now)}</span> : null}
      </p>
      <p className="card-tags">
        {task.priority ? <span className={`level l-${task.priority.trim().toLowerCase()}`}>{task.priority}</span> : null}
        {task.type ? <span className="tag">{task.type}</span> : null}
        {task.checklist.length ? (
          <span className="check-count">
            {doneItems}/{task.checklist.length}
          </span>
        ) : null}
      </p>
    </article>
  );
}
