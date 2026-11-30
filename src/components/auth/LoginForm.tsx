"use client";

import { useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};
const URL_ERRORS: Record<string, string> = {
  wrong: "That's not the password.",
  wait: "Too many tries. Wait a minute, then try again.",
};

export function LoginForm() {
  const [ownError, setError] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  // a form post sent before the page loaded reports its error in the address
  const urlError = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get("error"),
    () => null,
  );
  const error = ownError || (!dismissed && urlError ? (URL_ERRORS[urlError] ?? "") : "");

  return (
    <form
      className="login-card"
      method="post"
      action="/api/auth/login"
      onSubmit={async (e) => {
        e.preventDefault();
        // read the field directly, so anything typed before the page finished loading still counts
        const password = String(new FormData(e.currentTarget).get("password") ?? "");
        if (!password) {
          setError("Type your password first.");
          return;
        }
        setBusy(true);
        setError("");
        try {
          const res = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password }),
          });
          if (!res.ok) {
            const data = await res.json().catch(() => null);
            setError(data?.error ?? "That didn't work. Try again.");
            setBusy(false);
            return;
          }
          const next = new URLSearchParams(window.location.search).get("next");
          window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
        } catch {
          setError("Couldn't reach the tracker. Is `npm run dev` still running?");
          setBusy(false);
        }
      }}
    >
      <svg className="login-moon" viewBox="0 0 32 32" aria-hidden="true">
        <path d="M21 4a12 12 0 1 0 0 24a14 14 0 0 1 0-24z" />
      </svg>
      <h1 className="login-title" data-text="Welcome back">
        Welcome back
      </h1>
      <p className="login-note">Say the password and the candles light up.</p>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          aria-invalid={!!error}
          aria-describedby={error ? "loginError" : undefined}
          onChange={() => {
            setDismissed(true);
            if (ownError) setError("");
          }}
        />
      </div>
      {error ? (
        <p className="form-error" id="loginError" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="primary-btn" disabled={busy}>
        {busy ? "Opening…" : "Open my tracker"}
      </button>
    </form>
  );
}
