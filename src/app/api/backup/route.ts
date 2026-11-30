import { HttpError, route } from "@/server/http";
import { exportEverything, importEverything } from "@/server/repo";

export const GET = route(async () => {
  const data = await exportEverything();
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 1), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="tracker-backup-${day}.json"`,
    },
  });
});

export const POST = route(async ({ req }) => {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "That file isn't valid JSON.");
  }
  return importEverything(raw);
});
