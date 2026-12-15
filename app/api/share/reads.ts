/** Reads of projects by link, per visitor (their address) and minute: a brake on trying ids at random (per server instance). */
const LIMIT = 60;
const recent = new Map<string, number[]>();

export function tooManyReads(request: Request): boolean {
  const who = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "?";
  const now = Date.now();
  const kept = (recent.get(who) ?? []).filter((t) => now - t < 60_000);
  if (kept.length >= LIMIT) {
    recent.set(who, kept);
    return true;
  }
  kept.push(now);
  recent.set(who, kept);
  if (recent.size > 5000) for (const [k, times] of recent) if (!times.some((t) => now - t < 60_000)) recent.delete(k);
  return false;
}
