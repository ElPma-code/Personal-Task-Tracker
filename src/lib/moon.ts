/** Approximate moon phase from the mean synodic month. Good to within about a day. */
export function moonPhase(date = new Date()) {
  const synodic = 29.530588853;
  const ref = Date.UTC(2000, 0, 6, 18, 14);
  const days = (date.getTime() - ref) / 86_400_000;
  const p = (((days % synodic) + synodic) % synodic) / synodic;
  const illum = (1 - Math.cos(2 * Math.PI * p)) / 2;
  const waxing = p < 0.5;
  let name: string;
  if (illum < 0.03) name = "a new moon";
  else if (illum > 0.97) name = "full";
  else if (Math.abs(illum - 0.5) < 0.06) name = waxing ? "the first quarter" : "the last quarter";
  else name = `a ${waxing ? "waxing" : "waning"} ${illum < 0.5 ? "crescent" : "gibbous"}`;
  return { p, illum, name };
}

/** SVG path of the lit part of a moon of radius r centred on 0,0. */
export function moonPath(p: number, r: number) {
  const rx = (Math.abs(Math.cos(2 * Math.PI * p)) * r).toFixed(2);
  return p < 0.5
    ? `M0,${-r} A${r},${r} 0 0 1 0,${r} A${rx},${r} 0 0 ${p < 0.25 ? 0 : 1} 0,${-r} Z`
    : `M0,${-r} A${r},${r} 0 0 0 0,${r} A${rx},${r} 0 0 ${p < 0.75 ? 0 : 1} 0,${-r} Z`;
}
