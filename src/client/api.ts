"use client";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    const next = window.location.pathname + window.location.search;
    // a full page load on purpose: it drops every cached query from the signed-out session
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = `/login${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`;
    throw new ApiError("Signed out.", 401);
  }
  const data = res.headers.get("content-type")?.includes("application/json") ? await res.json() : null;
  if (!res.ok) throw new ApiError(data?.error ?? `Request failed (${res.status}).`, res.status);
  return data as T;
}

/** Triggers a browser download of a GET endpoint (CSV, backup, calendar). */
export function download(path: string) {
  const a = Object.assign(document.createElement("a"), { href: path });
  document.body.append(a);
  a.click();
  a.remove();
}
