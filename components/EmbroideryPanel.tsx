"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { DEFAULT_OPTIONS, type DigitizeOptions, type Plan } from "@/lib/embroidery/digitize";
import type { DigitizeRequest, DigitizeResponse } from "@/lib/embroidery/digitize.worker";
import { FORMATS, writeDesign, type FormatId } from "@/lib/embroidery/formats";
import { DEFAULT_MACHINE, machineById, MACHINES, maxSize, type Hoop } from "@/lib/embroidery/machines";
import { pecName, type Design } from "@/lib/embroidery/pes";
import { designOf } from "@/lib/embroidery/plan";
import { hexRgb, PALETTES, rgbHex, type ThreadColor } from "@/lib/embroidery/threads";
import type { EmbroideryPlacement } from "@/lib/viewer/EmbroideryDecal";
import type { GarmentViewer } from "@/lib/viewer/GarmentViewer";
import { RangeField } from "./RangeField";
import { Section } from "./Section";

/** Raster resolution the image is digitized at (mm a pixel): finer than a row of stitches. */
const PX_MM = 0.2;

const ANGLES = [0, 45, 90, 135];

/** The machine chosen, kept in this browser. */
const MACHINE_KEY = "couture.embroidery.machine";

type Settings = typeof DEFAULT_OPTIONS & { size: number };

interface Picture {
  name: string;
  bitmap: ImageBitmap;
  url: string;
}

/**
 * The embroidery tab: an image of one's own made into a file for one's embroidery machine
 * (lib/embroidery/machines.ts: Brother, Janome, Bernina, Husqvarna Viking, Pfaff, Singer).
 * The image is sized for the machine's hoop, its colours reduced to a few threads (of the
 * format's palette, when it has one), and each patch filled with stitches (lib/embroidery/digitize.ts, in a worker); the
 * stitches are drawn as they will be sewn, and the file is downloaded. The design is also sewn
 * on the garment in 3D, where it is dragged into place (lib/viewer/EmbroideryDecal.ts).
 */
export function EmbroideryPanel({ viewerRef, ready }: { viewerRef: RefObject<GarmentViewer | null>; ready: boolean }) {
  const [picture, setPicture] = useState<Picture | null>(null);
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_OPTIONS, size: 80 });
  // The machine, its hoop and the file written for it.
  const [machineId, setMachineId] = useState(DEFAULT_MACHINE.id);
  const [hoopIndex, setHoopIndex] = useState(0);
  const [formatChoice, setFormatChoice] = useState<FormatId | null>(null);
  const machine = machineById(machineId);
  const hoop: Hoop = machine.hoops[Math.min(hoopIndex, machine.hoops.length - 1)];
  const format: FormatId = formatChoice && machine.formats.includes(formatChoice) ? formatChoice : machine.formats[0];
  const paletteId = FORMATS[format].palette;
  useEffect(() => {
    const saved = localStorage.getItem(MACHINE_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this browser after mounting
    if (saved && MACHINES.some((m) => m.id === saved)) setMachineId(saved);
  }, []);
  const chooseMachine = (id: string) => {
    setMachineId(id);
    setHoopIndex(0);
    setFormatChoice(null);
    localStorage.setItem(MACHINE_KEY, id);
  };
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Threads chosen by hand, by colour (layer) index; the others are the nearest to the image's colour.
  const [chosen, setChosen] = useState<Record<number, ThreadColor>>({});
  const [showImage, setShowImage] = useState(false);
  const [large, setLarge] = useState(false);
  const set = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));

  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  useEffect(() => {
    const worker = new Worker(new URL("../lib/embroidery/digitize.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<DigitizeResponse>) => {
      if (e.data.id !== requestRef.current) return;
      setBusy(false);
      setPlan(e.data.plan);
      setChosen({});
      setError(e.data.error ?? null);
    };
    workerRef.current = worker;
    return () => worker.terminate();
  }, []);

  // The largest the image can be in the hoop, and its size there (mm), its longest side `size`.
  const largest = picture ? maxSize(hoop, picture.bitmap.width / picture.bitmap.height) : Math.min(hoop.w, hoop.h) - 2;
  const size = Math.min(settings.size, largest);
  const dims = useMemo(() => {
    if (!picture) return null;
    const { width, height } = picture.bitmap;
    const k = size / Math.max(width, height);
    return { w: width * k, h: height * k };
  }, [picture, size]);

  // Digitized again, a moment after the last change.
  useEffect(() => {
    if (!picture || !dims || !workerRef.current) return;
    const timer = setTimeout(() => {
      const width = Math.max(2, Math.round(dims.w / PX_MM)), height = Math.max(2, Math.round(dims.h / PX_MM));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(picture.bitmap, 0, 0, width, height);
      const { data } = ctx.getImageData(0, 0, width, height);
      const { size: _size, ...rest } = settings;
      void _size;
      const options: DigitizeOptions = { ...rest, width, height, pxMm: PX_MM, palette: paletteId ? PALETTES[paletteId].threads : null };
      const req: DigitizeRequest = { id: ++requestRef.current, rgba: data, options };
      setBusy(true);
      workerRef.current!.postMessage(req, [data.buffer]);
    }, 250);
    return () => clearTimeout(timer);
  }, [picture, dims, settings, paletteId]);

  const threads = useMemo(() => plan?.layers.map((l, i) => chosen[i] ?? l.thread) ?? [], [plan, chosen]);
  const built = useMemo(
    () => (plan && picture ? designOf(plan, pecName(baseName(picture.name)), threads, hoop, machine.speed) : null),
    [plan, picture, threads, hoop, machine.speed],
  );

  const open = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const bitmap = await createImageBitmap(file);
      setPicture((old) => {
        if (old) {
          old.bitmap.close();
          URL.revokeObjectURL(old.url);
        }
        return { name: file.name, bitmap, url: URL.createObjectURL(file) };
      });
    } catch {
      setError("Cette image ne peut pas être lue. Essayez un PNG ou un JPEG.");
    }
  };

  const download = () => {
    if (!built || !picture) return;
    const bytes = writeDesign(format, built.design);
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/octet-stream" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileSafe(baseName(picture.name))}.${FORMATS[format].ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // On the garment: shown, and where (null: where the middle of the view falls, once there is cloth there).
  const [onGarment, setOnGarment] = useState(true);
  const [placement, setPlacement] = useState<EmbroideryPlacement | null>(null);
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    viewer.onEmbroideryPlace = (p, done) => done && setPlacement(p);
    return () => {
      viewer.onEmbroideryPlace = undefined;
    };
  }, [ready, viewerRef]);
  useEffect(() => {
    if (!ready) return;
    const colors = threads.map((t) => rgbHex(t.rgb));
    viewerRef.current?.setEmbroidery(onGarment && built ? built.design : null, colors, size);
  }, [ready, viewerRef, built, threads, onGarment, size]);
  useEffect(() => {
    if (ready) viewerRef.current?.setEmbroideryPlacement(placement);
  }, [ready, viewerRef, placement]);

  const summary = built?.summary;
  const blocked = !built || summary!.problems.length > 0;

  const brands = [...new Set(MACHINES.map((m) => m.brand))];
  return (
    <>
      <Section title="Machine">
        <select
          value={machine.id}
          onChange={(e) => chooseMachine(e.target.value)}
          className="w-full rounded-md border border-line bg-white/70 px-2 py-2 text-sm outline-none focus:border-ink"
          aria-label="Machine à broder"
        >
          {brands.map((brand) => (
            <optgroup key={brand} label={brand}>
              {MACHINES.filter((m) => m.brand === brand).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.brand} {m.model}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {machine.hoops.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Cadre">
            {machine.hoops.map((h, i) => (
              <button
                key={h.name}
                type="button"
                onClick={() => setHoopIndex(i)}
                aria-pressed={h === hoop}
                className="rounded-full border border-line px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
              >
                {h.name}
              </button>
            ))}
          </div>
        )}
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          Cadre {machine.hoops.length > 1 ? "choisi" : "de la machine"} : {hoop.w} × {hoop.h} mm · fichier {FORMATS[format].ext.toUpperCase()} · {machine.transfer}
        </p>
      </Section>

      <Section title="Image">
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line bg-white/60 p-3 transition-colors hover:border-ink">
          {picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picture.url} alt="" className="size-14 shrink-0 rounded-lg object-contain ring-1 ring-line" />
          ) : (
            <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-white text-muted ring-1 ring-line">
              <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
                <path d="M10 13V4M6.5 7.5 10 4l3.5 3.5M4 13v2.5h12V13" />
              </svg>
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{picture ? picture.name : "Choisir une image"}</span>
            <span className="block text-[11px] text-muted">PNG, JPEG, WebP… Un logo ou un dessin aux couleurs franches donne le meilleur résultat.</span>
          </span>
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => void open(e.target.files?.[0])} />
        </label>
      </Section>

      {picture && dims && (
        <>
          <Section title="Aperçu" aside={busy ? "Calcul…" : summary ? `${fmt(summary.widthMm)} × ${fmt(summary.heightMm)} mm` : undefined}>
            <button type="button" onClick={() => setLarge(true)} className="block w-full" title="Agrandir">
              <StitchPreview design={built?.design ?? null} threads={threads} hoop={hoop} picture={showImage ? picture : null} dims={dims} className="aspect-square w-full rounded-xl ring-1 ring-line" />
            </button>
            <label className="mt-2 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={showImage} onChange={(e) => setShowImage(e.target.checked)} className="accent-ink" />
              Superposer l&apos;image d&apos;origine
            </label>
          </Section>

          <Section title="Sur le vêtement">
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={onGarment} onChange={(e) => setOnGarment(e.target.checked)} className="mt-0.5 accent-ink" />
              <span>
                <span className="font-medium">Broder sur le vêtement</span>
                <span className="block text-[11px] text-muted">Faites glisser le motif sur le vêtement en 3D pour le placer ; la taille se règle plus bas.</span>
              </span>
            </label>
            {onGarment && (
              <div className="mt-4 space-y-3">
                <RangeField
                  label="Rotation"
                  value={placement?.angle ?? 0}
                  min={-180}
                  max={180}
                  step={5}
                  disabled={!placement}
                  onChange={(angle) => placement && setPlacement({ ...placement, angle })}
                  onDoubleClick={() => placement && setPlacement({ ...placement, angle: 0 })}
                  display={`${placement?.angle ?? 0}°`}
                />
                <button
                  type="button"
                  onClick={() => setPlacement(null)}
                  className="rounded-full border border-line px-3 py-1.5 text-xs font-medium transition-colors hover:border-ink"
                >
                  Ramener au milieu de la vue
                </button>
                <p className="text-[11px] leading-relaxed text-muted">
                  La rotation ne sert qu&apos;à l&apos;aperçu : le fichier reste droit, c&apos;est le tissu qu&apos;on tourne dans le cadre.
                </p>
              </div>
            )}
          </Section>

          <Section title="Taille et points">
            <div className="space-y-4">
              <RangeField
                label="Taille (plus grand côté)"
                value={size}
                min={20}
                max={largest}
                onChange={(size) => set({ size })}
                display={`${fmt(dims.w)} × ${fmt(dims.h)} mm`}
                ends={["2 cm", `${fmt(largest / 10)} cm (cadre ${hoop.w} × ${hoop.h} mm)`]}
              />
              <RangeField
                label="Couleurs"
                value={settings.colors}
                min={1}
                max={8}
                onChange={(colors) => set({ colors })}
                display={`${settings.colors} fil${settings.colors > 1 ? "s" : ""} au plus`}
              />
              <RangeField
                label="Densité"
                value={settings.spacing}
                min={0.3}
                max={0.7}
                step={0.05}
                onChange={(spacing) => set({ spacing })}
                display={`${fmt(settings.spacing, 2)} mm entre les rangs`}
                ends={["Dense", "Léger"]}
              />
              <RangeField
                label="Longueur de point"
                value={settings.stitchLength}
                min={2}
                max={5}
                step={0.5}
                onChange={(stitchLength) => set({ stitchLength })}
                display={`${fmt(settings.stitchLength)} mm`}
              />
              <div>
                <span className="mb-1 block text-xs font-medium">Direction des rangs</span>
                <div className="inline-flex gap-1 rounded-full border border-line bg-white/60 p-1" role="group" aria-label="Direction des rangs">
                  {ANGLES.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => set({ angle: a })}
                      aria-pressed={settings.angle === a}
                      className="rounded-full px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-white"
                    >
                      {a}°
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-start gap-2 text-xs">
                <input type="checkbox" checked={settings.removeBackground} onChange={(e) => set({ removeBackground: e.target.checked })} className="mt-0.5 accent-ink" />
                <span>
                  <span className="font-medium">Ne pas broder le fond</span>
                  <span className="block text-[11px] text-muted">La couleur qui borde l&apos;image reste le tissu. Les zones transparentes ne sont jamais brodées.</span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-xs">
                <input type="checkbox" checked={settings.underlay} onChange={(e) => set({ underlay: e.target.checked })} className="mt-0.5 accent-ink" />
                <span>
                  <span className="font-medium">Sous-couche</span>
                  <span className="block text-[11px] text-muted">Des rangs légers en travers, sous le remplissage : il tient mieux le tissu et couvre mieux.</span>
                </span>
              </label>
            </div>
          </Section>

          {plan && plan.layers.length > 0 && (
            <Section title="Fils" aside="dans l'ordre de broderie">
              <ol className="space-y-2">
                {plan.layers.map((layer, i) => {
                  const t = threads[i];
                  const palette = paletteId ? PALETTES[paletteId].threads : null;
                  return (
                    <li key={i} className="flex items-center gap-2.5 text-xs">
                      <span className="w-4 shrink-0 tabular-nums text-muted">{i + 1}</span>
                      <span
                        className="size-6 shrink-0 rounded-full ring-1 ring-line"
                        style={{ background: `linear-gradient(135deg, rgb(${layer.rgb.join(",")}) 50%, ${rgbHex(t.rgb)} 50%)` }}
                        title="Couleur de l'image / couleur du fil"
                      />
                      {palette ? (
                        <select
                          value={t.code}
                          onChange={(e) => {
                            const p = palette.find((b) => b.code === Number(e.target.value))!;
                            setChosen((c) => ({ ...c, [i]: { rgb: p.rgb, code: p.code } }));
                          }}
                          className="min-w-0 flex-1 rounded-md border border-line bg-white/70 px-2 py-1.5 text-xs outline-none focus:border-ink"
                          aria-label={`Fil ${i + 1}`}
                        >
                          {palette.map((b) => (
                            <option key={b.code} value={b.code}>
                              {b.catalog ?? b.code} · {b.fr}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <label className="flex min-w-0 flex-1 items-center gap-2">
                          <input
                            type="color"
                            value={rgbHex(t.rgb)}
                            onChange={(e) => setChosen((c) => ({ ...c, [i]: { rgb: hexRgb(e.target.value) } }))}
                            className="h-7 w-10 cursor-pointer rounded border border-line bg-white/70"
                            aria-label={`Fil ${i + 1}`}
                          />
                          <span className="font-mono text-muted">{rgbHex(t.rgb)}</span>
                        </label>
                      )}
                      <span className="w-14 shrink-0 text-right tabular-nums text-muted">{fmt(layer.area / 100)} cm²</span>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                {paletteId
                  ? `Numéros de la palette ${PALETTES[paletteId].label} : la machine affiche les mêmes à chaque changement de fil.`
                  : format === "exp" || format === "dst"
                    ? "Ce format ne garde pas les couleurs : la machine s'arrête à chaque changement de fil, dans cet ordre."
                    : "Le fichier garde ces couleurs telles quelles : choisissez le fil le plus proche dans votre boîte."}
              </p>
            </Section>
          )}

          {summary && (
            <Section title="Fichier">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                <dt className="text-muted">Points</dt>
                <dd className="text-right tabular-nums">{summary.stitches.toLocaleString("fr-FR")}</dd>
                <dt className="text-muted">Changements de fil</dt>
                <dd className="text-right tabular-nums">{Math.max(0, summary.colors - 1)}</dd>
                <dt className="text-muted">Sauts (fils à couper)</dt>
                <dd className="text-right tabular-nums">{summary.jumps}</dd>
                <dt className="text-muted">Durée estimée</dt>
                <dd className="text-right tabular-nums">≈ {summary.minutes} min</dd>
              </dl>
              {summary.problems.map((p) => (
                <p key={p} className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
                  {p}
                </p>
              ))}
              {machine.formats.length > 1 && (
                <label className="mt-4 block text-xs">
                  <span className="font-medium">Format</span>
                  <select
                    value={format}
                    onChange={(e) => setFormatChoice(e.target.value as FormatId)}
                    className="mt-1 w-full rounded-md border border-line bg-white/70 px-2 py-1.5 text-xs outline-none focus:border-ink"
                  >
                    {machine.formats.map((f) => (
                      <option key={f} value={f}>
                        {FORMATS[f].label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="button"
                onClick={download}
                disabled={blocked || busy}
                className="mt-4 w-full rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white transition-opacity disabled:opacity-40"
              >
                Télécharger le fichier .{FORMATS[format].ext.toUpperCase()}
              </button>
              <div className="mt-3 space-y-2 text-[11px] leading-relaxed text-muted">
                <p>
                  Pour la {machine.brand} {machine.model} : motif dans le cadre de {hoop.w} × {hoop.h} mm, points de 0,3 à 7 mm, fil arrêté au début et
                  à la fin de chaque passage. Le fichier est vérifié contre pyembroidery, la référence libre de ces formats.
                </p>
                <p>Pour l&apos;envoyer à la machine : {machine.transfer}</p>
                <p>
                  C&apos;est une numérisation automatique, pas le travail d&apos;un numériseur : faites un essai sur une chute du même tissu, avec un
                  entoilage de broderie.
                </p>
              </div>
            </Section>
          )}
        </>
      )}

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{error}</p>}

      {large && picture && dims && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/60 p-4" onClick={() => setLarge(false)} role="dialog" aria-label="Aperçu de la broderie">
          <StitchPreview design={built?.design ?? null} threads={threads} hoop={hoop} picture={showImage ? picture : null} dims={dims} className="aspect-square w-[min(90vw,90vh)] rounded-2xl" />
        </div>
      )}
    </>
  );
}

const fmt = (v: number, digits = 1) => v.toLocaleString("fr-FR", { maximumFractionDigits: digits });
const baseName = (name: string) => name.replace(/\.[^.]+$/, "") || "broderie";
const fileSafe = (name: string) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_").slice(0, 40) || "broderie";

/**
 * The stitches as they will be sewn, on the machine's hoop: each thread in its colour, a
 * little thicker than a real thread so the fill reads at this size.
 */
function StitchPreview({
  design,
  threads,
  hoop,
  picture,
  dims,
  className,
}: {
  design: Design | null;
  threads: ThreadColor[];
  hoop: Hoop;
  picture: Picture | null;
  dims: { w: number; h: number };
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const size = Math.round(canvas.clientWidth * devicePixelRatio);
      if (!size) return;
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      const margin = 4; // mm around the hoop
      const k = size / (Math.max(hoop.w, hoop.h) + margin * 2); // pixels a mm
      const hw = hoop.w / 2, hh = hoop.h / 2;
      ctx.fillStyle = "#fbfaf7";
      ctx.fillRect(0, 0, size, size);
      ctx.save();
      ctx.translate(size / 2, size / 2);
      // The hoop's field, with a 1 cm grid.
      ctx.strokeStyle = "#e9e4da";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let mm = 0; mm <= hw; mm += 10)
        for (const x of [mm, -mm]) {
          ctx.moveTo(x * k, -hh * k);
          ctx.lineTo(x * k, hh * k);
        }
      for (let mm = 0; mm <= hh; mm += 10)
        for (const y of [mm, -mm]) {
          ctx.moveTo(-hw * k, y * k);
          ctx.lineTo(hw * k, y * k);
        }
      ctx.stroke();
      ctx.strokeStyle = "#b9b0a3";
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(-hw * k, -hh * k, hoop.w * k, hoop.h * k);
      ctx.setLineDash([]);

      if (picture) {
        ctx.globalAlpha = 0.35;
        ctx.drawImage(picture.bitmap, (-dims.w / 2) * k, (-dims.h / 2) * k, dims.w * k, dims.h * k);
        ctx.globalAlpha = 1;
      }

      if (design) {
        const s = k / 10; // the design is in 0.1 mm
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(0.6, 0.35 * k);
        let color = 0;
        let pen = false;
        const hex = (i: number) => rgbHex((threads[i] ?? design.threads[i] ?? { rgb: [0, 0, 0] }).rgb);
        ctx.strokeStyle = hex(0);
        ctx.beginPath();
        for (const st of design.stitches) {
          if (st.cmd === "stitch") {
            if (pen) ctx.lineTo(st.x * s, st.y * s);
            else ctx.moveTo(st.x * s, st.y * s);
            pen = true;
          } else {
            pen = false;
            if (st.cmd === "color") {
              ctx.stroke();
              color++;
              ctx.strokeStyle = hex(color);
              ctx.beginPath();
            }
          }
        }
        ctx.stroke();
      }
      ctx.restore();
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [design, threads, hoop, picture, dims]);
  return <canvas ref={ref} className={className} />;
}
