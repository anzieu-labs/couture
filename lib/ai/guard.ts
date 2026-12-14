import "server-only";
import { currentUser, type SessionUser } from "@/lib/auth/session";
import { db, dbConfigured } from "@/lib/db";

/**
 * What keeps the AI of the workshop — the assistant (app/api/assistant) and the drawing of
 * patterns (app/api/pattern) — to the people it is for, and within what the owner pays for.
 * Every call to a model goes through `admit` first:
 *
 * - the request is of a sensible size (a sewing request, not a file);
 * - the person is signed in through the SSO (lib/auth/session.ts): nobody spends the AI anonymously;
 * - no one sends more than a few requests a minute (a script, a loop, a stuck page);
 * - no one spends more than their day's allowance of tokens, and the whole app no more than its own;
 * - above all of it, the AI Gateway's monthly budget of the project (`vercel ai-gateway budgets`)
 *   is the hard ceiling: past it the gateway answers 402 and the routes say so.
 *
 * What each person spends is counted per day in the database (ai_usage, db/schema.sql); without
 * a database (a local run without Neon) it is counted in memory, per server instance.
 *
 * Settings, all optional: AI_USER_DAILY_TOKENS (a person's tokens a day), AI_DAILY_TOKENS (the
 * whole app's), AI_UNLIMITED_SUBS (comma-separated SSO subjects: the owner, who has no allowance
 * but the gateway's budget).
 */

export type AiKind = "assistant" | "pattern";

/** Why a request was not let through, as a code the page words in the user's language. */
export type AiRefusal = "toolarge" | "signin" | "busy" | "quota" | "closed";

const number = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

/** The largest request read (bytes): the conversation and the workshop's state, or a pattern to retouch. */
const BODY_MAX: Record<AiKind, number> = { assistant: 400_000, pattern: 120_000 };
/** Requests a minute a person may send: the assistant's tool calls each come back as one. */
const PER_MINUTE: Record<AiKind, number> = { assistant: 12, pattern: 3 };
/** A person's tokens a day: about 40 exchanges with the assistant, or 10 drawings. */
const USER_DAILY = () => number("AI_USER_DAILY_TOKENS", 400_000);
/** The whole app's tokens a day. */
const APP_DAILY = () => number("AI_DAILY_TOKENS", 1_500_000);

/** The owner, who has no allowance but the gateway's budget: by the SSO's subject, which nobody else can take (an e-mail address could be registered unverified). */
const unlimited = (user: SessionUser) =>
  (process.env.AI_UNLIMITED_SUBS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .includes(user.sub);

/** What a call is reckoned to cost before it is made (tokens): counted at once, so that calls sent together cannot all slip under the allowance; the real cost replaces it at the end. */
const RESERVED: Record<AiKind, (bodyLength: number) => number> = { assistant: (n) => 6000 + Math.ceil(n / 3), pattern: () => 40_000 };

/** The requests of the last minute, per person and kind (per server instance: a brake, not an account). */
const recent = new Map<string, number[]>();
function tooFast(key: string, limit: number): boolean {
  const now = Date.now();
  const kept = (recent.get(key) ?? []).filter((t) => now - t < 60_000);
  if (kept.length >= limit) {
    recent.set(key, kept);
    return true;
  }
  kept.push(now);
  recent.set(key, kept);
  if (recent.size > 5000) for (const [k, times] of recent) if (!times.some((t) => now - t < 60_000)) recent.delete(k);
  return false;
}

/** Without a database: the day's tokens, per person, in memory. */
const memory = { day: "", users: new Map<string, number>(), total: 0 };
const today = () => new Date().toISOString().slice(0, 10);
function memoryDay() {
  if (memory.day !== today()) Object.assign(memory, { day: today(), users: new Map(), total: 0 });
  return memory;
}

async function spentToday(sub: string): Promise<{ mine: number; all: number }> {
  if (!dbConfigured()) {
    const m = memoryDay();
    return { mine: m.users.get(sub) ?? 0, all: m.total };
  }
  const { rows } = await db().query<{ mine: string | null; all: string | null }>(
    "select sum(tokens) filter (where sub = $1) as mine, sum(tokens) as all from ai_usage where day = current_date",
    [sub],
  );
  return { mine: Number(rows[0]?.mine ?? 0), all: Number(rows[0]?.all ?? 0) };
}

async function count(sub: string, requests: number, tokens: number) {
  if (!dbConfigured()) {
    const m = memoryDay();
    m.users.set(sub, (m.users.get(sub) ?? 0) + tokens);
    m.total += tokens;
    return;
  }
  await db().query(
    `insert into ai_usage (sub, day, requests, tokens) values ($1, current_date, $2, $3)
     on conflict (sub, day) do update set requests = ai_usage.requests + excluded.requests, tokens = ai_usage.tokens + excluded.tokens`,
    [sub, requests, tokens],
  );
}

export type Admitted = {
  ok: true;
  user: SessionUser;
  /** The request's body, read. */
  body: unknown;
  /** What the call cost, once it is known (tokens, its reasoning included). */
  spent: (tokens: number) => Promise<void>;
};
export type Refused = { ok: false; status: number; code: AiRefusal };

/** Whether this request may reach a model, and its body read; see above. */
export async function admit(request: Request, kind: AiKind): Promise<Admitted | Refused> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > BODY_MAX[kind]) return { ok: false, status: 413, code: "toolarge" };
  const text = await request.text().catch(() => null);
  if (text === null || text.length > BODY_MAX[kind]) return { ok: false, status: 413, code: "toolarge" };

  const user = await currentUser();
  if (!user) return { ok: false, status: 401, code: "signin" };
  const free = unlimited(user);
  const reserved = RESERVED[kind](text.length);
  if (!free && tooFast(`${kind}:${user.sub}`, PER_MINUTE[kind])) return { ok: false, status: 429, code: "busy" };

  try {
    if (!free) {
      const { mine, all } = await spentToday(user.sub);
      if (all >= APP_DAILY()) return { ok: false, status: 429, code: "closed" };
      if (mine >= USER_DAILY()) return { ok: false, status: 429, code: "quota" };
    }
    await count(user.sub, 1, reserved);
  } catch (e) {
    // The count cannot be read: the gateway's budget still holds, and the request goes on.
    console.error("ai guard: usage not read:", e);
  }

  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    // Left null: the route says the request cannot be read.
  }
  return {
    ok: true,
    user,
    body,
    // The reckoning made at admission is replaced by what the call cost.
    spent: (tokens) =>
      count(user.sub, 0, Math.max(0, Math.round(tokens)) - reserved).catch((e) => {
        console.error("ai guard: usage not counted:", e);
      }),
  };
}
