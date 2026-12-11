/**
 * The 64 thread colours of Brother's PEC palette: the colours a Brother machine (the SE700
 * among them) knows a design's threads by. A PES file names each of its colours by its index
 * in this table (1–64), so the colours of a design are chosen here, and the machine shows the
 * same ones. Values from pyembroidery (MIT, EmbThreadPec.py); the French names are ours.
 */
export interface BrotherThread {
  /** Index in the PEC palette (1–64): what the file stores, and the number the machine shows. */
  code: number;
  /** Brother's own name for it. */
  name: string;
  fr: string;
  rgb: [number, number, number];
}

export const BROTHER_THREADS: BrotherThread[] = [
  { code: 1, name: "Prussian Blue", fr: "Bleu de Prusse", rgb: [14, 31, 124] },
  { code: 2, name: "Blue", fr: "Bleu", rgb: [10, 85, 163] },
  { code: 3, name: "Teal Green", fr: "Vert sarcelle", rgb: [0, 135, 119] },
  { code: 4, name: "Cornflower Blue", fr: "Bleuet", rgb: [75, 107, 175] },
  { code: 5, name: "Red", fr: "Rouge", rgb: [237, 23, 31] },
  { code: 6, name: "Reddish Brown", fr: "Brun roux", rgb: [209, 92, 0] },
  { code: 7, name: "Magenta", fr: "Magenta", rgb: [145, 54, 151] },
  { code: 8, name: "Light Lilac", fr: "Lilas clair", rgb: [228, 154, 203] },
  { code: 9, name: "Lilac", fr: "Lilas", rgb: [145, 95, 172] },
  { code: 10, name: "Mint Green", fr: "Vert menthe", rgb: [158, 214, 125] },
  { code: 11, name: "Deep Gold", fr: "Or foncé", rgb: [232, 169, 0] },
  { code: 12, name: "Orange", fr: "Orange", rgb: [254, 186, 53] },
  { code: 13, name: "Yellow", fr: "Jaune", rgb: [255, 255, 0] },
  { code: 14, name: "Lime Green", fr: "Vert citron", rgb: [112, 188, 31] },
  { code: 15, name: "Brass", fr: "Laiton", rgb: [186, 152, 0] },
  { code: 16, name: "Silver", fr: "Argent", rgb: [168, 168, 168] },
  { code: 17, name: "Russet Brown", fr: "Brun rouille", rgb: [125, 111, 0] },
  { code: 18, name: "Cream Brown", fr: "Crème", rgb: [255, 255, 179] },
  { code: 19, name: "Pewter", fr: "Étain", rgb: [79, 85, 86] },
  { code: 20, name: "Black", fr: "Noir", rgb: [0, 0, 0] },
  { code: 21, name: "Ultramarine", fr: "Outremer", rgb: [11, 61, 145] },
  { code: 22, name: "Royal Purple", fr: "Pourpre royal", rgb: [119, 1, 118] },
  { code: 23, name: "Dark Gray", fr: "Gris foncé", rgb: [41, 49, 51] },
  { code: 24, name: "Dark Brown", fr: "Brun foncé", rgb: [42, 19, 1] },
  { code: 25, name: "Deep Rose", fr: "Rose soutenu", rgb: [246, 74, 138] },
  { code: 26, name: "Light Brown", fr: "Brun clair", rgb: [178, 118, 36] },
  { code: 27, name: "Salmon Pink", fr: "Rose saumon", rgb: [252, 187, 197] },
  { code: 28, name: "Vermilion", fr: "Vermillon", rgb: [254, 55, 15] },
  { code: 29, name: "White", fr: "Blanc", rgb: [240, 240, 240] },
  { code: 30, name: "Violet", fr: "Violet", rgb: [106, 28, 138] },
  { code: 31, name: "Seacrest", fr: "Vert d'eau", rgb: [168, 221, 196] },
  { code: 32, name: "Sky Blue", fr: "Bleu ciel", rgb: [37, 132, 187] },
  { code: 33, name: "Pumpkin", fr: "Potiron", rgb: [254, 179, 67] },
  { code: 34, name: "Cream Yellow", fr: "Jaune crème", rgb: [255, 243, 107] },
  { code: 35, name: "Khaki", fr: "Kaki", rgb: [208, 166, 96] },
  { code: 36, name: "Clay Brown", fr: "Brun argile", rgb: [209, 84, 0] },
  { code: 37, name: "Leaf Green", fr: "Vert feuille", rgb: [102, 186, 73] },
  { code: 38, name: "Peacock Blue", fr: "Bleu paon", rgb: [19, 74, 70] },
  { code: 39, name: "Gray", fr: "Gris", rgb: [135, 135, 135] },
  { code: 40, name: "Warm Gray", fr: "Gris chaud", rgb: [216, 204, 198] },
  { code: 41, name: "Dark Olive", fr: "Olive foncé", rgb: [67, 86, 7] },
  { code: 42, name: "Flesh Pink", fr: "Rose chair", rgb: [253, 217, 222] },
  { code: 43, name: "Pink", fr: "Rose", rgb: [249, 147, 188] },
  { code: 44, name: "Deep Green", fr: "Vert profond", rgb: [0, 56, 34] },
  { code: 45, name: "Lavender", fr: "Lavande", rgb: [178, 175, 212] },
  { code: 46, name: "Wisteria Violet", fr: "Glycine", rgb: [104, 106, 176] },
  { code: 47, name: "Beige", fr: "Beige", rgb: [239, 227, 185] },
  { code: 48, name: "Carmine", fr: "Carmin", rgb: [247, 56, 102] },
  { code: 49, name: "Amber Red", fr: "Rouge ambré", rgb: [181, 75, 100] },
  { code: 50, name: "Olive Green", fr: "Vert olive", rgb: [19, 43, 26] },
  { code: 51, name: "Dark Fuchsia", fr: "Fuchsia foncé", rgb: [199, 1, 86] },
  { code: 52, name: "Tangerine", fr: "Mandarine", rgb: [254, 158, 50] },
  { code: 53, name: "Light Blue", fr: "Bleu clair", rgb: [168, 222, 235] },
  { code: 54, name: "Emerald Green", fr: "Vert émeraude", rgb: [0, 103, 62] },
  { code: 55, name: "Purple", fr: "Violet pourpre", rgb: [78, 41, 144] },
  { code: 56, name: "Moss Green", fr: "Vert mousse", rgb: [47, 126, 32] },
  { code: 57, name: "Flesh Pink", fr: "Rose chair clair", rgb: [255, 204, 204] },
  { code: 58, name: "Harvest Gold", fr: "Or moisson", rgb: [255, 217, 17] },
  { code: 59, name: "Electric Blue", fr: "Bleu électrique", rgb: [9, 91, 166] },
  { code: 60, name: "Lemon Yellow", fr: "Jaune citron", rgb: [240, 249, 112] },
  { code: 61, name: "Fresh Green", fr: "Vert frais", rgb: [227, 243, 91] },
  { code: 62, name: "Orange", fr: "Orange vif", rgb: [255, 153, 0] },
  { code: 63, name: "Cream Yellow", fr: "Jaune crème clair", rgb: [255, 240, 141] },
  { code: 64, name: "Applique", fr: "Appliqué", rgb: [255, 200, 200] },
];

export const threadByCode = (code: number): BrotherThread => BROTHER_THREADS[code - 1] ?? BROTHER_THREADS[19];

export const threadHex = (t: BrotherThread) => `#${t.rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
