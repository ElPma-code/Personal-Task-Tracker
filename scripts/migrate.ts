import { runMigrations } from "./db";

async function main() {
  const { client, url } = await runMigrations();
  console.log(`Database is up to date (${url}).`);
  client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
