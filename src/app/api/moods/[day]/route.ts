import { HttpError, readJson, route } from "@/server/http";
import { setMood } from "@/server/repo";
import { moodPut } from "@/lib/validators";

export const PUT = route<{ day: string }>(async ({ req, params }) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.day)) throw new HttpError(400, "The day must look like 2026-12-01.");
  const { mood } = await readJson(req, moodPut);
  return setMood(params.day, mood);
});
