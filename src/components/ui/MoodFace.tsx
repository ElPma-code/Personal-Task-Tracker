/* Line-drawn mood faces in the palette (they take the text colour), used instead of emoji
   so the whole tracker stays inside the five colours. 0 = rough … 4 = lovely. */

const MOUTHS = [
  "M8 16.8q4-3.4 8 0", // rough: frown
  "M8.4 15.9q1.8-1.1 3.6 0t3.6 0", // meh: wobble
  "M8.6 15.3h6.8", // okay: flat
  "M8 14.1q4 3.6 8 0", // good: smile
  "M7.6 13.4q4.4 5.4 8.8 0z", // lovely: open smile
];

export function MoodFace({
  mood,
  size = 24,
  x,
  y,
  className,
}: {
  mood: number;
  size?: number;
  x?: number;
  y?: number;
  className?: string;
}) {
  const lovely = mood === 4;
  return (
    <svg
      className={className ? `mood-face ${className}` : "mood-face"}
      width={size}
      height={size}
      x={x}
      y={y}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="10" />
      {lovely ? (
        <>
          <path d="M7.4 10.4q1.2-1.6 2.4 0" />
          <path d="M14.2 10.4q1.2-1.6 2.4 0" />
        </>
      ) : (
        <>
          <circle cx="8.7" cy="10" r="1.05" fill="currentColor" stroke="none" />
          <circle cx="15.3" cy="10" r="1.05" fill="currentColor" stroke="none" />
        </>
      )}
      <path d={MOUTHS[mood] ?? MOUTHS[2]} fill={lovely ? "currentColor" : "none"} fillOpacity={lovely ? 0.22 : undefined} />
      {mood === 0 ? <path d="M16.9 12.4c.6.9.8 1.5.8 1.9a.85.85 0 0 1-1.7 0c0-.4.3-1 .9-1.9z" fill="currentColor" stroke="none" /> : null}
    </svg>
  );
}
