import "server-only";
import { createHash, randomBytes } from "node:crypto";

/**
 * Sign-in through the shared SSO (auth.anzieu.com, a Better Auth OIDC provider), the same
 * authorization-code + PKCE flow as the user's other apps: /api/auth/login sends the browser
 * there, /api/auth/callback exchanges the code, checks the id_token against the JWKS and sets
 * this app's own session cookie (lib/auth/session.ts).
 */

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

/** True once the app is registered on the provider and its client id and secret are set. */
export function ssoConfigured(): boolean {
  return Boolean(process.env.AUTH_URL && process.env.OIDC_CLIENT_ID && process.env.OIDC_CLIENT_SECRET && process.env.AUTH_SECRET);
}

/**
 * `origin` is this app's own address, taken from the request when NEXT_PUBLIC_WEBSITE_URL is
 * unset, so localhost and production both work without a per-environment variable.
 */
export function oidcConfig(origin: string) {
  const authUrl = required("AUTH_URL").replace(/\/$/, "");
  const websiteUrl = (process.env.NEXT_PUBLIC_WEBSITE_URL || origin).replace(/\/$/, "");
  return {
    authUrl,
    websiteUrl,
    authorizationEndpoint: `${authUrl}/api/auth/oauth2/authorize`,
    tokenEndpoint: `${authUrl}/api/auth/oauth2/token`,
    userinfoEndpoint: `${authUrl}/api/auth/oauth2/userinfo`,
    jwksUri: `${authUrl}/api/auth/jwks`,
    clientId: required("OIDC_CLIENT_ID"),
    clientSecret: required("OIDC_CLIENT_SECRET"),
    redirectUri: `${websiteUrl}/api/auth/callback`,
    scope: "openid profile email",
  };
}

export function randomUrlSafe(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function codeChallengeS256(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

/** A same-site path to come back to (the workshop when none is given): never an outside address. */
export function safeReturnPath(target: string | null | undefined): string {
  const path = target?.trim();
  if (!path || !path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return "/workshop";
  return path;
}

export const TEMP_COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 600,
};
