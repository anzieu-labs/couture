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
  /** Running stitches laid over finished work between two pieces (mm, all colours): what shows on top. */
  shownMm?: number;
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

/**
 * The stitches of a section, entered from the end nearest `from`; positions in the image's frame. With `to` (where
 * the needle goes next), entered so as to end near it: the needle reaches the far start by a run under the section
 * itself, still to sew, and the section, sewn back, leaves it next to what comes after.
 */
function stitchSection(section: Section, angle: number, stitchLength: number, from: Pt | null, to?: Pt | null): Pt[] {
  const c = Math.cos(angle), s = Math.sin(angle);
  const toXY = (u: number, v: number): Pt => [u * c - v * s, u * s + v * c];
  const options: { rows: Section; leftFirst: boolean }[] = [
    { rows: section, leftFirst: true },
    { rows: section, leftFirst: false },
    { rows: [...section].reverse(), leftFirst: true },
    { rows: [...section].reverse(), leftFirst: false },
  ];
  let pick = options[0];
  if (from || to) {
    let best = Infinity;
    for (const o of options) {
      const r = o.rows[0], z = o.rows[o.rows.length - 1];
      const p = toXY(o.leftFirst ? r.a : r.b, r.v);
      // The last row runs the same way as the first when the rows are odd in number.
      const last = ((o.rows.length - 1) % 2 === 0) === o.leftFirst;
      const q = toXY(last ? z.b : z.a, z.v);
      const d = (from ? len(p, from) : 0) + (to ? 2 * len(q, to) : 0);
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
    const forward = (k % 2 === 0) === pick.leftFirst;
    const off = SHIFT[((r.index % 4) + 4) % 4] * stitchLength;
    const us: number[] = [r.a];
    for (let g = Math.ceil((r.a - off) / stitchLength) * stitchLength + off; g < r.b; g += stitchLength)
      if (g - r.a >= minGap && r.b - g >= minGap) us.push(g);
    us.push(r.b);
    if (!forward) us.reverse();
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

/** How a run between two pieces lies over each pixel of the patch: what it costs to cross it. */
export interface Ground {
  /** Thread still to be sewn there (a satin, a fill to come): a run there is hidden under it. */
  hidden: (i: number) => boolean;
  /**
   * How much a run shows there: 0 under what is still to sew; 1 over finished work, where it lies on top; a quarter
   * along the patch's outermost pixels, where it lies in the edge's needle holes, and on the bare slivers nothing covers.
   */
  shows: (i: number) => number;
}

/** The weight of a pixel crossed by a run: under what is still to come it costs nothing more than its length; over finished work, a lot. */
const HIDDEN = 1, EDGE = 6, ON_TOP = 40;
/** How much a run along a finished edge shows, against one over finished work. */
const EDGE_SHOWS = 1 / 4;

/** A min-heap of pixel indices by cost. */
class Heap {
  private items: number[] = [];
  private keys: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, key: number) {
    const it = this.items, k = this.keys;
    let i = it.length;
    it.push(item);
    k.push(key);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (k[up] <= key) break;
      it[i] = it[up];
      k[i] = k[up];
      i = up;
    }
    it[i] = item;
    k[i] = key;
  }
  pop(): [number, number] {
    const it = this.items, k = this.keys;
    const top: [number, number] = [it[0], k[0]];
    const item = it.pop()!, key = k.pop()!;
    if (it.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i, mk = key;
        if (l < it.length && k[l] < mk) {
          m = l;
          mk = k[l];
        }
        if (r < it.length && k[r] < mk) m = r;
        if (m === i) break;
        it[i] = it[m];
        k[i] = k[m];
        i = m;
      }
      it[i] = item;
      k[i] = key;
    }
    return top;
  }
}

/**
 * A way from a to b that stays inside the patch, as a few straight legs, and how much of it (mm)
 * lies on top of finished work. As embroidery software lays its travel runs: under the satin and
 * fill still to come where it can, else along bare ground (the patch's edge), over what is already
 * sewn only as a last resort. The cheapest path over the patch's pixels (8-connected), then pulled
 * taut without cutting over finished work. Null when there is none.
 */
function routeInside(
  ids: Int32Array,
  id: number,
  w: number,
  h: number,
  pxMm: number,
  inside: (x: number, y: number) => boolean,
  a: Pt,
  b: Pt,
  ground: Ground,
): { legs: Pt[]; onTop: number } | null {
  const pixelOf = (x: number, y: number) => Math.floor(y / pxMm) * w + Math.floor(x / pxMm);
  // A straight leg may cross what is hidden or bare, never what is finished.
  const clear = (x: number, y: number) => inside(x, y) && ground.shows(pixelOf(x, y)) < 1;
  /** How much of a straight leg (mm) lies on finished work. */
  const topOf = (p: Pt, q: Pt) => {
    const n = Math.ceil(len(p, q) / 0.2);
    let on = 0;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      on += ground.shows(pixelOf(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t));
    }
    return n > 0 ? (on * len(p, q)) / n : 0;
  };
  if (lineInside(clear, a, b)) return { legs: [b], onTop: topOf(a, b) };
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
  const weight = (j: number) => {
    if (ground.hidden(j)) return HIDDEN;
    const shows = ground.shows(j);
    return shows >= 1 ? ON_TOP : EDGE;
  };
  const prev = new Map<number, number>([[from, -1]]);
  const cost = new Map<number, number>([[from, 0]]);
  const heap = new Heap();
  heap.push(from, 0);
  while (heap.size) {
    const [i, c] = heap.pop();
    if (i === to) break;
    if (c > cost.get(i)!) continue;
    const x = i % w, y = (i - x) / w;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if ((!dx && !dy) || xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx;
        if (ids[j] !== id) continue;
        const cj = c + (dx && dy ? Math.SQRT2 : 1) * (j === to ? HIDDEN : weight(j));
        if (cost.has(j) && cost.get(j)! <= cj) continue;
        cost.set(j, cj);
        prev.set(j, i);
        heap.push(j, cj);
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
      if (lineInside(clear, here, cells[j])) {
        far = j;
        break;
      }
    here = cells[far];
    legs.push(here);
    k = far;
  }
  // Over finished work the legs go pixel by pixel: a point less than a stitch away is skipped when the shortcut
  // stays in the patch and shows no more than the way round it, so that no stitch is a needle's width long.
  const kept: Pt[] = [];
  let last = a;
  legs.forEach((p, i) => {
    const after = legs[i + 1];
    const skip =
      after && len(last, p) < 1 && lineInside(inside, last, after) && topOf(last, after) <= topOf(last, p) + topOf(p, after) + 0.05;
    if (!skip) {
      kept.push(p);
      last = p;
    }
  });
  // What shows, measured on the stitches as laid.
  let onTop = 0;
  kept.reduce((p, q) => ((onTop += topOf(p, q)), q), a);
  return { legs: kept, onTop };
}

// ------------------------------------------------------------------ satin along the strokes

/**
 * The middle lines of a narrow patch (the strokes of a letter), in mm: the patch thinned to a
 * line one pixel wide, cut into strokes where they meet, the little spurs of its corners left
 * out. With each pixel of the patch, how far it is from the edge (`depth`, in pixels).
 */
/** The middle line of a stroke (mm), whether it closes on itself, and which of its ends stop free (not where strokes meet). */
type Stroke = { line: Pt[]; closed: boolean; free: [boolean, boolean]; width: number };

function strokesOf(
  ids: Int32Array,
  w: number,
  region: Region,
  pxMm: number,
  widest: number,
): { strokes: Stroke[]; depthAt: (x: number, y: number) => number } | null {
  const x0 = region.x0 - 1, y0 = region.y0 - 1;
  const bw = region.x1 - region.x0 + 3, bh = region.y1 - region.y0 + 3;
  const mask = new Uint8Array(bw * bh);
  for (let y = 1; y < bh - 1; y++)
    for (let x = 1; x < bw - 1; x++) if (ids[(y + y0) * w + x + x0] === region.id) mask[y * bw + x] = 1;

  // How deep each pixel is in the patch (chamfer 3-4, in pixels).
  const depth = new Float32Array(bw * bh);
  for (let i = 0; i < depth.length; i++) depth[i] = mask[i] ? 1e9 : 0;
  const pass = (ys: number[], xs: number[], n: [number, number, number][]) => {
    for (const y of ys)
      for (const x of xs) {
        const i = y * bw + x;
        if (!mask[i]) continue;
        for (const [dx, dy, c] of n) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue;
          depth[i] = Math.min(depth[i], depth[yy * bw + xx] + c);
        }
      }
  };
  const ys = [...Array(bh).keys()], xs = [...Array(bw).keys()];
  pass(ys, xs, [[-1, 0, 3], [0, -1, 3], [-1, -1, 4], [1, -1, 4]]);
  pass([...ys].reverse(), [...xs].reverse(), [[1, 0, 3], [0, 1, 3], [1, 1, 4], [-1, 1, 4]]);
  let deepest = 0;
  for (let i = 0; i < depth.length; i++) deepest = Math.max(deepest, (depth[i] /= 3));
  // A broad patch (a block, a band wider than any column): a fill, and no need to thin it (it would take long).
  if (deepest * 2 * pxMm > widest) return null;
  /** How far a point (mm) is from the patch's edge (mm). */
  const depthAt = (x: number, y: number) => {
    const px = Math.floor(x / pxMm) - x0, py = Math.floor(y / pxMm) - y0;
    return px >= 0 && py >= 0 && px < bw && py < bh ? depth[py * bw + px] * pxMm : 0;
  };

  // Thinned (Zhang–Suen): the middle line, one pixel wide.
  const sk = mask.slice();
  const at = (x: number, y: number) => sk[y * bw + x];
  for (let changed = true; changed; ) {
    changed = false;
    for (const step of [0, 1]) {
      const off: number[] = [];
      for (let y = 1; y < bh - 1; y++)
        for (let x = 1; x < bw - 1; x++) {
          if (!at(x, y)) continue;
          const p = [at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1)];
          const b = p.reduce((a, v) => a + v, 0);
          if (b < 2 || b > 6) continue;
          let a = 0;
          for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) a++;
          if (a !== 1) continue;
          if (step === 0 ? p[0] * p[2] * p[4] || p[2] * p[4] * p[6] : p[0] * p[2] * p[6] || p[0] * p[4] * p[6]) continue;
          off.push(y * bw + x);
        }
      for (const i of off) sk[i] = 0;
      if (off.length) changed = true;
    }
  }

  // Its stair steps taken out: a pixel whose neighbours still touch one another without it goes, so that a line
  // is one pixel after another, with nothing that reads as a branch. Ends and branch points stay.
  for (let changed = true; changed; ) {
    changed = false;
    for (let y = 1; y < bh - 1; y++)
      for (let x = 1; x < bw - 1; x++) {
        if (!at(x, y)) continue;
        const near: [number, number][] = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && at(x + dx, y + dy)) near.push([dx, dy]);
        if (near.length < 2 || near.length > 3) continue;
        const reached = new Set([0]);
        for (let grew = true; grew; ) {
          grew = false;
          near.forEach((q, i) => {
            if (reached.has(i)) return;
            if ([...reached].some((j) => Math.max(Math.abs(near[j][0] - q[0]), Math.abs(near[j][1] - q[1])) === 1)) {
              reached.add(i);
              grew = true;
            }
          });
        }
        if (reached.size === near.length) {
          sk[y * bw + x] = 0;
          changed = true;
        }
      }
  }

  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  const around = (i: number) => {
    const x = i % bw, y = (i - x) / bw;
    const out: number[] = [];
    for (const [dx, dy] of N8) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < bw && yy < bh && sk[yy * bw + xx]) out.push(yy * bw + xx);
    }
    return out;
  };
  const isNode = (i: number) => around(i).length !== 2;
  const seen = new Set<string>();
  const used = new Uint8Array(bw * bh);
  const chains: number[][] = [];
  const walk = (from: number, next: number) => {
    const chain = [from, next];
    seen.add(`${from}:${next}`).add(`${next}:${from}`);
    let prev = from, here = next;
    while (!isNode(here)) {
      used[here] = 1;
      const step = around(here).find((j) => j !== prev && !seen.has(`${here}:${j}`));
      if (step === undefined) break;
      seen.add(`${here}:${step}`).add(`${step}:${here}`);
      chain.push(step);
      prev = here;
      here = step;
    }
    chains.push(chain);
  };
  for (let i = 0; i < sk.length; i++) if (sk[i] && isNode(i)) for (const j of around(i)) if (!seen.has(`${i}:${j}`)) walk(i, j);
  // Loops with no end (an "o"): from anywhere on them.
  for (let i = 0; i < sk.length; i++)
    if (sk[i] && !used[i] && !isNode(i)) {
      const [j] = around(i);
      walk(i, j);
      used[i] = 1;
    }

  const toMm = (i: number): Pt => {
    const x = i % bw, y = (i - x) / bw;
    return [(x + x0 + 0.5) * pxMm, (y + y0 + 0.5) * pxMm];
  };
  const strokes: Stroke[] = [];
  const touch = (i: number, j: number) => {
    const xi = i % bw, xj = j % bw;
    return Math.max(Math.abs(xi - xj), Math.abs((i - xi) / bw - (j - xj) / bw)) <= 1;
  };
  // The strokes kept: not a spur — a branch from a corner, ending free, that stays within the round the patch makes
  // where it starts (a serif is longer than that, and is kept) —, not a step between two branch points side by side.
  const kept = chains.filter((chain) => {
    const ends = [chain[0], chain[chain.length - 1]];
    const free = ends.filter((e) => around(e).length === 1).length;
    if (free === 1 && chains.length > 1) {
      const root = around(ends[0]).length === 1 ? ends[1] : ends[0];
      if (chain.length <= depth[root] * 1.25 + 1) return false;
    }
    return chain.length > 3 || free > 0;
  });
  // Where strokes cross (an "X", a "+"), the two that carry on in each other's line are made one: its satin runs on
  // through the crossing and covers it, instead of each arm stopping short of the middle and leaving it bare.
  const near = (a: number, b: number) => Math.abs((a % bw) - (b % bw)) <= 3 && Math.abs(Math.floor(a / bw) - Math.floor(b / bw)) <= 3;
  const heading = (chain: number[], fromStart: boolean): Pt => {
    const a = fromStart ? chain[0] : chain[chain.length - 1];
    const b = chain[fromStart ? Math.min(chain.length - 1, 8) : Math.max(0, chain.length - 9)];
    const dx = (b % bw) - (a % bw), dy = Math.floor(b / bw) - Math.floor(a / bw);
    const l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  };
  const widthOf = (chain: number[]) => {
    const ws = chain.map((i) => depth[i]).sort((a, b) => a - b);
    return ws[Math.floor(ws.length * 0.85)];
  };
  for (;;) {
    // Of every two ends at the same crossing (a branch point, three strokes or more), the pair most in line
    // with each other, and as wide: those two become one — the next pair is looked for afresh.
    let best = -0.75, pick: { i: number; si: boolean; j: number; sj: boolean } | null = null;
    for (let i = 0; i < kept.length; i++)
      for (const si of [true, false]) {
        const ei = si ? kept[i][0] : kept[i][kept[i].length - 1];
        if (around(ei).length < 3) continue;
        const hi = heading(kept[i], si);
        for (let j = i + 1; j < kept.length; j++)
          for (const sj of [true, false]) {
            const ej = sj ? kept[j][0] : kept[j][kept[j].length - 1];
            if (!near(ei, ej) || around(ej).length < 3) continue;
            const wi = widthOf(kept[i]), wj = widthOf(kept[j]);
            if (Math.abs(wi - wj) > 0.5 * Math.max(wi, wj)) continue;
            const hj = heading(kept[j], sj);
            const dot = hi[0] * hj[0] + hi[1] * hj[1];
            if (dot < best) {
              best = dot;
              pick = { i, si, j, sj };
            }
          }
      }
    if (!pick) break;
    const { i, si, j, sj } = pick;
    // The bend each makes towards the crossing (about the stroke's half width) left out: the line runs straight across it.
    const cut = (chain: number[], atStart: boolean) => {
      const node = atStart ? chain[0] : chain[chain.length - 1];
      const k = Math.min(Math.round(depth[node]), Math.floor(chain.length / 3));
      return atStart ? chain.slice(k) : chain.slice(0, chain.length - k);
    };
    const a = si ? [...cut(kept[i], true)].reverse() : cut(kept[i], false);
    const b = sj ? cut(kept[j], true) : [...cut(kept[j], false)].reverse();
    const merged = a[a.length - 1] === b[0] ? [...a, ...b.slice(1)] : [...a, ...b];
    kept.splice(j, 1);
    kept.splice(i, 1);
    kept.push(merged);
  }
  // An end is free (carried on to the patch's edge) when no other stroke kept starts there: a stem whose serifs
  // were spurs runs to the top of the letter.
  // Whether another kept stroke passes within 2 pixels of an end: anywhere along it, not only at its ends (a "T").
  const owner = new Map<number, number>();
  kept.forEach((c, j) => c.forEach((i) => owner.set(i, j)));
  const meets = (e: number, self: number) => {
    const x = e % bw, y = (e - x) / bw;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const j = owner.get((y + dy) * bw + x + dx);
        if (j !== undefined && j !== self) return true;
      }
    return false;
  };
  kept.forEach((chain, k) => {
    const ends = [chain[0], chain[chain.length - 1]];
    // A ring (an "o"): its ends touch, and nothing else hangs on them.
    const closed = chain.length > 4 && !ends.some(isNode) && touch(ends[0], ends[1]);
    // Its width, as most of it is (a wider meeting point or serif on it does not count).
    const widths = chain.map((i) => depth[i] * 2 * pxMm).sort((a, b) => a - b);
    const width = widths[Math.floor(widths.length * 0.85)];
    strokes.push({ line: chain.map(toMm), closed, free: ends.map((e) => around(e).length === 1 || !meets(e, k)) as [boolean, boolean], width });
  });
  // Every stroke a spur (a small "+" or "*"): the longest one kept, the others are sewn over by its rows.
  if (!strokes.length && chains.length) {
    const longest = chains.reduce((a, b) => (b.length > a.length ? b : a));
    strokes.push({ line: longest.map(toMm), closed: false, free: [true, true], width: [...longest.map((i) => depth[i] * 2 * pxMm)].sort((a, b) => a - b)[Math.floor(longest.length * 0.85)] });
  }
  return { strokes, depthAt };
}

/** A line taken at even steps along it (mm). */
function resample(line: Pt[], step: number): Pt[] {
  const out: Pt[] = [line[0]];
  let carry = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const l = len(a, b);
    let d = step - carry;
    while (d <= l) {
      out.push([a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l]);
      d += step;
    }
    carry = l - (d - step);
  }
  if (len(out[out.length - 1], line[line.length - 1]) > step * 0.3) out.push(line[line.length - 1]);
  return out;
}

/** The two edges of the patch across a point of its middle line, at right angles to it (mm). Null when the point is out of it. */
function across(inside: (x: number, y: number) => boolean, p: Pt, n: Pt, reach: number, du: number): [Pt, Pt] | null {
  if (!inside(p[0], p[1])) return null;
  const edge = (sign: number): number => {
    let d = 0;
    while (d < reach && inside(p[0] + n[0] * sign * (d + du), p[1] + n[1] * sign * (d + du))) d += du;
    return d;
  };
  const a = edge(1), b = edge(-1);
  return [
    [p[0] + n[0] * a, p[1] + n[1] * a],
    [p[0] - n[0] * b, p[1] - n[1] * b],
  ];
}

/** The pixels of a patch its satin rows cover: each row drawn `radius` (mm) to either side of its line. */
function covered(ids: Int32Array, w: number, h: number, region: Region, pxMm: number, rows: [Pt, Pt][], radius: number): Set<number> {
  const hit = new Set<number>();
  const r = Math.round(radius / pxMm);
  for (const [a, b] of rows) {
    const n = Math.ceil(len(a, b) / (pxMm / 2)) + 1;
    for (let i = 0; i <= n; i++) {
      const cx = Math.floor((a[0] + ((b[0] - a[0]) * i) / n) / pxMm), cy = Math.floor((a[1] + ((b[1] - a[1]) * i) / n) / pxMm);
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const x = cx + dx, y = cy + dy;
          if (x >= 0 && y >= 0 && x < w && y < h && ids[y * w + x] === region.id) hit.add(y * w + x);
        }
    }
  }
  return hit;
}

/**
 * A stroke sewn in satin: its stitches always at right angles to its middle line, turning with
 * it (an "o", an "S"), each from one edge to the other and a little past (`pull`). On the inside
 * of a tight turn, where the needle points would pile up, every other stitch is cut short.
 * Under it, a run along the middle (underlay) and a zigzag inside its edges (relief).
 */
function satinStroke(
  inside: (x: number, y: number) => boolean,
  depthAt: (x: number, y: number) => number,
  stroke: Stroke,
  o: { spacing: number; pull: number; reach: number; underlay: boolean; relief: boolean; du: number },
) {
  const line = stroke.closed ? [...stroke.line, stroke.line[0]] : stroke.line;
  // The middle line, smoothed, carried on to the patch's end where it stops short of it.
  const smooth = resample(line, 0.25).map((p, i, all) => {
    const near = all.slice(Math.max(0, i - 3), i + 4);
    return [near.reduce((s, q) => s + q[0], 0) / near.length, near.reduce((s, q) => s + q[1], 0) / near.length] as Pt;
  });
  // Where strokes meet, the middle line bends towards the meeting point and the rows would fan out: its last
  // stretch, about the stroke's half width, is laid straight again, on in the stroke's own direction.
  const straightened = [0, 0];
  if (!stroke.closed)
    for (const end of [0, 1] as const) {
      if (stroke.free[end] || smooth.length < 4) continue;
      const tip = end ? smooth[smooth.length - 1] : smooth[0];
      const keep = depthAt(tip[0], tip[1]) * 0.9;
      while (smooth.length > 3 && len(end ? smooth[smooth.length - 1] : smooth[0], tip) < keep) {
        if (end) smooth.pop();
        else smooth.shift();
      }
      straightened[end] = len(end ? smooth[smooth.length - 1] : smooth[0], tip);
    }
  if (smooth.length < 2) return null;
  const extend = (end: Pt, before: Pt, most = o.reach): Pt[] => {
    const l = len(before, end) || 1;
    const t: Pt = [(end[0] - before[0]) / l, (end[1] - before[1]) / l];
    const out: Pt[] = [];
    for (let d = 0.2; d < most; d += 0.2) {
      const p: Pt = [end[0] + t[0] * d, end[1] + t[1] * d];
      if (!inside(p[0], p[1])) break;
      out.push(p);
    }
    return out;
  };
  const k = Math.min(3, smooth.length - 1);
  // A ring is not carried on past its ends: they meet, and the satin would lie twice there.
  const full = stroke.closed
    ? smooth
    : [
        ...extend(smooth[0], smooth[k], stroke.free[0] ? o.reach : straightened[0]).reverse(),
        ...smooth,
        ...extend(smooth[smooth.length - 1], smooth[smooth.length - 1 - k], stroke.free[1] ? o.reach : straightened[1]),
      ];
  const tangentAt = (pts: Pt[], i: number): Pt => {
    const a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 2)];
    const l = len(a, b) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  const rows = (step: number, inset: number, pastEdge: number) => {
    const pts = resample(full, step);
    const out: [Pt, Pt][] = [];
    const at: number[] = []; // where each row crosses the middle line (its index in pts)
    pts.forEach((p, i) => {
      const t = tangentAt(pts, i);
      const n: Pt = [-t[1], t[0]];
      // Each side no farther than the stroke is deep here (and half a stitch at most): where strokes meet, a row
      // does not run on along the other one.
      const ends = across(inside, p, n, Math.min(o.reach / 2, depthAt(p[0], p[1]) * 1.25 + 0.3), o.du);
      if (!ends) return;
      const [a, b] = ends.map((e) => {
        const d = len(p, e);
        const keep = Math.max(0, d - inset + pastEdge) / (d || 1);
        return [p[0] + (e[0] - p[0]) * keep, p[1] + (e[1] - p[1]) * keep] as Pt;
      });
      if (len(a, b) < 0.3) return;
      out.push([a, b]);
      at.push(i);
    });
    return { rows: out, at, middle: pts };
  };
  // The top stitches, with the inside of tight turns thinned: a needle point too close to the last one on its edge is drawn in.
  const topRows = rows(o.spacing, 0, o.pull);
  const top = topRows.rows;
  for (let i = 1; i < top.length; i++)
    for (const side of [0, 1] as const) {
      const prev = top[i - 1][side], here = top[i][side], other = top[i][1 - side];
      if (len(prev, here) < 0.15 && i % 2) top[i][side] = [here[0] + (other[0] - here[0]) * 0.35, here[1] + (other[1] - here[1]) * 0.35];
    }
  if (!top.length) return null;
  // Always from the same edge to the other: the way back crosses the column too, and no short step is left along an edge.
  // Where rows are missing (the stroke too thin there), the needle goes along the middle to the next one: no long
  // stitch across.
  const zigzag = ({ rows: r, at, middle }: { rows: [Pt, Pt][]; at: number[]; middle: Pt[] }) =>
    r.flatMap(([a, b], i) => {
      const gap = i > 0 && at[i] - at[i - 1] > 3 ? middle.slice(at[i - 1] + 1, at[i]).filter((_, j) => j % 3 === 0) : [];
      return [...gap, a, b];
    });
  const run = resample(full, 2);
  const pad = o.relief ? rows(1, 0.4, 0) : null;
  return {
    satin: true as const,
    /** The top stitches, edge to edge (mm). */
    rows: top,
    ends: [full[0], full[full.length - 1]] as Pt[],
    /**
     * Sewn from the end nearest `from`: the run there and back as underlay and padding, then the satin.
     * Where an end of it runs into a stroke already sewn (`done`: a point lies on finished satin), its rows
     * stop a little way in rather than pile a second column on the first: the lump a junction makes. `ahead`:
     * whether something else still to sew lies near a point.
     */
    stitch(from: Pt | null, done?: (p: Pt) => boolean, ahead?: (p: Pt) => boolean): Pt[] {
      // How far along the middle line (mm) the rows kept start and stop.
      let lo = -Infinity, hi = Infinity;
      if (done && !stroke.closed) {
        const onDone = ([a, b]: [Pt, Pt]) => [0.1, 0.3, 0.5, 0.7, 0.9].every((t) => done([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]));
        let first = 0, last = top.length - 1;
        while (first <= last && onDone(top[first])) first++;
        while (last >= first && onDone(top[last])) last--;
        // A whole column over finished work (a stroke inside another): sewn whole, as it was.
        if (first <= last) {
          // A few rows into the finished one are kept, so that the two hold together with no gap.
          first = Math.max(0, first - OVERLAP_ROWS);
          last = Math.min(top.length - 1, last + OVERLAP_ROWS);
          if (first > 0) lo = topRows.at[first] * o.spacing;
          if (last < top.length - 1) hi = topRows.at[last] * o.spacing;
        }
      }
      const within = (d: number) => d >= lo - 0.01 && d <= hi + 0.01;
      const keep = (r: { rows: [Pt, Pt][]; at: number[]; middle: Pt[] }, step: number) => {
        const idx = r.at.map((a, i) => (within(a * step) ? i : -1)).filter((i) => i >= 0);
        return { rows: idx.map((i) => r.rows[i]), at: idx.map((i) => r.at[i]), middle: r.middle };
      };
      // The run's points lie every 2 mm along the line, its last one at the line's end.
      const fullLength = full.reduce((m, p, i) => (i ? m + len(full[i - 1], p) : 0), 0);
      const runKept = run.filter((_, i) => within(i === run.length - 1 ? fullLength : i * 2));
      const forward = !from || len(from, full[0]) <= len(from, full[full.length - 1]);
      const fwd = <T,>(xs: T[]) => (forward ? xs : [...xs].reverse());
      const topKept = keep(topRows, o.spacing);
      const padKept = pad ? keep(pad, 1) : null;
      // A stroke whose far end leads nowhere still to sew, entered where something still is (the arm of an E, the leg
      // of a K, a letter hanging from an underline): sewn out and back, so that the needle ends where it came in, next
      // to what is left, not stranded at the tip with finished satin all around. Its underlay then walks out along one
      // edge and back along the other.
      const [entry, exit] = forward ? [full[0], full[full.length - 1]] : [full[full.length - 1], full[0]];
      const dead = !stroke.closed && !!ahead && !ahead(exit) && ahead(entry);
      if (dead && o.underlay && padKept?.rows.length && topKept.rows.length > 2) {
        const edge = (t: number) => resample(topKept.rows.map(([a, b]) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as Pt), 2);
        // Out along one edge and back along the other, the padding out, the satin back.
        return [...fwd(edge(0.25)), ...fwd(edge(0.75)).reverse(), ...fwd(zigzag(padKept)), ...fwd(zigzag(topKept)).reverse()];
      }
      const layers: Pt[][] = [];
      if (o.underlay && runKept.length > 1) layers.push(runKept);
      if (padKept?.rows.length) layers.push(zigzag(padKept));
      layers.push(zigzag(topKept));
      // The first layer from the end nearest the needle, each next one back the other way: the satin starts where the last ended.
      const out: Pt[] = [];
      let dir = true;
      for (const l of layers) {
        out.push(...(dir ? fwd(l) : [...fwd(l)].reverse()));
        dir = !dir;
      }
      return out;
    },
  };
}

/** Rows of a satin kept over the stroke it runs into (about 0.7 mm at the usual density): they tie the two together. */
const OVERLAP_ROWS = 2;

/**
 * Of a run between two pieces, how much (mm) may lie over finished work: a stitch or two out of the last piece's edge,
 * sunk in it. Longer, the thread is tied off and the needle jumps. A run along an edge or bare ground counts a quarter
 * of its length: up to about 6 mm, not a whole outline traced in thread.
 */
const MAX_ON_TOP = 1.5;

/** How many of the pieces nearest the needle are tried for a hidden run before it jumps to the nearest. */
const CANDIDATES = 4;

/**
 * The satin strokes of a patch in the order embroiderers sew joined strokes: a walk from the trunk (the stroke most
 * others hang on), each stroke sewn only once the strokes that hang on it are (an arm before the stem it springs from, the
 * letters before the underline that joins them). The needle then reaches each next stroke by a run laid under a
 * stroke still to sew, and sews each one on its way back: no run crosses finished satin, no stroke leaves it stranded.
 * Two strokes hang together where their stitches meet.
 */
function branchesFirst<P extends { ends: Pt[] }>(strokes: P[], cover: Map<P, number[]>, at: Pt | null, w: number, h: number, pxMm: number): P[] {
  const n = strokes.length;
  const owners = new Map<number, number[]>();
  strokes.forEach((s, k) => {
    for (const i of cover.get(s) ?? []) {
      const o = owners.get(i);
      if (!o) owners.set(i, [k]);
      else if (o[o.length - 1] !== k) o.push(k);
    }
  });
  // Which strokes meet: they share pixels.
  const near: number[][] = strokes.map(() => []);
  owners.forEach((o) => {
    for (let a = 0; a < o.length; a++)
      for (let b = a + 1; b < o.length; b++) {
        if (near[o[a]].includes(o[b])) continue;
        near[o[a]].push(o[b]);
        near[o[b]].push(o[a]);
      }
  });
  const ends = (k: number) => strokes[k].ends;
  const sets = strokes.map((st) => new Set(cover.get(st)));
  /** How far (pixels, up to 15) a point is from what stroke k covers. */
  const reach = (k: number, p: Pt) => {
    const px = Math.floor(p[0] / pxMm), py = Math.floor(p[1] / pxMm);
    for (let r = 0; r <= 15; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const x = px + dx, y = py + dy;
          if (Math.max(Math.abs(dx), Math.abs(dy)) === r && x >= 0 && x < w && y >= 0 && y < h && sets[k].has(y * w + x)) return r;
        }
    return 16;
  };
  /**
   * Where piece b meets piece a: b's end on a (the foot of an arm on its stem, wherever along the stem). A fill's
   * section is judged by its first row's two ends: sections are cut row after row, and one starts right under the
   * section it splits from.
   */
  const junctions = new Map<number, Pt>();
  const junction = (a: number, b: number): Pt => {
    let j = junctions.get(a * n + b);
    if (!j) {
      let best = Infinity;
      // (The last row's ends too when the first row is nowhere near: a section that b's neighbour splits off below.)
      const first = ends(b).slice(0, 2);
      for (const e of Math.min(...first.map((e) => reach(a, e))) >= 16 ? ends(b) : first) {
        const r = reach(a, e);
        if (r < best) {
          best = r;
          j = e;
        }
      }
      junctions.set(a * n + b, j!);
    }
    return j!;
  };
  const seen = new Uint8Array(n);
  const order: P[] = [];
  // A walk down the pieces, each put in the order once those hanging on it are (no recursion: a fill can have
  // thousands of sections in a chain).
  const visit = (root: number, from: Pt) => {
    const kidsOf = (k: number, from: Pt) => {
      seen[k] = 1;
      // The pieces hanging on this one, nearest where the needle came in first.
      return near[k].filter((c) => !seen[c]).sort((a, b) => len(junction(k, a), from) - len(junction(k, b), from));
    };
    const stack = [{ k: root, kids: kidsOf(root, from), at: 0 }];
    while (stack.length) {
      const top = stack[stack.length - 1];
      if (top.at < top.kids.length) {
        const c = top.kids[top.at++];
        if (!seen[c]) stack.push({ k: c, kids: kidsOf(c, junction(top.k, c)), at: 0 });
      } else {
        order.push(strokes[top.k]);
        stack.pop();
      }
    }
  };
  // The walk starts from the trunk — the stroke most others hang on, then the longest —, sewn last: the needle comes
  // to the patch by a jump anyway, and every branch is then reached under the trunk still to sew.
  const size = (k: number) => cover.get(strokes[k])?.length ?? 0;
  let from: Pt | null = at;
  while (order.length < n) {
    let root = -1;
    for (let k = 0; k < n; k++) {
      if (seen[k]) continue;
      if (root < 0 || near[k].length > near[root].length || (near[k].length === near[root].length && size(k) > size(root))) root = k;
    }
    visit(root, from ?? ends(root)[0]);
    from = order[order.length - 1].ends[0];
  }
  return order;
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
  // How many pieces still to sew cover each pixel (of the patch being sewn).
  const future = new Uint16Array(w * h);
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

      // The strokes of a patch narrow enough (the strokes of letters, even joined to a band or to one another):
      // each in satin, its stitches at right angles to it. What they leave (serifs, square corners, a wide band)
      // is filled first, under them.
      let strokes: NonNullable<ReturnType<typeof satinStroke>>[] = [];
      let rest: ((x: number, y: number) => boolean) | null = null;
      let restMm = 0;
      const found = satinMax > 0 ? strokesOf(ids, w, region, pxMm, satinMax * 4) : null;
      if (found?.strokes.length) {
        strokes = found.strokes
          .filter((stroke) => stroke.width <= satinMax * 1.15)
          .map((stroke) => satinStroke(inside, found.depthAt, stroke, { spacing: satinRows, pull, reach: satinMax, underlay: o.underlay && areaMm > 3, relief: o.relief && areaMm > 3, du: du / 2 }))
          .filter((x): x is NonNullable<typeof x> => x !== null);
        if (strokes.length) {
          const rows = strokes.flatMap((s) => s.rows);
          // What the rows themselves leave (a crossing, a serif, a band), as a fill under them — so that no hole or
          // strip of fabric is left bare. Mere slivers along the edges are dropped below.
          {
            const hit = covered(ids, w, h, region, pxMm, rows, 0.2);
            restMm = (region.size - hit.size) * pxMm * pxMm;
            rest = (x, y) => {
              const px = Math.floor(x / pxMm), py = Math.floor(y / pxMm);
              return inside(x, y) && !hit.has(py * w + px);
            };
          }
        }
      }

      // What is sewn, in pieces each entered from its end nearest the needle, with the rows it lays (for what it covers).
      type Piece = { ends: Pt[]; stitch: (from: Pt | null, done?: (p: Pt) => boolean, ahead?: (p: Pt) => boolean, to?: Pt | null) => Pt[]; rows: [Pt, Pt][]; radius?: number; satin?: true };
      const passes: Piece[][] = [];
      const fill = (sections: Section[], a: number, length: number, rows: number, slivers: boolean): Piece[] =>
        sections
          // A sliver (left between satin strokes) is not worth its tie stitches and jumps.
          .filter((sec) => sec.length && (slivers || sec.reduce((m, r) => m + r.b - r.a, 0) * rows >= 0.3))
          .map((sec) => {
            const c = Math.cos(a), sn = Math.sin(a);
            const xy = (u: number, v: number): Pt => [u * c - v * sn, u * sn + v * c];
            const ends = [sec[0], sec[sec.length - 1]].flatMap((r) => [xy(r.a, r.v), xy(r.b, r.v)]);
            // Its rows cover the fabric between them too.
            return { ends, rows: sec.map((r) => [xy(r.a, r.v), xy(r.b, r.v)] as [Pt, Pt]), radius: Math.max(0.2, rows / 2), stitch: (from: Pt | null, _done?: unknown, _ahead?: unknown, to?: Pt | null) => stitchSection(sec, a, length, from, to) };
          });
      const filled = strokes.length ? rest : inside;
      if (filled) {
        // Underlay: light rows across the fill's, holding the fabric flat.
        if (o.underlay && (strokes.length ? restMm : areaMm) > 12) {
          const ua = angle + Math.PI / 2, apart = Math.max(1.6, o.spacing * 4);
          passes.push(fill(sectionsOf(filled, box, ua, apart, du, 0.5), ua, 3, apart, !strokes.length));
        }
        passes.push(fill(sectionsOf(filled, box, angle, o.spacing, du, -pull), angle, o.stitchLength, o.spacing, !strokes.length));
      }
      if (strokes.length) passes.push(strokes);

      // What each piece covers, and how many pieces still to sew cover each pixel: a run there is hidden under them.
      const cover = new Map<Piece, number[]>();
      for (const pass of passes)
        for (const piece of pass) {
          const px = [...covered(ids, w, h, region, pxMm, piece.rows, piece.radius ?? 0.2)];
          cover.set(piece, px);
          for (const i of px) future[i]++;
        }
      // What is sewn, and of it the satin: the top of the work, which only a satin over it would hide.
      const sewn = new Set<number>(), satinDone = new Set<number>();
      const hidden = (i: number) => future[i] > 0 && !satinDone.has(i);
      const edge = (i: number) => {
        const x = i % w;
        return x === 0 || x === w - 1 || ids[i - 1] !== region.id || ids[i + 1] !== region.id || ids[i - w] !== region.id || ids[i + w] !== region.id;
      };
      // Bare ground inside the patch (a sliver nothing covers) shows a little, as an edge does.
      const ground: Ground = { hidden, shows: (i) => (hidden(i) ? 0 : !sewn.has(i) || edge(i) ? EDGE_SHOWS : 1) };
      const done = (p: Pt) => satinDone.has(Math.floor(p[1] / pxMm) * w + Math.floor(p[0] / pxMm));
      /** Whether, near a point (about a column's half width), something still to sew other than `piece` lies. */
      const aheadOf = (piece: Piece) => {
        const own = new Set(cover.get(piece));
        const r = Math.max(1, Math.round(1.5 / pxMm));
        return (p: Pt) => {
          const px = Math.floor(p[0] / pxMm), py = Math.floor(p[1] / pxMm);
          for (let dy = -r; dy <= r; dy++)
            for (let dx = -r; dx <= r; dx++) {
              const x = px + dx, y = py + dy;
              if (x < 0 || y < 0 || x >= w || y >= h) continue;
              const i = y * w + x;
              if (ids[i] === region.id && future[i] - (own.has(i) ? 1 : 0) > 0 && !satinDone.has(i)) return true;
            }
          return false;
        };
      };

      let fresh = true; // a new patch: never sewn to from the last one, unless next to it
      for (const pass of passes) {
        // The strokes, and a fill's sections, in the order of a walk from the trunk, each sewn after those that hang on it.
        const pending = branchesFirst(pass, cover, at, w, h, pxMm);
        while (pending.length) {
          // In their order; when the next cannot be reached by a run that does not show, the nearest few after it are
          // tried, and else it is sewn after a jump.
          const near: { i: number; d: number }[] = pass[0]?.satin
            ? [{ i: 0, d: 0 }] // the strokes strictly in their order: a trunk sewn early closes the way to its branches
            : pending.map((piece, i) => ({ i, d: i === 0 ? -1 : at ? Math.min(...piece.ends.map((p) => len(p, at!))) : i })).sort((p, q) => p.d - q.d);
          type Next = { i: number; pts: Pt[]; route: ReturnType<typeof routeInside>; linked: boolean };
          // Whether the needle can run on from where it is, or jumps anyway (a new patch, a new path).
          const runs = !!at && !!path.length && !fresh;
          let next: Next | null = null;
          for (const { i } of near.slice(0, CANDIDATES)) {
            const piece = pending[i];
            // Where the needle goes after it: the next piece in the order, by its end nearest.
            const after = pending.find((q) => q !== piece);
            let to: Pt | null = null;
            if (after && runs) {
              let best = Infinity;
              for (const e of after.ends)
                for (const p of piece.ends)
                  if (len(e, p) < best) {
                    best = len(e, p);
                    to = e;
                  }
            }
            const pts: Pt[] = piece.satin ? piece.stitch(at, done, aheadOf(piece)) : piece.stitch(at, undefined, undefined, to);
            const start = pts[0];
            // From one piece to the next of the same patch, a run inside it rather than a jump (the SE700 trims only
            // at a colour change: each jump is a thread to snip by hand) — but only when the run is hidden under what
            // is still to sew, or goes along bare ground. Over finished work it would lie on top and show: the thread
            // is tied off and the needle jumps instead.
            // Within a millimetre (even of a new patch): one stitch on, as from one row to the next.
            const close: boolean = !!at && !!path.length && !!start && len(at, start) < 1;
            const route: ReturnType<typeof routeInside> = runs && start && !close ? routeInside(ids, region.id, w, h, pxMm, inside, at!, start, ground) : null;
            const linked: boolean = close || (!!route && route.onTop <= MAX_ON_TOP);
            const here: Next = { i, pts, route, linked };
            next ??= here;
            if (linked) {
              next = here;
              break;
            }
          }
          const piece = pending.splice(next!.i, 1)[0];
          const mine = cover.get(piece)!;
          const { pts, route, linked } = next! as Next;
          if (pts.length) {
            if (linked) {
              // Running stitches inside the patch, to where the next rows start: what is sewn next covers them.
              let from = at!;
              plan.shownMm = (plan.shownMm ?? 0) + (route?.onTop ?? 0);
              for (const leg of route?.legs ?? []) {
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
          for (const i of mine) {
            future[i]--;
            sewn.add(i);
            if (piece.satin) satinDone.add(i);
          }
        }
      }
    }
    if (path.length) paths.push(path);
    plan.layers.push({ rgb: layer.rgb, thread: layer.thread, paths: paths.filter((p) => p.length > 1), area: layer.area });
  }
  plan.layers = plan.layers.filter((l) => l.paths.length);
  return plan;
}
