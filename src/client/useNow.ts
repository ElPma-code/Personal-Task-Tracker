"use client";

import { useEffect, useState } from "react";

/** The current time, refreshed every `ms` so countdowns and "past due" stay honest in an open tab. */
export function useNow(ms = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}
