"use client";

import { useMemo, useState } from "react";
import { useFocus, useMoods, useWorkspace } from "@/client/queries";
import { LoadError, Loading } from "@/components/ui/States";
import { addDays, dayKey, formatShortDate, parseDue, startOfDay } from "@/lib/dates";
import { isDone, type Task } from "@/lib/domain";
import { MOODS } from "@/lib/talk";
import { childrenOf, descendantIds, foldersByPath } from "@/lib/tree";
import { BarList, ColumnChart, MoodLine, TableView } from "./charts";

const fmtWeek = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

/** When a task was finished: the moment it was marked done here, or (for imported tasks) its due date. */
const finishedAt = (t: Task) => (t.completedAt ? new Date(t.completedAt) : parseDue(t.due));

function mondayOf(d: Date) {
  const x = startOfDay(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

export function InsightsView() {
  const { data: ws, error, refetch } = useWorkspace();
  const { data: moods } = useMoods();
  const { data: focus } = useFocus();
  const [scope, setScope] = useState("all");

  const scoped = useMemo(() => {
    if (!ws) return [];
    if (scope === "all") return ws.tasks;
    const ids = new Set(descendantIds(ws, scope));
    return ws.tasks.filter((t) => ids.has(t.folderId));
  }, [ws, scope]);

  if (error) return <LoadError error={error} retry={refetch} />;
  if (!ws) return <Loading label="Reading the tea leaves" />;

  const today = startOfDay(new Date());

  /* mood, last 30 days */
  const moodDays = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const moodPoints = moodDays.map((d) => ({
    label: formatShortDate(d),
    short: fmtWeek.format(d),
    value: moods?.find((m) => m.day === dayKey(d))?.mood ?? null,
  }));
  const logged = moodPoints.filter((p) => p.value != null);
  const avg = logged.length ? logged.reduce((s, p) => s + p.value!, 0) / logged.length : null;

  /* focus, last 14 days */
  const focusDays = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const focusData = focusDays.map((d) => {
    const k = dayKey(d);
    const minutes = (focus?.sessions ?? [])
      .filter((s) => s.mode === "focus" && s.status === "completed" && dayKey(new Date(s.startedAt)) === k)
      .reduce((sum, s) => sum + s.minutes, 0);
    return { label: formatShortDate(d), short: fmtWeek.format(d), value: minutes };
  });
  const focusTotal = focusData.reduce((s, d) => s + d.value, 0);

  /* finished per week, last 16 weeks */
  const thisMonday = mondayOf(today);
  const weeks = Array.from({ length: 16 }, (_, i) => addDays(thisMonday, (i - 15) * 7));
  const weekData = weeks.map((start) => {
    const end = addDays(start, 7);
    const n = scoped.filter((t) => {
      if (!isDone(t)) return false;
      const f = finishedAt(t);
      return !!f && f >= start && f < end;
    }).length;
    return { label: `Week of ${fmtWeek.format(start)}`, short: fmtWeek.format(start), value: n };
  });

  /* by course: done and open */
  const byCourse = new Map<string, [number, number]>();
  for (const t of scoped) {
    const k = t.course?.trim() || "No course";
    const cur = byCourse.get(k) ?? [0, 0];
    cur[isDone(t) ? 0 : 1]++;
    byCourse.set(k, cur);
  }
  const courseRows = [...byCourse.entries()]
    .map(([label, values]) => ({ label, values }))
    .sort((a, b) => b.values[0] + b.values[1] - (a.values[0] + a.values[1]))
    .slice(0, 12);

  /* by type */
  const byType = new Map<string, number>();
  for (const t of scoped) byType.set(t.type?.trim() || "No type", (byType.get(t.type?.trim() || "No type") ?? 0) + 1);
  const typeRows = [...byType.entries()].map(([label, n]) => ({ label, values: [n] })).sort((a, b) => b.values[0] - a.values[0]);

  const open = scoped.filter((t) => !isDone(t)).length;
  const scopeName = scope === "all" ? "all folders" : foldersByPath(ws).find((x) => x.folder.id === scope)?.path;

  return (
    <div className="insights-view">
      <header className="page-head">
        <h1 className="page-title" data-text="Insights">
          Insights
        </h1>
        <p className="page-note">How your weeks have been going, in mood, focus and finished work.</p>
      </header>

      <h2 className="group-title">Your rhythm</h2>
      <div className="insights-grid">
        <section className="panel chart-panel" aria-labelledby="moodChart">
          <h3 id="moodChart">Mood, last 30 days</h3>
          <p className="section-note">
            {logged.length
              ? `${logged.length} day${logged.length === 1 ? "" : "s"} logged; on average ${MOODS[Math.round(avg!)].label.toLowerCase()}.`
              : "Tap a face on the home page each day and your mood line grows here."}
          </p>
          <MoodLine points={moodPoints} labels={MOODS.map((m) => m.label)} />
          <TableView
            caption="Mood by day"
            head={["Day", "Mood"]}
            rows={moodPoints.filter((p) => p.value != null).map((p) => [p.label, MOODS[p.value!].label])}
          />
        </section>
        <section className="panel chart-panel" aria-labelledby="focusChart">
          <h3 id="focusChart">Focused minutes, last 14 days</h3>
          <p className="section-note">
            {focusTotal ? `${focusTotal} minutes with the candle lit.` : "Light the candle (bottom right) and your focus time shows up here."}
          </p>
          <ColumnChart data={focusData} unit={(v) => `${v} min`} />
          <TableView caption="Focused minutes by day" head={["Day", "Minutes"]} rows={focusData.map((d) => [d.label, d.value])} />
        </section>
      </div>

      <div className="group-head">
        <h2 className="group-title">Your work</h2>
        <label className="scope">
          <span>Show</span>
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="all">All folders</option>
            {childrenOf(ws, null).length
              ? foldersByPath(ws).map(({ folder, path }) => (
                  <option key={folder.id} value={folder.id}>
                    {path}
                  </option>
                ))
              : null}
          </select>
        </label>
      </div>
      <p className="section-note scope-note">
        {scoped.length} tasks in {scopeName}, {open} still open.
      </p>
      <div className="insights-grid">
        <section className="panel chart-panel wide" aria-labelledby="weeksChart">
          <h3 id="weeksChart">Tasks finished each week</h3>
          <p className="section-note">Imported tasks count in the week they were due; tasks you finish here count the day you mark them done.</p>
          <ColumnChart data={weekData} unit={(v) => `${v} task${v === 1 ? "" : "s"}`} />
          <TableView caption="Tasks finished per week" head={["Week", "Finished"]} rows={weekData.map((d) => [d.label, d.value])} />
        </section>
        <section className="panel chart-panel" aria-labelledby="courseChart">
          <h3 id="courseChart">Tasks by course</h3>
          {courseRows.length ? <BarList rows={courseRows} series={["Done", "Open"]} /> : <p className="empty">No tasks here yet.</p>}
          <TableView caption="Tasks by course" head={["Course", "Done", "Open"]} rows={courseRows.map((r) => [r.label, r.values[0], r.values[1]])} />
        </section>
        <section className="panel chart-panel" aria-labelledby="typeChart">
          <h3 id="typeChart">Tasks by type</h3>
          {typeRows.length ? <BarList rows={typeRows} series={["Tasks"]} /> : <p className="empty">No tasks here yet.</p>}
          <TableView caption="Tasks by type" head={["Type", "Tasks"]} rows={typeRows.map((r) => [r.label, r.values[0]])} />
        </section>
      </div>
    </div>
  );
}
