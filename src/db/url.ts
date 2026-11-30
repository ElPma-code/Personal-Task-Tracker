/*
 * Where the data lives: a local SQLite file by default, a Turso database (libsql://…) online.
 * Vercel's Turso integration names its settings TURSO_DATABASE_URL and TURSO_AUTH_TOKEN, so those
 * work as well as DATABASE_URL and DATABASE_AUTH_TOKEN.
 */

export function databaseUrl(): string {
  const url = (process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || "").trim();
  if (url) return url;
  // A hosted deployment has no disk to keep a database on, so a missing URL there is a setup mistake.
  if (process.env.VERCEL) {
    throw new Error(
      "DATABASE_URL is missing. In Vercel, open Settings → Environment Variables, add your Turso database URL (libsql://…) and DATABASE_AUTH_TOKEN with Production ticked, then redeploy.",
    );
  }
  return "file:./data/tracker.db";
}

export function databaseAuthToken(): string | undefined {
  return (process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN || "").trim() || undefined;
}
