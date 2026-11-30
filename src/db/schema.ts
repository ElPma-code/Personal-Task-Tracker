import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());

const updatedAt = () =>
  integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date());

export type FolderLink = { label: string; url: string };

/** A folder is a semester (or anything you tuck inside one). Folders nest through parentId. */
export const folders = sqliteTable(
  "folders",
  {
    id: id(),
    name: text("name").notNull(),
    parentId: text("parent_id").references((): AnySQLiteColumn => folders.id, {
      onDelete: "cascade",
    }),
    position: integer("position").notNull().default(0),
    hue: integer("hue").notNull().default(280),
    links: text("links", { mode: "json" })
      .$type<FolderLink[]>()
      .notNull()
      .default(sql`'[]'`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    /** Soft delete: set on the folder and everything inside it with the same timestamp. */
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("folders_parent_idx").on(t.parentId)],
);

/** The columns a folder shows, in sheet order. `key` names a field on tasks. */
export const columns = sqliteTable(
  "columns",
  {
    id: id(),
    folderId: text("folder_id")
      .notNull()
      .references(() => folders.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    label: text("label").notNull(),
    kind: text("kind").notNull(),
    position: integer("position").notNull(),
    options: text("options", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
  },
  (t) => [uniqueIndex("columns_folder_key_idx").on(t.folderId, t.key)],
);

export const tasks = sqliteTable(
  "tasks",
  {
    id: id(),
    folderId: text("folder_id")
      .notNull()
      .references(() => folders.id, { onDelete: "cascade" }),
    number: integer("number"),
    name: text("name").notNull(),
    course: text("course"),
    assignee: text("assignee"),
    type: text("type"),
    priority: text("priority"),
    effort: text("effort"),
    /** Wall-clock due time in your own timezone: "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm". */
    due: text("due"),
    status: text("status"),
    description: text("description"),
    attachment: text("attachment"),
    position: integer("position").notNull().default(0),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
    /** Set when you edit a task in the app; shown in the "Updated at" column. */
    editedAt: integer("edited_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    index("tasks_folder_idx").on(t.folderId),
    index("tasks_due_idx").on(t.due),
  ],
);

export const checklistItems = sqliteTable(
  "checklist_items",
  {
    id: id(),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("checklist_task_idx").on(t.taskId)],
);

/** One mood per day, 0 (rough) to 4 (lovely). */
export const moods = sqliteTable("moods", {
  day: text("day").primaryKey(),
  mood: integer("mood").notNull(),
  updatedAt: updatedAt(),
});

export const focusSessions = sqliteTable(
  "focus_sessions",
  {
    id: id(),
    mode: text("mode", { enum: ["focus", "rest"] }).notNull(),
    minutes: integer("minutes").notNull(),
    taskId: text("task_id").references(() => tasks.id, { onDelete: "set null" }),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    endsAt: integer("ends_at", { mode: "timestamp_ms" }).notNull(),
    endedAt: integer("ended_at", { mode: "timestamp_ms" }),
    status: text("status", { enum: ["running", "completed", "cancelled"] })
      .notNull()
      .default("running"),
  },
  (t) => [index("focus_started_idx").on(t.startedAt)],
);

export type FolderRow = typeof folders.$inferSelect;
export type ColumnRow = typeof columns.$inferSelect;
export type TaskRow = typeof tasks.$inferSelect;
export type ChecklistRow = typeof checklistItems.$inferSelect;
export type MoodRow = typeof moods.$inferSelect;
export type FocusRow = typeof focusSessions.$inferSelect;
