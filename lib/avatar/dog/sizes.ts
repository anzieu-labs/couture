/**
 * Sizes of the dog mannequin (lib/avatar/dog/body.ts).
 *
 * There is no common standard for dog garments: the letters (XS…XL) change from one brand to
 * the next. What every brand measures is the same (Hurtta, PetSmart, Truffaut…): the back
 * length, from the base of the neck (withers) to the base of the tail; the chest girth, at its
 * widest just behind the front legs; the neck girth at its base, where a collar rests; the
 * waist, the narrowest girth in front of the hind legs; the height at the withers. The French
 * habit is to name the size by the back length in cm (a 28 cm back takes a "28"): that is the
 * size here, the letters being only a landmark.
 *
 * The chest girth relative to the back shrinks as dogs grow (PetSmart: 30 cm of chest for an
 * 18 cm back, 74 cm for 51 cm; Kim & Chae 2026: a Labrador's 78 cm for a ~62 cm back), hence
 * chestOf(). The four builds (morphotypes) then deform that average dog, as the special cuts of
 * the brands do (Hurtta's long-backed, short-legged cut for dachshunds…).
 */

export type DogBuild = "standard" | "long" | "broad" | "deep";
export const DOG_BUILDS: readonly DogBuild[] = ["standard", "long", "broad", "deep"];

/** Measures of a dog, in cm (garments are drafted from them, the body is built to them). */
export interface DogMeasures {
  /** Withers → base of the tail. */
  back: number;
  /** Girth just behind the front legs. */
  chest: number;
  /** Girth at the base of the neck. */
  neck: number;
  /** Narrowest girth in front of the hind legs. */
  waist: number;
  /** Height of the back at the withers, from the floor. */
  height: number;
  /** Depth of the chest over its width (a greyhound's is deep, a bulldog's round). */
  chestAspect: number;
  /** Muzzle length over skull radius (a bulldog's is short). */
  muzzle: number;
}

interface BuildDef {
  /** Factors on the average dog's chest girth, and the other girths and lengths as fractions. */
  chest: number;
  neck: number;
  waist: number;
  height: number;
  chestAspect: number;
  muzzle: number;
  breeds: string;
}

export const DOG_BUILD_DEFS: Record<DogBuild, BuildDef> = {
  // Beagle, Labrador, berger…
  standard: { chest: 1, neck: 0.44, waist: 0.76, height: 0.95, chestAspect: 1.2, muzzle: 1.1, breeds: "Beagle, Jack Russell, Labrador, Berger allemand" },
  // Teckel, Basset, Corgi: long back, short legs.
  long: { chest: 0.86, neck: 0.42, waist: 0.8, height: 0.5, chestAspect: 1.25, muzzle: 1.2, breeds: "Teckel, Basset, Corgi" },
  // Bouledogue, Carlin, Staffie: broad round chest, short muzzle.
  broad: { chest: 1.22, neck: 0.5, waist: 0.72, height: 0.82, chestAspect: 0.95, muzzle: 0.45, breeds: "Bouledogue français, Carlin, Staffordshire" },
  // Lévrier, Whippet, Galgo: deep narrow chest, wasp waist, long legs.
  deep: { chest: 0.95, neck: 0.36, waist: 0.56, height: 1.15, chestAspect: 1.5, muzzle: 1.6, breeds: "Whippet, Lévrier italien, Greyhound" },
};

/** Average chest girth (cm) for a back length (cm). */
export const chestOf = (back: number) => back * Math.max(1.2, 1.9 - 0.0095 * back);

/** The sizes offered: back lengths in cm, with the letter usually given to them. */
export const DOG_SIZES: readonly { back: number; letter: string }[] = [
  { back: 20, letter: "XXS" },
  { back: 25, letter: "XS" },
  { back: 30, letter: "S" },
  { back: 35, letter: "M" },
  { back: 40, letter: "M" },
  { back: 45, letter: "L" },
  { back: 50, letter: "L" },
  { back: 55, letter: "XL" },
  { back: 60, letter: "XL" },
  { back: 65, letter: "XXL" },
  { back: 70, letter: "XXL" },
];

export function dogMeasures(back: number, build: DogBuild): DogMeasures {
  const b = DOG_BUILD_DEFS[build];
  const chest = chestOf(back) * b.chest;
  return {
    back,
    chest,
    neck: chest * b.neck,
    waist: chest * b.waist,
    height: back * b.height,
    chestAspect: b.chestAspect,
    muzzle: b.muzzle,
  };
}
