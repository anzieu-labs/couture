import { messages, tr } from "../i18n";

const PROBLEMS = messages({
  fr: {
    empty: "Aucun point : l'image est vide une fois le fond retiré.",
    tooLarge: (design: string, hoop: string) => `Le motif (${design} mm) dépasse le cadre de ${hoop} mm.`,
    colours: "Trop de changements de couleur.",
  },
  en: {
    empty: "No stitch: the image is empty once the background is removed.",
    tooLarge: (design: string, hoop: string) => `The design (${design} mm) is larger than the ${hoop} mm hoop.`,
    colours: "Too many colour changes.",
  },
  es: {
    empty: "Ninguna puntada: la imagen queda vacía una vez quitado el fondo.",
    tooLarge: (design: string, hoop: string) => `El motivo (${design} mm) supera el bastidor de ${hoop} mm.`,
    colours: "Demasiados cambios de color.",
  },
  de: {
    empty: "Kein Stich: Das Bild ist leer, sobald der Hintergrund entfernt ist.",
    tooLarge: (design: string, hoop: string) => `Das Motiv (${design} mm) ist größer als der Rahmen von ${hoop} mm.`,
    colours: "Zu viele Farbwechsel.",
  },
});
/**
 * A digitized plan (digitize.ts) as the machine will sew it: in 0.1 mm, centred on the hoop,
 * each path tied on and off, too-long stitches split, a jump (and a trim) between paths and a
 * colour change between threads — then the checks that it fits the machine's hoop.
 */

import type { Plan, Pt } from "./digitize";
import type { Hoop } from "./machines";
import type { Design, Stitch } from "./pes";
import type { ThreadColor } from "./threads";

/** Longest stitch written (mm): within every format's reach (DST: 12.1 mm), and shorter holds better. */
const MAX_STITCH = 7;
/** Stitches shorter than this (mm) are dropped: the needle would sew into the same hole. */
const MIN_STITCH = 0.3;
/** Tie stitches: a few tiny stitches back and forth so the thread does not unravel. */
const TIE = 0.5;
/** A machine sews well below its top speed on average (fills, turns, ties): for the time estimate. */
const AVERAGE_SPEED = 0.75;

const len = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function toward(a: Pt, b: Pt, d: number): Pt {
  const l = len(a, b) || 1;
  return [a[0] + ((b[0] - a[0]) / l) * d, a[1] + ((b[1] - a[1]) / l) * d];
}

/** A path with its ties, too-short stitches dropped and too-long ones split. */
function sewn(path: Pt[]): Pt[] {
  const clean: Pt[] = [path[0]];
  for (const p of path.slice(1)) {
    const last = clean[clean.length - 1];
    const d = len(last, p);
    if (d < MIN_STITCH) continue;
    const n = Math.ceil(d / MAX_STITCH);
    for (let i = 1; i <= n; i++) clean.push([last[0] + ((p[0] - last[0]) * i) / n, last[1] + ((p[1] - last[1]) * i) / n]);
  }
  if (clean.length < 2) return clean;
  const a = clean[0], b = clean[1];
  const z = clean[clean.length - 1], y = clean[clean.length - 2];
  const tieIn = [a, toward(a, b, TIE), a, toward(a, b, TIE), a];
  const tieOff = [z, toward(z, y, TIE), z, toward(z, y, TIE), z];
  return [...tieIn, ...clean.slice(1, -1), ...tieOff];
}

/** A jump within a colour: from where the needle leaves (`from`) to where it lands (0.1 mm, as the design's stitches). */
export type Jump = { from: { x: number; y: number }; to: { x: number; y: number } };

/**
 * The jumps within a colour: each a thread the machine carries from one path to the next, to snip by hand when it
 * cannot trim mid-colour — the summary's jumps, one by one.
 */
export function jumpsOf(design: Design): Jump[] {
  const out: Jump[] = [];
  design.stitches.forEach((st, i) => {
    const trim = design.stitches[i - 1];
    if (st.cmd === "jump" && trim?.cmd === "trim") out.push({ from: { x: trim.x, y: trim.y }, to: { x: st.x, y: st.y } });
  });
  return out;
}

/**
 * Jumps on a preview (positions already in pixels): the thread carried across, in red, `width` pixels wide, and a red
 * dot ringed in white, `r` pixels across its middle, where the needle lands.
 */
export function drawJumps(ctx: CanvasRenderingContext2D, jumps: Jump[], r: number, width: number) {
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const { from, to } of jumps) {
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
  }
  // Edged in white, to be seen on red thread or fabric too.
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = width + Math.max(1, width * 0.6);
  ctx.stroke();
  ctx.strokeStyle = JUMP_COLOR;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.fillStyle = JUMP_COLOR;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = Math.max(1, r * 0.35);
  for (const { to } of jumps) {
    ctx.beginPath();
    ctx.arc(to.x, to.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

/** The colour of a jump's mark, on the previews and their legend. */
export const JUMP_COLOR = "#e0312b";

export interface Summary {
  widthMm: number;
  heightMm: number;
  stitches: number;
  /** Jumps between paths: on a machine with no thread cutter, each leaves a thread to snip by hand. */
  jumps: number;
  colors: number;
  minutes: number;
  /** What would stop the machine from taking the file, or hurt the result. */
  problems: string[];
}

/** The design to write, and what to know about it. */
export function designOf(plan: Plan, name: string, threads: ThreadColor[], hoop: Hoop, speed: number): { design: Design; summary: Summary } {
  // Centred: the machine places a design by its centre in the hoop.
  const cx = plan.widthMm / 2, cy = plan.heightMm / 2;
  const at = (p: Pt) => ({ x: Math.round((p[0] - cx) * 10), y: Math.round((p[1] - cy) * 10) });
  const stitches: Stitch[] = [];
  let jumps = 0, count = 0;
  plan.layers.forEach((layer, li) => {
    if (li > 0) {
      // (At the centre when nothing was sewn yet: a first colour whose paths were all too small. The change is kept,
      // so that each colour's stitches stay with its thread.)
      const last = stitches[stitches.length - 1] ?? { x: 0, y: 0 };
      stitches.push({ x: last.x, y: last.y, cmd: "color" });
    }
    layer.paths.forEach((path) => {
      const pts = sewn(path).map(at);
      if (pts.length < 2) return;
      if (stitches.length && stitches[stitches.length - 1].cmd === "stitch") {
        const last = stitches[stitches.length - 1];
        stitches.push({ x: last.x, y: last.y, cmd: "trim" });
        // A jump within the colour, after a trim: a thread to snip (jumpsOf finds each).
        jumps++;
      }
      stitches.push({ ...pts[0], cmd: "jump" });
      for (const p of pts) stitches.push({ ...p, cmd: "stitch" });
      count += pts.length;
    });
  });
  if (stitches.length) {
    const last = stitches[stitches.length - 1];
    stitches.push({ x: last.x, y: last.y, cmd: "end" });
  }

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of stitches) {
    if (s.cmd !== "stitch") continue;
    x0 = Math.min(x0, s.x);
    x1 = Math.max(x1, s.x);
    y0 = Math.min(y0, s.y);
    y1 = Math.max(y1, s.y);
  }
  const widthMm = count ? (x1 - x0) / 10 : 0, heightMm = count ? (y1 - y0) / 10 : 0;
  const problems: string[] = [];
  const t = tr(PROBLEMS);
  if (!count) problems.push(t.empty);
  if (widthMm > hoop.w || heightMm > hoop.h) problems.push(t.tooLarge(`${widthMm.toFixed(1)} × ${heightMm.toFixed(1)}`, `${hoop.w} × ${hoop.h}`));
  if (threads.length > 60) problems.push(t.colours);
  const design: Design = { name, threads, stitches };
  return {
    design,
    summary: {
      widthMm,
      heightMm,
      stitches: count,
      jumps,
      colors: threads.length,
      minutes: Math.ceil(count / (speed * AVERAGE_SPEED) + threads.length * 0.5),
      problems,
    },
  };
}
