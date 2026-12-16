// The embroidery digitizer's regression bench: a set of reference designs (lettering in six typefaces, crossed and
// ringed strokes, letters on an underline, a multicolour card, an illustration), each digitized and measured — stitches, jumps
// (threads to snip on a machine that does not trim mid-colour), how much of the image the stitches cover, the
// largest hole left, stitches out of the image, stitches too long or too short, running stitches laid over finished
// work (they show on top: the digitizer would rather jump), time.
//   npm run embroidery:bench            the table
//   npm run embroidery:bench -- --check against tools/embroidery/reference.json: fails on a regression
//   npm run embroidery:bench -- --update writes the reference (after a change judged good)
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { digitize, DEFAULT_OPTIONS, type DigitizeOptions, type Plan } from "../../lib/embroidery/digitize";
import { PALETTES } from "../../lib/embroidery/threads";
import { designOf } from "../../lib/embroidery/plan";
import { DEFAULT_MACHINE } from "../../lib/embroidery/machines";

const here = new URL(".", import.meta.url).pathname;
const PX_MM = 0.2;
type Image = { rgba: Uint8ClampedArray; w: number; h: number; options?: Partial<DigitizeOptions> };

/** A glyph sheet drawn in the browser (canvas, 64 px type: about 13 mm capitals at PX_MM), run-length coded greys. */
function sheet(name: string): Image {
  const text = gunzipSync(readFileSync(join(here, "fixtures", `${name}.txt.gz`))).toString();
  const [head, ...rows] = text.split("\n");
  const [w, h] = head.split(" ").map(Number);
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  rows.forEach((row, y) => {
    let x = 0;
    for (const run of row.split(" ")) {
      const [v, n] = run.split(":").map(Number);
      const grey = 255 - v * 64 - (v ? 31 : 0);
      for (let k = 0; k < n; k++, x++) rgba.fill(grey, (y * w + x) * 4, (y * w + x) * 4 + 3);
    }
  });
  return { rgba, w, h };
}

/** A shape drawn by a function of the pixel: the colour it is there, or none (white). */
function drawn(w: number, h: number, colour: (x: number, y: number) => [number, number, number] | null): Image {
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = colour(x, y);
      if (c) rgba.set(c, (y * w + x) * 4);
    }
  return { rgba, w, h };
}
const INK: [number, number, number] = [20, 20, 20];
const seg = (x: number, y: number, ax: number, ay: number, bx: number, by: number, width: number) => {
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < width / 2;
};

/** An image as the app rasterizes it (RGBA, 0.2 mm a pixel), gzipped. */
function raster(name: string, w: number, h: number, options: Partial<DigitizeOptions>): Image {
  const rgba = new Uint8ClampedArray(gunzipSync(readFileSync(join(here, "fixtures", `${name}.rgba.gz`))));
  if (rgba.length !== w * h * 4) throw new Error(`${name}.rgba.gz : ${rgba.length} octets, ${w} × ${h} attendus`);
  return { rgba, w, h, options };
}

const DESIGNS: Record<string, () => Image> = {
  "lettres Georgia": () => sheet("georgia"),
  "lettres Times": () => sheet("times"),
  "lettres Helvetica": () => sheet("helvetica"),
  "lettres Futura": () => sheet("futura"),
  "lettres Arial Black": () => sheet("arialblack"),
  "lettres Snell": () => sheet("snell"),
  "N I X": () =>
    drawn(300, 120, (x, y) =>
      (x >= 20 && x < 35 && y >= 20 && y < 100) || (x >= 75 && x < 90 && y >= 20 && y < 100) || seg(x, y, 27, 22, 82, 98, 15) ||
      (x >= 115 && x < 130 && y >= 20 && y < 100) || seg(x, y, 160, 20, 220, 100, 15) || seg(x, y, 220, 20, 160, 100, 15)
        ? INK
        : null,
    ),
  "O S": () =>
    drawn(320, 140, (x, y) => {
      const r = Math.hypot(x - 70, y - 70), r1 = Math.hypot(x - 200, y - 48), r2 = Math.hypot(x - 200, y - 92);
      return (r > 35 && r < 50) || (r1 > 15 && r1 < 29 && !(x > 200 && y > 40 && y < 60) && y < 70) || (r2 > 15 && r2 < 29 && !(x < 200 && y > 80 && y < 100) && y >= 70) ? INK : null;
    }),
  "mot souligné": () =>
    drawn(400, 140, (x, y) =>
      [30, 90, 150, 210, 270].some((cx) => (x >= cx && x < cx + 12 && y >= 20 && y < 90) || (x >= cx && x < cx + 40 && y >= 20 && y < 32)) || (y >= 90 && y < 104 && x >= 20 && x < 330) ? INK : null,
    ),
  "carte 3 couleurs": () =>
    drawn(300, 225, (x, y) => {
      const d1 = Math.hypot(x - 90, y - 110), d2 = Math.hypot(x - 210, y - 110);
      if (y > 190 && y < 210 && x > 30 && x < 270) return [250, 210, 20];
      if (d2 < 70 && d2 > 40) return [20, 60, 170];
      if (d1 < 70) return [220, 30, 40];
      return null;
    }),
  // An illustration (a grand piano: thick black outlines, keys, gold), 63 × 66 mm, with the settings it was sewn with:
  // a black patch cut into hundreds of fill sections, many small ones apart.
  "piano illustration": () =>
    raster("piano", 315, 330, { palette: PALETTES.brother.threads, colors: 4, spacing: 0.4, stitchLength: 3, satinWidth: 2, pull: 0.1, angle: 45 }),
};

interface Result {
  stitches: number;
  jumps: number;
  /** Share of the image's ink covered by thread (%). */
  coverage: number;
  /** The largest patch of ink left bare (mm²). */
  hole: number;
  /** Thread laid outside the ink, as a share of the ink (%). */
  spill: number;
  longest: number;
  /** Stitches shorter than 0.3 mm (a machine sews into the same hole). */
  tiny: number;
  /** Running stitches between two pieces laid over finished work (mm): they show on top. */
  shown: number;
  ms: number;
}

/** How the stitches lie on the image: each drawn as wide as a thread (0.4 mm), on its pixels. */
function measure(img: Image, plan: Plan): Pick<Result, "coverage" | "hole" | "spill"> {
  const { w, h, rgba } = img;
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) ink[i] = rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2] < 600 ? 1 : 0;
  const hit = new Uint8Array(w * h);
  const r = 0.2 / PX_MM;
  for (const layer of plan.layers)
    for (const path of layer.paths)
      for (let i = 1; i < path.length; i++) {
        const [ax, ay] = path[i - 1], [bx, by] = path[i];
        const n = Math.ceil(Math.hypot(bx - ax, by - ay) / (PX_MM / 2)) + 1;
        for (let k = 0; k <= n; k++) {
          const cx = (ax + ((bx - ax) * k) / n) / PX_MM, cy = (ay + ((by - ay) * k) / n) / PX_MM;
          for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
            for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
              if (x >= 0 && y >= 0 && x < w && y < h && (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) hit[y * w + x] = 1;
        }
      }
  let inkCount = 0, covered = 0, spill = 0;
  for (let i = 0; i < w * h; i++) {
    if (ink[i]) {
      inkCount++;
      if (hit[i]) covered++;
    } else if (hit[i]) spill++;
  }
  // The largest bare patch of ink (4-connected).
  const seen = new Uint8Array(w * h);
  let hole = 0;
  for (let s = 0; s < w * h; s++) {
    if (!ink[s] || hit[s] || seen[s]) continue;
    let size = 0;
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      size++;
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
        if (j >= 0 && j < w * h && ink[j] && !hit[j] && !seen[j]) {
          seen[j] = 1;
          stack.push(j);
        }
    }
    hole = Math.max(hole, size);
  }
  return { coverage: (100 * covered) / inkCount, hole: hole * PX_MM * PX_MM, spill: (100 * spill) / inkCount };
}

function run(img: Image): Result {
  const t = performance.now();
  const plan = digitize(img.rgba, { ...DEFAULT_OPTIONS, width: img.w, height: img.h, pxMm: PX_MM, palette: null, colors: 3, ...img.options });
  const ms = performance.now() - t;
  const { design, summary } = designOf(plan, "Bench", plan.layers.map((l) => l.thread), DEFAULT_MACHINE.hoops[DEFAULT_MACHINE.hoops.length - 1], DEFAULT_MACHINE.speed);
  let longest = 0, tiny = 0;
  for (let i = 1; i < design.stitches.length; i++) {
    const a = design.stitches[i - 1], b = design.stitches[i];
    if (b.cmd !== "stitch" || a.cmd === "color") continue;
    const d = Math.hypot(b.x - a.x, b.y - a.y) / 10;
    longest = Math.max(longest, d);
    if (d > 0 && d < 0.3) tiny++;
  }
  return { stitches: summary.stitches, jumps: summary.jumps, ...measure(img, plan), longest, tiny, shown: plan.shownMm ?? 0, ms };
}

const results: Record<string, Result> = {};
for (const [name, make] of Object.entries(DESIGNS)) results[name] = run(make());

const round = (r: Result) => ({
  ...r,
  coverage: +r.coverage.toFixed(1),
  hole: +r.hole.toFixed(2),
  spill: +r.spill.toFixed(1),
  longest: +r.longest.toFixed(1),
  shown: +r.shown.toFixed(1),
  ms: Math.round(r.ms),
});
const refPath = join(here, "reference.json");
const reference: Record<string, Result> = (() => {
  try {
    return JSON.parse(readFileSync(refPath, "utf8"));
  } catch {
    return {};
  }
})();

const rows = Object.entries(results).map(([name, r]) => {
  const ref = reference[name];
  const d = (k: keyof Result, digits = 0) => (ref ? ` (${r[k] - ref[k] >= 0 ? "+" : ""}${(r[k] - ref[k]).toFixed(digits)})` : "");
  return {
    motif: name,
    points: `${r.stitches}${d("stitches")}`,
    sauts: `${r.jumps}${d("jumps")}`,
    "couverture %": `${r.coverage.toFixed(1)}${d("coverage", 1)}`,
    "plus grand trou mm²": `${r.hole.toFixed(2)}${d("hole", 2)}`,
    "hors motif %": `${r.spill.toFixed(1)}${d("spill", 1)}`,
    "point max mm": r.longest.toFixed(1),
    "points < 0,3": r.tiny,
    "liaisons dessus mm": `${r.shown.toFixed(1)}${ref?.shown !== undefined ? d("shown", 1) : ""}`,
    ms: Math.round(r.ms),
  };
});
console.table(rows);

if (process.argv.includes("--update")) {
  writeFileSync(refPath, JSON.stringify(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, round(v)])), null, 2) + "\n");
  console.log("Référence mise à jour :", refPath);
}

if (process.argv.includes("--check")) {
  // What counts as worse: thread left off the design, holes, more threads to snip, stitches a machine cannot sew.
  const problems: string[] = [];
  for (const [name, r] of Object.entries(results)) {
    if (r.longest > 7.05) problems.push(`${name} : un point de ${r.longest.toFixed(1)} mm (7 mm au plus)`);
    const ref = reference[name];
    if (!ref) {
      problems.push(`${name} : pas de référence (lancer --update)`);
      continue;
    }
    if (r.coverage < ref.coverage - 1) problems.push(`${name} : couverture ${r.coverage.toFixed(1)} % (référence ${ref.coverage} %)`);
    if (r.hole > Math.max(0.5, ref.hole * 1.5)) problems.push(`${name} : trou de ${r.hole.toFixed(2)} mm² (référence ${ref.hole})`);
    if (r.jumps > ref.jumps) problems.push(`${name} : ${r.jumps} sauts (référence ${ref.jumps})`);
    if (r.spill > ref.spill + 2) problems.push(`${name} : ${r.spill.toFixed(1)} % de fil hors motif (référence ${ref.spill} %)`);
    if (r.tiny > ref.tiny + 10) problems.push(`${name} : ${r.tiny} points de moins de 0,3 mm (référence ${ref.tiny})`);
    if (ref.shown !== undefined && r.shown > ref.shown * 1.25 + 2) problems.push(`${name} : ${r.shown.toFixed(1)} mm de liaisons par-dessus le brodé (référence ${ref.shown})`);
    if (r.stitches > ref.stitches * 1.25) problems.push(`${name} : ${r.stitches} points (référence ${ref.stitches})`);
  }
  if (problems.length) {
    console.error("\nRégressions :\n- " + problems.join("\n- "));
    process.exit(1);
  }
  console.log("\nAucune régression.");
}
