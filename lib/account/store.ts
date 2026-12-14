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
