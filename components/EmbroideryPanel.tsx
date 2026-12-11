"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_OPTIONS, type DigitizeOptions, type Plan } from "@/lib/embroidery/digitize";
import type { DigitizeRequest, DigitizeResponse } from "@/lib/embroidery/digitize.worker";
import { pecName, writePes, type Design } from "@/lib/embroidery/pes";
import { designOf, HOOP_MM } from "@/lib/embroidery/plan";
import { BROTHER_THREADS, threadByCode, threadHex } from "@/lib/embroidery/threads";
import { RangeField } from "./RangeField";
import { Section } from "./Section";

/** Raster resolution the image is digitized at (mm a pixel): finer than a row of stitches. */
const PX_MM = 0.2;

const ANGLES = [0, 45, 90, 135];

/** The largest design offered (mm): the hoop's field, less the little the rows run past the edges. */
const MAX_SIZE = HOOP_MM - 2;

type Settings = typeof DEFAULT_OPTIONS & { size: number };

interface Picture {
  name: string;
  bitmap: ImageBitmap;
  url: string;
}

/**
 * The embroidery tab: an image of one's own made into a file the Brother SE700 sews (PES).
 * The image is sized for the machine's 100 × 100 mm hoop, its colours reduced to Brother
 * threads, and each patch filled with stitches (lib/embroidery/digitize.ts, in a worker); the
 * stitches are drawn as they will be sewn, and the file is downloaded.
 */
export function EmbroideryPanel() {
  const [picture, setPicture] = useState<Picture | null>(null);
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_OPTIONS, size: 80 });
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Threads chosen by hand, by colour (layer) index; the others are the nearest to the image's colour.
  const [chosen, setChosen] = useState<Record<number, number>>({});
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

  // The image's size in the hoop (mm), its longest side `size`.
  const dims = useMemo(() => {
    if (!picture) return null;
    const { width, height } = picture.bitmap;
    const k = settings.size / Math.max(width, height);
    return { w: width * k, h: height * k };
  }, [picture, settings.size]);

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
      const { size, ...rest } = settings;
      void size;
      const options: DigitizeOptions = { ...rest, width, height, pxMm: PX_MM };
      const req: DigitizeRequest = { id: ++requestRef.current, rgba: data, options };
      setBusy(true);
      workerRef.current!.postMessage(req, [data.buffer]);
    }, 250);
    return () => clearTimeout(timer);
  }, [picture, dims, settings]);

  const threads = useMemo(() => plan?.layers.map((l, i) => chosen[i] ?? l.thread) ?? [], [plan, chosen]);
  const built = useMemo(() => (plan && picture ? designOf(plan, pecName(baseName(picture.name)), threads) : null), [plan, picture, threads]);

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
    const bytes = writePes(built.design);
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/octet-stream" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileSafe(baseName(picture.name))}.pes`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const summary = built?.summary;
  const blocked = !built || summary!.problems.length > 0;

  return (
    <>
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
              <StitchPreview design={built?.design ?? null} picture={showImage ? picture : null} dims={dims} className="aspect-square w-full rounded-xl ring-1 ring-line" />
            </button>
            <label className="mt-2 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={showImage} onChange={(e) => setShowImage(e.target.checked)} className="accent-ink" />
              Superposer l&apos;image d&apos;origine
            </label>
          </Section>

          <Section title="Taille et points">
            <div className="space-y-4">
              <RangeField
                label="Taille (plus grand côté)"
                value={settings.size}
                min={20}
                max={MAX_SIZE}
                onChange={(size) => set({ size })}
                display={`${fmt(dims.w)} × ${fmt(dims.h)} mm`}
                ends={["2 cm", "9,8 cm (cadre SE700 : 10 cm)"]}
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
                  const t = threadByCode(threads[i]);
                  return (
                    <li key={i} className="flex items-center gap-2.5 text-xs">
                      <span className="w-4 shrink-0 tabular-nums text-muted">{i + 1}</span>
                      <span
                        className="size-6 shrink-0 rounded-full ring-1 ring-line"
                        style={{ background: `linear-gradient(135deg, rgb(${layer.rgb.join(",")}) 50%, ${threadHex(t)} 50%)` }}
                        title="Couleur de l'image / couleur du fil"
                      />
                      <select
                        value={t.code}
                        onChange={(e) => setChosen((c) => ({ ...c, [i]: Number(e.target.value) }))}
                        className="min-w-0 flex-1 rounded-md border border-line bg-white/70 px-2 py-1.5 text-xs outline-none focus:border-ink"
                        aria-label={`Fil ${i + 1}`}
                      >
                        {BROTHER_THREADS.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.code} · {b.fr}
                          </option>
                        ))}
                      </select>
                      <span className="w-14 shrink-0 text-right tabular-nums text-muted">{fmt(layer.area / 100)} cm²</span>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                Numéros de la palette Brother : la machine affiche les mêmes à chaque changement de fil.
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
              <button
                type="button"
                onClick={download}
                disabled={blocked || busy}
                className="mt-4 w-full rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white transition-opacity disabled:opacity-40"
              >
                Télécharger le fichier .PES
              </button>
              <div className="mt-3 space-y-2 text-[11px] leading-relaxed text-muted">
                <p>
                  Format PES de Brother, lu par la SE700 : motif dans le cadre de 100 × 100 mm, points de 0,3 à 7 mm, fil arrêté au début et à la fin de
                  chaque passage. Le fichier est vérifié contre pyembroidery, la référence libre du format.
                </p>
                <p>
                  Pour l&apos;envoyer à la machine : copiez-le sur la SE700 branchée en USB à l&apos;ordinateur (elle apparaît comme un disque), ou
                  envoyez-le en Wi-Fi avec Design Database Transfer ou l&apos;app Artspira de Brother.
                </p>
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
          <StitchPreview design={built?.design ?? null} picture={showImage ? picture : null} dims={dims} className="aspect-square w-[min(90vw,90vh)] rounded-2xl" />
        </div>
      )}
    </>
  );
}

const fmt = (v: number, digits = 1) => v.toLocaleString("fr-FR", { maximumFractionDigits: digits });
const baseName = (name: string) => name.replace(/\.[^.]+$/, "") || "broderie";
const fileSafe = (name: string) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_").slice(0, 40) || "broderie";

/**
 * The stitches as they will be sewn, on the 100 × 100 mm hoop: each thread in its Brother
 * colour, a little thicker than a real thread so the fill reads at this size.
 */
function StitchPreview({ design, picture, dims, className }: { design: Design | null; picture: Picture | null; dims: { w: number; h: number }; className?: string }) {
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
      const k = size / (HOOP_MM + margin * 2); // pixels a mm
      ctx.fillStyle = "#fbfaf7";
      ctx.fillRect(0, 0, size, size);
      ctx.save();
      ctx.translate(size / 2, size / 2);
      // The hoop's field, with a 1 cm grid.
      ctx.strokeStyle = "#e9e4da";
      ctx.lineWidth = 1;
      for (let mm = -50; mm <= 50; mm += 10) {
        ctx.beginPath();
        ctx.moveTo(mm * k, -50 * k);
        ctx.lineTo(mm * k, 50 * k);
        ctx.moveTo(-50 * k, mm * k);
        ctx.lineTo(50 * k, mm * k);
        ctx.stroke();
      }
      ctx.strokeStyle = "#b9b0a3";
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(-50 * k, -50 * k, HOOP_MM * k, HOOP_MM * k);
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
        ctx.strokeStyle = threadHex(threadByCode(design.threads[0]));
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
              ctx.strokeStyle = threadHex(threadByCode(design.threads[color]));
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
  }, [design, picture, dims]);
  return <canvas ref={ref} className={className} />;
}
