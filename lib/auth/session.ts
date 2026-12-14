import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";

/** This app's own session: a signed JWT in an httpOnly cookie, set once the SSO has answered. */
export const AUTH_COOKIE_NAME = "auth_token";
const LIFETIME = "365d";

export type SessionUser = {
  /** The provider's subject: the same person across every app of the SSO. */
  sub: string;
  email: string;
  name: string;
};

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET environment variable is not set");
  return new TextEncoder().encode(secret);
}

export async function createToken(user: SessionUser): Promise<string> {
  return new SignJWT(user).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(LIFETIME).sign(secretKey());
}

/** The signed-in person, or null when there is no session or it no longer checks out. */
export async function currentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(AUTH_COOKIE_NAME)?.value;
  if (!token || !process.env.AUTH_SECRET) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    return { sub: String(payload.sub), email: String(payload.email ?? ""), name: String(payload.name ?? "") };
  } catch {
    return null;
  }
}

export const SESSION_COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};
