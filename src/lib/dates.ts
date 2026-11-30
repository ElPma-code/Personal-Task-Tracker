/* Due dates are stored as wall-clock strings in your own timezone:
   "2026-12-02" (no time: due at the end of that day) or "2026-12-02T23:59". */
import type { Task } from "./domain";
import { isDone } from "./domain";

const DUE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;

export function parseDue(v: string | null | undefined): Date | null {
  const m = DUE_RE.exec(v ?? "");
  if (!m) return null;
  const [, y, mo, d, hh, mm] = m;
  return hh != null
    ? new Date(+y, +mo - 1, +d, +hh, +mm)
    : new Date(+y, +mo - 1, +d, 23, 59, 59);
}

export const hasTime = (v: string | null | undefined) => /T\d{2}:\d{2}$/.test(v ?? "");

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export const dayDiff = (d: Date, now = new Date()) =>
  Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / 86_400_000);

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const fromDayKey = (k: string) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

const fmtDate = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const fmtShort = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
export const fmtMonth = new Intl.DateTimeFormat("en-GB", { month: "short" });
export const fmtMonthYear = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
export const fmtWeekday = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
export const fmtTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function formatDue(v: string | null | undefined, opts: { short?: boolean; now?: Date } = {}): string {
  const d = parseDue(v);
  if (!d) return "";
  const sameYear = d.getFullYear() === (opts.now ?? new Date()).getFullYear();
  const base = (opts.short || sameYear ? fmtShort : fmtDate).format(d);
  return hasTime(v) ? `${base}, ${fmtTime.format(d)}` : base;
}

export const formatShortDate = (d: Date) => fmtShort.format(d);

export function relDay(v: string | null | undefined, now = new Date()): string {
  const d = parseDue(v);
  return d ? rtf.format(dayDiff(d, now), "day") : "";
}

export function formatStamp(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${fmtShort.format(d)}, ${fmtTime.format(d)}`;
}

/** "3 days late", "in 4 hours", "tomorrow" */
export function countdown(due: string, now = new Date()): string {
  const d = parseDue(due);
  if (!d) return "";
  const n = dayDiff(d, now);
  if (d < now) {
    if (n === 0) return "late today";
    return `${-n} day${n === -1 ? "" : "s"} late`;
  }
  if (n === 0) {
    if (!hasTime(due)) return "today";
    const h = Math.max(1, Math.round((d.getTime() - now.getTime()) / 3_600_000));
    return `in ${h} hour${h === 1 ? "" : "s"}`;
  }
  if (n === 1) return "tomorrow";
  return `in ${n} days`;
}

/** "Wednesday at 23:59, in 2 days" style phrasing for the greeting. */
export function dueWords(due: string, now = new Date()): string {
  const d = parseDue(due);
  if (!d) return "";
  const n = dayDiff(d, now);
  const time = hasTime(due) ? ` at ${fmtTime.format(d)}` : "";
  if (n === 0) return `today${time}`;
  if (n === 1) return `tomorrow${time}`;
  if (n > 1 && n < 7) return `${fmtWeekday.format(d)}${time}, in ${n} days`;
  return `${fmtShort.format(d)}${time}`;
}

export const PAST_DUE = {
  done: "✅ Completed",
  late: "⏰ Past Due",
  today: "⚠️ Due Today",
  time: "📅 Still Time",
} as const;
export type PastDue = (typeof PAST_DUE)[keyof typeof PAST_DUE] | "";

/** Same rule as the sheet's ARRAYFORMULA, except a date without a time counts as due at the end of that day. */
export function pastDueOf(t: Pick<Task, "due" | "status">, now = new Date()): PastDue {
  const d = parseDue(t.due);
  if (!d) return "";
  if (isDone(t)) return PAST_DUE.done;
  if (d < now) return PAST_DUE.late;
  if (dayDiff(d, now) === 0) return PAST_DUE.today;
  return PAST_DUE.time;
}

/** On screen the chips carry words only; their colour comes from the palette. CSV exports keep the sheet's text. */
export function pastDueLabel(pd: PastDue): string {
  switch (pd) {
    case PAST_DUE.done:
      return "Completed";
    case PAST_DUE.late:
      return "Past due";
    case PAST_DUE.today:
      return "Due today";
    case PAST_DUE.time:
      return "Still time";
    default:
      return "";
  }
}

export function pastDueClass(pd: PastDue): string {
  switch (pd) {
    case PAST_DUE.done:
      return "pd-done";
    case PAST_DUE.late:
      return "pd-late";
    case PAST_DUE.today:
      return "pd-today";
    case PAST_DUE.time:
      return "pd-time";
    default:
      return "";
  }
}

export const byDue = (a: Pick<Task, "due">, b: Pick<Task, "due">) =>
  (parseDue(a.due)?.getTime() ?? Infinity) - (parseDue(b.due)?.getTime() ?? Infinity);

/** Splits "2026-12-02T23:59" into the values for <input type=date> and <input type=time>. */
export function splitDue(v: string | null | undefined): { date: string; time: string } {
  const [date = "", time = ""] = (v ?? "").split("T");
  return { date, time };
}

export const joinDue = (date: string, time: string) => (date ? (time ? `${date}T${time.slice(0, 5)}` : date) : null);
