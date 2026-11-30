/** Local SQLite file by default; set DATABASE_URL to a libsql:// URL (Turso) when you deploy. */
export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (url) return url;
  // A hosted deployment has no disk to keep a database on, so a missing URL there is a setup mistake.
  if (process.env.VERCEL) {
    throw new Error(
      "DATABASE_URL is missing. In Vercel, open Settings → Environment Variables and add your Turso database URL (libsql://…) and DATABASE_AUTH_TOKEN, then redeploy.",
    );
  }
  return "file:./data/tracker.db";
}
