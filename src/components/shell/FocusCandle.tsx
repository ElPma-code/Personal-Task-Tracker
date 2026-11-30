"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFocus, useFocusActions, useWorkspace } from "@/client/queries";
import { useToast } from "@/components/providers/toast";
import { byDue } from "@/lib/dates";
import { isDone } from "@/lib/domain";

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function chime() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new AC();
    [659.25, 523.25, 392].forEach((freq, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      const t0 = ac.currentTime + i * 0.38;
      o.type = "sine";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.8);
      o.connect(g).connect(ac.destination);
      o.start(t0);
      o.stop(t0 + 1.9);
    });
  } catch {
    /* sound is optional */
  }
}

/** Pomodoro as a candle: focus sessions are saved, so Insights can count your focused minutes. */
export function FocusCandle() {
  const { data } = useFocus();
  const { data: ws } = useWorkspace();
  const { start, finish } = useFocusActions();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [taskId, setTaskId] = useState("");
  const finishedRef = useRef<string | null>(null);
  const active = data?.active ?? null;

  useEffect(() => {
    const toggle = () => setOpen((o) => !o);
    const show = () => setOpen(true);
    window.addEventListener("candle:toggle", toggle);
    window.addEventListener("candle:open", show);
    return () => {
      window.removeEventListener("candle:toggle", toggle);
      window.removeEventListener("candle:open", show);
    };
  }, []);

  // popovers shouldn't come back open after navigating away and back
  useLayoutEffect(() => () => setOpen(false), []);

  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  const left = active ? new Date(active.endsAt).getTime() - now : 0;
  const total = active ? active.minutes * 60_000 : 1;
  const wax = active ? Math.max(0, Math.min(1, left / total)) : 1;

  useEffect(() => {
    if (active && left <= 0 && finishedRef.current !== active.id) {
      finishedRef.current = active.id;
      finish.mutate({ id: active.id, status: "completed" });
      chime();
      toast(active.mode === "rest" ? "Rest is over. Light another candle when you're ready." : "The candle burned down. Stretch, sip some water, then come back.");
    }
  }, [active, left, finish, toast]);

  useEffect(() => {
    const base = document.title.replace(/^\d\d:\d\d (focus|rest) \| /, "");
    document.title = active && left > 0 ? `${mmss(left)} ${active.mode} | ${base}` : base;
  }, [active, left]);

  const focusTask = active?.taskId ? ws?.tasks.find((t) => t.id === active.taskId) : undefined;
  const openTasks = useMemo(() => (ws ? ws.tasks.filter((t) => !isDone(t)).sort(byDue).slice(0, 30) : []), [ws]);
  const todayMinutes = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return (data?.sessions ?? [])
      .filter((s) => s.mode === "focus" && s.status === "completed" && new Date(s.startedAt) >= start)
      .reduce((sum, s) => sum + s.minutes, 0);
  }, [data]);

  const running = !!active && left > 0;

  return (
    <>
      <button
        type="button"
        className={`candle-btn${running ? " lit" : ""}`}
        aria-label="Focus candle timer"
        aria-expanded={open}
        aria-controls="candlePanel"
        onClick={() => setOpen((o) => !o)}
        style={{ ["--wax" as string]: wax.toFixed(3) }}
      >
        <svg viewBox="0 0 40 90" className="candle-svg" aria-hidden="true">
          <g className="flame-g">
            <path className="flame" d="M20 4 C27 15 27 22 20 27 C13 22 13 15 20 4 Z" />
          </g>
          <line className="wick" x1="20" y1="26" x2="20" y2="31" />
          <rect className="wax" x="11" y="30" width="18" height="50" rx="3" />
          <ellipse className="plate" cx="20" cy="82" rx="16" ry="4" />
        </svg>
        {running ? <span className="candle-mini">{mmss(left)}</span> : null}
      </button>

      {open ? (
        <section className="candle-panel" id="candlePanel" aria-label="Focus candle">
          <p className="candle-time">{running ? mmss(left) : "25:00"}</p>
          <p className="candle-note">
            {running
              ? active!.mode === "rest"
                ? "Resting. Look at something far away."
                : focusTask
                  ? `Focusing on ${focusTask.name}.`
                  : "Focusing. One thing at a time."
              : "Light a candle and work until it burns down."}
          </p>
          {!running ? (
            <div className="field">
              <label htmlFor="candleTask">Working on</label>
              <select id="candleTask" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                <option value="">Nothing in particular</option>
                {openTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="candle-actions">
            {running ? (
              <button type="button" className="ghost-btn" onClick={() => finish.mutate({ id: active!.id, status: "cancelled" })}>
                Blow it out
              </button>
            ) : (
              <>
                <button type="button" className="primary-btn" onClick={() => start.mutate({ mode: "focus", minutes: 25, taskId: taskId || null })}>
                  Focus 25 min
                </button>
                <button type="button" className="ghost-btn" onClick={() => start.mutate({ mode: "rest", minutes: 5 })}>
                  Rest 5 min
                </button>
              </>
            )}
          </div>
          <p className="candle-today">{todayMinutes ? `${todayMinutes} focused minutes today.` : "No focus sessions yet today."}</p>
        </section>
      ) : null}
    </>
  );
}
