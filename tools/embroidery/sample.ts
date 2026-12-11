// Writes a sample design in every format, and its stitches as JSON, for check.py (pyembroidery) to compare:
//   npm run embroidery:sample
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { digitize, DEFAULT_OPTIONS } from "../../lib/embroidery/digitize";
import { FORMATS, forFormat, writeDesign, type FormatId } from "../../lib/embroidery/formats";
import { DEFAULT_MACHINE } from "../../lib/embroidery/machines";
import { designOf } from "../../lib/embroidery/plan";
import { PALETTES } from "../../lib/embroidery/threads";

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

const date = new Date(2026, 11, 11, 12, 0, 0);
for (const format of Object.keys(FORMATS) as FormatId[]) {
  const palette = FORMATS[format].palette;
  const plan = digitize(rgba, { width: w, height: h, pxMm, ...DEFAULT_OPTIONS, palette: palette ? PALETTES[palette].threads : null });
  const { design, summary } = designOf(plan, "Sample", plan.layers.map((l) => l.thread), DEFAULT_MACHINE.hoops[0], DEFAULT_MACHINE.speed);
  writeFileSync(join(dir, `sample.${format}`), writeDesign(format, design, date));
  // The stitches as written (jumps cut to the format's reach), for pyembroidery to write too.
  writeFileSync(join(dir, `sample.${format}.json`), JSON.stringify({ ...forFormat(format, design), format, palette }));
  console.log(format, `${summary.stitches} points, ${design.threads.length} fils`);
}
