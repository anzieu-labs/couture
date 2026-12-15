/** The languages of the app (lib/i18n), each named in itself. */
export const LANGUAGES = { fr: "Français", en: "English", es: "Español", de: "Deutsch" } as const;

export type Language = keyof typeof LANGUAGES;

export const isLanguage = (v: unknown): v is Language => typeof v === "string" && Object.hasOwn(LANGUAGES, v);

/** The language of the browser, when it is one of the app's; French otherwise. */
export function browserLanguage(): Language {
  if (typeof navigator === "undefined") return "fr";
  for (const tag of navigator.languages ?? [navigator.language]) {
    const base = tag.toLowerCase().split("-")[0];
    if (isLanguage(base)) return base;
  }
  return "fr";
}
