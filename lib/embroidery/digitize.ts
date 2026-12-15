/**
 * An image made into embroidery: its colours reduced to a few threads (of the machine's palette),
 * each patch of colour filled with rows of stitches (a tatami fill, laid over a lighter
 * underlay that holds the fabric), in the order a machine sews them.
 *
 * This is automatic digitizing: it suits logos, drawings, flat-colour illustrations; a photo
 * comes out as a few posterized patches. No satin borders, no fine lines thinner than a row.
 *
 * Positions in mm, from the design's top-left corner; plan.ts turns the result into a file.
 */

import type { PaletteThread, ThreadColor } from "./threads";

export interface DigitizeOptions {
  /** Raster size in pixels, and how many mm a pixel is. */
  width: number;
  height: number;
  pxMm: number;
  /** Threads wanted (the background left out). */
  colors: number;
  /** Leave unstitched the colour that runs along the image's border (transparent pixels always are). */
  removeBackground: boolean;
  /** Distance between two rows of the fill (mm): the density. */
  spacing: number;
  /** Longest stitch of a row (mm). */
  stitchLength: number;
  /** Direction of the rows (degrees, 0 = horizontal). */
  angle: number;
  underlay: boolean;
  /** How far each row runs past the patch's edge (mm): the thread pulls the fabric in as it is sewn, and the edge would fall short. */
  pull: number;
  /**
   * Patches narrower than this (mm), such as the strokes of letters, are sewn as satin columns:
   * each row one stitch from edge to edge, across the stroke, the threads lying side by side
   * with no needle hole in the middle — smooth and solid. 0: every patch as a fill.
   */
  satinWidth: number;
  /** Satin columns raised: a padding of stitches across the column under its top stitches, which then stand proud and close. */
  relief: boolean;
  /** Patches smaller than this (mm²) are merged into their neighbour. */
  minArea: number;
  /**
   * The threads the colours are taken from (the format's palette: Brother's for PES, Janome's
   * for JEF), or null when the format keeps any colour (DST, EXP, VP3, XXX).
   */
  palette: PaletteThread[] | null;
}

export const DEFAULT_OPTIONS: Omit<DigitizeOptions, "width" | "height" | "pxMm" | "palette"> = {
  colors: 4,
  removeBackground: true,
  spacing: 0.4,
  stitchLength: 3.5,
  angle: 45,
  underlay: true,
  pull: 0.2,
  satinWidth: 6,
  relief: true,
  minArea: 2,
};

export type Pt = [number, number];

export interface Layer {
  /** The colour found in the image, and the thread chosen for it (the palette's closest, when there is one). */
  rgb: [number, number, number];
  thread: ThreadColor;
  /** The paths sewn without cutting the thread: between two, the thread is trimmed and the needle jumps. */
  paths: Pt[][];
  /** Area covered (mm²). */
  area: number;
}

export interface Plan {
  widthMm: number;
  heightMm: number;
  layers: Layer[];
}

// ------------------------------------------------------------------ colours

type Lab = [number, number, number];

function toLab(r: number, g: number, b: number): Lab {
  const lin = (c: number) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const R = lin(r), G = lin(g), B = lin(b);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const dist2 = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

const labCache = new WeakMap<PaletteThread, Lab>();
const labOfThread = (t: PaletteThread) => {
  let lab = labCache.get(t);
  if (!lab) labCache.set(t, (lab = toLab(...t.rgb)));
  return lab;
};

/** The palette's thread closest to a colour (Brother's Appliqué, a placement marker, left out). */
export function nearestThread(rgb: [number, number, number], palette: PaletteThread[]): PaletteThread {
  const lab = toLab(...rgb);
  let best = palette[0], bestD = Infinity;
  for (const t of palette) {
    if (t.name === "Applique") continue;
    const d = dist2(lab, labOfThread(t));
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

/** Colours closer than this (ΔE, squared) are one thread when no palette sorts them. */
const SAME_COLOR = 10 ** 2;

/** A small deterministic generator, so the same image gives the same design. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** k-means in Lab on a sample of the pixels (k-means++ seeding). */
function kmeans(samples: Lab[], k: number): Lab[] {
  const rand = rng(7);
  k = Math.min(k, samples.length);
  const centers: Lab[] = [samples[Math.floor(rand() * samples.length)]];
  const d = samples.map((s) => dist2(s, centers[0]));
  while (centers.length < k) {
    const total = d.reduce((a, b) => a + b, 0);
    if (total === 0) break;
    let r = rand() * total, i = 0;
    while (i < d.length - 1 && (r -= d[i]) > 0) i++;
    centers.push(samples[i]);
    samples.forEach((s, j) => (d[j] = Math.min(d[j], dist2(s, samples[i]))));
  }
  const assign = new Int32Array(samples.length);
  for (let iter = 0; iter < 15; iter++) {
    let moved = 0;
    samples.forEach((s, j) => {
      let best = 0, bd = Infinity;
      centers.forEach((c, ci) => {
        const dd = dist2(s, c);
        if (dd < bd) {
          bd = dd;
          best = ci;
        }
      });
      if (assign[j] !== best) moved++;
      assign[j] = best;
    });
    const sum = centers.map(() => [0, 0, 0, 0]);
    samples.forEach((s, j) => {
      const a = sum[assign[j]];
      a[0] += s[0];
      a[1] += s[1];
      a[2] += s[2];
      a[3]++;
    });
    sum.forEach((a, ci) => {
      if (a[3]) centers[ci] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]];
    });
    if (iter > 0 && moved === 0) break;
  }
  return centers;
}

// ------------------------------------------------------------------ labels

const BG = -1;

/**
 * Each pixel's colour: an index in the returned colours, or BG. The image's colours are reduced
 * by k-means, the colour along the border taken for the background, speckles smoothed away, then
 * colours that land on the same thread merged.
 */
function labelImage(rgba: Uint8ClampedArray, o: DigitizeOptions) {
  const n = o.width * o.height;
  const opaque = (i: number) => rgba[i * 4 + 3] >= 128;
  const labOf = (i: number) => toLab(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);

  const rand = rng(11);
  const sample: Lab[] = [];
  const step = Math.max(1, n / 40000);
  for (let f = 0; f < n; f += step) {
    const i = Math.min(n - 1, Math.floor(f + rand() * step));
    if (opaque(i)) sample.push(labOf(i));
  }
  if (!sample.length) return null;
  const k = Math.max(1, Math.min(12, o.colors + (o.removeBackground ? 1 : 0)));
  const centers = kmeans(sample, k);

  const labels = new Int32Array(n);
  const cache = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    if (!opaque(i)) {
      labels[i] = BG;
      continue;
    }
    const key = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
    let c = cache.get(key);
    if (c === undefined) {
      const lab = labOf(i);
      let bd = Infinity;
      c = 0;
      for (let ci = 0; ci < centers.length; ci++) {
        const dd = dist2(lab, centers[ci]);
        if (dd < bd) {
          bd = dd;
          c = ci;
        }
      }
      cache.set(key, c);
    }
    labels[i] = c;
  }

  // The background: the colour most of the border is.
  if (o.removeBackground) {
    const counts = new Map<number, number>();
    let border = 0;
    const visit = (i: number) => {
      border++;
      counts.set(labels[i], (counts.get(labels[i]) ?? 0) + 1);
    };
    for (let x = 0; x < o.width; x++) {
      visit(x);
      visit((o.height - 1) * o.width + x);
    }
    for (let y = 1; y < o.height - 1; y++) {
      visit(y * o.width);
      visit(y * o.width + o.width - 1);
    }
    let bg = BG, most = 0;
    counts.forEach((c, l) => {
      if (c > most) {
        most = c;
        bg = l;
      }
    });
    if (bg !== BG && most >= border * 0.4) for (let i = 0; i < n; i++) if (labels[i] === bg) labels[i] = BG;
  }

  const smoothed = majority(majority(labels, o.width, o.height), o.width, o.height);

  // Colours that come to the same thread are one (with no palette: colours that look the same).
  const rgbOf = centers.map((c) => labToRgb(c));
  const merged = new Map<number, number>();
  const colors: { rgb: [number, number, number]; thread: ThreadColor; lab: Lab }[] = [];
  rgbOf.forEach((rgb, ci) => {
    const t = o.palette ? nearestThread(rgb, o.palette) : null;
    const at = colors.findIndex((c) => (t ? c.thread.code === t.code : dist2(c.lab, centers[ci]) < SAME_COLOR));
    if (at >= 0) merged.set(ci, at);
    else {
      merged.set(ci, colors.length);
      colors.push({ rgb, thread: t ? { rgb: t.rgb, code: t.code } : { rgb }, lab: centers[ci] });
    }
  });
  for (let i = 0; i < n; i++) if (smoothed[i] !== BG) smoothed[i] = merged.get(smoothed[i])!;
  return { labels: smoothed, colors };
}

function labToRgb([L, a, b]: Lab): [number, number, number] {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (t: number) => (t > 6 / 29 ? t ** 3 : (108 / 841) * (t - 4 / 29));
  const X = inv(fx) * 0.95047, Y = inv(fy), Z = inv(fz) * 1.08883;
  const R = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
  const G = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
  const B = 0.0557 * X - 0.204 * Y + 1.057 * Z;
  const gam = (c: number) => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)));
  return [gam(R), gam(G), gam(B)];
}

/** Each pixel takes the label most of its 3×3 neighbourhood has (it keeps its own on a tie). */
function majority(labels: Int32Array, w: number, h: number) {
  const out = new Int32Array(labels.length);
  const seen: number[] = [], count: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      seen.length = count.length = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const l = labels[yy * w + xx];
          const at = seen.indexOf(l);
          if (at < 0) {
            seen.push(l);
            count.push(1);
          } else count[at]++;
        }
      const own = labels[y * w + x];
      let best = own, bc = count[seen.indexOf(own)];
      seen.forEach((l, i) => {
        if (count[i] > bc) {
          bc = count[i];
          best = l;
        }
      });
      out[y * w + x] = best;
    }
  return out;
}

// ------------------------------------------------------------------ patches

interface Region {
  id: number;
  label: number;
  size: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The connected patches of each colour (4-connected). Small ones are merged into the neighbour they touch most. */
function regionsOf(labels: Int32Array, w: number, h: number, minPx: number) {
  const ids = new Int32Array(labels.length).fill(-1);
  const flood = () => {
    ids.fill(-1);
    const regions: Region[] = [];
    const stack: number[] = [];
    for (let s = 0; s < labels.length; s++) {
      if (ids[s] !== -1) continue;
      const r: Region = { id: regions.length, label: labels[s], size: 0, x0: w, y0: h, x1: 0, y1: 0 };
      regions.push(r);
      ids[s] = r.id;
      stack.push(s);
      while (stack.length) {
        const i = stack.pop()!;
        const x = i % w, y = (i - x) / w;
        r.size++;
        if (x < r.x0) r.x0 = x;
        if (x > r.x1) r.x1 = x;
        if (y < r.y0) r.y0 = y;
        if (y > r.y1) r.y1 = y;
        const next = (j: number) => {
          if (ids[j] === -1 && labels[j] === r.label) {
            ids[j] = r.id;
            stack.push(j);
          }
        };
        if (x > 0) next(i - 1);
        if (x < w - 1) next(i + 1);
        if (y > 0) next(i - w);
        if (y < h - 1) next(i + w);
      }
    }
    return regions;
  };

  for (let pass = 0; pass < 3; pass++) {
    const regions = flood();
    const small = regions.filter((r) => r.label !== BG && r.size < minPx);
    if (!small.length) return { ids, regions };
    const touch = new Map<number, Map<number, number>>();
    for (let i = 0; i < labels.length; i++) {
      const r = regions[ids[i]];
      if (r.label === BG || r.size >= minPx) continue;
      const x = i % w;
      const around = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const j of around) {
        if (j < 0 || j >= labels.length || ids[j] === r.id) continue;
        const m = touch.get(r.id) ?? new Map<number, number>();
        m.set(labels[j], (m.get(labels[j]) ?? 0) + 1);
        touch.set(r.id, m);
      }
    }
    const into = new Map<number, number>();
    touch.forEach((m, id) => {
      let best = BG, bc = -1;
      m.forEach((c, l) => {
        if (c > bc) {
          bc = c;
          best = l;
        }
      });
      into.set(id, best);
    });
    for (let i = 0; i < labels.length; i++) {
      const to = into.get(ids[i]);
      if (to !== undefined) labels[i] = to;
    }
  }
  return { ids, regions: flood() };
}

// ------------------------------------------------------------------ fill

interface Row {
  v: number;
  index: number;
  runs: [number, number][];
}

/** A stack of runs, one per row, each overlapping the one before: sewn back and forth without a jump. */
type Section = { v: number; index: number; a: number; b: number }[];

/**
 * The rows of a fill of one patch, in a frame turned by `angle` (u along the rows, v across):
 * where each row is inside the patch, cut into sections.
 */
function sectionsOf(inside: (x: number, y: number) => boolean, box: [number, number, number, number], angle: number, spacing: number, du: number, inset: number): Section[] {
  const c = Math.cos(angle), s = Math.sin(angle);
  const corners: Pt[] = [
    [box[0], box[1]],
    [box[2], box[1]],
    [box[0], box[3]],
    [box[2], box[3]],
  ];
  const us = corners.map(([x, y]) => x * c + y * s), vs = corners.map(([x, y]) => -x * s + y * c);
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
  const at = (u: number, v: number) => inside(u * c - v * s, u * s + v * c);
  const rows: Row[] = [];
  // Rows on a grid shared by every patch, so neighbouring patches' rows line up.
  const first = Math.ceil(v0 / spacing);
  for (let j = first; j * spacing <= v1; j++) {
    const v = j * spacing;
    const runs: [number, number][] = [];
    let start: number | null = null;
    for (let u = u0; u <= u1 + du; u += du) {
      const isIn = u <= u1 && at(u, v);
      if (isIn && start === null) start = u;
      else if (!isIn && start !== null) {
        const a = start + inset, b = u - du - inset;
        if (b - a >= Math.max(du, inset * 2)) runs.push([a, b]);
        start = null;
      }
    }
    rows.push({ v, index: j, runs });
  }

  const sections: Section[] = [];
  let open: { run: [number, number]; section: Section }[] = [];
  const overlaps = (p: [number, number], q: [number, number]) => p[0] <= q[1] && q[0] <= p[1];
  for (const row of rows) {
    const next: typeof open = [];
    for (const run of row.runs) {
      const above = open.filter((o) => overlaps(o.run, run));
      let section: Section | null = null;
      if (above.length === 1 && row.runs.filter((r) => overlaps(above[0].run, r)).length === 1) section = above[0].section;
      if (!section) {
        section = [];
        sections.push(section);
      }
      section.push({ v: row.v, index: row.index, a: run[0], b: run[1] });
      next.push({ run, section });
    }
    open = next;
  }
  // Still in the turned frame: stitchSection lays them back in the image's.
  return sections;
}

/** The stitches of a section, entered from the end nearest `from`; positions in the image's frame. */
function stitchSection(section: Section, angle: number, stitchLength: number, from: Pt | null, satin = false): Pt[] {
  const c = Math.cos(angle), s = Math.sin(angle);
  const toXY = (u: number, v: number): Pt => [u * c - v * s, u * s + v * c];
  const options: { rows: Section; leftFirst: boolean }[] = [
    { rows: section, leftFirst: true },
    { rows: section, leftFirst: false },
    { rows: [...section].reverse(), leftFirst: true },
    { rows: [...section].reverse(), leftFirst: false },
  ];
  let pick = options[0];
  if (from) {
    let best = Infinity;
    for (const o of options) {
      const r = o.rows[0];
      const p = toXY(o.leftFirst ? r.a : r.b, r.v);
      const d = (p[0] - from[0]) ** 2 + (p[1] - from[1]) ** 2;
      if (d < best) {
        best = d;
        pick = o;
      }
    }
  }
  // Tatami: the needle points of a row fall on a grid shifted from one row to the next, so they never line up.
  const SHIFT = [0, 0.5, 0.25, 0.75];
  const minGap = Math.min(0.8, stitchLength / 3);
  const out: Pt[] = [];
  pick.rows.forEach((r, k) => {
    // A satin column zigzags: every row sewn the same way, edge to edge, so that the needle crosses
    // the column going there and coming back — no short step along an edge, which a machine drops
    // (and with it every other row). A fill goes back and forth, row after row.
    const forward = satin ? pick.leftFirst : (k % 2 === 0) === pick.leftFirst;
    const off = SHIFT[((r.index % 4) + 4) % 4] * stitchLength;
    const us: number[] = [r.a];
    // Satin: a row no longer than a stitch is one stitch, edge to edge.
    const wide = !(satin && r.b - r.a <= stitchLength);
    if (wide)
      for (let g = Math.ceil((r.a - off) / stitchLength) * stitchLength + off; g < r.b; g += stitchLength)
        if (g - r.a >= minGap && r.b - g >= minGap) us.push(g);
    us.push(r.b);
    if (!forward) us.reverse();
    // A satin row too wide for one stitch (where strokes meet): sewn there and back on the grid, half a stitch
    // apart, so that the way back is no long float across the column.
    if (satin && wide) {
      const half = stitchLength / 2;
      const back: number[] = [];
      for (let g = Math.ceil((r.a - off - half) / stitchLength) * stitchLength + off + half; g < r.b; g += stitchLength)
        if (g - r.a >= minGap && r.b - g >= minGap) back.push(g);
      if (forward) back.reverse();
      us.push(...back, forward ? r.a : r.b);
    }
    for (const u of us) out.push(toXY(u, r.v));
  });
  return out;
}

const len = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** A straight line inside the patch (checked every 0.2 mm). */
function lineInside(inside: (x: number, y: number) => boolean, a: Pt, b: Pt) {
  const n = Math.ceil(len(a, b) / 0.2);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (!inside(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false;
  }
  return true;
}

/** Running stitches from a to b (b included), about `step` mm long. */
function travel(a: Pt, b: Pt, step: number): Pt[] {
  const n = Math.max(1, Math.round(len(a, b) / step));
  return Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * (i + 1)) / n, a[1] + ((b[1] - a[1]) * (i + 1)) / n] as Pt);
}

/**
 * A way from a to b that stays inside the patch, as a few straight legs: the shortest path over
 * its pixels (8-connected), then pulled taut. Null when there is none.
 */
function routeInside(ids: Int32Array, id: number, w: number, h: number, pxMm: number, inside: (x: number, y: number) => boolean, a: Pt, b: Pt): Pt[] | null {
  if (lineInside(inside, a, b)) return [b];
  const pixel = (p: Pt) => {
    const px = Math.floor(p[0] / pxMm), py = Math.floor(p[1] / pxMm);
    // Ends sewn a little past the edge (pull compensation): the nearest pixel of the patch.
    for (let r = 0; r <= 3; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const x = px + dx, y = py + dy;
          if (x >= 0 && y >= 0 && x < w && y < h && ids[y * w + x] === id) return y * w + x;
        }
    return -1;
  };
  const from = pixel(a), to = pixel(b);
  if (from < 0 || to < 0) return null;
  const prev = new Map<number, number>([[from, -1]]);
  const queue = [from];
  for (let q = 0; q < queue.length && !prev.has(to); q++) {
    const i = queue[q];
    const x = i % w, y = (i - x) / w;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if ((!dx && !dy) || xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx;
        if (ids[j] !== id || prev.has(j)) continue;
        prev.set(j, i);
        queue.push(j);
      }
  }
  if (!prev.has(to)) return null;
  const cells: Pt[] = [];
  for (let i = to; i !== -1; i = prev.get(i)!) {
    const x = i % w;
    cells.push([(x + 0.5) * pxMm, ((i - x) / w + 0.5) * pxMm]);
  }
  cells.reverse();
  cells[cells.length - 1] = b;
  const legs: Pt[] = [];
  let here = a;
  let k = 0;
  while (k < cells.length - 1) {
    let far = k + 1;
    for (let j = cells.length - 1; j > far; j--)
      if (lineInside(inside, here, cells[j])) {
        far = j;
        break;
      }
    here = cells[far];
    legs.push(here);
    k = far;
  }
  return legs;
}

// ------------------------------------------------------------------ all of it

export function digitize(rgba: Uint8ClampedArray, o: DigitizeOptions): Plan {
  const { width: w, height: h, pxMm } = o;
  const plan: Plan = { widthMm: w * pxMm, heightMm: h * pxMm, layers: [] };
  const labelled = labelImage(rgba, o);
  if (!labelled) return plan;
  const { labels, colors } = labelled;
  const { ids, regions } = regionsOf(labels, w, h, o.minArea / (pxMm * pxMm));

  const angle = (o.angle * Math.PI) / 180;
  // Rows are pulled in by the thread as it is sewn: each runs a little past the patch's edge.
  const pull = Math.max(0, o.pull);
  const du = pxMm / 2;
  // The longest stitch a machine sews (mm): a satin column wider than that is sewn as a fill.
  const satinMax = Math.min(7 - 2 * pull, o.satinWidth);
  const ANGLES = [0, 45, 90, 135].map((d) => (d * Math.PI) / 180);
  // A satin column's rows: as embroiderers count a satin's density, from one needle point to the next on the same
  // edge — its threads, crossing there and back, lie half as far apart. Never closer than 0.35 mm: denser, the
  // needle would pierce the same hole and the column turn stiff.
  const satinRows = Math.max(0.35, o.spacing);

  const layers = colors.map((c, label) => {
    const mine = regions.filter((r) => r.label === label);
    return { rgb: c.rgb, thread: c.thread, regions: mine, area: mine.reduce((a, r) => a + r.size, 0) * pxMm * pxMm };
  });
  // Largest colours first: the details are sewn over them.
  layers.sort((a, b) => b.area - a.area);

  let at: Pt | null = null;
  for (const layer of layers) {
    if (!layer.regions.length) continue;
    const paths: Pt[][] = [];
    let path: Pt[] = [];
    const pending = [...layer.regions];
    while (pending.length) {
      // The patch nearest to where the needle is.
      let pickAt = 0;
      if (at) {
        let best = Infinity;
        pending.forEach((r, i) => {
          const cx = Math.min(Math.max(at![0], r.x0 * pxMm), (r.x1 + 1) * pxMm);
          const cy = Math.min(Math.max(at![1], r.y0 * pxMm), (r.y1 + 1) * pxMm);
          const d = (cx - at![0]) ** 2 + (cy - at![1]) ** 2;
          if (d < best) {
            best = d;
            pickAt = i;
          }
        });
      }
      const region = pending.splice(pickAt, 1)[0];
      const inside = (x: number, y: number) => {
        const px = Math.floor(x / pxMm), py = Math.floor(y / pxMm);
        return px >= 0 && py >= 0 && px < w && py < h && ids[py * w + px] === region.id;
      };
      const box: [number, number, number, number] = [region.x0 * pxMm, region.y0 * pxMm, (region.x1 + 1) * pxMm, (region.y1 + 1) * pxMm];
      const areaMm = region.size * pxMm * pxMm;

      // A narrow patch (a stroke of a letter): sewn across its narrowest way, as a satin column.
      let satin: { angle: number; sections: Section[]; mean: number } | null = null;
      if (satinMax > 0) {
        for (const a of ANGLES) {
          const sections = sectionsOf(inside, box, a, satinRows, du, -pull);
          const runs = sections.flat();
          if (!runs.length) continue;
          // Narrow on the whole, crossed the narrowest way: where the strokes meet, a wider row is split as a fill's.
          const mean = runs.reduce((m, r) => m + r.b - r.a, 0) / runs.length;
          if (mean <= satinMax && (!satin || mean < satin.mean)) satin = { angle: a, sections, mean };
        }
      }
      const fillAngle = satin ? satin.angle : angle;

      const passes: { sections: Section[]; angle: number; length: number; satin?: boolean }[] = [];
      // Underlay: light rows across the top stitches, holding the fabric flat — for a satin column,
      // a run down its length; for a fill, rows across it.
      if (o.underlay && areaMm > (satin ? 3 : 12)) {
        const ua = fillAngle + Math.PI / 2;
        passes.push({ sections: sectionsOf(inside, box, ua, satin ? 1.2 : Math.max(1.6, o.spacing * 4), du, satin ? 0.4 : 0.5), angle: ua, length: satin ? 2 : 3 });
      }
      // Padding: a zigzag across the column, a little inside its edges, that the top stitches lie over — raised and full.
      if (satin && o.relief && areaMm > 3)
        passes.push({ sections: sectionsOf(inside, box, satin.angle, 1, du, 0.5), angle: satin.angle, length: satinMax, satin: true });
      if (satin) passes.push({ sections: satin.sections, angle: satin.angle, length: satinMax + 2 * pull, satin: true });
      else passes.push({ sections: sectionsOf(inside, box, angle, o.spacing, du, -pull), angle, length: o.stitchLength });

      let fresh = true; // a new patch: never sewn to from the last one, unless next to it
      for (const pass of passes) {
        const pendingSections = pass.sections.filter((s) => s.length);
        while (pendingSections.length) {
          // The section whose nearest end is nearest.
          let si = 0;
          if (at) {
            let best = Infinity;
            pendingSections.forEach((sec, i) => {
              const ends = [sec[0], sec[sec.length - 1]];
              for (const r of ends)
                for (const u of [r.a, r.b]) {
                  const c = Math.cos(pass.angle), s = Math.sin(pass.angle);
                  const p: Pt = [u * c - r.v * s, u * s + r.v * c];
                  const d = len(p, at!);
                  if (d < best) {
                    best = d;
                    si = i;
                  }
                }
            });
          }
          const sec = pendingSections.splice(si, 1)[0];
          const pts = stitchSection(sec, pass.angle, pass.length, at, pass.satin);
          if (!pts.length) continue;
          const start = pts[0];
          const route = at && path.length && len(at, start) >= 1 && !fresh ? routeInside(ids, region.id, w, h, pxMm, inside, at, start) : null;
          if (at && path.length && (len(at, start) < 1 || route)) {
            // Running stitches inside the patch, to where the next rows start: the fill covers them.
            let from = at;
            for (const leg of route ?? []) {
              path.push(...travel(from, leg, 2.5));
              from = leg;
            }
            if (route) path.pop(); // the rows start there
          } else {
            if (path.length) paths.push(path);
            path = [];
          }
          path.push(...pts);
          at = pts[pts.length - 1];
          fresh = false;
        }
      }
    }
    if (path.length) paths.push(path);
    plan.layers.push({ rgb: layer.rgb, thread: layer.thread, paths: paths.filter((p) => p.length > 1), area: layer.area });
  }
  plan.layers = plan.layers.filter((l) => l.paths.length);
  return plan;
}
