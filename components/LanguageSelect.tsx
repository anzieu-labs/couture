"use client";

import { isLanguage, LANGUAGES, type Language } from "@/lib/i18n";
import { setSettings } from "./hooks/useSettings";
import { useLanguage } from "./hooks/useT";

/**
 * The language of the app, as a drop-down: each language named in itself. Used on the landing
 * page and in the workshop's settings; the choice is a setting (hooks/useSettings.ts).
 */
export function LanguageSelect({ label, className = "" }: { label: string; className?: string }) {
  const language = useLanguage();
  return (
    <label className={`relative inline-flex items-center ${className}`}>
      <span className="sr-only">{label}</span>
      <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-3 size-4 text-muted" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
        <circle cx="10" cy="10" r="7" />
        <path d="M3 10h14M10 3c2 2 2.8 4.5 2.8 7s-.8 5-2.8 7c-2-2-2.8-4.5-2.8-7S8 5 10 3z" />
      </svg>
      <select
        value={language}
        lang={language}
        onChange={(e) => isLanguage(e.target.value) && setSettings({ language: e.target.value })}
        className="min-h-9 cursor-pointer appearance-none rounded-full border border-line bg-white/60 py-1.5 pl-9 pr-8 text-xs font-medium text-ink transition-colors hover:border-ink focus-visible:border-ink focus-visible:outline-none"
      >
        {(Object.keys(LANGUAGES) as Language[]).map((l) => (
          <option key={l} value={l} lang={l}>
            {LANGUAGES[l]}
          </option>
        ))}
      </select>
      <svg viewBox="0 0 20 20" className="pointer-events-none absolute right-3 size-3 text-muted" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 8l5 5 5-5" />
      </svg>
    </label>
  );
}
