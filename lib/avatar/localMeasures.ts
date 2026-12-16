import { localized } from "../i18n";
import { MeshSlicer } from "../geometry/slice";
import type { AnnyModel, BodyShape } from "./anny";
import { thighGirth, upperArmGirth } from "./bodyMeasures";
import { chestSection, hipJointY, hipsGirth, torsoSection, waistGirth } from "./measure";
import { bodyLocal, toPhenotype, type Morphology } from "./morphology";

/**
 * The local changes ("ajustements de couture", morphology.ts LOCAL_CHANGE_LABELS) in
 * centimetres. Their own unit, −1 to 1, says nothing of what one does to the body; each is
 * named after a tape measure, so it is shown as that measure on the body: taken on the body
 * as it is once the sliders rest (localTapes), and followed while one moves by what the
 * change adds to it (localSpans). The girths are taken as the measurements shown above them
 * are (measure.ts), the lengths between the joints of the skeleton.
 */

type Joints = BodyShape["joints"];

interface Tape {
  /** What is measured, told to the user. */
  what: string;
  /** The measure on a body (m). */
  measure: (shape: BodyShape, slicer: MeshSlicer, model: AnnyModel) => number;
}

/** Distance between two joints. */
const between = (a: string, b: string): Tape["measure"] => ({ joints: j }) =>
  Math.hypot(j[a][0] - j[b][0], j[a][1] - j[b][1], j[a][2] - j[b][2]);

/** Girth of the torso at a height read on the skeleton. */
const girthAt = (y: (j: Joints) => number): Tape["measure"] => (shape, slicer) => torsoSection(slicer, y(shape.joints)).girth;

const bust: Tape["measure"] = (shape, slicer) => chestSection(slicer, shape.joints).chest.girth;
const waist: Tape["measure"] = (shape, slicer) => waistGirth(slicer, shape.joints);
const hips: Tape["measure"] = (shape, slicer) => hipsGirth(slicer, shape.joints);

/** The waist on the skeleton: the joint the narrowest girth is found around (measure.ts waistGirth). */
const WAIST_JOINT = "spine03";

/** Girth of the left thigh at its fullest, just under the crotch: the first height, down from the hip joints, where the legs are apart. */
const thigh: Tape["measure"] = ({ joints: j }, slicer) => thighGirth(slicer, j);

/** Between the two points a change named after a width moves the most (anny.ts localChangePeak). */
const across = (label: string): Tape["measure"] => ({ positions: p }, _slicer, model) => {
  const [a, b] = model.localChangePeak(label);
  return Math.hypot(p[3 * a] - p[3 * b], p[3 * a + 1] - p[3 * b + 1], p[3 * a + 2] - p[3 * b + 2]);
};

export const LOCAL_TAPES: Record<string, Tape> = {
  "measure-shoulder-dist-incr": { what: "D'une épaule à l'autre", measure: between("upperarm01.L", "upperarm01.R") },
  "measure-frontchest-dist-incr": { what: "D'une emmanchure à l'autre, devant", measure: across("measure-frontchest-dist-incr") },
  "torso-vshape-incr": { what: "Écart entre le tour de poitrine et le tour de taille", measure: (...at) => bust(...at) - waist(...at) },
  "measure-bust-circ-incr": { what: "Tour de poitrine", measure: bust },
  "measure-underbust-circ-incr": {
    what: "Tour sous la poitrine",
    measure: girthAt((j) => (j["spine01"][1] + j["spine02"][1]) / 2),
  },
  "measure-waist-circ-incr": { what: "Tour de taille", measure: waist },
  "measure-hips-circ-incr": { what: "Tour de hanches", measure: hips },
  "buttocks-volume-incr": { what: "Tour de hanches, fessiers compris", measure: hips },
  "stomach-pregnant-incr": {
    what: "Tour à hauteur du ventre",
    measure: girthAt((j) => (j[WAIST_JOINT][1] + j["spine04"][1]) / 2),
  },
  "measure-napetowaist-dist-incr": { what: "De la base du cou à la taille", measure: ({ joints: j }) => j["neck01"][1] - j[WAIST_JOINT][1] },
  "measure-waisttohip-dist-incr": { what: "De la taille aux hanches", measure: ({ joints: j }) => j[WAIST_JOINT][1] - hipJointY(j) },
  "measure-neck-circ-incr": { what: "Tour à la base du cou", measure: girthAt((j) => j["neck01"][1] + 0.015) },
  "measure-upperarm-circ-incr": { what: "Tour du bras, au biceps", measure: ({ joints }, slicer) => upperArmGirth(slicer, joints, "L") },
  "measure-upperarm-length-incr": { what: "De l'épaule au coude", measure: between("upperarm01.L", "lowerarm01.L") },
  "measure-lowerarm-length-incr": { what: "Du coude au poignet", measure: between("lowerarm01.L", "wrist.L") },
  "measure-thigh-circ-incr": { what: "Tour de cuisse, sous l'entrejambe", measure: thigh },
  "measure-upperleg-height-incr": { what: "De la hanche au genou", measure: between("upperleg01.L", "lowerleg01.L") },
  "measure-lowerleg-height-incr": { what: "Du genou à la cheville", measure: between("lowerleg01.L", "foot.L") },
};

/** The body of a morphology at the stature asked for, as it is built (useMorphology), with what the tapes take. */
function bodyOf(model: AnnyModel, m: Morphology, user: Record<string, number>, out: Float32Array) {
  const ph = toPhenotype(m), local = bodyLocal(m, user);
  ph.height = model.solveHeight(ph, local, m.statureCm / 100);
  const shape = model.compute(ph, local, out);
  return [shape, new MeshSlicer(shape.positions, model.indices), model] as const;
}

/** Every tape on a morphology as it is, local changes included (cm), one at a time: 40 ms in all. */
export function* localTapes(model: AnnyModel, m: Morphology): Generator<[key: string, cm: number]> {
  const body = bodyOf(model, m, m.local, new Float32Array(model.vertexCount * 3));
  for (const [key, tape] of Object.entries(LOCAL_TAPES)) yield [key, tape.measure(...body) * 100];
}

/** What a local change adds to its measure at −1, −½, ½ and 1 (cm; the first two are usually negative). */
export type LocalSpan = [minus: number, halfMinus: number, halfPlus: number, plus: number];

/**
 * What a local change set to `v` adds to its measure (cm). Each side of 0 is its own
 * blendshape, which moves the skin in proportion; a length follows in proportion too, a girth
 * nearly so — the tape bridges the hollows — hence the parabola through the half-way sample.
 */
export function localChangeCm(span: LocalSpan, v: number): number {
  const t = Math.abs(v), half = span[v < 0 ? 1 : 2], full = span[v < 0 ? 0 : 3];
  return t * (4 * half - full) + t * t * (2 * full - 4 * half);
}

/**
 * The span of every local change on a morphology, one at a time — each takes four bodies and
 * a few cuts through them, 15 to 50 ms: the caller spreads them over as many tasks. They are
 * taken from the morphology without its other local changes, which shift them by a few percent
 * only, and at the stature asked for, as the body is built (a longer thigh makes the rest shorter).
 */
export function* localSpans(model: AnnyModel, m: Morphology): Generator<[key: string, span: LocalSpan]> {
  const neutral = bodyOf(model, m, {}, new Float32Array(model.vertexCount * 3));
  const scratch = new Float32Array(model.vertexCount * 3);
  for (const [key, tape] of Object.entries(LOCAL_TAPES)) {
    const at0 = tape.measure(...neutral);
    const at = (v: number) => (tape.measure(...bodyOf(model, m, { [key]: v }, scratch)) - at0) * 100;
    yield [key, [at(-1), at(-0.5), at(0.5), at(1)]];
  }
}

// In the language of the page (lib/i18n).
const WHAT: Record<string, { en: string; es: string; de: string }> = {
  "measure-shoulder-dist-incr": { en: "From one shoulder to the other", es: "De un hombro al otro", de: "Von einer Schulter zur anderen" },
  "measure-frontchest-dist-incr": { en: "From one armhole to the other, at the front", es: "De una sisa a la otra, por delante", de: "Von einem Armloch zum anderen, vorne" },
  "torso-vshape-incr": { en: "Difference between the bust and the waist", es: "Diferencia entre el contorno de pecho y el de cintura", de: "Unterschied zwischen Brust und Taille" },
  "measure-bust-circ-incr": { en: "Bust", es: "Contorno de pecho", de: "Brust" },
  "measure-underbust-circ-incr": { en: "Under the bust", es: "Contorno bajo el pecho", de: "Unter der Brust" },
  "measure-waist-circ-incr": { en: "Waist", es: "Contorno de cintura", de: "Taille" },
  "measure-hips-circ-incr": { en: "Hips", es: "Contorno de cadera", de: "Hüfte" },
  "buttocks-volume-incr": { en: "Hips, buttocks included", es: "Contorno de cadera, glúteos incluidos", de: "Hüfte, Gesäß inbegriffen" },
  "stomach-pregnant-incr": { en: "Around the belly", es: "Contorno a la altura del vientre", de: "Um den Bauch" },
  "measure-napetowaist-dist-incr": { en: "From the base of the neck to the waist", es: "De la base del cuello a la cintura", de: "Vom Halsansatz bis zur Taille" },
  "measure-waisttohip-dist-incr": { en: "From the waist to the hips", es: "De la cintura a la cadera", de: "Von der Taille bis zur Hüfte" },
  "measure-neck-circ-incr": { en: "Around the base of the neck", es: "Contorno de la base del cuello", de: "Um den Halsansatz" },
  "measure-upperarm-circ-incr": { en: "Around the arm, at the biceps", es: "Contorno del brazo, en el bíceps", de: "Um den Arm, am Bizeps" },
  "measure-upperarm-length-incr": { en: "From the shoulder to the elbow", es: "Del hombro al codo", de: "Von der Schulter bis zum Ellbogen" },
  "measure-lowerarm-length-incr": { en: "From the elbow to the wrist", es: "Del codo a la muñeca", de: "Vom Ellbogen bis zum Handgelenk" },
  "measure-thigh-circ-incr": { en: "Thigh, below the crotch", es: "Contorno de muslo, bajo la entrepierna", de: "Oberschenkel, unterhalb des Schritts" },
  "measure-upperleg-height-incr": { en: "From the hip to the knee", es: "De la cadera a la rodilla", de: "Von der Hüfte bis zum Knie" },
  "measure-lowerleg-height-incr": { en: "From the knee to the ankle", es: "De la rodilla al tobillo", de: "Vom Knie bis zum Knöchel" },
};
for (const [key, tape] of Object.entries(LOCAL_TAPES)) if (WHAT[key]) localized(tape, { en: { what: WHAT[key].en }, es: { what: WHAT[key].es }, de: { what: WHAT[key].de } });

/**
 * The value of a local change that adds `goal` cm to its measure (localChangeCm read back):
 * the nearest the change reaches when it cannot add that much — held to −1…1. Each side of 0
 * is a parabola, monotonic in practice but not by construction: the value is looked for on a
 * fine grid, then narrowed down between its neighbours.
 */
export function localValueFor(span: LocalSpan, goal: number): number {
  const miss = (v: number) => Math.abs(localChangeCm(span, v) - goal);
  let best = 0;
  for (let i = -100; i <= 100; i++) if (miss(i / 100) < miss(best)) best = i / 100;
  let lo = Math.max(-1, best - 0.01), hi = Math.min(1, best + 0.01);
  for (let k = 0; k < 30; k++) {
    const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3;
    if (miss(a) < miss(b)) hi = b;
    else lo = a;
  }
  return (lo + hi) / 2;
}
