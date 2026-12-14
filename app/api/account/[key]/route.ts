import { ACCOUNT_KEYS, isAccountKey } from "@/lib/account/keys";
import { accountsConfigured, writeDocument } from "@/lib/account/store";
import { currentUser } from "@/lib/auth/session";

/** One part of the signed-in person's workshop, saved to their account (lib/account/client.ts saves it a moment after each change). */
export async function PUT(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!isAccountKey(key)) return Response.json({ error: "unknown" }, { status: 404 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "signin" }, { status: 401 });
  if (!accountsConfigured()) return Response.json({ error: "unavailable" }, { status: 503 });
  const text = await request.text().catch(() => null);
  if (text === null || text.length > ACCOUNT_KEYS[key]) return Response.json({ error: "toolarge" }, { status: 413 });
  try {
    JSON.parse(text);
  } catch {
    return Response.json({ error: "unreadable" }, { status: 400 });
  }
  try {
    await writeDocument(user.sub, key, text);
    return new Response(null, { status: 204 });
  } catch (e) {
    console.error("account write:", e);
    return Response.json({ error: "unreachable" }, { status: 502 });
  }
}
