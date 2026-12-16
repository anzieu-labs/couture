import { cpus } from "node:os";
import type { Result } from "./scene";

/**
 * Budgets of the garment bench (`npm run bench -- --check`): each measure of a scenario against
 * the range recorded for it in reference.json (`--update-reference`), which it may exceed by a
 * margin.
 *
 * A range and not a value, because cloth in contact is chaotic: a fabric 0.01 % heavier leaves a
 * t-shirt at rest as it was, and takes a cape that walks from 320 crossings at worst to 847. The
 * reference is therefore recorded over a few runs that differ by such a change (JITTERS), and
 * holds for each measure the least and the most it took: what the scenario does, give or take
 * what does not matter. A run may go out of that range by its width and a margin; further, the
 * scenario is run once more before it fails (run.ts). See README.md for the measurements.
 */

interface Measure {
  key: string;
  label: string;
  /** Less is better, for every measure. */
  get: (r: Result) => number | undefined;
  /**
   * Margin over the reference, on top of the width of its range: a share of it, plus a floor in
   * the measure's unit (for what is 0 or nearly so).
   */
  rel: number;
  abs: number;
  digits: number;
  /** Wall-clock time: compared on the machine the reference was recorded on only. */
  time?: boolean;
}

/**
 * Not budgeted, for being the extreme of a single instant or of a single point, which no number
 * of recorded runs bounds: the crossings at the end (a cape is untangled at that instant, or
 * not: 0 in most runs, 98, 215 or 779 in others), how deep the worst vertex is under the skin and how
 * far the worst point of skin stands out (0 or several mm), the skin showing at the end.
 */
export const MEASURES: Measure[] = [
  { key: "ms", label: "ms/frame", get: (r) => r.msPerFrame, rel: 0.25, abs: 2, digits: 1, time: true },
  { key: "strainMean", label: "strain mean %", get: (r) => r.strain.mean, rel: 0.1, abs: 0.05, digits: 2 },
  { key: "strainP99", label: "p99 %", get: (r) => r.strain.p99, rel: 0.15, abs: 0.3, digits: 2 },
  { key: "strainP99Worst", label: "p99 worst %", get: (r) => r.strainP99Max, rel: 0.15, abs: 0.5, digits: 2 },
  { key: "crossMean", label: "cross mean", get: (r) => r.crossings.mean, rel: 0.25, abs: 5, digits: 1 },
  { key: "crossMax", label: "cross max", get: (r) => r.crossings.max, rel: 0.25, abs: 10, digits: 0 },
  { key: "penVerts", label: "pen verts", get: (r) => r.penetration.count, rel: 0.25, abs: 3, digits: 0 },
  { key: "skinMax", label: "skin thr. max", get: (r) => r.skinThrough.max, rel: 0.25, abs: 2, digits: 0 },
  { key: "limbs", label: "limbs through %", get: (r) => r.limbsThrough.samples, rel: 0, abs: 10, digits: 0 },
  { key: "drop", label: "drop cm", get: (r) => r.drop, rel: 0.2, abs: 0.5, digits: 1 },
  // How far the cloth went under the floor: 0 for a garment that stays above it.
  { key: "belowFloor", label: "below floor cm", get: (r) => Math.max(0, -r.aboveFloor), rel: 0.25, abs: 0.2, digits: 2 },
  // A thing standing by itself (a cushion): how high it stands once filled, and how wide.
  { key: "height", label: "height cm", get: (r) => r.shape?.height, rel: 0.05, abs: 0.5, digits: 1 },
  { key: "width", label: "width cm", get: (r) => r.shape?.width, rel: 0.05, abs: 0.5, digits: 1 },
  { key: "heldP99", label: "held p99 %", get: (r) => r.grab?.strainP99, rel: 0.15, abs: 0.5, digits: 1 },
  { key: "heldMax", label: "held max %", get: (r) => r.grab?.strainMax, rel: 0.15, abs: 1, digits: 1 },
  { key: "back", label: "back to cm", get: (r) => r.grab?.back, rel: 0.25, abs: 1, digits: 1 },
];

/** Changes of the fabric's weight (a share of it) the reference is recorded over, besides none: nothing a garment should feel. */
export const JITTERS = [1e-4, -1e-4, 3e-4, -3e-4, 1e-3];
/** The one of the second run of a scenario found over its budget: none of the above. */
export const RETRY_JITTER = 4.7e-4;

export interface Reference {
  /** Where the timings were taken (CPU model): they are compared there only. */
  machine: string;
  node: string;
  /** By scenario name and by measure (MEASURES key), the least and the most over the recorded runs. */
  scenarios: Record<string, Record<string, [number, number]>>;
}

export const machine = () => cpus()[0]?.model ?? "unknown";

/**
 * The reference with these runs of the same scenarios in it (as they ship, then jittered); the
 * scenarios that were not run keep theirs.
 */
export function record(runs: Result[][], previous: Reference | null): Reference {
  const scenarios: Reference["scenarios"] = {};
  const sameMachine = previous?.machine === machine();
  for (const [name, entry] of Object.entries(previous?.scenarios ?? {})) {
    // Timings of another machine have nothing to say here.
    scenarios[name] = sameMachine ? entry : Object.fromEntries(Object.entries(entry).filter(([key]) => !MEASURES.find((m) => m.key === key)?.time));
  }
  for (const first of runs[0]) {
    const entry: Record<string, [number, number]> = {};
    for (const m of MEASURES) {
      const values = runs.map((run) => run.find((r) => r.name === first.name)).map((r) => r && m.get(r)).filter((v) => v !== undefined);
      // Rounded outwards.
      const up = 10 ** (m.digits + 1);
      if (values.length) entry[m.key] = [Math.floor(Math.min(...values) * up) / up, Math.ceil(Math.max(...values) * up) / up];
    }
    scenarios[first.name] = entry;
  }
  const sorted = Object.fromEntries(Object.entries(scenarios).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  return { machine: machine(), node: process.version, scenarios: sorted };
}

/** One measure per line, for the diffs. */
export const serialize = (reference: Reference) => `${JSON.stringify(reference, null, 1).replace(/\[\s+(\S+),\s+(\S+)\s+\]/g, "[$1, $2]")}\n`;

export interface Gap {
  label: string;
  now: number;
  /** The recorded range. */
  reference: [number, number];
  /** What the measure may reach (`over`), or what it came under (`under`). */
  limit: number;
  digits: number;
}

/**
 * The measures of a result that exceed the most recorded for them by more than their margin
 * (`over`: the budget is broken), and those that came under the least by more than the margin
 * (`under`: the reference is out of date, and would hide a later regression).
 */
export function check(r: Result, reference: Record<string, [number, number]>, timed: boolean): { over: Gap[]; under: Gap[] } {
  const over: Gap[] = [], under: Gap[] = [];
  for (const m of MEASURES) {
    const now = m.get(r), range = reference[m.key];
    if (now === undefined || range === undefined || (m.time && !timed)) continue;
    const [least, most] = range;
    // As far out of the range as it is wide, and the margin: what the recorded runs did not show.
    // (Not for the timings, whose range is already wide of the jittered runs made side by side.)
    const margin = (x: number) => (m.time ? 0 : most - least) + Math.abs(x) * m.rel + m.abs;
    const gap = { label: m.label, now, reference: range, digits: m.digits };
    // (A NaN is over any budget.)
    if (!(now <= most + margin(most))) over.push({ ...gap, limit: most + margin(most) });
    else if (now < least - margin(least)) under.push({ ...gap, limit: least - margin(least) });
  }
  return { over, under };
}
