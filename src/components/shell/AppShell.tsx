"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Topbar } from "./Topbar";
import { FocusCandle } from "./FocusCandle";
import { QuickAdd } from "./QuickAdd";
import { ShortcutsHelp } from "./ShortcutsHelp";
import { useTaskDialog } from "@/components/task/TaskDialog";

const typingIn = (el: Element | null) =>
  !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || (el as HTMLElement).isContentEditable);

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { openTask, newTask } = useTaskDialog();
  const searchRef = useRef<HTMLInputElement>(null);
  const [quickAdd, setQuickAdd] = useState(false);
  const [help, setHelp] = useState(false);

  // calendar-feed links open a task: /?task=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("task");
    if (id) {
      openTask(id);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [openTask]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (typingIn(document.activeElement) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (k === "q") {
        e.preventDefault();
        setQuickAdd(true);
      } else if (k === "n") {
        const m = /^\/folders\/([^/]+)/.exec(pathname);
        e.preventDefault();
        if (m) newTask(decodeURIComponent(m[1]));
        else setQuickAdd(true);
      } else if (k === "t") {
        window.dispatchEvent(new CustomEvent("candle:toggle"));
      } else if (k === "g") {
        // g then h / c / i / s
        const go = (ev: KeyboardEvent) => {
          const map: Record<string, string> = { h: "/", c: "/calendar", i: "/insights", s: "/settings" };
          const to = map[ev.key.toLowerCase()];
          if (to) router.push(to);
        };
        window.addEventListener("keydown", go, { once: true });
      } else if (e.key === "?") {
        setHelp(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname, newTask, router]);

  return (
    <>
      <Topbar searchRef={searchRef} onQuickAdd={() => setQuickAdd(true)} />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <FocusCandle />
      <QuickAdd open={quickAdd} onClose={() => setQuickAdd(false)} />
      <ShortcutsHelp open={help} onClose={() => setHelp(false)} />
    </>
  );
}
