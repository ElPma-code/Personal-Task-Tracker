import "server-only";
import type { Client } from "@libsql/client";
// The /web entry wraps a client we open ourselves; the default entry would import the native one too.
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { drizzle } from "drizzle-orm/libsql/web";
import { isLocalFile, openLibsql } from "./libsql";
import * as schema from "./schema";

type DB = LibSQLDatabase<typeof schema>;

// Reuse one connection across hot reloads in development.
const globalForDb = globalThis as unknown as { __trackerClient?: Client; __trackerDb?: DB };

function connect(): DB {
  if (!globalForDb.__trackerClient) {
    globalForDb.__trackerClient = openLibsql();
    // SQLite only enforces foreign keys when asked to, per connection. Over HTTPS every request is its
    // own connection, so the app never relies on ON DELETE rules (see hardDelete in server/repo.ts).
    if (isLocalFile()) void globalForDb.__trackerClient.execute("PRAGMA foreign_keys = ON");
  }
  globalForDb.__trackerDb ??= drizzle(globalForDb.__trackerClient, { schema });
  return globalForDb.__trackerDb;
}

export const db = connect();
export { schema };
