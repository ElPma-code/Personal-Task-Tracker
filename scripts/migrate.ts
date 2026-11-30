import { runMigrations } from "./db";
import { databaseAuthToken } from "../src/db/url";

/**
 * On Vercel this runs before the build, so it checks every setting the live site needs and lists all
 * the missing ones at once: one trip to the dashboard fixes them. It prints names, never values.
 */
function checkDeploySettings() {
  if (!process.env.VERCEL) return;
  const required: [string, string | undefined][] = [
    ["APP_PASSWORD", process.env.APP_PASSWORD],
    ["SESSION_SECRET", process.env.SESSION_SECRET],
    ["DATABASE_URL", process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL],
    ["DATABASE_AUTH_TOKEN", databaseAuthToken()],
  ];
  const missing = required.filter(([, value]) => !value?.trim()).map(([name]) => name);
  if (!missing.length) return;

  const target = process.env.VERCEL_TARGET_ENV || process.env.VERCEL_ENV || "production";
  const label = target[0].toUpperCase() + target.slice(1);
  const seen = Object.entries(process.env)
    .filter(([name, value]) => value?.trim() && /^(APP_PASSWORD|APP_TIMEZONE|SESSION_SECRET|ICS_TOKEN|DATABASE_\w+|TURSO_\w+)$/i.test(name))
    .map(([name]) => name)
    .sort();
  console.error(
    [
      `This ${target} build can't find: ${missing.join(", ")}.`,
      `Settings it can see: ${seen.length ? seen.join(", ") : "none of the tracker's settings"}.`,
      `Fix: in Vercel, open the project's Settings → Environment Variables, add each missing one with`,
      `"${label}" ticked, then redeploy.`,
    ].join("\n"),
  );
  process.exit(1);
}

async function main() {
  checkDeploySettings();
  const { client, url } = await runMigrations();
  console.log(`Database is up to date (${url}).`);
  client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
