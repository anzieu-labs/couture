import { accountsConfigured, readDocuments } from "@/lib/account/store";
import { ssoConfigured } from "@/lib/auth/oidc";
import { currentUser } from "@/lib/auth/session";

/**
 * Who is signed in, and what their account keeps of their workshop (lib/account/store.ts):
 * read once by the page when it opens (lib/account/client.ts). Signed out, nothing.
 */
export async function GET() {
  // `sso`: whether signing in is possible on this deployment.
  const sso = ssoConfigured();
  const user = await currentUser();
  if (!user) return Response.json({ user: null, documents: {}, saving: false, sso }, { headers: { "cache-control": "no-store" } });
  const who = { name: user.name, email: user.email };
  if (!accountsConfigured()) return Response.json({ user: who, documents: {}, saving: false, sso }, { headers: { "cache-control": "no-store" } });
  try {
    return Response.json({ user: who, documents: await readDocuments(user.sub), saving: true, sso }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("account read:", e);
    return Response.json({ error: "unreachable" }, { status: 502 });
  }
}
