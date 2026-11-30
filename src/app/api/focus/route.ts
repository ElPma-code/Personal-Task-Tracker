import { readJson, route } from "@/server/http";
import { activeFocus, listFocus, startFocus } from "@/server/repo";
import { focusStart } from "@/lib/validators";

/** GET /api/focus?days=30 -> the running session (if any) and recent history */
export const GET = route(async ({ req }) => {
  const days = Math.min(365, Math.max(1, Number(req.nextUrl.searchParams.get("days")) || 30));
  const [active, sessions] = await Promise.all([activeFocus(), listFocus(days)]);
  return { active, sessions };
});

export const POST = route(async ({ req }) => startFocus(await readJson(req, focusStart)));
