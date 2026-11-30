import { HttpError, route } from "@/server/http";
import { listMoods } from "@/server/repo";

/** GET /api/moods?from=2026-11-01 */
export const GET = route(async ({ req }) => {
  const from = req.nextUrl.searchParams.get("from") ?? "0000-00-00";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new HttpError(400, "Use ?from=YYYY-MM-DD");
  return listMoods(from);
});
