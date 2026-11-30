import { cookies } from "next/headers";
import { route } from "@/server/http";
import { SESSION_COOKIE } from "@/lib/session";

export const POST = route(
  async () => {
    (await cookies()).delete(SESSION_COOKIE);
    return { ok: true };
  },
  { auth: false },
);
