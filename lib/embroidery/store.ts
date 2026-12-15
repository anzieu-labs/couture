import "server-only";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";
import { r2 } from "files-sdk/r2";

/**
 * Where the signed-in people's images are kept — their embroideries (app/api/embroidery) and
 * the pictures they send the assistant (app/api/assistant/images): Cloudflare R2
 * once it is told (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET), else the
 * Neon bucket of the app (neon.ts), under `embroidery/`. Each image is
 * `embroidery/<sub>/<id>`: a person reads and deletes only their own. What each embroidery is
 * — its name, its settings, where it sits on the garment — is kept with the account's other
 * parts (lib/account, key "embroideries"), not here.
 */

export const r2Configured = () => !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY);
const neonConfigured = () => !!(process.env.AWS_ENDPOINT_URL_S3 && process.env.AWS_ACCESS_KEY_ID);
export const embroideryStorageConfigured = () => r2Configured() || neonConfigured();

let files: Files | null = null;
const store = () =>
  (files ??= new Files({
    adapter: r2Configured() ? r2({ bucket: process.env.R2_BUCKET || "couture-broderies" }) : neon({ bucket: "patterns" }),
  }));

/** The largest image kept (bytes): the page sends them reduced and in WebP (lib/images/shrink.ts); a heavier one is refused. */
export const IMAGE_MAX = 2.5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml", "image/avif"];

/** What an image is kept for: an embroidery, or a picture sent to the assistant (a sketch). */
export type ImageKind = "embroidery" | "assistant";
const keyOf = (sub: string, id: string, kind: ImageKind) => `${kind}/${encodeURIComponent(sub)}/${id}`;
export const isEmbroideryId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function putImage(sub: string, id: string, bytes: ArrayBuffer, contentType: string, kind: ImageKind = "embroidery") {
  await store().upload(keyOf(sub, id, kind), new Uint8Array(bytes), { contentType });
}

export async function getImage(sub: string, id: string, kind: ImageKind = "embroidery"): Promise<{ bytes: ArrayBuffer; contentType: string } | null> {
  const key = keyOf(sub, id, kind);
  if (!(await store().exists(key))) return null;
  const file = await store().download(key);
  return { bytes: await file.arrayBuffer(), contentType: (file as { type?: string }).type || "application/octet-stream" };
}

export async function deleteImage(sub: string, id: string, kind: ImageKind = "embroidery") {
  await store().delete(keyOf(sub, id, kind));
}

/**
 * A project shared by its owner (app/api/share): a copy of it, as it was when shared, read by anyone
 * with its link, never changed — `shared/<id>/project` (JSON), and the image of its embroidery
 * copied beside it (`shared/<id>/embroidery`), the owner's own staying theirs.
 */
const sharedKey = (id: string, part: "project" | "embroidery") => `shared/${id}/${part}`;
export async function putShared(id: string, part: "project" | "embroidery", bytes: ArrayBuffer | Uint8Array, contentType: string) {
  await store().upload(sharedKey(id, part), bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), { contentType });
}
export async function getShared(id: string, part: "project" | "embroidery"): Promise<{ bytes: ArrayBuffer; contentType: string } | null> {
  const key = sharedKey(id, part);
  if (!(await store().exists(key))) return null;
  const file = await store().download(key);
  return { bytes: await file.arrayBuffer(), contentType: (file as { type?: string }).type || "application/octet-stream" };
}
