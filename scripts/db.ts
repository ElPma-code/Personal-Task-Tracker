/* A database connection for command-line scripts (the app itself uses src/db/client.ts). */
import "dotenv/config";
import { mkdirSync } from "node:fs";
import { drizzle } from "drizzle-orm/libsql/web";
import { migrate } from "drizzle-orm/libsql/migrator";
import { isLocalFile, openLibsql } from "../src/db/libsql";
import * as schema from "../src/db/schema";
import { databaseUrl } from "../src/db/url";

export function openDb() {
  const url = databaseUrl();
  if (isLocalFile()) mkdirSync("data", { recursive: true });
  const client = openLibsql();
  // Show where the data lives without printing the token (it isn't part of the URL anyway).
  return { client, db: drizzle(client, { schema }), url: url.replace(/\?.*$/, "") };
}

export async function runMigrations() {
  const { client, db, url } = openDb();
  if (isLocalFile()) await client.execute("PRAGMA foreign_keys = ON");
  await migrate(db, { migrationsFolder: "drizzle" });
  return { client, db, url };
}
