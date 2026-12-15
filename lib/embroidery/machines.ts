import { currentLanguage, lookup } from "../i18n";
/**
 * The home embroidery machines a design can be made for: what each one sews in (its hoops),
 * the files it reads (its own format first), how a file reaches it. The machine chosen sets
 * the largest design, the thread palette and the file written (EmbroideryPanel.tsx).
 *
 * From the makers' pages (December 2026): Brother (brother-usa.com), Janome (janome.com),
 * Bernina (bernina.com), Husqvarna Viking and Singer (singer.com), Pfaff (brochure). Where a
 * page did not name the formats read, only the brand's own format is offered.
 */

import type { FormatId } from "./formats";

/** A hoop's embroidery field (mm), as it sits on the machine: `w` across, `h` front to back. */
export interface Hoop {
  name: string;
  w: number;
  h: number;
}

export interface Machine {
  id: string;
  brand: string;
  model: string;
  /** Files it reads: the first is written by default. */
  formats: FormatId[];
  hoops: Hoop[];
  /** How a file gets to the machine. */
  transfer: string;
  /** Its top embroidery speed (stitches a minute), for the time estimate. */
  speed: number;
}

const BROTHER_4x4: Hoop = { name: "10 × 10 cm (4 × 4 po)", w: 100, h: 100 };
const BROTHER_5x7: Hoop = { name: "13 × 18 cm (5 × 7 po)", w: 130, h: 180 };
const JANOME_HOOPS: Hoop[] = [
  { name: "SQ14b · 14 × 14 cm", w: 140, h: 140 },
  { name: "RE20b · 14 × 20 cm", w: 140, h: 200 },
  { name: "SQ20b · 20 × 20 cm", w: 200, h: 200 },
];

export const MACHINES: Machine[] = [
  {
    id: "brother-se700",
    brand: "Brother",
    model: "SE700",
    formats: ["pes", "dst"],
    hoops: [BROTHER_4x4],
    transfer: "Wi-Fi (Design Database Transfer, Artspira) ou USB vers l'ordinateur.",
    speed: 710,
  },
  {
    id: "brother-se600",
    brand: "Brother",
    model: "SE600 / SE630",
    formats: ["pes", "dst"],
    hoops: [BROTHER_4x4],
    transfer: "Clé USB, ou câble USB vers l'ordinateur.",
    speed: 710,
  },
  {
    id: "brother-pe800",
    brand: "Brother",
    model: "PE800",
    formats: ["pes", "dst"],
    hoops: [BROTHER_5x7],
    transfer: "Clé USB.",
    speed: 650,
  },
  {
    id: "brother-pe900",
    brand: "Brother",
    model: "PE900",
    formats: ["pes", "dst"],
    hoops: [BROTHER_5x7],
    transfer: "Wi-Fi (Design Database Transfer, Artspira) ou clé USB.",
    speed: 650,
  },
  {
    id: "brother-se2000",
    brand: "Brother",
    model: "SE2000",
    formats: ["pes", "dst"],
    hoops: [BROTHER_5x7],
    transfer: "Wi-Fi (Design Database Transfer, Artspira) ou clé USB.",
    speed: 710,
  },
  {
    id: "janome-mc500e",
    brand: "Janome",
    model: "Memory Craft 500E",
    formats: ["jef"],
    // Its 20 × 28 cm RE28b hoop is left out: a JEF file has no hoop code for it here.
    hoops: JANOME_HOOPS,
    transfer: "Clé USB.",
    speed: 860,
  },
  {
    id: "janome-mc400e",
    brand: "Janome",
    model: "Memory Craft 400E",
    formats: ["jef"],
    hoops: JANOME_HOOPS,
    transfer: "Clé USB.",
    speed: 860,
  },
  {
    id: "bernina-500e",
    brand: "Bernina",
    model: "500 E",
    formats: ["exp"],
    hoops: [
      { name: "Moyen · 10 × 13 cm", w: 100, h: 130 },
      { name: "Grand ovale · 14,5 × 25,5 cm", w: 145, h: 255 },
      { name: "Jumbo · 15 × 40 cm", w: 150, h: 400 },
    ],
    transfer: "Clé USB (les couleurs ne voyagent pas avec un EXP : la machine les demande à chaque arrêt).",
    speed: 1000,
  },
  {
    id: "husqvarna-jade35",
    brand: "Husqvarna Viking",
    model: "Designer Jade 35",
    formats: ["vp3"],
    hoops: [{ name: "DESIGNER Jewel · 15 × 24 cm", w: 150, h: 240 }],
    transfer: "Clé USB (fournie).",
    speed: 800,
  },
  {
    id: "pfaff-creative-1.5",
    brand: "Pfaff",
    model: "creative 1.5",
    formats: ["vp3"],
    hoops: [
      { name: "120 Square · 12 × 12 cm", w: 120, h: 120 },
      { name: "Master Hoop · 15 × 24 cm", w: 150, h: 240 },
    ],
    transfer: "Clé USB (fournie).",
    speed: 800,
  },
  {
    id: "singer-se300",
    brand: "Singer",
    model: "Legacy SE300",
    formats: ["xxx"],
    hoops: [
      { name: "10 × 10 cm (4 × 4 po)", w: 100, h: 100 },
      { name: "15 × 26 cm (6 × 10,25 po)", w: 150, h: 260 },
    ],
    transfer: "Clé USB.",
    speed: 700,
  },
];

export const DEFAULT_MACHINE = MACHINES[0];

export const machineById = (id: string) => MACHINES.find((m) => m.id === id) ?? DEFAULT_MACHINE;

/** The largest a design of this shape can be in the hoop (mm, its longest side), a little inside the edges. */
export function maxSize(hoop: Hoop, aspect: number) {
  const margin = 2;
  const w = hoop.w - margin, h = hoop.h - margin;
  // aspect = width / height of the design.
  return Math.floor(aspect >= 1 ? Math.min(w, h * aspect) : Math.min(h, w / aspect));
}

// In the language of the page (lib/i18n).
const WORDS: Record<string, { en: string; es: string; de: string }> = {
  "Wi-Fi (Design Database Transfer, Artspira) ou USB vers l'ordinateur.": { en: "Wi-Fi (Design Database Transfer, Artspira) or USB to the computer.", es: "Wi-Fi (Design Database Transfer, Artspira) o USB al ordenador.", de: "WLAN (Design Database Transfer, Artspira) oder USB zum Computer." },
  "Clé USB, ou câble USB vers l'ordinateur.": { en: "USB stick, or USB cable to the computer.", es: "Memoria USB, o cable USB al ordenador.", de: "USB-Stick oder USB-Kabel zum Computer." },
  "Clé USB.": { en: "USB stick.", es: "Memoria USB.", de: "USB-Stick." },
  "Wi-Fi (Design Database Transfer, Artspira) ou clé USB.": { en: "Wi-Fi (Design Database Transfer, Artspira) or USB stick.", es: "Wi-Fi (Design Database Transfer, Artspira) o memoria USB.", de: "WLAN (Design Database Transfer, Artspira) oder USB-Stick." },
  "Clé USB (les couleurs ne voyagent pas avec un EXP : la machine les demande à chaque arrêt).": { en: "USB stick (colours do not travel with an EXP: the machine asks for them at each stop).", es: "Memoria USB (los colores no viajan con un EXP: la máquina los pide en cada parada).", de: "USB-Stick (die Farben reisen mit einer EXP nicht mit: Die Maschine fragt bei jedem Stopp danach)." },
  "Clé USB (fournie).": { en: "USB stick (supplied).", es: "Memoria USB (incluida).", de: "USB-Stick (mitgeliefert)." },
};
/** How a design gets to the machine, in the language of the page. */
export const transferOf = (machine: Machine) => lookup(machine.transfer, WORDS);
const HOOP_WORDS: [RegExp, { en: string; es: string; de: string }][] = [
  [/ po\)/g, { en: " in)", es: " pulg)", de: " Zoll)" }],
  [/^Moyen/, { en: "Medium", es: "Mediano", de: "Mittel" }],
  [/^Grand ovale/, { en: "Large oval", es: "Ovalado grande", de: "Groß oval" }],
];
/** A hoop's name, in the language of the page. */
export const hoopName = (hoop: Hoop) => {
  const language = currentLanguage();
  if (language === "fr") return hoop.name;
  return HOOP_WORDS.reduce((name, [pattern, word]) => name.replace(pattern, word[language]), hoop.name).replace(/(\d),(\d)/g, language === "en" ? "$1.$2" : "$1,$2");
};
