import Image from "next/image";
import { messages } from "@/lib/i18n";
import { CUT_LABELS, isWorn, type GarmentDef } from "@/lib/pattern/garments";
import { useLanguage } from "./hooks/useT";
import { Gloss } from "./Term";

/** What stands for a garment that has no picture: a piece of a pattern, or — for a thing that is not worn — a cushion. */
export function GarmentGlyph({ garment, className }: { garment: GarmentDef; className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden>
      {isWorn(garment) ? (
        <>
          <path d="M5 20 4 9l4-5h8l4 5-1 11z" />
          <circle cx="8" cy="4" r="1.2" fill="currentColor" />
          <circle cx="16" cy="4" r="1.2" fill="currentColor" />
        </>
      ) : (
        <>
          <path d="M4 5c2.5 1.4 13.5 1.4 16 0-1.4 2.5-1.4 11.5 0 14-2.5-1.4-13.5-1.4-16 0 1.4-2.5 1.4-11.5 0-14z" />
          <path d="M9 9.5c2 .8 4 .8 6 0M9 14.5c2-.8 4-.8 6 0" strokeLinecap="round" opacity=".5" />
        </>
      )}
    </svg>
  );
}

/**
 * What is being sewn, at the top of the workshop's panel, above its tabs: they are about it,
 * and which of them there are goes by it (Studio.tsx). "Changer" asks for the garment picker.
 */
export function GarmentCard({ garment, onPick }: { garment: GarmentDef; onPick: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-white/60 p-2 pr-3">
      {garment.image ? (
        <Image src={garment.image} alt="" width={48} height={64} className="h-16 w-12 shrink-0 rounded-lg bg-canvas object-cover" />
      ) : (
        <span className="grid h-16 w-12 shrink-0 place-items-center rounded-lg bg-canvas text-muted" aria-hidden>
          <GarmentGlyph garment={garment} className="size-6" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {garment.name} {garment.image && garment.cut && <span className="font-normal text-muted">· {CUT_LABELS[garment.cut].toLowerCase()}</span>}
        </p>
        <p className="truncate text-[11px] text-muted">
          <Gloss>{garment.description}</Gloss>
        </p>
      </div>
      <button
        type="button"
        onClick={onPick}
        className="shrink-0 rounded-full border border-ink px-3 py-1.5 text-xs font-medium transition-colors hover:bg-ink hover:text-white"
      >
        {T[useLanguage()]}
      </button>
    </div>
  );
}

const T = messages({ fr: "Changer", en: "Change", es: "Cambiar", de: "Ändern" });
