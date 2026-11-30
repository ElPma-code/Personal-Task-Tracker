/* Signed login cookie. Used by proxy.ts (optimistic check) and by every API route (real check).
   The token carries a fingerprint of APP_PASSWORD, so changing the password signs everyone out. */
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "tracker_session";
export const SESSION_DAYS = 30;

export class ConfigError extends Error {}

function secretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new ConfigError("SESSION_SECRET is missing. Run `npm run setup`, or add a long random string to .env.");
  }
  return new TextEncoder().encode(secret);
}

export function configuredPassword(): string {
  const pw = process.env.APP_PASSWORD;
  if (!pw) throw new ConfigError("APP_PASSWORD is missing. Run `npm run setup`, or add it to .env.");
  return pw;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function passwordFingerprint(): Promise<string> {
  return (await sha256Hex(`fingerprint:${configuredPassword()}`)).slice(0, 16);
}

export async function createSessionToken(): Promise<string> {
  return new SignJWT({ pv: await passwordFingerprint() })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("owner")
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secretKey());
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return payload.sub === "owner" && payload.pv === (await passwordFingerprint());
  } catch {
    return false;
  }
}

/** Constant-time comparison of two strings via their SHA-256 digests. */
export async function passwordMatches(input: string): Promise<boolean> {
  const [a, b] = await Promise.all([sha256Hex(input), sha256Hex(configuredPassword())]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0 && a.length === b.length;
}

export function cookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}
