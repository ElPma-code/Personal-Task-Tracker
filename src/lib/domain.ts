/* Types and constants shared by the API and the browser. */

export type ColumnKind =
  | "number"
  | "text"
  | "select"
  | "datetime"
  | "auto"
  | "longtext"
  | "link"
  | "stamp";

export const TASK_FIELDS = [
  "number",
  "name",
  "course",
  "assignee",
  "type",
  "priority",
  "effort",
  "due",
  "status",
  "description",
  "attachment",
] as const;
export type TaskField = (typeof TASK_FIELDS)[number];
export type ColumnKey = TaskField | "pastDue" | "updatedAt";

export interface Column {
  key: ColumnKey;
  label: string;
  kind: ColumnKind;
  options: string[];
}

export interface FolderLink {
  label: string;
  url: string;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  position: number;
  hue: number;
  links: FolderLink[];
  columns: Column[];
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Task {
  id: string;
  folderId: string;
  number: number | null;
  name: string;
  course: string | null;
  assignee: string | null;
  type: string | null;
  priority: string | null;
  effort: string | null;
  due: string | null;
  status: string | null;
  description: string | null;
  attachment: string | null;
  position: number;
  completedAt: string | null;
  editedAt: string | null;
  createdAt: string;
  checklist: ChecklistItem[];
}

export interface Workspace {
  folders: Folder[];
  tasks: Task[];
}

export interface MoodEntry {
  day: string;
  mood: number;
}

export interface FocusSession {
  id: string;
  mode: "focus" | "rest";
  minutes: number;
  taskId: string | null;
  startedAt: string;
  endsAt: string;
  endedAt: string | null;
  status: "running" | "completed" | "cancelled";
}

export interface TrashItem {
  kind: "folder" | "task";
  id: string;
  name: string;
  where: string;
  deletedAt: string;
  taskCount?: number;
}

export const STATUS_OPTIONS = ["Done", "In Progress", "In Review"];
export const LEVEL_OPTIONS = ["High", "Medium", "Low"];

/** Columns for a brand-new folder, matching the Semester 4 sheet. */
export const DEFAULT_COLUMNS: Column[] = [
  { key: "number", label: "No.", kind: "number", options: [] },
  { key: "name", label: "Task Name", kind: "text", options: [] },
  { key: "course", label: "Mata Kuliah", kind: "select", options: [] },
  { key: "assignee", label: "Assignee", kind: "select", options: [] },
  {
    key: "type",
    label: "Task Type",
    kind: "select",
    options: ["Coding", "Journal Review", "Project", "Exercise", "Essay", "Submission", "QUIZ", "MIDTERM", "FINAL TERM", "EXAM"],
  },
  { key: "priority", label: "Priority", kind: "select", options: LEVEL_OPTIONS },
  { key: "effort", label: "Effort Level", kind: "select", options: LEVEL_OPTIONS },
  { key: "due", label: "Due Date", kind: "datetime", options: [] },
  { key: "status", label: "Status", kind: "select", options: STATUS_OPTIONS },
  { key: "pastDue", label: "Past Due", kind: "auto", options: [] },
  { key: "description", label: "Description", kind: "longtext", options: [] },
  { key: "attachment", label: "Attach File", kind: "link", options: [] },
  { key: "updatedAt", label: "Updated at", kind: "stamp", options: [] },
];

/** Columns whose dropdown lists are built from what you've typed rather than a fixed list. */
export const FREEFORM_SELECTS: ColumnKey[] = ["course", "assignee"];

export const FOLDER_HUES = [278, 300, 322, 258, 240, 336, 290];

/** Each folder wears one of the palette colours (the stored hue just picks which). */
const FOLDER_ACCENTS = ["var(--lilac)", "var(--iris)", "var(--plum)", "var(--lavender)"];
export function folderAccent(hue: number): string {
  const i = FOLDER_HUES.indexOf(hue);
  return FOLDER_ACCENTS[(i >= 0 ? i : Math.abs(Math.round(hue))) % FOLDER_ACCENTS.length];
}

export const isDone = (t: Pick<Task, "status">) => (t.status ?? "").trim() === "Done";
