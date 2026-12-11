/**
 * Thread palettes of the formats that name their colours by an index in a maker's table
 * rather than by RGB: Brother's (PES) and Janome's (JEF). The other formats store each
 * colour as it is (machines.ts, formats.ts).
 *
 * The 64 thread colours of Brother's PEC palette: the colours a Brother machine (the SE700
 * among them) knows a design's threads by. A PES file names each of its colours by its index
 * in this table (1–64), so the colours of a design are chosen here, and the machine shows the
 * same ones. Values from pyembroidery (MIT, EmbThreadPec.py); the French names are ours.
 */
export interface PaletteThread {
  /** Index in the PEC palette (1–64): what the file stores, and the number the machine shows. */
  code: number;
  /** Brother's own name for it. */
  name: string;
  fr: string;
  /** The maker's catalogue number, where it differs from `code`. */
  catalog?: string;
  rgb: [number, number, number];
}

export type BrotherThread = PaletteThread;

export const BROTHER_THREADS: PaletteThread[] = [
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

/** Janome's 78 thread colours, as a JEF file names them (index 1–78). Values from pyembroidery (MIT, EmbThreadJef.py). */
export const JANOME_THREADS: BrotherThread[] = [
  { code: 1, name: "Black", fr: "Black", catalog: "002", rgb: [0, 0, 0] },
  { code: 2, name: "White", fr: "White", catalog: "001", rgb: [255, 255, 255] },
  { code: 3, name: "Yellow", fr: "Yellow", catalog: "204", rgb: [255, 255, 23] },
  { code: 4, name: "Orange", fr: "Orange", catalog: "203", rgb: [255, 102, 0] },
  { code: 5, name: "Olive Green", fr: "Olive Green", catalog: "219", rgb: [47, 89, 51] },
  { code: 6, name: "Green", fr: "Green", catalog: "226", rgb: [35, 115, 54] },
  { code: 7, name: "Sky", fr: "Sky", catalog: "217", rgb: [101, 194, 200] },
  { code: 8, name: "Purple", fr: "Purple", catalog: "208", rgb: [171, 90, 150] },
  { code: 9, name: "Pink", fr: "Pink", catalog: "201", rgb: [246, 105, 160] },
  { code: 10, name: "Red", fr: "Red", catalog: "225", rgb: [255, 0, 0] },
  { code: 11, name: "Brown", fr: "Brown", catalog: "214", rgb: [177, 112, 78] },
  { code: 12, name: "Blue", fr: "Blue", catalog: "207", rgb: [11, 47, 132] },
  { code: 13, name: "Gold", fr: "Gold", catalog: "003", rgb: [228, 195, 93] },
  { code: 14, name: "Dark Brown", fr: "Dark Brown", catalog: "205", rgb: [72, 26, 5] },
  { code: 15, name: "Pale Violet", fr: "Pale Violet", catalog: "209", rgb: [172, 156, 199] },
  { code: 16, name: "Pale Yellow", fr: "Pale Yellow", catalog: "210", rgb: [252, 242, 148] },
  { code: 17, name: "Pale Pink", fr: "Pale Pink", catalog: "211", rgb: [249, 153, 183] },
  { code: 18, name: "Peach", fr: "Peach", catalog: "212", rgb: [250, 179, 129] },
  { code: 19, name: "Beige", fr: "Beige", catalog: "213", rgb: [201, 164, 128] },
  { code: 20, name: "Wine Red", fr: "Wine Red", catalog: "215", rgb: [151, 5, 51] },
  { code: 21, name: "Pale Sky", fr: "Pale Sky", catalog: "216", rgb: [160, 184, 204] },
  { code: 22, name: "Yellow Green", fr: "Yellow Green", catalog: "218", rgb: [127, 194, 28] },
  { code: 23, name: "Silver Gray", fr: "Silver Gray", catalog: "220", rgb: [229, 229, 229] },
  { code: 24, name: "Gray", fr: "Gray", catalog: "221", rgb: [136, 155, 155] },
  { code: 25, name: "Pale Aqua", fr: "Pale Aqua", catalog: "227", rgb: [152, 214, 189] },
  { code: 26, name: "Baby Blue", fr: "Baby Blue", catalog: "228", rgb: [178, 225, 227] },
  { code: 27, name: "Powder Blue", fr: "Powder Blue", catalog: "229", rgb: [54, 139, 160] },
  { code: 28, name: "Bright Blue", fr: "Bright Blue", catalog: "230", rgb: [79, 131, 171] },
  { code: 29, name: "Slate Blue", fr: "Slate Blue", catalog: "231", rgb: [56, 106, 145] },
  { code: 30, name: "Navy Blue", fr: "Navy Blue", catalog: "232", rgb: [7, 22, 80] },
  { code: 31, name: "Salmon Pink", fr: "Salmon Pink", catalog: "233", rgb: [249, 153, 162] },
  { code: 32, name: "Coral", fr: "Coral", catalog: "234", rgb: [249, 103, 107] },
  { code: 33, name: "Burnt Orange", fr: "Burnt Orange", catalog: "235", rgb: [227, 49, 31] },
  { code: 34, name: "Cinnamon", fr: "Cinnamon", catalog: "236", rgb: [226, 161, 136] },
  { code: 35, name: "Umber", fr: "Umber", catalog: "237", rgb: [181, 148, 116] },
  { code: 36, name: "Blond", fr: "Blond", catalog: "238", rgb: [228, 207, 153] },
  { code: 37, name: "Sunflower", fr: "Sunflower", catalog: "239", rgb: [255, 203, 0] },
  { code: 38, name: "Orchid Pink", fr: "Orchid Pink", catalog: "240", rgb: [225, 173, 212] },
  { code: 39, name: "Peony Purple", fr: "Peony Purple", catalog: "241", rgb: [195, 0, 126] },
  { code: 40, name: "Burgundy", fr: "Burgundy", catalog: "242", rgb: [128, 0, 75] },
  { code: 41, name: "Royal Purple", fr: "Royal Purple", catalog: "243", rgb: [84, 5, 113] },
  { code: 42, name: "Cardinal Red", fr: "Cardinal Red", catalog: "244", rgb: [177, 5, 37] },
  { code: 43, name: "Opal Green", fr: "Opal Green", catalog: "245", rgb: [202, 224, 192] },
  { code: 44, name: "Moss Green", fr: "Moss Green", catalog: "246", rgb: [137, 152, 86] },
  { code: 45, name: "Meadow Green", fr: "Meadow Green", catalog: "247", rgb: [92, 148, 26] },
  { code: 46, name: "Dark Green", fr: "Dark Green", catalog: "248", rgb: [0, 49, 20] },
  { code: 47, name: "Aquamarine", fr: "Aquamarine", catalog: "249", rgb: [93, 174, 148] },
  { code: 48, name: "Emerald Green", fr: "Emerald Green", catalog: "250", rgb: [76, 191, 143] },
  { code: 49, name: "Peacock Green", fr: "Peacock Green", catalog: "251", rgb: [0, 119, 114] },
  { code: 50, name: "Dark Gray", fr: "Dark Gray", catalog: "252", rgb: [89, 91, 97] },
  { code: 51, name: "Ivory White", fr: "Ivory White", catalog: "253", rgb: [255, 255, 242] },
  { code: 52, name: "Hazel", fr: "Hazel", catalog: "254", rgb: [177, 88, 24] },
  { code: 53, name: "Toast", fr: "Toast", catalog: "255", rgb: [203, 138, 7] },
  { code: 54, name: "Salmon", fr: "Salmon", catalog: "256", rgb: [152, 108, 128] },
  { code: 55, name: "Cocoa Brown", fr: "Cocoa Brown", catalog: "257", rgb: [152, 105, 45] },
  { code: 56, name: "Sienna", fr: "Sienna", catalog: "258", rgb: [77, 52, 25] },
  { code: 57, name: "Sepia", fr: "Sepia", catalog: "259", rgb: [76, 51, 11] },
  { code: 58, name: "Dark Sepia", fr: "Dark Sepia", catalog: "260", rgb: [51, 32, 10] },
  { code: 59, name: "Violet Blue", fr: "Violet Blue", catalog: "261", rgb: [82, 58, 151] },
  { code: 60, name: "Blue Ink", fr: "Blue Ink", catalog: "262", rgb: [13, 33, 126] },
  { code: 61, name: "Sola Blue", fr: "Sola Blue", catalog: "263", rgb: [30, 119, 172] },
  { code: 62, name: "Green Dust", fr: "Green Dust", catalog: "264", rgb: [178, 221, 83] },
  { code: 63, name: "Crimson", fr: "Crimson", catalog: "265", rgb: [243, 54, 137] },
  { code: 64, name: "Floral Pink", fr: "Floral Pink", catalog: "266", rgb: [222, 100, 158] },
  { code: 65, name: "Wine", fr: "Wine", catalog: "267", rgb: [152, 65, 97] },
  { code: 66, name: "Olive Drab", fr: "Olive Drab", catalog: "268", rgb: [76, 86, 18] },
  { code: 67, name: "Meadow", fr: "Meadow", catalog: "269", rgb: [76, 136, 31] },
  { code: 68, name: "Mustard", fr: "Mustard", catalog: "270", rgb: [228, 222, 121] },
  { code: 69, name: "Yellow Ocher", fr: "Yellow Ocher", catalog: "271", rgb: [203, 138, 26] },
  { code: 70, name: "Old Gold", fr: "Old Gold", catalog: "272", rgb: [203, 162, 28] },
  { code: 71, name: "Honey Dew", fr: "Honey Dew", catalog: "273", rgb: [255, 152, 5] },
  { code: 72, name: "Tangerine", fr: "Tangerine", catalog: "274", rgb: [252, 178, 87] },
  { code: 73, name: "Canary Yellow", fr: "Canary Yellow", catalog: "275", rgb: [255, 229, 5] },
  { code: 74, name: "Vermilion", fr: "Vermilion", catalog: "202", rgb: [240, 51, 31] },
  { code: 75, name: "Bright Green", fr: "Bright Green", catalog: "206", rgb: [26, 132, 45] },
  { code: 76, name: "Ocean Blue", fr: "Ocean Blue", catalog: "222", rgb: [56, 108, 174] },
  { code: 77, name: "Beige Gray", fr: "Beige Gray", catalog: "223", rgb: [227, 196, 180] },
  { code: 78, name: "Bamboo", fr: "Bamboo", catalog: "224", rgb: [227, 172, 129] },
];

export type PaletteId = "brother" | "janome";

export const PALETTES: Record<PaletteId, { label: string; threads: BrotherThread[] }> = {
  brother: { label: "Brother", threads: BROTHER_THREADS },
  janome: { label: "Janome", threads: JANOME_THREADS },
};

/** A thread of a design: its colour, and its index in the palette of the format when it has one. */
export interface ThreadColor {
  rgb: [number, number, number];
  code?: number;
}

export const rgbHex = (rgb: [number, number, number]) => `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
export const hexRgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

export const threadByCode = (code: number): BrotherThread => BROTHER_THREADS[code - 1] ?? BROTHER_THREADS[19];

export const threadHex = (t: BrotherThread) => `#${t.rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
