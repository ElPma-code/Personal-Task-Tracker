"use client";

import { useMemo, useState } from "react";
import { useMoods, useWorkspace } from "@/client/queries";
import { useTaskDialog } from "@/components/task/TaskDialog";
import { LoadError, Loading } from "@/components/ui/States";
import { MoodFace } from "@/components/ui/MoodFace";
import { addDays, dayKey, fmtMonthYear, fmtTime, fromDayKey, hasTime, pastDueClass, pastDueOf, parseDue } from "@/lib/dates";
import { isDone, type Task } from "@/lib/domain";
import { MOODS } from "@/lib/talk";
import { defaultFolderId, folderById } from "@/lib/tree";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const fmtLongDay = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
const fmtCellLabel = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });

export function CalendarView() {
  const { data: ws, error, refetch } = useWorkspace();
  const { data: moods } = useMoods();
  const { openTask, newTask } = useTaskDialog();
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState(() => dayKey());
  const today = dayKey();

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of ws?.tasks ?? []) {
      const d = parseDue(t.due);
      if (!d) continue;
      const k = dayKey(d);
      map.set(k, [...(map.get(k) ?? []), t]);
    }
    for (const list of map.values()) list.sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || (a.due ?? "").localeCompare(b.due ?? ""));
    return map;
  }, [ws]);

  if (error) return <LoadError error={error} retry={refetch} />;
  if (!ws) return <Loading label="Turning the pages" />;

  const offset = (month.getDay() + 6) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const weeks = Math.ceil((offset + daysInMonth) / 7);
  const cells = Array.from({ length: weeks * 7 }, (_, i) => addDays(month, i - offset));
  const moodOf = (k: string) => moods?.find((m) => m.day === k)?.mood;
  const inMonth = ws.tasks.filter((t) => {
    const d = parseDue(t.due);
    return d && d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear();
  });
  const openInMonth = inMonth.filter((t) => !isDone(t)).length;
  const dayTasks = byDay.get(selected) ?? [];
  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));

  return (
    <div className="calendar-view">
      <header className="page-head">
        <h1 className="page-title" data-text={fmtMonthYear.format(month)}>
          {fmtMonthYear.format(month)}
        </h1>
        <p className="page-note">
          {inMonth.length
            ? `${inMonth.length} deadline${inMonth.length === 1 ? "" : "s"} this month, ${openInMonth ? `${openInMonth} still open` : "all of them done"}.`
            : "No deadlines this month."}
        </p>
        <div className="cal-nav">
          <button type="button" className="ghost-btn" onClick={() => shift(-1)} aria-label="Previous month">
            ‹ Previous
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              const d = new Date();
              setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
              setSelected(dayKey());
            }}
          >
            Today
          </button>
          <button type="button" className="ghost-btn" onClick={() => shift(1)} aria-label="Next month">
            Next ›
          </button>
        </div>
      </header>

      <div className="cal-layout">
        <div className="cal-main">
          <div className="cal-grid" role="grid" aria-label={fmtMonthYear.format(month)}>
          <div className="cal-row cal-weekdays" role="row">
            {WEEKDAYS.map((w) => (
              <span key={w} role="columnheader">
                {w}
              </span>
            ))}
          </div>
          {Array.from({ length: weeks }, (_, w) => (
            <div className="cal-row" role="row" key={w}>
              {cells.slice(w * 7, w * 7 + 7).map((d) => {
                const k = dayKey(d);
                const list = byDay.get(k) ?? [];
                const mood = moodOf(k);
                const other = d.getMonth() !== month.getMonth();
                return (
                  <div role="gridcell" key={k} className="cal-cell-wrap">
                    <button
                      type="button"
                      className={["cal-cell", other ? "other" : "", k === today ? "today" : "", k === selected ? "selected" : ""].join(" ")}
                      aria-pressed={k === selected}
                      aria-label={`${fmtCellLabel.format(d)}, ${list.length ? `${list.length} task${list.length === 1 ? "" : "s"}` : "nothing due"}${mood != null ? `, mood ${MOODS[mood].label}` : ""}`}
                      onClick={() => setSelected(k)}
                    >
                      <span className="cal-day">{d.getDate()}</span>
                      {mood != null ? (
                        <span className="cal-mood" aria-hidden="true">
                          <MoodFace mood={mood} size={16} />
                        </span>
                      ) : null}
                      <span className="cal-chips" aria-hidden="true">
                        {list.slice(0, 3).map((t) => (
                          <span key={t.id} className={`cal-chip ${pastDueClass(pastDueOf(t))}`}>
                            {t.name}
                          </span>
                        ))}
                        {list.length > 3 ? <span className="cal-more">+{list.length - 3} more</span> : null}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
          </div>
          <ul className="cal-legend" aria-label="What the colours mean">
            <li>
              <span className="key" aria-hidden="true" /> Upcoming
            </li>
            <li>
              <span className="key pd-today" aria-hidden="true" /> Due today
            </li>
            <li>
              <span className="key pd-late" aria-hidden="true" /> Past due
            </li>
            <li>
              <span className="key pd-done" aria-hidden="true" /> Done
            </li>
          </ul>
        </div>

        <aside className="panel cal-side" aria-live="polite">
          <h2>{fmtLongDay.format(fromDayKey(selected))}</h2>
          {moodOf(selected) != null ? (
            <p className="section-note">
              <MoodFace mood={moodOf(selected)!} size={16} className="inline-face" /> You felt {MOODS[moodOf(selected)!].label.toLowerCase()}.
            </p>
          ) : null}
          {dayTasks.length ? (
            <ul className="day-list">
              {dayTasks.map((t) => (
                <li key={t.id}>
                  <button type="button" className={`day-item ${pastDueClass(pastDueOf(t))}`} onClick={() => openTask(t.id)}>
                    <span className="day-time">{hasTime(t.due) ? fmtTime.format(parseDue(t.due)!) : "All day"}</span>
                    <span className="h-main">
                      <span className="h-name">{t.name}</span>
                      <span className="h-sub">{[t.course, folderById(ws, t.folderId)?.name, isDone(t) ? "done" : t.status].filter(Boolean).join(", ")}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">Nothing due this day.</p>
          )}
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              const folderId = defaultFolderId(ws);
              if (folderId) newTask(folderId, { due: selected });
            }}
          >
            Add a task on this day
          </button>
        </aside>
      </div>
    </div>
  );
}
