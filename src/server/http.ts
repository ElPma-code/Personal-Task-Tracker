import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { ConfigError, SESSION_COOKIE, verifySessionToken } from "@/lib/session";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type Ctx<P> = { params: Promise<P> };
type Handler<P> = (args: { req: NextRequest; params: P }) => Promise<unknown>;

/** Wraps a route handler: checks the session, turns thrown errors into JSON responses. */
export function route<P = Record<string, string>>(handler: Handler<P>, opts: { auth?: boolean } = {}) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      if (opts.auth !== false && !(await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value))) {
        return Response.json({ error: "Sign in first." }, { status: 401 });
      }
      const params = ((await ctx?.params) ?? {}) as P;
      const out = await handler({ req, params });
      if (out instanceof Response) return out;
      return Response.json(out ?? { ok: true });
    } catch (err) {
      // let Next's own control-flow signals (like "this route is dynamic") pass through
      unstable_rethrow(err);
      if (err instanceof HttpError) return Response.json({ error: err.message }, { status: err.status });
      if (err instanceof ZodError) {
        const first = err.issues[0];
        const where = first?.path.length ? `${first.path.join(".")}: ` : "";
        return Response.json({ error: `${where}${first?.message ?? "Invalid input."}`, issues: err.issues }, { status: 400 });
      }
      if (err instanceof ConfigError) return Response.json({ error: err.message }, { status: 500 });
      console.error(err);
      return Response.json({ error: "Something went wrong on the server. Check the terminal for details." }, { status: 500 });
    }
  };
}

export async function readJson<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "Send a JSON body.");
  }
  return schema.parse(raw);
}

export const appTimezone = () => process.env.APP_TIMEZONE || "Asia/Jakarta";
