/**
 * The parts of a signed-in person's workshop kept on their account (lib/account/store.ts,
 * account_documents in db/schema.sql), each one JSON document, and the most each may weigh
 * (characters of JSON): a person's work, never a file.
 */
export const ACCOUNT_KEYS = {
  /** How the app is used: units, paper, language (hooks/useSettings.ts). */
  settings: 8_000,
  /** The mannequin, the textile and the garment as they were left (Studio.tsx). */
  workshop: 200_000,
  /** Their own patterns (hooks/useLibrary.ts). */
  library: 3_000_000,
  /** Their conversations with the assistant (hooks/useAssistant.ts). */
  assistant: 3_000_000,
  /** Their own textiles, saved from the custom textile (hooks/useMyTextiles.ts). */
  textiles: 300_000,
  /** Their embroideries: name, settings, placement; the images are in lib/embroidery/store.ts (hooks/useMyEmbroideries.ts). */
  embroideries: 300_000,
  /** Their saved morphologies: a body with its pinned girths (hooks/useMyMorphologies.ts). */
  morphologies: 200_000,
  /** Their projects: a pattern, its fabric, embroidery and body, under a name (hooks/useMyProjects.ts). */
  projects: 3_000_000,
  /** Their embroidery machine (EmbroideryPanel.tsx). */
  embroidery: 2_000,
} as const;

export type AccountKey = keyof typeof ACCOUNT_KEYS;

export const isAccountKey = (key: unknown): key is AccountKey => typeof key === "string" && Object.hasOwn(ACCOUNT_KEYS, key);
