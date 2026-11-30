import { Suspense } from "react";
import { BrowserOnly } from "@/components/shell/BrowserOnly";
import { Providers } from "@/components/providers/Providers";
import { AppShell } from "@/components/shell/AppShell";

/* Everything behind the login renders in the browser: it's private, needs no search engine,
   and reads the clock and your data on every view. The fallback is the static shell. */

// Pages here render in the browser, so Next's instant-navigation checks have nothing to inspect.
export const instant = false;

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <BrowserOnly fallback={<ShellFallback />}>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </BrowserOnly>
    </Suspense>
  );
}

function ShellFallback() {
  return (
    <>
      <header className="topbar">
        <span className="mark">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M21 4a12 12 0 1 0 0 24a14 14 0 0 1 0-24z" />
          </svg>
          <span>Elyne&apos;s tracker</span>
        </span>
      </header>
      <main id="main">
        <p className="loading" role="status">
          <span className="loading-moon" aria-hidden="true" />
          Lighting the candles…
        </p>
      </main>
    </>
  );
}
