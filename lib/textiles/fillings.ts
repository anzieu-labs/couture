import { localized } from "../i18n";
import type { ClothParams } from "../sim/model";

/**
 * What a thing sewn shut is filled with (a cushion: lib/pattern/plush.ts). As a textile has
 * its mechanics, a filling has its own: how much a litre of it weighs, how hard it pushes
 * back when squeezed, and how much of its weight it passes on sideways — a loose grain flows
 * and spreads the thing out, a springy fibre holds itself up (lib/sim/model.ts STUFFING).
 * Orders of magnitude, from what cushion inserts of these weigh: not measured.
 */
export interface Filling {
  id: string;
  name: string;
  /** One line under the name. */
  description: string;
  /** Bulk density as packed in a cushion (kg/m³). */
  density: number;
  /** Pressure it pushes back with per unit of compression (Pa). */
  stiffness: number;
  /** Share of its weight that bears sideways on the cloth: 1 for what flows like a liquid, 0 for a block. */
  flow: number;
}

export const FILLINGS: Filling[] = [
  { id: "fibre", name: "Ouate polyester", description: "Fibre en vrac : gonflante et légère, elle reprend sa forme.", density: 25, stiffness: 600, flow: 0.3 },
  { id: "down", name: "Plumes et duvet", description: "Souple et plus lourd : le coussin s'affaisse et se creuse.", density: 45, stiffness: 250, flow: 0.7 },
  { id: "foam", name: "Flocons de mousse", description: "Ferme : le coussin reste bombé et se tasse peu.", density: 35, stiffness: 1500, flow: 0.1 },
  { id: "hulls", name: "Balles d'épeautre", description: "Grains lourds qui coulent : le coussin s'étale et se pose à plat.", density: 150, stiffness: 1500, flow: 1 },
];

export const fillingOf = (id: unknown): Filling => FILLINGS.find((f) => f.id === id) ?? FILLINGS[0];

/** What the simulation needs of a filling (ClothParams). */
export const fillingMechanics = (f: Filling): Pick<ClothParams, "stuffingStiffness" | "stuffingWeight"> => ({
  stuffingStiffness: f.stiffness,
  stuffingWeight: f.density * 9.81 * f.flow,
});

// In the language of the page (lib/i18n).
const FILLING_TEXT: Record<string, { en: [string, string]; es: [string, string]; de: [string, string] }> = {
  fibre: { en: ["Polyester wadding", "Loose fibre: springy and light, it gets its shape back."], es: ["Guata de poliéster", "Fibra suelta: esponjosa y ligera, recupera su forma."], de: ["Polyester-Füllwatte", "Lose Faser: federnd und leicht, findet in ihre Form zurück."] },
  down: { en: ["Feathers and down", "Soft and heavier: the cushion sags and hollows."], es: ["Plumas y plumón", "Suave y más pesado: el cojín se hunde y se ahueca."], de: ["Federn und Daunen", "Weich und schwerer: Das Kissen sackt ein und bekommt Mulden."] },
  foam: { en: ["Foam flakes", "Firm: the cushion stays domed and settles little."], es: ["Copos de espuma", "Firme: el cojín sigue abombado y se asienta poco."], de: ["Schaumstoffflocken", "Fest: Das Kissen bleibt gewölbt und setzt sich kaum."] },
  hulls: { en: ["Spelt hulls", "Heavy grains that flow: the cushion spreads and lies flat."], es: ["Cascarilla de espelta", "Granos pesados que fluyen: el cojín se extiende y queda plano."], de: ["Dinkelspelz", "Schwere, fließende Körner: Das Kissen breitet sich aus und liegt flach."] },
};
for (const f of FILLINGS) {
  const t = FILLING_TEXT[f.id];
  if (t) localized(f, { en: { name: t.en[0], description: t.en[1] }, es: { name: t.es[0], description: t.es[1] }, de: { name: t.de[0], description: t.de[1] } });
}
