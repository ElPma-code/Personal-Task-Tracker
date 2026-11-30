import "server-only";
import { formatStamp, hasTime, parseDue, pastDueOf } from "@/lib/dates";
import type { Folder, Task } from "@/lib/domain";
import { isDone } from "@/lib/domain";
import { wallClockNow, zonedToUtc } from "./timezone";

/* ---------- CSV, same column order as the sheet ---------- */

const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function sheetDate(v: string | null) {
  const d = parseDue(v);
  if (!d) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}${hasTime(v) ? ` ${p(d.getHours())}:${p(d.getMinutes())}` : ""}`;
}

export function folderCsv(folder: Folder, tasks: Task[], tz: string): string {
  const now = wallClockNow(tz);
  const rows: unknown[][] = [folder.columns.map((c) => c.label)];
  for (const t of tasks) {
    rows.push(
      folder.columns.map((c) => {
        if (c.kind === "auto") return pastDueOf(t, now);
        if (c.kind === "stamp") return formatStamp(t.editedAt);
        if (c.kind === "datetime") return sheetDate(t.due);
        return t[c.key as keyof Task] ?? "";
      }),
    );
  }
  return "\ufeff" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

/* ---------- iCalendar feed ---------- */

const icsEscape = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const utcStamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Folds lines longer than 75 octets, as RFC 5545 asks. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 74) {
    let cut = 74;
    while (Buffer.byteLength(rest.slice(0, cut)) > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = ` ${rest.slice(cut)}`;
  }
  out.push(rest);
  return out.join("\r\n");
}

export function calendarFeed(items: (Task & { folderName: string })[], tz: string, origin: string): string {
  const now = new Date();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Elyne//Personal Task Tracker//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Elyne's deadlines",
    `X-WR-TIMEZONE:${tz}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
  ];
  const windowStart = Date.now() - 60 * 86_400_000;
  for (const t of items) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(t.due ?? "");
    if (!m) continue;
    const [, y, mo, d, hh, mm] = m;
    const done = isDone(t);
    const summary = `${done ? "✓ " : ""}${t.name}${t.course ? ` · ${t.course}` : ""}`;
    const desc = [t.folderName, t.status ? `Status: ${t.status}` : "", t.description ?? ""].filter(Boolean).join("\n");
    const event = ["BEGIN:VEVENT", `UID:${t.id}@personal-task-tracker`, `DTSTAMP:${utcStamp(now)}`];
    let start: Date;
    if (hh != null) {
      start = zonedToUtc(+y, +mo, +d, +hh, +mm, tz);
      event.push(`DTSTART:${utcStamp(new Date(start.getTime() - 30 * 60_000))}`, `DTEND:${utcStamp(start)}`);
    } else {
      start = zonedToUtc(+y, +mo, +d, 23, 59, tz);
      const next = new Date(Date.UTC(+y, +mo - 1, +d + 1));
      event.push(`DTSTART;VALUE=DATE:${y}${mo}${d}`, `DTEND;VALUE=DATE:${utcStamp(next).slice(0, 8)}`);
    }
    if (start.getTime() < windowStart) continue;
    event.push(`SUMMARY:${icsEscape(summary)}`, `DESCRIPTION:${icsEscape(desc)}`, `URL:${origin}/?task=${encodeURIComponent(t.id)}`);
    if (!done) {
      event.push(
        "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEscape(`Due tomorrow: ${t.name}`)}`, "TRIGGER:-P1D", "END:VALARM",
        "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEscape(`Due soon: ${t.name}`)}`, hh != null ? "TRIGGER:-PT2H" : "TRIGGER:-PT12H", "END:VALARM",
      );
    }
    event.push("END:VEVENT");
    lines.push(...event);
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
