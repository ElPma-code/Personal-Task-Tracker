import { appTimezone, route } from "@/server/http";
import { databaseUrl } from "@/db/url";

export const GET = route(async ({ req }) => {
  const token = process.env.ICS_TOKEN;
  const url = databaseUrl();
  return {
    timezone: appTimezone(),
    database: url.startsWith("libsql://") ? "Turso (hosted)" : "SQLite file on this computer",
    feedUrl: token ? `${req.nextUrl.origin}/api/ics?token=${token}` : null,
  };
});
