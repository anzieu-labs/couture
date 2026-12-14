"use client";

import { useSyncExternalStore } from "react";
import type { AccountKey } from "./keys";

/**
 * The workshop as the signed-in person's account keeps it (app/api/account, lib/account/store.ts),
 * in the page: read once when the page opens, each part saved a moment after it changes.
 * Nothing is kept in the browser. Someone not signed in keeps nothing: their workshop lasts as
 * long as the page, and is as the app starts the next time.
 *
 * The stores of the page (the settings, the library, the conversations, the workshop's memory)
 * read their part with `accountDocument` and write it with `saveDocument`, and read it again
 * when the account has come (`onAccount`).
 */

export type AccountStatus = "loading" | "guest" | "signed-in";

export interface AccountState {
  status: AccountStatus;
  user: { name: string; email: string } | null;
  /** Whether what is changed is saved on the account (signed in, and the database is there). */
  saving: boolean;
  /** Whether signing in is possible here (the SSO is configured). */
  sso: boolean;
}

const LOADING: AccountState = { status: "loading", user: null, saving: false, sso: true };
let state: AccountState = LOADING;
let documents: Partial<Record<AccountKey, unknown>> = {};
const listeners = new Set<() => void>();
let started = false;

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  void fetch("/api/account", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((read: { user: AccountState["user"]; documents?: Partial<Record<AccountKey, unknown>>; saving?: boolean; sso?: boolean } | null) => {
      documents = (read?.documents && typeof read.documents === "object" ? read.documents : {}) as typeof documents;
      const sso = read?.sso !== false;
      state = read?.user ? { status: "signed-in", user: read.user, saving: !!read.saving, sso } : { status: "guest", user: null, saving: false, sso };
      for (const listener of listeners) listener();
    });
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Who is signed in, once the page knows. */
export function useAccount(): AccountState {
  return useSyncExternalStore(subscribe, () => state, () => LOADING);
}

/** Called when the account has been read (at once, if it already has): the stores read their part again. */
export function onAccount(listener: () => void): () => void {
  return subscribe(listener);
}

export const accountStatus = () => state.status;

/** A part of the workshop as the account keeps it; undefined while it is read, for someone not signed in, or when it has nothing yet. */
export function accountDocument(key: AccountKey): unknown {
  start();
  return documents[key];
}

const pending = new Map<AccountKey, ReturnType<typeof setTimeout>>();
const SAVE_DELAY = 800;

/** Whether the part was saved. */
async function put(key: AccountKey, body: string, keepalive = false): Promise<boolean> {
  try {
    const r = await fetch(`/api/account/${key}`, { method: "PUT", headers: { "content-type": "application/json" }, body, keepalive });
    if (!r.ok) console.warn(`account: ${key} not saved (${r.status})`);
    return r.ok;
  } catch {
    console.warn(`account: ${key} not saved (network)`);
    return false;
  }
}

const unsaved = new Map<AccountKey, unknown>();

/** A part of the workshop changed: saved on the account a moment later when someone is signed in, else kept for the page only. */
export function saveDocument(key: AccountKey, data: unknown) {
  documents[key] = data;
  if (!state.saving) return;
  unsaved.set(key, data);
  clearTimeout(pending.get(key));
  pending.set(
    key,
    setTimeout(() => {
      pending.delete(key);
      const latest = unsaved.get(key);
      unsaved.delete(key);
      void put(key, JSON.stringify(latest));
    }, SAVE_DELAY),
  );
}

/**
 * A part changed just now sent to the account at once, without waiting (what the user saved by hand):
 * resolves once the account has it — true as well when there was nothing to send, or no one signed in.
 */
export async function flushDocument(key: AccountKey): Promise<boolean> {
  if (!state.saving || !unsaved.has(key)) return true;
  clearTimeout(pending.get(key));
  pending.delete(key);
  const latest = unsaved.get(key);
  unsaved.delete(key);
  return put(key, JSON.stringify(latest));
}

// What is still waiting when the page is left is sent at once (small parts only: a page closing lets a request carry 64 kB).
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    for (const [key, data] of unsaved) {
      clearTimeout(pending.get(key));
      const body = JSON.stringify(data);
      if (body.length < 60_000) void put(key, body, true);
    }
    unsaved.clear();
  });
}
