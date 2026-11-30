import "server-only";

function parts(d: Date, tz: string) {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => Number(p.find((x) => x.type === t)?.value);
  return { y: get("year"), mo: get("month"), d: get("day"), h: get("hour"), mi: get("minute"), s: get("second") };
}

/** The current wall-clock time in `tz`, as a Date whose local fields match it.
    Comparable with parseDue(), which builds dates the same way. */
export function wallClockNow(tz: string, now = new Date()): Date {
  const x = parts(now, tz);
  return new Date(x.y, x.mo - 1, x.d, x.h, x.mi, x.s);
}

/** Converts a wall-clock time in `tz` to the real instant. */
export function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, tz: string): Date {
  const target = Date.UTC(y, mo - 1, d, h, mi);
  let t = target;
  for (let i = 0; i < 3; i++) {
    const x = parts(new Date(t), tz);
    const seen = Date.UTC(x.y, x.mo - 1, x.d, x.h, x.mi);
    t += target - seen;
  }
  return new Date(t);
}
