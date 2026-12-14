import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";

/**
 * The app's database: Lakebase Postgres on Neon (neon.ts, db/schema.sql), through the pooled
 * DATABASE_URL, the pool kept across requests on Vercel's Fluid compute (attachDatabasePool).
 * It holds the shared library (lib/library/store.ts), the signed-in people's own workshop
 * (lib/account/store.ts) and what each spends of the AI (lib/ai/guard.ts).
 */
let pool: Pool | null = null;

/** Whether this deployment is told where the database is. */
export const dbConfigured = () => !!process.env.DATABASE_URL;

export function db(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    attachDatabasePool(pool);
  }
  return pool;
}
