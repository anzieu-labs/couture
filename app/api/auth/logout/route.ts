import { NextResponse, type NextRequest } from "next/server";
import { safeReturnPath } from "@/lib/auth/oidc";
import { AUTH_COOKIE_NAME } from "@/lib/auth/session";

/** Local sign-out only: clears this app's session, the SSO session stays open. Back to `redirectUrl` (the workshop by default). */
export async function GET(req: NextRequest) {
  const res = NextResponse.redirect(new URL(safeReturnPath(req.nextUrl.searchParams.get("redirectUrl")), process.env.NEXT_PUBLIC_WEBSITE_URL || req.nextUrl.origin));
  res.cookies.delete(AUTH_COOKIE_NAME);
  return res;
}
