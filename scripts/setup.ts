/* One-time setup: writes .env (asks for your password, generates secrets),
   creates the database and imports the sheet data.  Run with `npm run setup`. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const ENV = ".env";

async function writeEnv() {
  if (existsSync(ENV)) {
    console.log("Found an existing .env, keeping it.");
    return;
  }
  const rl = createInterface({ input: stdin, output: stdout });
  let password = process.env.APP_PASSWORD ?? "";
  while (password.length < 6) {
    password = (await rl.question("Choose a password for the tracker (6+ characters): ")).trim();
    if (password.length < 6) console.log("That's a bit short. Try again.");
  }
  rl.close();
  const template = readFileSync(".env.example", "utf8");
  const env = template
    .replace(/^APP_PASSWORD=.*$/m, `APP_PASSWORD=${password}`)
    .replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET=${randomBytes(32).toString("hex")}`)
    .replace(/^ICS_TOKEN=.*$/m, `ICS_TOKEN=${randomBytes(18).toString("hex")}`);
  writeFileSync(ENV, env, { mode: 0o600 });
  console.log("Wrote .env with your password and fresh secrets.");
}

async function main() {
  await writeEnv();
  // load the file we just wrote before touching the database
  await import("dotenv/config");
  const { runMigrations } = await import("./db");
  const { isEmpty, seedFromSheet } = await import("../src/db/seed");

  const { client, db, url } = await runMigrations();
  console.log(`Database ready at ${url}.`);
  if (await isEmpty(db)) {
    const r = await seedFromSheet(db);
    console.log(`Imported ${r.folders} folders and ${r.tasks} tasks from your Google Sheet.`);
  } else {
    console.log("Database already has your tasks, so nothing was imported.");
  }
  client.close();
  console.log("\nAll set. Start it with:  npm run dev   then open http://localhost:3000");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
