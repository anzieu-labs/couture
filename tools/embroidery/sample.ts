// Writes a sample design as PES and its stitches as JSON, for check.py (pyembroidery) to compare:
//   node --experimental-transform-types --import ./tools/sim-bench/register.mjs tools/embroidery/sample.ts out/
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { digitize, DEFAULT_OPTIONS } from "../../lib/embroidery/digitize";
import { writePes } from "../../lib/embroidery/pes";
import { designOf } from "../../lib/embroidery/plan";

const dir = process.argv[2] ?? "out";
mkdirSync(dir, { recursive: true });

// A white card with a red disc, a blue ring and a yellow bar: 60 × 45 mm at 0.2 mm a pixel.
const pxMm = 0.2, w = 300, h = 225;
const rgba = new Uint8ClampedArray(w * h * 4);
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    let c = [255, 255, 255];
    const d1 = Math.hypot(x - 90, y - 110), d2 = Math.hypot(x - 210, y - 110);
    if (d1 < 70) c = [220, 30, 40];
    if (d2 < 70 && d2 > 40) c = [20, 60, 170];
    if (y > 190 && y < 210 && x > 30 && x < 270) c = [250, 210, 20];
    rgba.set([...c, 255], (y * w + x) * 4);
  }

const plan = digitize(rgba, { width: w, height: h, pxMm, ...DEFAULT_OPTIONS });
const threads = plan.layers.map((l) => l.thread);
const { design, summary } = designOf(plan, "Sample", threads);
writeFileSync(join(dir, "sample.pes"), writePes(design));
writeFileSync(join(dir, "sample.json"), JSON.stringify(design));
console.log(JSON.stringify({ summary, layers: plan.layers.map((l) => ({ thread: l.thread, rgb: l.rgb, paths: l.paths.length, area: Math.round(l.area) })) }, null, 1));
