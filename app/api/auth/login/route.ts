import { NextResponse, type NextRequest } from "next/server";
import { codeChallengeS256, oidcConfig, randomUrlSafe, safeReturnPath, ssoConfigured, TEMP_COOKIE_OPTS } from "@/lib/auth/oidc";

/** Starts the sign-in: sends the browser to the SSO with a fresh state and PKCE challenge. */
export async function GET(req: NextRequest) {
  if (!ssoConfigured()) return new NextResponse("La connexion n'est pas encore configurée.", { status: 503 });
  const oidc = oidcConfig(req.nextUrl.origin);
  const redirectUrl = safeReturnPath(req.nextUrl.searchParams.get("redirectUrl"));

  const state = randomUrlSafe(16);
  const verifier = randomUrlSafe(32);

  const authUrl = new URL(oidc.authorizationEndpoint);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", oidc.clientId);
  authUrl.searchParams.set("redirect_uri", oidc.redirectUri);
  authUrl.searchParams.set("scope", oidc.scope);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallengeS256(verifier));
  authUrl.searchParams.set("code_challenge_method", "S256");

  const res = NextResponse.redirect(authUrl);
  res.cookies.set("oidc_state", state, TEMP_COOKIE_OPTS);
  res.cookies.set("oidc_verifier", verifier, TEMP_COOKIE_OPTS);
  res.cookies.set("oidc_redirect", redirectUrl, TEMP_COOKIE_OPTS);
  return res;
}
