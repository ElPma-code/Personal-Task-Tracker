import { createClient as createHttpClient, type Client } from "@libsql/client/web";
import { databaseUrl } from "./url";

/**
 * Opens the database for both the app and the command-line scripts.
 *
 * A local `file:` database needs libSQL's native module, so it is loaded only in that case.
 * A hosted database (Turso, `libsql://…`) is reached over HTTPS with the pure-JavaScript client:
 * a deployed app never loads a native binary, and each request stands on its own, which suits
 * serverless functions that are frozen and thawed between visits.
 */
export function openLibsql(): Client {
  const url = databaseUrl();
  const authToken = process.env.DATABASE_AUTH_TOKEN || undefined;
  if (url.startsWith("file:")) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- keeps the native module out of hosted deployments
    const { createClient } = require("@libsql/client") as typeof import("@libsql/client");
    return createClient({ url, authToken });
  }
  return createHttpClient({ url, authToken });
}

/** True when the app talks to a local SQLite file rather than a hosted database. */
export const isLocalFile = () => databaseUrl().startsWith("file:");
