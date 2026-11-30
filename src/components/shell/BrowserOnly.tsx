"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const noSubscribe = () => () => {};

/** Renders `fallback` on the server and during hydration, then `children` once mounted in the browser.
    Nothing inside reads the clock or fetches data while Next prerenders the page. */
export function BrowserOnly({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const mounted = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  return mounted ? children : fallback;
}
