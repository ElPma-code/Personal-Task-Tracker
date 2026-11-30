/* Quick add: "FP ML report fri 23:59 #machine-learning !high @Mr-Aldi"
   - dates: today, tonight, tomorrow/tmr/besok, mon..sun (or senin..minggu), next week, in 3 days,
            3 dec / dec 3 / 3 desember, 3/12 (day/month), 2026-12-03
   - times: 23:59, 9pm, 9.30am
   - !high !med !low   #course   @who   (use - for spaces: #machine-learning) */

export interface QuickAddResult {
  name: string;
  due: string | null;
  priority: string | null;
  course: string | null;
  assignee: string | null;
}

const WEEKDAYS: Record<string, number> = {
  sun: 0, sunday: 0, minggu: 0,
  mon: 1, monday: 1, senin: 1,
  tue: 2, tues: 2, tuesday: 2, selasa: 2,
  wed: 3, wednesday: 3, rabu: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, kamis: 4,
  fri: 5, friday: 5, jumat: 5, "jum'at": 5,
  sat: 6, saturday: 6, sabtu: 6,
};

const MONTHS: Record<string, number> = {
  jan: 0, january: 0, januari: 0,
  feb: 1, february: 1, februari: 1,
  mar: 2, march: 2, maret: 2,
  apr: 3, april: 3,
  may: 4, mei: 4,
  jun: 5, june: 5, juni: 5,
  jul: 6, july: 6, juli: 6,
  aug: 7, august: 7, agu: 7, agustus: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9, okt: 9, oktober: 9,
  nov: 10, november: 10, nop: 10, nopember: 10,
  dec: 11, december: 11, des: 11, desember: 11,
};

const LEVELS: Record<string, string> = { high: "High", h: "High", med: "Medium", medium: "Medium", m: "Medium", low: "Low", l: "Low" };
const FILLERS = new Set(["due", "by", "on", "at", "deadline", "dl", "jam", "tgl"]);

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function bestMatch(raw: string, known: string[]): string {
  const wanted = raw.replace(/[-_]+/g, " ").trim().toLowerCase();
  const exact = known.find((k) => k.toLowerCase() === wanted);
  if (exact) return exact;
  const starts = known.find((k) => k.toLowerCase().startsWith(wanted));
  if (starts) return starts;
  const has = known.find((k) => k.toLowerCase().includes(wanted));
  if (has) return has;
  const small = new Set(["and", "of", "the", "dan", "&"]);
  const initials = known.find(
    (k) => k.split(/\s+/).filter((w) => !small.has(w.toLowerCase())).map((w) => w[0]).join("").toLowerCase() === wanted,
  );
  return initials ?? raw.replace(/[-_]+/g, " ").trim();
}

function parseTime(tok: string): string | null {
  let m = /^(\d{1,2})[:.](\d{2})$/.exec(tok);
  if (m && +m[1] < 24 && +m[2] < 60) return `${pad(+m[1])}:${m[2]}`;
  m = /^(\d{1,2})(?:[:.](\d{2}))?(am|pm)$/.exec(tok);
  if (m && +m[1] >= 1 && +m[1] <= 12) {
    let h = +m[1] % 12;
    if (m[3] === "pm") h += 12;
    return `${pad(h)}:${m[2] ?? "00"}`;
  }
  return null;
}

export function parseQuickAdd(input: string, known: { courses: string[]; people: string[] }, now = new Date()): QuickAddResult {
  const tokens = input.trim().split(/\s+/).filter(Boolean);
  const rest: string[] = [];
  let day: Date | null = null;
  let time: string | null = null;
  let priority: string | null = null;
  let course: string | null = null;
  let assignee: string | null = null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i];
    const tok = raw.toLowerCase().replace(/[,]+$/, "");
    const next = tokens[i + 1]?.toLowerCase();

    if (tok.startsWith("!") && LEVELS[tok.slice(1)]) { priority = LEVELS[tok.slice(1)]; continue; }
    if (tok.startsWith("#") && tok.length > 1) { course = bestMatch(raw.slice(1), known.courses); continue; }
    if (tok.startsWith("@") && tok.length > 1) { assignee = bestMatch(raw.slice(1), known.people); continue; }

    if (tok === "today" || tok === "hariini") { day = today; continue; }
    if (tok === "tonight" || tok === "malam") { day = today; time ??= "23:59"; continue; }
    if (tok === "tomorrow" || tok === "tmr" || tok === "tmrw" || tok === "besok") { day = new Date(today.getTime() + 86_400_000); continue; }
    if (tok === "next" && next === "week") { day = new Date(today.getTime() + 7 * 86_400_000); i++; continue; }
    if (tok === "in" && next && /^\d+$/.test(next) && /^days?$/.test(tokens[i + 2]?.toLowerCase() ?? "")) {
      day = new Date(today.getTime() + Number(next) * 86_400_000);
      i += 2;
      continue;
    }
    if (tok in WEEKDAYS) {
      const diff = (WEEKDAYS[tok] - today.getDay() + 7) % 7;
      day = new Date(today.getTime() + diff * 86_400_000);
      continue;
    }
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tok);
    if (iso) { day = new Date(+iso[1], +iso[2] - 1, +iso[3]); continue; }
    const dm = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(tok);
    if (dm && +dm[2] >= 1 && +dm[2] <= 12) {
      const y = dm[3] ? (dm[3].length === 2 ? 2000 + +dm[3] : +dm[3]) : today.getFullYear();
      day = new Date(y, +dm[2] - 1, +dm[1]);
      if (!dm[3] && day < today) day.setFullYear(y + 1);
      continue;
    }
    // "3 dec" or "dec 3"
    if (/^\d{1,2}$/.test(tok) && next && next in MONTHS) {
      day = new Date(today.getFullYear(), MONTHS[next], +tok);
      if (day < today) day.setFullYear(day.getFullYear() + 1);
      i++;
      continue;
    }
    if (tok in MONTHS && next && /^\d{1,2}$/.test(next)) {
      day = new Date(today.getFullYear(), MONTHS[tok], +next);
      if (day < today) day.setFullYear(day.getFullYear() + 1);
      i++;
      continue;
    }
    const t = parseTime(tok);
    if (t) { time = t; continue; }
    if (FILLERS.has(tok)) continue;
    rest.push(raw);
  }

  if (time && !day) day = today;
  return {
    name: rest.join(" ").trim(),
    due: day ? (time ? `${ymd(day)}T${time}` : ymd(day)) : null,
    priority,
    course,
    assignee,
  };
}
