/* A database connection for command-line scripts (the app itself uses src/db/client.ts). */
import "dotenv/config";
import { mkdirSync } from "node:fs";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "../src/db/schema";
import { databaseUrl } from "../src/db/url";

export function openDb() {
  const url = databaseUrl();
  if (url.startsWith("file:")) mkdirSync("data", { recursive: true });
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
  return { client, db: drizzle(client, { schema }), url };
}

export async function runMigrations() {
  const { client, db, url } = openDb();
  await client.execute("PRAGMA foreign_keys = ON");
  await migrate(db, { migrationsFolder: "drizzle" });
  return { client, db, url };
}
