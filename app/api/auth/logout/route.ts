import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth/session";

/** Local sign-out only: clears this app's session, the SSO session stays open. */
export async function GET(req: NextRequest) {
  const res = NextResponse.redirect(new URL("/", process.env.NEXT_PUBLIC_WEBSITE_URL || req.nextUrl.origin));
  res.cookies.delete(AUTH_COOKIE_NAME);
  return res;
}
