import { createRemoteJWKSet, jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";
import { oidcConfig, safeReturnPath } from "@/lib/auth/oidc";
import { AUTH_COOKIE_NAME, createToken, SESSION_COOKIE_OPTS } from "@/lib/auth/session";

const TEMP_COOKIES = ["oidc_state", "oidc_verifier", "oidc_redirect"];

/** The SSO sends the browser back here: exchange the code, check the id_token, open the session. */
export async function GET(req: NextRequest) {
  const oidc = oidcConfig(req.nextUrl.origin);
  const params = req.nextUrl.searchParams;
  const code = params.get("code");
  const state = params.get("state");
  const authError = params.get("error");

  if (authError) return new NextResponse(`Connexion refusée : ${authError}`, { status: 400 });
  if (!code || !state) return new NextResponse("Code ou state manquant.", { status: 400 });

  const expectedState = req.cookies.get("oidc_state")?.value;
  const verifier = req.cookies.get("oidc_verifier")?.value;
  const redirectUrl = safeReturnPath(req.cookies.get("oidc_redirect")?.value);
  if (!expectedState || !verifier || expectedState !== state) return new NextResponse("State invalide.", { status: 400 });

  try {
    const basic = Buffer.from(`${oidc.clientId}:${oidc.clientSecret}`).toString("base64");
    const tokenRes = await fetch(oidc.tokenEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${basic}` },
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: oidc.redirectUri, code_verifier: verifier }),
    });
    if (!tokenRes.ok) return new NextResponse("L'échange du code a échoué.", { status: 401 });
    const tokens = (await tokenRes.json()) as { id_token?: string; access_token?: string };
    if (!tokens.id_token) return new NextResponse("id_token manquant.", { status: 401 });

    const jwks = createRemoteJWKSet(new URL(oidc.jwksUri));
    const { payload } = await jwtVerify(tokens.id_token, jwks, { audience: oidc.clientId });
    if (typeof payload.iss !== "string" || !payload.iss.startsWith(oidc.authUrl)) {
      return new NextResponse("Émetteur du jeton invalide.", { status: 401 });
    }

    let email = typeof payload.email === "string" ? payload.email : undefined;
    let name = typeof payload.name === "string" ? payload.name : undefined;
    // The provider leaves email and name out of the id_token: ask userinfo for them.
    if ((!email || !name) && tokens.access_token) {
      const info = await fetch(oidc.userinfoEndpoint, { headers: { Authorization: `Bearer ${tokens.access_token}` } });
      if (info.ok) {
        const claims = (await info.json()) as { email?: string; name?: string };
        email ??= claims.email;
        name ??= claims.name;
      }
    }

    const sub = String(payload.sub);
    const token = await createToken({ sub, email: email ?? "", name: name || email || "Couturière" });
    const res = NextResponse.redirect(`${oidc.websiteUrl}${redirectUrl}`);
    res.cookies.set(AUTH_COOKIE_NAME, token, SESSION_COOKIE_OPTS);
    for (const cookie of TEMP_COOKIES) res.cookies.delete(cookie);
    return res;
  } catch (error) {
    console.error("auth callback:", error);
    return new NextResponse("La connexion a échoué.", { status: 401 });
  }
}
