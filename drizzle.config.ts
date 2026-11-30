import "dotenv/config";
import { defineConfig } from "drizzle-kit";
import { databaseUrl } from "./src/db/url";

const url = databaseUrl();

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: url.startsWith("libsql://") ? "turso" : "sqlite",
  dbCredentials: url.startsWith("libsql://")
    ? { url, authToken: process.env.DATABASE_AUTH_TOKEN }
    : { url },
});
