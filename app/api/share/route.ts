import { currentUser } from "@/lib/auth/session";
import { embroideryStorageConfigured, getImage, isEmbroideryId, putShared } from "@/lib/embroidery/store";

/** The most a project shared may weigh (characters of JSON): a pattern, its fabric, body and picture. */
const PROJECT_MAX = 1_000_000;

/** Shares a person may make: a minute, and a day (per server instance: a brake against filling the bucket, not an account). */
const PER_MINUTE = 5;
const PER_DAY = 60;
const recent = new Map<string, number[]>();
function tooMany(sub: string): boolean {
  const now = Date.now();
  const kept = (recent.get(sub) ?? []).filter((t) => now - t < 86_400_000);
  if (kept.length >= PER_DAY || kept.filter((t) => now - t < 60_000).length >= PER_MINUTE) {
    recent.set(sub, kept);
    return true;
  }
  kept.push(now);
  recent.set(sub, kept);
  if (recent.size > 5000) for (const [k, times] of recent) if (!times.some((t) => now - t < 86_400_000)) recent.delete(k);
  return false;
}

/**
 * A project of the signed-in person shared: a copy of it is kept as it is now (lib/embroidery/store.ts
 * putShared), with its embroidery's image; answers the id its link opens (/workshop?projet=<id>).
 * Whoever opens it gets a copy of their own to work on: the owner's project is never changed.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "signin" }, { status: 401 });
  if (!embroideryStorageConfigured()) return Response.json({ error: "unavailable" }, { status: 503 });
  if (tooMany(user.sub)) return Response.json({ error: "busy" }, { status: 429 });
  const text = await request.text().catch(() => "");
  if (!text || text.length > PROJECT_MAX) return Response.json({ error: "toolarge" }, { status: 413 });
  let project: { name?: unknown; pattern?: unknown; fabric?: unknown; body?: unknown; embroidery?: { id?: unknown } | null } | null = null;
  try {
    project = JSON.parse(text);
  } catch {
    project = null;
  }
  if (!project || typeof project !== "object" || typeof project.name !== "string" || !project.pattern || !project.fabric || !project.body) return Response.json({ error: "invalid" }, { status: 400 });
  const id = crypto.randomUUID();
  try {
    // Its embroidery's image, copied: the owner's own is read by them only.
    const picture = project.embroidery && typeof project.embroidery.id === "string" && isEmbroideryId(project.embroidery.id) ? await getImage(user.sub, project.embroidery.id) : null;
    if (picture) await putShared(id, "embroidery", picture.bytes, picture.contentType);
    const shared = { ...project, embroidery: picture ? project.embroidery : null };
    await putShared(id, "project", new TextEncoder().encode(JSON.stringify(shared)), "application/json");
    return Response.json({ id });
  } catch (e) {
    console.error("project share:", e);
    return Response.json({ error: "unreachable" }, { status: 502 });
  }
}
