"use client";

import { messages } from "@/lib/i18n";
import { EASE_LEVELS, type EaseLevel } from "@/lib/garment/ease";
import type { TapeRound } from "@/lib/garment/tape";
import type { TapeMode, TapeReading } from "@/lib/viewer/TapeMeasure";
import { useUnits } from "./hooks/useSettings";
import { useLanguage } from "./hooks/useT";
import { RangeField } from "./RangeField";

const T = messages({
  fr: {
    title: "Mètre ruban",
    close: "Ranger le mètre ruban",
    modes: { round: "Tour", line: "Deux points" } as Record<TapeMode, string>,
    levels: { chest: "Poitrine", waist: "Taille", hips: "Hanches" } as Record<EaseLevel, string>,
    garment: "Vêtement",
    piece: "Tour",
    ease: "Aisance",
    parts: { trunk: "Corps", shoulders: "Épaules et bras", arm: "Bras", leg: "Jambe", legs: "Deux jambes", dog: "Chien", thing: "" } as Record<TapeRound["part"], string>,
    height: "Hauteur du sol",
    fromShoulder: "Depuis l'épaule",
    fromBack: "Depuis l'arrière",
    front: "devant",
    section: "Coupe du corps et du tissu à cette hauteur, vue de dessus",
    notAround: "Le tissu ne fait pas le tour du corps ici.",
    noCloth: "Le vêtement ne va pas jusqu'ici.",
    hintRound: "Cliquez sur le vêtement, ou glissez dessus, pour mesurer à cet endroit.",
    first: "Cliquez un premier point sur le vêtement.",
    second: "Cliquez le second point.",
    again: "Glissez un point pour l'ajuster, ou cliquez ailleurs pour recommencer.",
    along: "Le long du tissu",
    straight: "En ligne droite",
    apart: "Aucun tissu ne relie ces deux points.",
    posed: "Le tour se mesure mannequin debout, immobile.",
    waiting: "La mesure arrive dès que le vêtement est cousu.",
  },
  en: {
    title: "Tape measure",
    close: "Put the tape measure away",
    modes: { round: "Girth", line: "Two points" },
    levels: { chest: "Chest", waist: "Waist", hips: "Hips" },
    garment: "Garment",
    piece: "Girth",
    ease: "Ease",
    parts: { trunk: "Body", shoulders: "Shoulders and arms", arm: "Arm", leg: "Leg", legs: "Both legs", dog: "Dog", thing: "" },
    height: "Height from the floor",
    fromShoulder: "From the shoulder",
    fromBack: "From the back end",
    front: "front",
    section: "Section of the body and the fabric at this height, seen from above",
    notAround: "The fabric does not go all round the body here.",
    noCloth: "The garment does not reach here.",
    hintRound: "Click the garment, or drag along it, to measure there.",
    first: "Click a first point on the garment.",
    second: "Click the second point.",
    again: "Drag a point to adjust it, or click elsewhere to start again.",
    along: "Along the fabric",
    straight: "Straight line",
    apart: "No fabric joins these two points.",
    posed: "Girths are taken with the mannequin standing still.",
    waiting: "The measurement comes as soon as the garment is sewn.",
  },
  es: {
    title: "Cinta métrica",
    close: "Guardar la cinta métrica",
    modes: { round: "Contorno", line: "Dos puntos" },
    levels: { chest: "Pecho", waist: "Cintura", hips: "Cadera" },
    garment: "Prenda",
    piece: "Contorno",
    ease: "Holgura",
    parts: { trunk: "Cuerpo", shoulders: "Hombros y brazos", arm: "Brazo", leg: "Pierna", legs: "Ambas piernas", dog: "Perro", thing: "" },
    height: "Altura desde el suelo",
    fromShoulder: "Desde el hombro",
    fromBack: "Desde atrás",
    front: "delante",
    section: "Corte del cuerpo y de la tela a esta altura, visto desde arriba",
    notAround: "La tela no rodea el cuerpo aquí.",
    noCloth: "La prenda no llega hasta aquí.",
    hintRound: "Haz clic en la prenda, o arrastra sobre ella, para medir en ese lugar.",
    first: "Haz clic en un primer punto de la prenda.",
    second: "Haz clic en el segundo punto.",
    again: "Arrastra un punto para ajustarlo, o haz clic en otro sitio para empezar de nuevo.",
    along: "A lo largo de la tela",
    straight: "En línea recta",
    apart: "Ninguna tela une estos dos puntos.",
    posed: "El contorno se mide con el maniquí de pie y quieto.",
    waiting: "La medida aparece en cuanto la prenda está cosida.",
  },
  de: {
    title: "Maßband",
    close: "Maßband weglegen",
    modes: { round: "Umfang", line: "Zwei Punkte" },
    levels: { chest: "Brust", waist: "Taille", hips: "Hüfte" },
    garment: "Kleidungsstück",
    piece: "Umfang",
    ease: "Bewegungszugabe",
    parts: { trunk: "Körper", shoulders: "Schultern und Arme", arm: "Arm", leg: "Bein", legs: "Beide Beine", dog: "Hund", thing: "" },
    height: "Höhe über dem Boden",
    fromShoulder: "Ab der Schulter",
    fromBack: "Von hinten",
    front: "vorne",
    section: "Querschnitt von Körper und Stoff auf dieser Höhe, von oben gesehen",
    notAround: "Der Stoff umschließt den Körper hier nicht.",
    noCloth: "Das Kleidungsstück reicht nicht bis hierher.",
    hintRound: "Klicke auf das Kleidungsstück oder ziehe darüber, um dort zu messen.",
    first: "Klicke auf einen ersten Punkt des Kleidungsstücks.",
    second: "Klicke auf den zweiten Punkt.",
    again: "Ziehe einen Punkt, um ihn anzupassen, oder klicke woanders, um neu zu beginnen.",
    along: "Entlang des Stoffs",
    straight: "Gerade Linie",
    apart: "Kein Stoff verbindet diese beiden Punkte.",
    posed: "Der Umfang wird bei ruhig stehender Figur gemessen.",
    waiting: "Das Maß erscheint, sobald das Kleidungsstück genäht ist.",
  },
});

interface Props {
  mode: TapeMode;
  reading: TapeReading | null;
  onMode: (mode: TapeMode) => void;
  /** Slides the tape (TapeRound.at, m), or puts it at the chest, the waist or the hips. */
  onMove: (to: number | EaseLevel) => void;
  onClose: () => void;
}

/**
 * What the tape measure on the garment reads (lib/viewer/TapeMeasure.ts): the girths and the ease
 * at a height, with the section there, or the length between two points. Narrower where the 3D
 * view is (a phone, the 2D editor open), so that the mannequin stays in sight beside it.
 */
export function TapePanel({ mode, reading, onMode, onMove, onClose }: Props) {
  const t = T[useLanguage()];
  const u = useUnits();
  return (
    <section aria-label={t.title} className="flex w-36 flex-col gap-2 rounded-2xl border border-line bg-white/90 p-3 text-[11px] @min-[28rem]:w-44 @min-[56rem]:w-64 @min-[56rem]:gap-3 @min-[56rem]:p-4 @min-[56rem]:text-xs shadow-sm backdrop-blur">
      <div className="flex items-center justify-between">
        <h3 className="font-serif text-lg leading-none @min-[56rem]:text-xl">{t.title}</h3>
        <button type="button" onClick={onClose} aria-label={t.close} title={t.close} className="-m-2 p-2 text-muted transition-colors hover:text-ink">
          <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
      </div>
      <div role="group" aria-label={t.title} className="grid grid-cols-[auto_auto] rounded-full border border-line p-0.5 text-[10px] whitespace-nowrap @min-[28rem]:grid-cols-2 @min-[28rem]:text-[11px] @min-[56rem]:text-xs">
        {(["round", "line"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => onMode(m)} className="rounded-full py-1.5 font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-white">
            {t.modes[m]}
          </button>
        ))}
      </div>
      {!reading || reading.mode !== mode ? (
        <p className="text-muted">{t.waiting}</p>
      ) : reading.mode === "round" ? (
        "posed" in reading ? <p className="text-muted">{t.posed}</p> : <Round reading={reading} onMove={onMove} />
      ) : reading.points === 0 ? (
        <p className="text-muted">{t.first}</p>
      ) : (
        <>
          {reading.path.length > 1 && (
            <dl className="flex flex-col gap-1 tabular-nums">
              {reading.along !== null && <Row label={t.along} value={u.length(reading.along)} strong />}
              <Row label={t.straight} value={u.length(reading.straight)} strong={reading.along === null} />
            </dl>
          )}
          {reading.along === null && <p className="text-muted">{t.apart}</p>}
          <p className="text-muted">{reading.points === 1 ? t.second : t.again}</p>
        </>
      )}
    </section>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <dt className={strong ? "font-semibold" : "text-muted"}>{label}</dt>
      <dd className={strong ? "text-sm font-semibold @min-[56rem]:text-base" : ""}>{value}</dd>
    </div>
  );
}

function Round({ reading: r, onMove }: { reading: Extract<TapeReading, { from: number }>; onMove: Props["onMove"] }) {
  const t = T[useLanguage()];
  const u = useUnits();
  const levels = EASE_LEVELS.filter((l) => r.levels[l] !== undefined);
  const level = r.place.on === "trunk" ? r.place.level : undefined;
  const ease = r.garment !== null && r.body !== null ? r.garment - r.body : null;
  return (
    <>
      {levels.length > 0 && (
        <div className="flex flex-wrap gap-1 @min-[56rem]:gap-1.5">
          {levels.map((l) => (
            <button key={l} type="button" aria-pressed={level === l} onClick={() => onMove(l)} className="rounded-full border border-line px-2 py-0.5 font-medium text-muted transition-colors hover:border-ink @min-[56rem]:px-2.5 @min-[56rem]:py-1 hover:text-ink aria-pressed:border-ink aria-pressed:text-ink">
              {t.levels[l]}
            </button>
          ))}
        </div>
      )}
      <dl className="flex flex-col gap-1 tabular-nums">
        {r.garment !== null && <Row label={r.part === "thing" ? t.piece : t.garment} value={u.length(r.garment)} strong={r.part === "thing"} />}
        {r.body !== null && <Row label={t.parts[r.part]} value={u.length(r.body)} />}
        {ease !== null && r.around && <Row label={t.ease} value={`${ease >= 0 ? "+" : "−"}${u.length(Math.abs(ease))}`} strong />}
      </dl>
      {r.garment === null ? <p className="text-muted">{t.noCloth}</p> : r.body !== null && !r.around && <p className="text-muted">{t.notAround}</p>}
      <Section reading={r} />
      <RangeField
        label={r.place.on === "arm" ? t.fromShoulder : r.place.on === "dog" ? t.fromBack : t.height}
        value={(r.at - r.from) * 100}
        min={(r.range[0] - r.from) * 100}
        max={(r.range[1] - r.from) * 100}
        step={0.5}
        display={u.length((r.at - r.from) * 100, 0)}
        onChange={(cm) => onMove(cm / 100 + r.from)}
      />
      <p className="hidden text-muted @min-[56rem]:block">{t.hintRound}</p>
    </>
  );
}

/** The body and the cloth cut there, to the same scale: how far the one is from the other all round. */
function Section({ reading: { section, place } }: { reading: Extract<TapeReading, { from: number }> }) {
  const t = T[useLanguage()];
  const all = [...section.body.flat(), ...section.cloth.flatMap((c) => c.points)];
  if (!all.length) return null;
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const pad = 0.01, x = Math.min(...xs) - pad, y = Math.min(...ys) - pad, w = Math.max(...xs) + pad - x, h = Math.max(...ys) + pad - y;
  const d = (pts: [number, number][], closed: boolean) => `M${pts.map((p) => `${(p[0] * 100).toFixed(2)} ${(p[1] * 100).toFixed(2)}`).join("L")}${closed ? "Z" : ""}`;
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg viewBox={`${x * 100} ${y * 100} ${w * 100} ${h * 100}`} className="h-20 w-full @min-[56rem]:h-32" role="img" aria-label={t.section}>
        <title>{t.section}</title>
        {section.body.map((loop, i) => (
          <path key={i} d={d(loop, true)} fill="#e4d8c8" stroke="#b9a88f" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
        {section.cloth.map((c, i) => (
          <path key={i} d={d(c.points, c.closed)} fill="none" stroke="#c0643e" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      {place.on === "trunk" && <figcaption className="text-[10px] text-muted">{t.front}</figcaption>}
    </figure>
  );
}
