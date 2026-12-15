"use client";

import { useAccount } from "@/lib/account/client";
import { LOCALE, messages } from "@/lib/i18n";
import { CUSTOM_TEXTILE, drapeOf, PALETTE, TEXTILE_FIELDS, TEXTILES, textileWord, withLook, type Textile } from "@/lib/textiles/catalog";
import type { TextileColors } from "@/lib/textiles/generate";
import { RangeField } from "./RangeField";
import { Section } from "./Section";
import { Swatch } from "./Swatch";
import { Gloss } from "./Term";
import { useLanguage, useT } from "./hooks/useT";
import { textileName, textileSummary } from "./TextilePicker";

const T = messages({
  fr: {
    change: "Changer",
    mainColour: "Couleur principale",
    colour: "Couleur",
    custom: "Tissu sur mesure",
    name: "Nom",
    look: "Aspect",
    family: "Famille",
    weave: "Armure",
    composition: "Composition",
    resewn: "Le vêtement est recousu dans ce tissu à chaque changement de sa mécanique.",
    save: "Enregistrer dans mes tissus",
    update: "Mettre à jour dans mes tissus",
    copy: "Enregistrer une copie",
    saved: "Enregistré : il est en haut du choix des tissus.",
    signIn: "Connectez-vous pour enregistrer ce tissu dans vos tissus.",
    ownColour: "Couleur personnalisée",
    sheet: "Fiche technique",
    weight: "Grammage",
    thickness: "Épaisseur",
    bending: "Rigidité en flexion",
    stretch: "Élasticité",
    wale: "colonne",
    warp: "chaîne",
    course: "rangée",
    weft: "trame",
    drape: "Tombé",
    friction: "Frottement",
  },
  en: {
    change: "Change",
    mainColour: "Main colour",
    colour: "Colour",
    custom: "Custom fabric",
    name: "Name",
    look: "Look",
    family: "Family",
    weave: "Weave",
    composition: "Composition",
    resewn: "The garment is sewn again in this fabric each time its mechanics change.",
    save: "Save to my fabrics",
    update: "Update in my fabrics",
    copy: "Save a copy",
    saved: "Saved: it is at the top of the fabric picker.",
    signIn: "Sign in to save this fabric to your fabrics.",
    ownColour: "Custom colour",
    sheet: "Technical sheet",
    weight: "Weight",
    thickness: "Thickness",
    bending: "Bending rigidity",
    stretch: "Stretch",
    wale: "wale",
    warp: "warp",
    course: "course",
    weft: "weft",
    drape: "Drape",
    friction: "Friction",
  },
  es: {
    change: "Cambiar",
    mainColour: "Color principal",
    colour: "Color",
    custom: "Tela a medida",
    name: "Nombre",
    look: "Aspecto",
    family: "Familia",
    weave: "Ligamento",
    composition: "Composición",
    resewn: "La prenda se vuelve a coser con esta tela cada vez que cambia su mecánica.",
    save: "Guardar en mis telas",
    update: "Actualizar en mis telas",
    copy: "Guardar una copia",
    saved: "Guardada: está arriba del todo al elegir una tela.",
    signIn: "Inicia sesión para guardar esta tela en tus telas.",
    ownColour: "Color personalizado",
    sheet: "Ficha técnica",
    weight: "Gramaje",
    thickness: "Grosor",
    bending: "Rigidez a la flexión",
    stretch: "Elasticidad",
    wale: "columna",
    warp: "urdimbre",
    course: "pasada",
    weft: "trama",
    drape: "Caída",
    friction: "Fricción",
  },
  de: {
    change: "Ändern",
    mainColour: "Hauptfarbe",
    colour: "Farbe",
    custom: "Eigener Stoff",
    name: "Name",
    look: "Aussehen",
    family: "Familie",
    weave: "Bindung",
    composition: "Zusammensetzung",
    resewn: "Das Kleidungsstück wird jedes Mal neu in diesem Stoff genäht, wenn sich seine Mechanik ändert.",
    save: "In meinen Stoffen speichern",
    update: "In meinen Stoffen aktualisieren",
    copy: "Kopie speichern",
    saved: "Gespeichert: Er steht oben in der Stoffauswahl.",
    signIn: "Melden Sie sich an, um diesen Stoff in Ihren Stoffen zu speichern.",
    ownColour: "Eigene Farbe",
    sheet: "Datenblatt",
    weight: "Gewicht",
    thickness: "Dicke",
    bending: "Biegesteifigkeit",
    stretch: "Dehnung",
    wale: "Maschenstäbchen",
    warp: "Kette",
    course: "Maschenreihe",
    weft: "Schuss",
    drape: "Fall",
    friction: "Reibung",
  },
});

/** The custom textile; `savedId`: the one of the person's own textiles it was saved as (hooks/useMyTextiles.ts). */
type Custom = Textile & { look: string; savedId?: string };

interface Props {
  textile: Textile;
  /** The textile picker is asked for (it takes the place of the panel: Studio.tsx). */
  onPick: () => void;
  onCustom: (textile: Custom) => void;
  /** The colours of `textile` as shown. */
  colors: TextileColors;
  onColor: (key: keyof TextileColors, hex: string) => void;
}

export function TextilePanel({ textile, onPick, onCustom, colors, onColor }: Props) {
  const t = useT(T);
  return (
    <>
      {/* The textile worn: the panel is titled with it already (Studio.tsx), no heading of its own. */}
      <div>
        <div className="flex items-center gap-3 rounded-xl border border-line bg-white/60 p-2 pr-3">
          <Swatch textile={textile} colors={colors} className="size-14 shrink-0 rounded-lg ring-1 ring-line" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{textileName(textile)}</p>
            <p className="truncate text-[11px] text-muted">
              <Gloss>{textileSummary(textile)}</Gloss>
            </p>
          </div>
          <button
            type="button"
            onClick={onPick}
            className="shrink-0 rounded-full border border-ink px-3 py-1.5 text-xs font-medium transition-colors hover:bg-ink hover:text-white"
          >
            {t.change}
          </button>
        </div>
      </div>

      {textile.id === CUSTOM_TEXTILE && <CustomFields textile={textile as Custom} onChange={onCustom} />}

      <Section title={textile.secondary ? t.mainColour : t.colour}>
        <ColorPicker value={colors.primary} onChange={(hex) => onColor("primary", hex)} />
      </Section>

      {textile.secondary && colors.secondary && (
        <Section title={`${t.colour} — ${textile.secondary.label.toLowerCase()}`}>
          <ColorPicker value={colors.secondary} onChange={(hex) => onColor("secondary", hex)} />
        </Section>
      )}

      <Section title={t.sheet}>
        <TechSheet textile={textile} />
      </Section>
    </>
  );
}

const FIELD = "mt-1 w-full rounded-md border border-line bg-white/70 px-2 py-1.5 text-xs outline-none focus:border-ink";

/**
 * The user's own textile: every field of its technical sheet. Its look is borrowed from a
 * textile of the library; its mechanics — what the cloth is simulated with — are set here, and
 * the garment is sewn again in it as they change.
 */
function CustomFields({ textile: t, onChange }: { textile: Custom; onChange: (t: Custom) => void }) {
  const account = useAccount();
  const F = TEXTILE_FIELDS;
  const set = (patch: Partial<Custom>) => onChange({ ...t, ...patch });
  const text = (label: string, key: "name" | "structure" | "composition") => (
    <label className="block text-xs">
      <span className="font-medium">
        <Gloss>{label}</Gloss>
      </span>
      <input type="text" value={t[key]} maxLength={60} onChange={(e) => set({ [key]: e.target.value })} className={FIELD} />
    </label>
  );
  const tt = useT(T);
  const locale = LOCALE[useLanguage()];
  const num = (v: number, digits = 0) => v.toLocaleString(locale, { maximumFractionDigits: digits });
  // Bending rigidity: three decades, set by its exponent.
  const lo = Math.log10(F.bending.min), hi = Math.log10(F.bending.max);
  return (
    <Section title={tt.custom}>
      <div className="space-y-3.5">
        {text(tt.name, "name")}
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs">
            <span className="font-medium">{tt.look}</span>
            <select value={t.look} onChange={(e) => onChange(withLook(t, e.target.value))} className={FIELD}>
              {TEXTILES.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            <span className="font-medium">{tt.family}</span>
            <select value={t.family} onChange={(e) => set({ family: e.target.value as Textile["family"] })} className={FIELD}>
              {(["Maille", "Chaîne et trame", "Velours"] as const).map((f) => (
                <option key={f} value={f}>
                  {textileWord(f)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {text(tt.weave, "structure")}
        {text(tt.composition, "composition")}
        <RangeField label={F.weight.label} min={F.weight.min} max={F.weight.max} step={F.weight.step} value={t.weight} display={`${num(t.weight)} ${F.weight.unit}`} onChange={(weight) => set({ weight })} />
        <RangeField label={F.thickness.label} min={F.thickness.min} max={F.thickness.max} step={F.thickness.step} value={t.thickness} display={`${num(t.thickness, 2)} ${F.thickness.unit}`} onChange={(thickness) => set({ thickness })} />
        <RangeField
          label={F.bending.label}
          min={lo}
          max={hi}
          step={0.02}
          value={Math.log10(t.bending)}
          display={`${num(t.bending * 1e6, 1)} ${F.bending.unit} · ${drapeOf(t.bending)}`}
          ends={[textileWord("fluide"), textileWord("rigide")]}
          onChange={(e) => {
            const bending = Number((10 ** e).toPrecision(2));
            set({ bending, drape: drapeOf(bending) });
          }}
        />
        <RangeField label={F.warp.label} min={F.warp.min} max={F.warp.max} step={F.warp.step} value={t.stretch.warp} display={`${t.stretch.warp} ${F.warp.unit}`} onChange={(warp) => set({ stretch: { ...t.stretch, warp } })} />
        <RangeField label={F.weft.label} min={F.weft.min} max={F.weft.max} step={F.weft.step} value={t.stretch.weft} display={`${t.stretch.weft} ${F.weft.unit}`} onChange={(weft) => set({ stretch: { ...t.stretch, weft } })} />
        <RangeField label={F.friction.label} min={F.friction.min} max={F.friction.max} step={F.friction.step} value={t.friction} display={num(t.friction, 2)} onChange={(friction) => set({ friction })} />
        <p className="text-[11px] leading-relaxed text-muted">{tt.resewn}</p>
        {/* Kept on the account with the island's save button (Studio.tsx), offered again at the top of the textile picker; renamed or deleted in Ma bibliothèque. Not signed in, nothing is kept. */}
        {account.status === "guest" && <p className="text-[11px] leading-relaxed text-muted">{tt.signIn}</p>}
      </div>
    </Section>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const isCustom = !PALETTE.some((p) => p.hex.toLowerCase() === value.toLowerCase());
  return (
    <div className="flex flex-wrap items-center gap-2">
      {PALETTE.map((p) => (
        <button
          key={p.hex}
          type="button"
          title={p.name}
          aria-label={p.name}
          aria-pressed={p.hex.toLowerCase() === value.toLowerCase()}
          onClick={() => onChange(p.hex)}
          className="size-7 rounded-full ring-1 ring-black/10 transition aria-pressed:ring-2 aria-pressed:ring-ink aria-pressed:ring-offset-2 aria-pressed:ring-offset-panel"
          style={{ background: p.hex }}
        />
      ))}
      <label
        title={T[useLanguage()].ownColour}
        className={`relative size-7 cursor-pointer overflow-hidden rounded-full ring-1 ring-black/10 ${isCustom ? "ring-2 ring-ink ring-offset-2 ring-offset-panel" : ""}`}
        style={{
          background: isCustom ? value : "conic-gradient(#e0533b, #e8c33f, #6cbf5a, #3fa7d6, #7d5bd6, #d65ba8, #e0533b)",
        }}
      >
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          aria-label={T[useLanguage()].ownColour}
        />
      </label>
    </div>
  );
}

function TechSheet({ textile: t }: { textile: Textile }) {
  const language = useLanguage();
  const w = T[language], locale = LOCALE[language];
  const knit = t.family === "Maille";
  const rows: [string, string][] = [
    [w.family, textileWord(t.family)],
    [w.weave, t.structure],
    [w.composition, t.composition],
    [w.weight, `${t.weight} g/m²`],
    [w.thickness, `${t.thickness.toLocaleString(locale)} mm`],
    [w.bending, `${(t.bending * 1e6).toLocaleString(locale, { maximumFractionDigits: 1 })} µN·m`],
    [w.stretch, `${t.stretch.warp} % ${knit ? w.wale : w.warp} · ${t.stretch.weft} % ${knit ? w.course : w.weft}`],
    [w.drape, textileWord(t.drape)],
    [w.friction, t.friction.toLocaleString(locale)],
  ];
  return (
    <dl className="divide-y divide-line rounded-lg border border-line bg-white/60 text-xs">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 px-3 py-2">
          <dt className="text-muted">
            <Gloss>{k}</Gloss>
          </dt>
          <dd className="text-right font-medium first-letter:uppercase">
            <Gloss>{v}</Gloss>
          </dd>
        </div>
      ))}
    </dl>
  );
}
