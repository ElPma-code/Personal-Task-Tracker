"use client";

import { useEffect, useMemo, useState } from "react";
import { useFocus, useMoods, useSetMood, useWorkspace } from "@/client/queries";
import { useNow } from "@/client/useNow";
import { useTaskDialog } from "@/components/task/TaskDialog";
import { AddFolderCard, FolderCard, FolderDnd } from "@/components/folders/FolderDnd";
import { LoadError, Loading } from "@/components/ui/States";
import { MoodFace } from "@/components/ui/MoodFace";
import { addDays, byDue, countdown, dayDiff, dayKey, fmtMonth, formatShortDate, pastDueClass, pastDueOf, parseDue } from "@/lib/dates";
import { isDone, type Task, type Workspace } from "@/lib/domain";
import { moonPath, moonPhase } from "@/lib/moon";
import { MOODS, talk } from "@/lib/talk";
import { childrenOf, folderById } from "@/lib/tree";

let introPlayed = false;
const fmtHeroDate = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });

export function HomeView() {
  const { data: ws, error, refetch } = useWorkspace();
  const [intro] = useState(() => !introPlayed);
  useEffect(() => {
    introPlayed = true;
  }, []);

  return (
    <div className={intro ? "home intro" : "home"}>
      <Greeting ws={ws} />
      {error ? (
        <LoadError error={error} retry={refetch} />
      ) : !ws ? (
        <Loading label="Gathering your folders" />
      ) : (
        <>
          <section className="folders-section" aria-labelledby="foldersTitle">
            <div className="section-head">
              <h2 id="foldersTitle">Folders</h2>
              <p className="section-note">
                Drag a folder onto another to tuck it inside. To pull one back out, open it and drop it on Home in the path above its title.
              </p>
            </div>
            <FolderDnd>
              <div className="folder-grid">
                {childrenOf(ws, null).map((f) => (
                  <FolderCard key={f.id} folder={f} />
                ))}
                <AddFolderCard parentId={null} />
              </div>
            </FolderDnd>
          </section>
          <div className="home-grid">
            <Horizon ws={ws} />
            <Victories ws={ws} />
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- greeting, mood and the little talk ---------- */

function TaskLink({ task }: { task: Task }) {
  const { openTask } = useTaskDialog();
  return (
    <button type="button" className="inline-task" onClick={() => openTask(task.id)}>
      {task.name}
    </button>
  );
}

function Greeting({ ws }: { ws: Workspace | undefined }) {
  const { data: moods } = useMoods();
  const { data: focus } = useFocus();
  const setMood = useSetMood();
  const now = useNow();
  const today = dayKey(now);
  const mood = moods?.find((m) => m.day === today)?.mood;
  const [talkKey, setTalkKey] = useState(0);

  const focusToday = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return (focus?.sessions ?? [])
      .filter((s) => s.mode === "focus" && s.status === "completed" && new Date(s.startedAt) >= start)
      .reduce((sum, s) => sum + s.minutes, 0);
  }, [focus]);

  const paragraphs = ws ? talk(ws.tasks, mood, { focusMinutesToday: focusToday }, now) : [];
  const trail = Array.from({ length: 14 }, (_, i) => addDays(now, i - 13));

  return (
    <section className="hero" aria-labelledby="hello">
      <div>
        <p className="hero-date">{fmtHeroDate.format(now)}</p>
        <h1 id="hello" className="hello" data-text="Hello Elyne,">
          Hello Elyne,
        </h1>
        <p className="ask">how&apos;s your day so far?</p>
        <div className="moods" role="radiogroup" aria-label="How's your day so far?">
          {MOODS.map((m, i) => (
            <button
              key={m.label}
              type="button"
              role="radio"
              className="mood"
              aria-checked={mood === i}
              aria-label={m.label}
              title={m.label}
              onClick={() => {
                setMood.mutate({ day: today, mood: i });
                setTalkKey((k) => k + 1);
              }}
            >
              <MoodFace mood={i} size={28} />
            </button>
          ))}
        </div>
        <div className={talkKey ? "talk refresh" : "talk"} key={talkKey} aria-live="polite">
          {paragraphs.map((p, i) => (
            <p key={i} className={p.lead ? "lead" : undefined}>
              {p.parts.map((s, j) => (typeof s === "string" ? <span key={j}>{s}</span> : <TaskLink key={j} task={s.task} />))}
            </p>
          ))}
        </div>
        <div className="mood-trail">
          <span>Your last two weeks</span>
          <ol className="trail">
            {trail.map((d, i) => {
              const v = moods?.find((m) => m.day === dayKey(d))?.mood;
              const label = `${formatShortDate(d)}${v != null ? `: ${MOODS[v].label}` : ""}`;
              return (
                <li key={i} className={`${v != null ? "has" : ""}${i === 13 ? " today" : ""}`} title={label} aria-label={label}>
                  {v != null ? <MoodFace mood={v} size={14} /> : null}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      <Moon />
    </section>
  );
}

function Moon() {
  const [phase] = useState(() => moonPhase());
  const pct = Math.round(phase.illum * 100);
  const phrase = phase.name === "full" ? "Tonight the moon is full" : `Tonight's moon is ${phase.name}`;
  return (
    <figure className="moon">
      <svg className="moon-svg" viewBox="-90 -90 180 180" role="img" aria-label={`${phrase}, ${pct}% lit`}>
        <defs>
          <radialGradient id="moonHalo">
            <stop offset="55%" stopColor="rgba(200,187,233,.38)" />
            <stop offset="100%" stopColor="rgba(200,187,233,0)" />
          </radialGradient>
          <filter id="moonSoft" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="1.6" />
          </filter>
        </defs>
        <circle className="moon-halo" r="88" />
        <circle className="moon-dark" r="60" />
        <path className="moon-lit" d={moonPath(phase.p, 60)} />
      </svg>
      <figcaption>
        {phrase}, {pct}% lit.
      </figcaption>
    </figure>
  );
}

/* ---------- on the horizon ---------- */

function Horizon({ ws }: { ws: Workspace }) {
  const { openTask } = useTaskDialog();
  const now = useNow();
  const list = ws.tasks.filter((t) => !isDone(t) && parseDue(t.due) && dayDiff(parseDue(t.due)!, now) <= 7).sort(byDue);
  return (
    <section className="panel" aria-labelledby="horizonTitle">
      <h2 id="horizonTitle">On the horizon</h2>
      <p className="section-note">Anything past due, plus the next seven days, from every folder.</p>
      {list.length ? (
        <ul className="horizon-list">
          {list.slice(0, 8).map((t) => {
            const d = parseDue(t.due)!;
            const sub = [t.course, folderById(ws, t.folderId)?.name].filter(Boolean).join(", ");
            return (
              <li key={t.id}>
                <button type="button" className={`horizon-item ${pastDueClass(pastDueOf(t, now))}`} onClick={() => openTask(t.id)}>
                  <span className="cal" aria-hidden="true">
                    <b>{d.getDate()}</b>
                    <small>{fmtMonth.format(d)}</small>
                  </span>
                  <span className="h-main">
                    <span className="h-name">{t.name}</span>
                    <span className="h-sub">{sub}</span>
                  </span>
                  <span className="h-when">{countdown(t.due!, now)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="empty">Nothing due in the next seven days. Plan something gentle, or rest.</p>
      )}
      {list.length > 8 ? <p className="more">and {list.length - 8} more</p> : null}
    </section>
  );
}

/* ---------- little victories ---------- */

function Victories({ ws }: { ws: Workspace }) {
  const { openTask } = useTaskDialog();
  const { data: focus } = useFocus();
  const now = useNow().getTime();
  const done = ws.tasks.filter(isDone);
  const recent = done.filter((t) => {
    const when = t.completedAt ? new Date(t.completedAt) : parseDue(t.due);
    return when && when.getTime() <= now && now - when.getTime() <= 7 * 86_400_000;
  }).length;
  const weekFocus = (focus?.sessions ?? [])
    .filter((s) => s.mode === "focus" && s.status === "completed" && now - new Date(s.startedAt).getTime() <= 7 * 86_400_000)
    .reduce((sum, s) => sum + s.minutes, 0);
  const results = ws.tasks.filter((t) => {
    const col = folderById(ws, t.folderId)?.columns.find((c) => c.key === "description");
    return col?.label === "Result" && t.description?.trim();
  });
  return (
    <section className="panel" aria-labelledby="winsTitle">
      <h2 id="winsTitle">Little victories</h2>
      <p className="tally">
        You&apos;ve finished <strong>{done.length}</strong> tasks so far,{" "}
        {recent ? (
          <>
            <strong>{recent}</strong> of them in the last seven days
          </>
        ) : (
          "and the week is still young"
        )}
        .{weekFocus ? ` You also gave ${weekFocus} focused minutes to the candle this week.` : ""}
      </p>
      {results.length ? (
        <>
          <h3 className="shelf-title">Exam results you noted</h3>
          <ul className="results">
            {results.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => openTask(t.id)}>
                  <span className="r-name">{t.name}</span>
                  <span className="r-val">{t.description}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="empty">Results you write in an exams folder will collect here.</p>
      )}
    </section>
  );
}
