"use client";

export function Loading({ label }: { label: string }) {
  return (
    <p className="loading" role="status">
      <span className="loading-moon" aria-hidden="true" />
      {label}…
    </p>
  );
}

export function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="load-error" role="alert">
      <p>{error instanceof Error ? error.message : "Couldn't load your tasks."}</p>
      <button type="button" className="ghost-btn" onClick={() => retry()}>
        Try again
      </button>
    </div>
  );
}
