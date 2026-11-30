"use client";

/* Small SVG charts in the tracker's palette. Validated with the dataviz palette checker against the
   white panel surface: Royal Lilac #9166a6 and a step of Gothic Plum (#80286a, the exact #571947 is
   too dark for bars) pass lightness, chroma, CVD, normal-vision and contrast checks.
   Single-series charts use Royal Lilac only. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MoodFace } from "@/components/ui/MoodFace";

export const SERIES = ["#9166a6", "#80286a"] as const;
const GRID = "#ece7f7"; // lavender at 35%
const AXIS_TEXT = "#715d7a"; // faded iris at 80%
const SURFACE = "#ffffff";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

type Tip = { x: number; y: number; value: ReactNode; label: ReactNode } | null;

function Tooltip({ tip }: { tip: Tip }) {
  if (!tip) return null;
  return (
    <div className="chart-tip" style={{ left: tip.x, top: tip.y }} role="status">
      <strong>{tip.value}</strong>
      <span>{tip.label}</span>
    </div>
  );
}

export function TableView({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="table-view">
      <summary>Show as a table</summary>
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/* ---------- columns (one series) ---------- */

export function ColumnChart({
  data,
  unit,
  height = 200,
}: {
  data: { label: string; short: string; value: number }[];
  unit: (v: number) => string;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip>(null);
  const pad = { top: 22, right: 8, bottom: 28, left: 34 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(1, ...data.map((d) => d.value)));
  const band = plotW / Math.max(1, data.length);
  const barW = Math.min(24, band - 2);
  const ticks = [0, max / 2, max];
  const peak = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const labelEvery = Math.ceil(data.length / Math.max(1, Math.floor(plotW / 52)));
  const y = (v: number) => pad.top + plotH - (v / max) * plotH;

  return (
    <div className="chart" ref={ref} onPointerLeave={() => setTip(null)}>
      <svg width={width} height={height} role="img" aria-label={`Column chart, ${data.length} values`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
            <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="axis-text" fill={AXIS_TEXT}>
              {Math.round(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = pad.left + band * i + band / 2;
          const top = y(d.value);
          const h = pad.top + plotH - top;
          const r = Math.min(4, h);
          const x = cx - barW / 2;
          const base = pad.top + plotH;
          const path =
            h > 0 ? `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${base} Z` : "";
          const showLabel = d.value > 0 && (i === peak || i === data.length - 1);
          const last = data.length - 1;
          const showTick = i === last || (i % labelEvery === 0 && last - i >= Math.max(1, Math.ceil(labelEvery * 0.75)));
          return (
            <g key={d.label}>
              {path ? <path d={path} fill={SERIES[0]} className="mark" /> : null}
              {showLabel ? (
                <text x={cx} y={top - 6} textAnchor="middle" className="value-text">
                  {d.value}
                </text>
              ) : null}
              {showTick ? (
                <text x={cx} y={height - 8} textAnchor="middle" className="axis-text" fill={AXIS_TEXT}>
                  {d.short}
                </text>
              ) : null}
              <rect
                x={pad.left + band * i}
                y={pad.top}
                width={band}
                height={plotH}
                fill="transparent"
                tabIndex={0}
                aria-label={`${d.label}: ${unit(d.value)}`}
                onPointerEnter={() => setTip({ x: cx, y: top, value: unit(d.value), label: d.label })}
                onFocus={() => setTip({ x: cx, y: top, value: unit(d.value), label: d.label })}
                onBlur={() => setTip(null)}
              />
            </g>
          );
        })}
        <line x1={pad.left} x2={width - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke={GRID} strokeWidth={1} />
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
}

/* ---------- horizontal bars, one or two stacked series ---------- */

export function BarList({
  rows,
  series,
}: {
  rows: { label: string; values: number[] }[];
  series: string[];
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip>(null);
  const labelW = Math.min(220, Math.max(110, width * 0.32));
  const valueW = 44;
  const rowH = 34;
  const barH = 16;
  const plotW = width - labelW - valueW - 12;
  const max = Math.max(1, ...rows.map((r) => r.values.reduce((a, b) => a + b, 0)));
  const height = rows.length * rowH + 4;

  return (
    <div className="chart" ref={ref} onPointerLeave={() => setTip(null)}>
      {series.length > 1 ? (
        <ul className="legend">
          {series.map((s, i) => (
            <li key={s}>
              <span className="swatch" style={{ background: SERIES[i] }} aria-hidden="true" />
              {s}
            </li>
          ))}
        </ul>
      ) : null}
      <svg width={width} height={height} role="img" aria-label={`Bar chart, ${rows.length} rows`}>
        {rows.map((r, ri) => {
          const yTop = ri * rowH + (rowH - barH) / 2;
          const total = r.values.reduce((a, b) => a + b, 0);
          let x = labelW;
          const segs = r.values.map((v, si) => {
            const w = (v / max) * plotW;
            const gap = si > 0 && w > 0 ? 2 : 0;
            const seg = { x: x + gap, w: Math.max(0, w - gap), v, si };
            x += w;
            return seg;
          });
          const lastIdx = segs.map((s) => s.w > 0).lastIndexOf(true);
          return (
            <g key={r.label}>
              <text x={labelW - 10} y={yTop + barH / 2} dy="0.32em" textAnchor="end" className="bar-label">
                {r.label.length > 28 ? `${r.label.slice(0, 27)}…` : r.label}
              </text>
              {segs.map((s) => {
                if (s.w <= 0) return null;
                const r4 = s.si === lastIdx ? Math.min(4, s.w) : 0;
                const d = `M${s.x},${yTop} H${s.x + s.w - r4} Q${s.x + s.w},${yTop} ${s.x + s.w},${yTop + r4} V${yTop + barH - r4} Q${s.x + s.w},${yTop + barH} ${s.x + s.w - r4},${yTop + barH} H${s.x} Z`;
                const label = `${r.label}, ${series[s.si].toLowerCase()}`;
                return (
                  <path
                    key={s.si}
                    d={d}
                    fill={SERIES[s.si]}
                    className="mark"
                    tabIndex={0}
                    aria-label={`${label}: ${s.v}`}
                    onPointerEnter={() => setTip({ x: s.x + s.w / 2, y: yTop, value: s.v, label })}
                    onFocus={() => setTip({ x: s.x + s.w / 2, y: yTop, value: s.v, label })}
                    onBlur={() => setTip(null)}
                  />
                );
              })}
              <text x={x + 8} y={yTop + barH / 2} dy="0.32em" className="value-text">
                {total}
              </text>
            </g>
          );
        })}
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
}

/* ---------- line with dots (mood) ---------- */

export function MoodLine({
  points,
  labels,
}: {
  points: { label: string; short: string; value: number | null }[];
  labels: string[];
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const height = 190;
  const pad = { top: 16, right: 12, bottom: 28, left: 40 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const step = plotW / Math.max(1, points.length - 1);
  const x = (i: number) => pad.left + i * step;
  const y = (v: number) => pad.top + plotH - (v / 4) * plotH;

  // break the line where a day has no mood
  const segments: string[] = [];
  let cur = "";
  points.forEach((p, i) => {
    if (p.value == null) {
      if (cur) segments.push(cur);
      cur = "";
    } else cur += `${cur ? "L" : "M"}${x(i)},${y(p.value)} `;
  });
  if (cur) segments.push(cur);

  const nearest = (clientX: number, rect: DOMRect) => Math.max(0, Math.min(points.length - 1, Math.round((clientX - rect.left - pad.left) / step)));
  const h = hover != null ? points[hover] : null;
  const labelEvery = Math.ceil(points.length / Math.max(1, Math.floor(plotW / 60)));

  return (
    <div className="chart" ref={ref}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Mood over the last 30 days"
        onPointerMove={(e) => setHover(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
        onPointerLeave={() => setHover(null)}
      >
        {[0, 1, 2, 3, 4].map((v) => (
          <g key={v}>
            <line x1={pad.left} x2={width - pad.right} y1={y(v)} y2={y(v)} stroke={GRID} strokeWidth={1} />
            <g className="tick-face">
              <MoodFace mood={v} size={16} x={pad.left - 26} y={y(v) - 8} />
            </g>
          </g>
        ))}
        {points.map((p, i) =>
          i === points.length - 1 || (i % labelEvery === 0 && points.length - 1 - i >= Math.max(1, Math.ceil(labelEvery * 0.75))) ? (
            <text key={p.label} x={x(i)} y={height - 8} textAnchor="middle" className="axis-text" fill={AXIS_TEXT}>
              {p.short}
            </text>
          ) : null,
        )}
        {hover != null ? <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + plotH} stroke={AXIS_TEXT} strokeWidth={1} opacity={0.5} /> : null}
        {segments.map((d, i) => (
          <path key={i} d={d} fill="none" stroke={SERIES[0]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {points.map((p, i) =>
          p.value == null ? null : (
            <circle
              key={p.label}
              cx={x(i)}
              cy={y(p.value)}
              r={hover === i ? 6 : 4.5}
              fill={SERIES[0]}
              stroke={SURFACE}
              strokeWidth={2}
              tabIndex={0}
              aria-label={`${p.label}: ${labels[p.value]}`}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
            />
          ),
        )}
      </svg>
      {h ? (
        <div className="chart-tip" style={{ left: x(hover!), top: h.value != null ? y(h.value) : pad.top }} role="status">
          <strong>{h.value != null ? labels[h.value] : "No mood logged"}</strong>
          <span>{h.label}</span>
        </div>
      ) : null}
    </div>
  );
}
