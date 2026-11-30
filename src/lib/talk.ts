/* The little talk under "how's your day so far?". Returns paragraphs made of text and task references,
   so the page can turn task names into buttons. */
import type { Task } from "./domain";
import { dayDiff, dueWords, parseDue } from "./dates";
import { workload } from "./tree";

/* drawn by components/ui/MoodFace.tsx */
export const MOODS = [{ label: "Rough" }, { label: "Meh" }, { label: "Okay" }, { label: "Good" }, { label: "Lovely" }] as const;

const LINES: string[][] = [
  [
    "Oh, love. Some days are just fog and feedback. Let's make tonight small.",
    "That sounds heavy. You don't have to carry the whole semester tonight.",
    "Rough days happen to moon children too. Be soft with yourself.",
  ],
  [
    "A grey velvet kind of day. That is allowed.",
    "Meh is honest. Let's find one small win and call it enough.",
    "Not every day sparkles. Some just hum quietly in the background.",
  ],
  [
    "Steady as a candle. Okay is a perfectly good place to be.",
    "An in-between day. Those count too.",
    "Neither storm nor stars, just a calm little drift.",
  ],
  [
    "Look at you, glowing a little. I love that for you.",
    "A good day. Noted, with stars around it.",
    "Good days deserve to be noticed. The bats are pleased.",
  ],
  [
    "The moon is a bit jealous of your mood right now.",
    "Lovely! Bottle this feeling and keep it on a shelf for later.",
    "Ooh, a dreamy day. Ride the reverb.",
  ],
];

export type Segment = string | { task: Task };
export type Paragraph = { lead?: boolean; parts: Segment[] };

export function talk(tasks: Task[], mood: number | undefined, extras: { focusMinutesToday?: number } = {}, now = new Date()): Paragraph[] {
  const { overdue, upcoming } = workload(tasks, now);
  const soon = upcoming.filter((t) => dayDiff(parseDue(t.due)!, now) <= 3);
  const doy = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86_400_000);
  const lead = mood == null ? "Tap a face and tell me. Meanwhile, here's what's waiting for you." : LINES[mood][doy % 3];
  const out: Paragraph[] = [{ lead: true, parts: [lead] }];

  const parts: Segment[] = [];
  if (upcoming.length) {
    const t = upcoming[0];
    parts.push("Next up is ", { task: t }, `${t.course ? ` for ${t.course}` : ""}, due ${dueWords(t.due!, now)}. `);
    if (soon.length > 1) {
      parts.push(
        `That's ${soon.length} things in the next three days${mood != null && mood <= 1 ? ", so start with the smallest one and let that be enough" : ""}. `,
      );
    }
  } else {
    parts.push("Nothing has a deadline coming up. The calendar is a quiet field. ");
  }
  if (overdue.length === 1) {
    parts.push({ task: overdue[0] }, " is still open past its date. If it's finished, mark it done so it stops haunting the list.");
  } else if (overdue.length > 1) {
    parts.push(`${overdue.length} tasks are open past their dates; the oldest is `, { task: overdue[0] }, ". Close or reschedule them when you have a minute.");
  }
  out.push({ parts });

  const focus = extras.focusMinutesToday ?? 0;
  if (focus >= 25) out.push({ parts: [`You've already focused for ${focus} minutes today. That counts for a lot.`] });

  const h = now.getHours();
  if (h >= 23 || h < 4) out.push({ parts: ["It's late, by the way. Everything here will still be waiting after you sleep."] });
  else if (h < 9) out.push({ parts: ["Early start. Water first, deadlines second."] });
  return out;
}
