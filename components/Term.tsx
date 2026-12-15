"use client";

import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { glossarySpans, glossaryTerm, glossaryText, type GlossaryScope } from "@/lib/glossary";
import { GlossaryFigure } from "./GlossaryFigure";
import { useSettings, useUnits } from "./hooks/useSettings";
import { useLanguage } from "./hooks/useT";

/** The part of the workshop a text is in: its own words are explained there too (lib/glossary.ts `scope`). */
const Scope = createContext<GlossaryScope | undefined>(undefined);
export const GlossaryScopeProvider = Scope.Provider;

/** Space kept between the word and its card, and between the card and the window's edges (px). */
const GAP = 8;
/** How long the pointer rests on a word before its card opens (ms): passing over one opens nothing. */
const REST = 120;

interface TermProps {
  /** The word of the glossary (lib/glossary.ts); unknown, the text is left as it is. */
  id: string;
  /** Inside a button or a link: the word is no stop of its own for the keyboard. */
  passive?: boolean;
  children: React.ReactNode;
}

/**
 * A sewing word, underlined with dots: resting the pointer on it — or reaching it with the
 * keyboard, or touching it — opens a card that explains it, with a drawing where one helps;
 * the lengths it gives are written in the unit of the settings.
 * The card is drawn over everything, out of the panel that holds the word (which clips), under
 * the word or above it, wherever there is room.
 */
export function Term({ id, passive, children }: TermProps) {
  const term = glossaryTerm(id);
  const cardId = useId();
  const { units } = useUnits();
  const word = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [open, setOpen] = useState(false);
  // Turned off in the settings: the words are written plain, nothing to hover.
  const { glossary } = useSettings();

  // Placed once its size is known, before it is seen.
  useLayoutEffect(() => {
    const w = word.current, c = card.current;
    if (!open || !w || !c) return;
    const at = w.getBoundingClientRect(), size = c.getBoundingClientRect();
    const below = at.bottom + GAP, above = at.top - GAP - size.height;
    const fitsBelow = below + size.height <= window.innerHeight - GAP;
    const top = fitsBelow || above < GAP ? Math.min(below, window.innerHeight - GAP - size.height) : above;
    const left = Math.min(window.innerWidth - GAP - size.width, Math.max(GAP, at.left + at.width / 2 - size.width / 2));
    c.style.left = `${Math.round(left)}px`;
    c.style.top = `${Math.round(Math.max(GAP, top))}px`;
    c.style.visibility = "visible";
  }, [open]);

  // The card does not follow its word: it closes when the page moves under it, or on a touch elsewhere.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const away = (e: PointerEvent) => !word.current?.contains(e.target as Node) && close();
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("pointerdown", away, true);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("pointerdown", away, true);
    };
  }, [open]);

  useEffect(() => () => clearTimeout(rest.current), []);

  // Turned off while a card was open: it is not opened again when the words come back.
  if (open && !glossary) setOpen(false);
  if (!term || !glossary) return children;
  return (
    <span
      ref={word}
      tabIndex={passive ? undefined : 0}
      // An empty title hides the browser's own tooltip of whatever holds the word (a card's, a button's) while its card is shown.
      title=""
      aria-describedby={open ? cardId : undefined}
      className="cursor-help underline decoration-current/55 decoration-dotted decoration-[1.5px] underline-offset-[3px] outline-none transition-colors hover:decoration-current focus-visible:rounded-sm focus-visible:ring-1 focus-visible:ring-ink focus-visible:ring-offset-1"
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        clearTimeout(rest.current);
        rest.current = setTimeout(() => setOpen(true), REST);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse") return;
        clearTimeout(rest.current);
        setOpen(false);
      }}
      onPointerDown={(e) => e.pointerType !== "mouse" && setOpen((o) => !o)}
      onFocus={(e) => e.currentTarget.matches(":focus-visible") && setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.stopPropagation(); // the card closes, not the panel behind it
        setOpen(false);
      }}
    >
      {children}
      {open &&
        createPortal(
          <div
            ref={card}
            id={cardId}
            role="tooltip"
            className="pointer-events-none fixed z-50 w-72 max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-white p-3 text-left text-xs leading-relaxed text-ink shadow-lg"
            style={{ left: 0, top: 0, visibility: "hidden" }}
          >
            {term.figure && (
              <div className="mb-2.5 overflow-hidden rounded-lg border border-line bg-panel">
                <GlossaryFigure id={term.figure} />
              </div>
            )}
            <p className="text-[13px] font-semibold leading-snug">{term.title}</p>
            <p className="mt-1">{glossaryText(term.text, units)}</p>
            {term.note && <p className="mt-2 border-t border-line pt-2 text-[11px] text-muted">{glossaryText(term.note, units)}</p>}
          </div>,
          document.body,
        )}
    </span>
  );
}

/** A text with its sewing words explained (see Term): whatever the glossary knows is underlined, the rest is left as written. */
export function Gloss({ children, passive }: { children: string; passive?: boolean }) {
  // The words are found in the language of the page.
  const language = useLanguage();
  const scope = useContext(Scope);
  const spans = useMemo(() => glossarySpans(children, scope), [children, language, scope]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {spans.map((s, i) =>
        s.term ? (
          <Term key={i} id={s.term.id} passive={passive}>
            {s.text}
          </Term>
        ) : (
          s.text
        ),
      )}
    </>
  );
}
