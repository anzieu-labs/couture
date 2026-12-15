import type { Language } from "./languages";

export { LANGUAGES, isLanguage, browserLanguage, type Language } from "./languages";

/**
 * The app in French, English, Spanish and German. Each part of the app keeps its own words beside it,
 * in the four languages (`messages`): French first, the others in the same shape — TypeScript
 * checks that none is missing. A component reads them in the language of the settings
 * (components/hooks/useT.ts); code outside React is handed the language.
 */
export type Messages<T> = { fr: T; en: NoInfer<T>; es: NoInfer<T>; de: NoInfer<T> };

export const messages = <T>(m: Messages<T>): Messages<T> => m;

/** Dates and numbers are written as in this locale. */
export const LOCALE: Record<Language, string> = { fr: "fr-FR", en: "en-GB", es: "es-ES", de: "de-DE" };

/**
 * The language the page is rendered in, for code outside React that writes words or numbers
 * (lib/units.ts, the names of the catalogue, the exports): set by the components as they render
 * (components/hooks/useT.ts), French on the server and until then.
 */
let current: Language = "fr";
export const currentLanguage = (): Language => current;
export const setCurrentLanguage = (language: Language) => {
  current = language;
};
/** A part of the app's words in the language of the page (code outside React). */
export const tr = <T>(m: Messages<T>): T => m[current];

/** A count's word, singular or plural: French keeps the singular below two ("0 message"), the others for one only ("0 messages"). */
export const plural = (n: number, one: string, many: string) => ((current === "fr" ? Math.abs(n) >= 2 : Math.abs(n) !== 1) ? many : one);

/**
 * Data of the app written in French (a garment of the catalogue, a textile, a setting…) made to
 * follow the language of the page: the fields given in English, Spanish and German become getters that
 * read the page's language, so that every `def.name` already written reads in it. Returns the
 * same object.
 */
export function localized<T extends object, K extends keyof T>(item: T, other: { en: Pick<T, K>; es: Pick<T, K>; de: Pick<T, K> }): T {
  for (const key of Object.keys(other.en) as K[]) {
    const fr = item[key];
    Object.defineProperty(item, key, {
      get: () => (current === "fr" ? fr : (other[current] as Pick<T, K>)[key]),
      enumerable: true,
      configurable: true,
    });
  }
  return item;
}

/** A word or phrase in French, looked up in a table of English, Spanish and German: as it is when the table does not have it. */
export function lookup(french: string, table: Record<string, { en: string; es: string; de: string }>): string {
  if (current === "fr") return french;
  return table[french]?.[current] ?? french;
}
