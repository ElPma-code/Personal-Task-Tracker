import "server-only";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { databaseUrl } from "./url";

type DB = LibSQLDatabase<typeof schema>;

// Reuse one connection across hot reloads in development.
const globalForDb = globalThis as unknown as { __trackerClient?: Client; __trackerDb?: DB };

function connect(): DB {
  if (!globalForDb.__trackerClient) {
    globalForDb.__trackerClient = createClient({
      url: databaseUrl(),
      authToken: process.env.DATABASE_AUTH_TOKEN || undefined,
    });
    // SQLite only enforces foreign keys when asked to, per connection.
    void globalForDb.__trackerClient.execute("PRAGMA foreign_keys = ON");
  }
  globalForDb.__trackerDb ??= drizzle(globalForDb.__trackerClient, { schema });
  return globalForDb.__trackerDb;
}

export const db = connect();
export { schema };
