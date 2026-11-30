"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { RefObject } from "react";
import { GlobalSearch } from "./GlobalSearch";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/calendar", label: "Calendar" },
  { href: "/insights", label: "Insights" },
  { href: "/settings", label: "Settings" },
];

export function Topbar({ searchRef, onQuickAdd }: { searchRef: RefObject<HTMLInputElement | null>; onQuickAdd: () => void }) {
  const pathname = usePathname();
  const current = (href: string) => (href === "/" ? pathname === "/" || pathname.startsWith("/folders") : pathname.startsWith(href));
  return (
    <header className="topbar">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Link className="mark" href="/" aria-label="Elyne's tracker, home">
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M21 4a12 12 0 1 0 0 24a14 14 0 0 1 0-24z" />
        </svg>
        <span>Elyne&apos;s tracker</span>
      </Link>
      <nav className="mainnav" aria-label="Main">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} aria-current={current(n.href) ? "page" : undefined}>
            {n.label}
          </Link>
        ))}
      </nav>
      <div className="top-actions">
        <GlobalSearch inputRef={searchRef} />
        <button type="button" className="quick-btn" onClick={onQuickAdd} title="Quick add (Q)">
          <span aria-hidden="true">+</span> Quick add
        </button>
      </div>
    </header>
  );
}
