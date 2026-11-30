import { appTimezone, HttpError, route } from "@/server/http";
import { calendarTasks } from "@/server/repo";
import { calendarFeed } from "@/server/exports";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

/** Calendar feed. Calendar apps use ?token=ICS_TOKEN; a signed-in browser can download it directly. */
export const GET = route(
  async ({ req }) => {
    const token = req.nextUrl.searchParams.get("token");
    const expected = process.env.ICS_TOKEN;
    const tokenOk = !!token && !!expected && token.length === expected.length && token === expected;
    const sessionOk = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
    if (!tokenOk && !sessionOk) throw new HttpError(401, "This feed needs the token from the Settings page.");
    const body = calendarFeed(await calendarTasks(), appTimezone(), req.nextUrl.origin);
    return new Response(body, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'inline; filename="deadlines.ics"',
        "Cache-Control": "no-store",
      },
    });
  },
  { auth: false },
);
