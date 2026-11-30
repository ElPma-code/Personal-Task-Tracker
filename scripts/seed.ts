/* npm run db:seed   -> fills an empty database with the tasks imported from the Google Sheet
   npm run db:reset  -> replaces folders and tasks with the sheet data (moods and focus history stay) */
import { runMigrations } from "./db";
import { isEmpty, seedFromSheet, wipeTasks } from "../src/db/seed";

async function main() {
  const reset = process.argv.includes("--reset");
  const { client, db } = await runMigrations();

  if (reset) {
    await wipeTasks(db);
  } else if (!(await isEmpty(db))) {
    console.log("The database already has folders, so nothing was imported. Use `npm run db:reset` to start over.");
    client.close();
    return;
  }

  const result = await seedFromSheet(db);
  console.log(`Imported ${result.folders} folders and ${result.tasks} tasks from the sheet.`);
  client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
