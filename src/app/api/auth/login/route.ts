import { cookies } from "next/headers";
import { HttpError, route } from "@/server/http";
import { cookieOptions, createSessionToken, passwordMatches, SESSION_COOKIE } from "@/lib/session";
import { loginInput } from "@/lib/validators";

// Small in-memory brake on password guessing: 5 misses locks that address out for a minute.
const attempts = new Map<string, { misses: number; until: number }>();

// relative Location keeps you on whichever host you typed (localhost vs 127.0.0.1), so the cookie follows
const seeOther = (path: string) => new Response(null, { status: 303, headers: { Location: path } });

const safeNext = (v: string | null | undefined) => (v && v.startsWith("/") && !v.startsWith("//") ? v : "/");

/** Accepts JSON from the login page, and plain form posts if you submit before the page has loaded. */
export const POST = route(
  async ({ req }) => {
    const isForm = (req.headers.get("content-type") ?? "").includes("application/x-www-form-urlencoded");
    let next = "/";
    if (isForm) {
      try {
        next = safeNext(new URL(req.headers.get("referer") ?? "").searchParams.get("next"));
      } catch {
        next = "/";
      }
    }
    const fail = (status: number, message: string) => {
      if (!isForm) throw new HttpError(status, message);
      const q = new URLSearchParams({ error: status === 429 ? "wait" : "wrong" });
      if (next !== "/") q.set("next", next);
      return seeOther(`/login?${q}`);
    };

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const record = attempts.get(ip);
    if (record && record.until > Date.now()) return fail(429, "Too many tries. Wait a minute, then try again.");

    const raw = isForm ? Object.fromEntries((await req.formData()).entries()) : await req.json().catch(() => null);
    const parsed = loginInput.safeParse(raw);
    if (!parsed.success || !(await passwordMatches(parsed.data.password))) {
      const misses = (record?.misses ?? 0) + 1;
      attempts.set(ip, { misses: misses >= 5 ? 0 : misses, until: misses >= 5 ? Date.now() + 60_000 : 0 });
      await new Promise((r) => setTimeout(r, 400));
      return fail(401, "That's not the password.");
    }
    attempts.delete(ip);
    const secure = req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
    (await cookies()).set(SESSION_COOKIE, await createSessionToken(), cookieOptions(secure));
    return isForm ? seeOther(next) : { ok: true };
  },
  { auth: false },
);
