/** Local SQLite file by default; set DATABASE_URL to a libsql:// URL (Turso) when you deploy. */
export function databaseUrl(): string {
  return process.env.DATABASE_URL || "file:./data/tracker.db";
}
