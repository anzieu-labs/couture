import "server-only";
import { db, dbConfigured } from "@/lib/db";
import type { AccountKey } from "./keys";

/**
 * A signed-in person's workshop, on their account: one JSON document per part of it
 * (lib/account/keys.ts) in the account_documents table (db/schema.sql), by the SSO's subject.
 * Someone not signed in has nothing here: their workshop lasts as long as the page.
 */

/** Whether accounts can keep anything on this deployment (the database is told). */
export const accountsConfigured = dbConfigured;

export async function readDocuments(sub: string): Promise<Partial<Record<AccountKey, unknown>>> {
  const { rows } = await db().query<{ key: AccountKey; data: unknown }>("select key, data from account_documents where sub = $1", [sub]);
  return Object.fromEntries(rows.map((r) => [r.key, r.data]));
}

export async function writeDocument(sub: string, key: AccountKey, json: string): Promise<void> {
  await db().query(
    `insert into account_documents (sub, key, data, updated_at) values ($1, $2, $3::jsonb, now())
     on conflict (sub, key) do update set data = excluded.data, updated_at = now()`,
    [sub, key, json],
  );
}

/**
 * A project by its id, whoever's it is (its link, /workshop?project=<id>, opens it for anyone: its owner to work on
 * it, anyone else to read it and keep a copy of their own). Its owner's subject is told, never handed out.
 */
export async function projectById(id: string): Promise<{ owner: string; project: Record<string, unknown> } | null> {
  // (A full scan of the projects documents: a handful of accounts. An index on data, or a table of project ids,
  // once there are many.)
  const { rows } = await db().query<{ sub: string; data: unknown }>(
    "select sub, data from account_documents where key = 'projects' and data @> $1::jsonb limit 1",
    [JSON.stringify([{ id }])],
  );
  const row = rows[0];
  if (!row || !Array.isArray(row.data)) return null;
  const project = row.data.find((p) => p && typeof p === "object" && (p as { id?: unknown }).id === id) as Record<string, unknown> | undefined;
  return project ? { owner: row.sub, project } : null;
}
