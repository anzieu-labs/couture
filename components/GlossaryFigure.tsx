import type { GlossaryFigureId } from "@/lib/glossary";
import { lookup } from "@/lib/i18n";

/** The words written on the drawings, in English, Spanish and German (lib/i18n lookup). */
const WORDS: Record<string, { en: string; es: string; de: string }> = {
  "ligne de coupe": { en: "cutting line", es: "línea de corte", de: "Schnittlinie" },
  marge: { en: "allowance", es: "margen", de: "Nahtzugabe" },
  "ligne de couture": { en: "stitching line", es: "línea de costura", de: "Nahtlinie" },
  lisière: { en: "selvedge", es: "orillo", de: "Webkante" },
  "chaîne (en long)": { en: "warp (lengthwise)", es: "urdimbre (a lo largo)", de: "Kette (längs)" },
  "trame (en large)": { en: "weft (crosswise)", es: "trama (a lo ancho)", de: "Schuss (quer)" },
  chaîne: { en: "warp", es: "urdimbre", de: "Kette" },
  trame: { en: "weft", es: "trama", de: "Schuss" },
  colonne: { en: "wale", es: "columna", de: "Maschenstäbchen" },
  rangée: { en: "course", es: "pasada", de: "Maschenreihe" },
  corps: { en: "body", es: "cuerpo", de: "Körper" },
  vêtement: { en: "garment", es: "prenda", de: "Kleidungsstück" },
  aisance: { en: "ease", es: "holgura", de: "Bewegungszugabe" },
  cintrage: { en: "shaping", es: "entallado", de: "Taillierung" },
  taille: { en: "waist", es: "cintura", de: "Taille" },
  encolure: { en: "neckline", es: "escote", de: "Halsausschnitt" },
  abaissée: { en: "lowered", es: "bajado", de: "vertieft" },
  emmanchure: { en: "armhole", es: "sisa", de: "Armloch" },
  épaule: { en: "shoulder", es: "hombro", de: "Schulter" },
  "dessous de bras": { en: "underarm", es: "bajo del brazo", de: "Achsel" },
  "tête de manche": { en: "sleeve cap", es: "copa de la manga", de: "Armkugel" },
  hauteur: { en: "height", es: "altura", de: "Höhe" },
  manche: { en: "sleeve", es: "manga", de: "Ärmel" },
  embu: { en: "ease", es: "embebido", de: "Bewegungszugabe" },
  "à coudre ensemble": { en: "to sew together", es: "para coser juntos", de: "zusammennähen" },
  évasement: { en: "flare", es: "vuelo", de: "Ausstellung" },
  hanche: { en: "hip", es: "cadera", de: "Hüfte" },
  pinces: { en: "darts", es: "pinzas", de: "Abnäher" },
  hanches: { en: "hips", es: "caderas", de: "Hüften" },
  fronces: { en: "gathers", es: "frunces", de: "Kräuselung" },
  ampleur: { en: "fullness", es: "volumen", de: "Weite" },
  "à plat": { en: "flat", es: "en plano", de: "flach" },
  "marge d'ourlet": { en: "hem allowance", es: "margen de dobladillo", de: "Saumzugabe" },
  pliure: { en: "fold", es: "doblez", de: "Bruch" },
  "replié, vu de côté": { en: "folded, side view", es: "doblado, visto de lado", de: "gefaltet, Seitenansicht" },
  point: { en: "stitch", es: "puntada", de: "Naht" },
  pli: { en: "fold", es: "doblez", de: "Bruch" },
  déplié: { en: "unfolded", es: "desdoblado", de: "aufgeklappt" },
  devant: { en: "front", es: "delantero", de: "Vorderteil" },
  dos: { en: "back", es: "espalda", de: "Rückenteil" },
  cran: { en: "notch", es: "piquete", de: "Knipsmarke" },
  double: { en: "double", es: "doble", de: "doppelt" },
  "droit-fil": { en: "straight grain", es: "hilo recto", de: "Fadenlauf" },
  laize: { en: "width", es: "ancho", de: "Breite" },
  métrage: { en: "yardage", es: "metraje", de: "Stoffverbrauch" },
  "longueur à acheter": { en: "length to buy", es: "largo que comprar", de: "zu kaufende Länge" },
  "en travers": { en: "crosswise", es: "al través", de: "quer" },
  "après lavage": { en: "after washing", es: "tras el lavado", de: "nach dem Waschen" },
  avant: { en: "before", es: "antes", de: "vorher" },
  "pages à assembler bord à bord": { en: "pages to join edge to edge", es: "páginas que unir borde con borde", de: "Seiten Kante an Kante zusammenfügen" },
  toile: { en: "plain", es: "tafetán", de: "Leinwand" },
  sergé: { en: "twill", es: "sarga", de: "Köper" },
  satin: { en: "satin", es: "raso", de: "Satin" },
  endroit: { en: "right side", es: "derecho", de: "rechte Seite" },
  envers: { en: "wrong side", es: "revés", de: "linke Seite" },
  élastique: { en: "stretchy", es: "elástico", de: "dehnbar" },
  "alvéoles en relief": { en: "raised cells", es: "celdas en relieve", de: "erhabene Waben" },
  "sens du poil": { en: "pile direction", es: "sentido del pelo", de: "Strichrichtung" },
  "fond du tissu": { en: "fabric base", es: "fondo de la tela", de: "Grundgewebe" },
  "grammage : 180 g/m²": { en: "weight: 180 g/m²", es: "gramaje: 180 g/m²", de: "Gewicht: 180 g/m²" },
  rigide: { en: "stiff", es: "rígida", de: "steif" },
  fluide: { en: "fluid", es: "fluida", de: "fließend" },
  "bord de table": { en: "table edge", es: "borde de la mesa", de: "Tischkante" },
  carrure: { en: "shoulder width", es: "ancho de hombros", de: "Schulterbreite" },
  "pointe d'épaule": { en: "shoulder point", es: "punto del hombro", de: "Schulterpunkt" },
  nuque: { en: "nape", es: "nuca", de: "Nacken" },
  "nuque-taille": { en: "nape to waist", es: "nuca-cintura", de: "Rückenlänge" },
  "vu de dos": { en: "back view", es: "vista de espalda", de: "Rückansicht" },
  poitrine: { en: "bust", es: "pecho", de: "Brust" },
  "1 dessus, 1 dessous": { en: "1 over, 1 under", es: "1 encima, 1 debajo", de: "1 drüber, 1 drunter" },
  "en damier": { en: "checkerboard", es: "en damero", de: "Schachbrett" },
  "3 dessus, 1 dessous": { en: "3 over, 1 under", es: "3 encima, 1 debajo", de: "3 drüber, 1 drunter" },
  "décalé à chaque rang": { en: "shifted every row", es: "desplazado en cada pasada", de: "jede Reihe versetzt" },
  "4 dessus, 1 dessous": { en: "4 over, 1 under", es: "4 encima, 1 debajo", de: "4 drüber, 1 drunter" },
  "croisements dispersés": { en: "scattered crossings", es: "cruces dispersos", de: "verstreute Kreuzungen" },
};

/**
 * The drawings of the glossary (lib/glossary.ts): one small diagram per sewing word that is
 * better shown than told. All in the same 256 × 128 frame, drawn in lines like the patterns
 * of the workshop — ink for what is there, the accent for what the word names.
 */

const INK = "var(--color-ink)", MUTED = "var(--color-muted)", LINE = "var(--color-line)", CANVAS = "var(--color-canvas)";
const ACCENT = "#c0643e", TINT = "#f3ddd3", PALE = "#cfc8bc";

type P = [number, number];

function Label({ x, y, anchor = "start", color = MUTED, bold, size = 9.5, children }: { x: number; y: number; anchor?: "start" | "middle" | "end"; color?: string; bold?: boolean; size?: number; children: React.ReactNode }) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={size} fontWeight={bold || color === ACCENT ? 600 : 400} fill={color} stroke="none">
      {typeof children === "string" ? lookup(children, WORDS) : children}
    </text>
  );
}

/** A line ending in an arrow head (both ends: a measure). */
function Arrow({ a, b, both, color = ACCENT, width = 1.5 }: { a: P; b: P; both?: boolean; color?: string; width?: number }) {
  const dir = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const head = (p: P, d: number) =>
    `M${(p[0] - 4.5 * Math.cos(d - 0.5)).toFixed(1)} ${(p[1] - 4.5 * Math.sin(d - 0.5)).toFixed(1)}L${p[0]} ${p[1]}L${(p[0] - 4.5 * Math.cos(d + 0.5)).toFixed(1)} ${(p[1] - 4.5 * Math.sin(d + 0.5)).toFixed(1)}`;
  return <path d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}${head(b, dir)}${both ? head(a, dir + Math.PI) : ""}`} stroke={color} strokeWidth={width} />;
}

// ---------------------------------------------------------------------------- pattern pieces

/** The front of a t-shirt, sleeveless: neck at the top, hem at the bottom, 92 × 104 about (128, 66). */
const BODICE = "M112 14Q128 34 144 14L168 22C160 32 160 52 174 58L174 118L82 118L82 58C96 52 96 32 88 22Z";
const NECK = "M112 14Q128 34 144 14";
const ARMHOLES = "M168 22C160 32 160 52 174 58M82 58C96 52 96 32 88 22";
/** Its right half, closed by the centre line. */
const HALF_BODICE = "M128 24Q136 24 144 14L168 22C160 32 160 52 174 58L174 118L128 118Z";
/** A sleeve: its cap at the top, 116 × 94 about (128, 69). */
const SLEEVE = "M70 70C96 66 104 22 128 22C152 22 160 66 186 70L176 116L80 116Z";
const SLEEVE_CAP = "M70 70C96 66 104 22 128 22C152 22 160 66 186 70";

/** A piece laid on the fabric: about (x, y), scaled, lying along the fabric (its top to the left) unless `upright`. */
function Laid({ d, x, y, scale, upright, about = [128, 66], stroke = INK }: { d: string; x: number; y: number; scale: number; upright?: boolean; about?: P; stroke?: string }) {
  return <path d={d} transform={`translate(${x} ${y}) rotate(${upright ? 0 : -90}) scale(${scale}) translate(${-about[0]} ${-about[1]})`} fill="white" stroke={stroke} vectorEffect="non-scaling-stroke" />;
}

/** The margin around a piece, between its stitching line and its cutting line: `mark` is what the word names. */
function Allowance({ mark }: { mark: "band" | "seam" | "cut" }) {
  const at = (on: boolean) => (on ? ACCENT : MUTED);
  return (
    <>
      <g transform="translate(-28 0)" strokeLinejoin="miter">
        <path d={BODICE} stroke={mark === "cut" ? ACCENT : INK} strokeWidth={mark === "cut" ? 19 : 17.5} />
        <path d={BODICE} stroke={mark === "band" ? TINT : "#f4f1ec"} strokeWidth={16} />
        <path d={BODICE} fill="white" stroke={mark === "seam" ? ACCENT : MUTED} strokeWidth={mark === "seam" ? 2 : 1.2} strokeDasharray="4 3" />
      </g>
      <path d="M156 60H168M151 82H168M147 104H168" stroke={LINE} strokeWidth={1} />
      <Label x={172} y={63} color={at(mark === "cut")}>ligne de coupe</Label>
      <Label x={172} y={85} color={at(mark === "band")}>marge</Label>
      <Label x={172} y={107} color={at(mark === "seam")}>ligne de couture</Label>
    </>
  );
}

// ---------------------------------------------------------------------------- the fabric

/** A length of fabric lying across the frame: its selvedges at the top and at the bottom, its length running to the right. */
function Fabric({ selvedge, threads, fill = "white", children }: { selvedge?: boolean; threads?: boolean; fill?: string; children?: React.ReactNode }) {
  return (
    <>
      <path d="M20 26H236q4 9.5 0 19t0 19t0 19t0 19H20Z" fill={fill} stroke={LINE} />
      {threads && [35.5, 45, 54.5, 64, 73.5, 83, 92.5].map((y) => <path key={y} d={`M24 ${y}H232`} stroke={LINE} strokeWidth={0.8} />)}
      <path d="M20 26H236M20 102H236" stroke={selvedge ? ACCENT : INK} strokeWidth={selvedge ? 3 : 2} />
      <Label x={22} y={19} color={selvedge ? ACCENT : MUTED}>lisière</Label>
      <Label x={22} y={116} color={selvedge ? ACCENT : MUTED}>lisière</Label>
      {children}
    </>
  );
}

/**
 * Woven threads, `n` each way from (x, y): the warp upright, the weft across, which goes over
 * where `over` says the warp does not.
 */
function Weave({ x, y, n, pitch, over, warp = INK, weft = ACCENT }: { x: number; y: number; n: number; pitch: number; over: (i: number, j: number) => boolean; warp?: string; weft?: string }) {
  const t = pitch * 0.64, pad = (pitch - t) / 2, size = n * pitch;
  const all = Array.from({ length: n }, (_, i) => i);
  return (
    <g stroke="white" strokeWidth={0.8}>
      {all.map((j) => <rect key={`weft${j}`} x={x} y={y + j * pitch + pad} width={size} height={t} rx={t / 4} fill={weft} />)}
      {all.map((i) => <rect key={`warp${i}`} x={x + i * pitch + pad} y={y} width={t} height={size} rx={t / 4} fill={warp} />)}
      {all.flatMap((i) =>
        all.map((j) => {
          if (over(i, j)) return null;
          const px = x + i * pitch - 0.5, py = y + j * pitch + pad;
          return (
            <g key={`${i}/${j}`}>
              <rect x={px} y={py} width={pitch + 1} height={t} fill={weft} stroke="none" />
              <path d={`M${px} ${py}h${pitch + 1}M${px} ${py + t}h${pitch + 1}`} />
            </g>
          );
        }),
      )}
    </g>
  );
}

const PLAIN = (i: number, j: number) => (i + j) % 2 === 0;
/** 3/1: the warp over three wefts, under one, a thread further at each row. */
const TWILL = (i: number, j: number) => (i + j) % 4 !== 0;
/** Five-end satin, warp-faced: one crossing per thread in five, moved by two at each row. */
const SATIN = (i: number, j: number) => i % 5 !== (2 * j) % 5;

/** One weave, and what to read in it. */
function OneWeave({ over, n = 8, lines }: { over: (i: number, j: number) => boolean; n?: number; lines: [string, string] }) {
  return (
    <>
      <Weave x={16} y={16} n={n} pitch={96 / n} over={over} />
      <Label x={130} y={42} color={ACCENT}>{lines[0]}</Label>
      <Label x={130} y={56}>{lines[1]}</Label>
      <rect x={130} y={76} width={9} height={9} rx={2} fill={INK} stroke="none" />
      <Label x={145} y={84}>chaîne (en long)</Label>
      <rect x={130} y={93} width={9} height={9} rx={2} fill={ACCENT} stroke="none" />
      <Label x={145} y={101}>trame (en large)</Label>
    </>
  );
}

/** Woven threads with their two directions: `mark` is the one the word names (none: both). */
function Woven({ mark }: { mark?: "warp" | "weft" }) {
  const warp = mark === "weft" ? PALE : mark === "warp" ? ACCENT : INK, weft = mark === "warp" ? PALE : ACCENT;
  return (
    <>
      <Weave x={80} y={8} n={8} pitch={12} over={PLAIN} warp={warp} weft={weft} />
      <Arrow a={[68, 12]} b={[68, 100]} both color={mark === "weft" ? MUTED : warp} />
      <Label x={60} y={59} anchor="end" color={mark === "weft" ? MUTED : warp} bold={mark !== "weft"}>chaîne</Label>
      <Arrow a={[84, 115]} b={[172, 115]} both color={mark === "warp" ? MUTED : ACCENT} />
      <Label x={182} y={118} color={mark === "warp" ? MUTED : ACCENT} bold={mark !== "warp"}>trame</Label>
    </>
  );
}

/** Knitted loops, seen from the right side: a V per stitch. `wale` / `course`: the column or the row the word names. */
function Stitches({ x, y, cols, rows, wale, course, color = "#8d857a", purl }: { x: number; y: number; cols: number; rows: number; wale?: number; course?: number; color?: string; purl?: (c: number) => boolean }) {
  const out: React.ReactNode[] = [];
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      const cx = x + c * 14 + 7, cy = y + r * 12 + 1;
      const hot = c === wale || r === course;
      out.push(
        purl?.(c) ? (
          <path key={`${c}/${r}`} d={`M${cx - 3.5} ${cy + 5}q3.5 -3 7 0`} stroke={PALE} strokeWidth={2.6} />
        ) : (
          <path key={`${c}/${r}`} d={`M${cx - 4.5} ${cy}L${cx} ${cy + 9}L${cx + 4.5} ${cy}`} stroke={hot ? ACCENT : color} strokeWidth={3} />
        ),
      );
    }
  return <>{out}</>;
}

function Knit({ mark }: { mark?: "wale" | "course" }) {
  return (
    <>
      <Stitches x={66} y={12} cols={9} rows={7} wale={mark === "wale" ? 4 : undefined} course={mark === "course" ? 3 : undefined} color={mark ? PALE : "#8d857a"} />
      <Arrow a={[54, 14]} b={[54, 94]} both color={mark === "wale" ? ACCENT : MUTED} />
      <Label x={47} y={57} anchor="end" color={mark === "wale" ? ACCENT : MUTED}>colonne</Label>
      <Arrow a={[70, 106]} b={[188, 106]} both color={mark === "course" ? ACCENT : MUTED} />
      <Label x={129} y={121} anchor="middle" color={mark === "course" ? ACCENT : MUTED}>rangée</Label>
    </>
  );
}

// ---------------------------------------------------------------------------- the body

/** A dress form, from the neck to the hips. */
const FORM = "M118 6V18L86 30C82 38 86 46 92 52C96 64 100 74 100 84C98 98 94 108 92 120H164C162 108 158 98 156 84C156 74 160 64 164 52C170 46 174 38 170 30L138 18V6Z";
const GIRTHS = { bust: { y: 56, rx: 34.5, name: "poitrine" }, waist: { y: 84, rx: 28, name: "taille" }, hips: { y: 110, rx: 34.5, name: "hanches" } };

/** A tape round the form at one of its levels. */
function Girth({ at, hot }: { at: keyof typeof GIRTHS; hot?: boolean }) {
  const { y, rx, name } = GIRTHS[at];
  return (
    <>
      <path d={`M${128 - rx} ${y}A${rx} 5 0 0 1 ${128 + rx} ${y}`} stroke={hot ? ACCENT : PALE} strokeWidth={hot ? 1.5 : 1} strokeDasharray="3 3" />
      <path d={`M${128 - rx} ${y}A${rx} 5 0 0 0 ${128 + rx} ${y}`} stroke={hot ? ACCENT : PALE} strokeWidth={hot ? 2.2 : 1} />
      <Label x={178} y={y + 3} color={hot ? ACCENT : MUTED}>{name}</Label>
    </>
  );
}

function Form({ children }: { children: React.ReactNode }) {
  return (
    <>
      <path d={FORM} fill="white" />
      <ellipse cx={128} cy={6} rx={10} ry={2.5} fill="white" />
      {children}
    </>
  );
}

// ---------------------------------------------------------------------------- the drawings

const FIGURES: Record<GlossaryFigureId, () => React.ReactNode> = {
  ease: () => (
    <>
      <path d="M60 64a68 46 0 1 0 136 0a68 46 0 1 0 -136 0ZM76 64a52 34 0 1 1 104 0a52 34 0 1 1 -104 0Z" fill={TINT} fillRule="evenodd" stroke="none" />
      <ellipse cx={128} cy={64} rx={52} ry={34} fill={CANVAS} stroke={MUTED} />
      <ellipse cx={128} cy={64} rx={68} ry={46} />
      <Label x={128} y={67} anchor="middle">corps</Label>
      <Label x={128} y={13} anchor="middle" color={INK}>vêtement</Label>
      <Arrow a={[181, 64]} b={[195, 64]} both />
      <Label x={202} y={67} color={ACCENT}>aisance</Label>
    </>
  ),
  waistShaping: () => (
    <>
      <path d="M112 14Q128 34 144 14L168 22C160 32 160 52 174 58C164 76 164 96 176 118L80 118C92 96 92 76 82 58C96 52 96 32 88 22Z" fill="white" />
      <path d="M174 58V118M82 58V118" stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />
      <path d="M174 58C164 76 164 96 176 118M82 58C92 76 92 96 80 118" stroke={ACCENT} strokeWidth={2.5} />
      <Arrow a={[192, 86]} b={[171, 86]} />
      <Arrow a={[64, 86]} b={[85, 86]} />
      <Label x={196} y={89} color={ACCENT}>cintrage</Label>
      <Label x={128} y={89} anchor="middle">taille</Label>
    </>
  ),
  neckline: () => (
    <>
      <path d={BODICE} fill="white" />
      <path d={NECK} stroke={ACCENT} strokeWidth={3} />
      <Label x={128} y={44} anchor="middle" color={ACCENT}>encolure</Label>
      <Arrow a={[128, 3]} b={[128, 20]} color={MUTED} width={1} />
      <Label x={135} y={9}>abaissée</Label>
    </>
  ),
  armhole: () => (
    <>
      <path d={BODICE} fill="white" />
      <path d={ARMHOLES} stroke={ACCENT} strokeWidth={3} />
      <Label x={184} y={42} color={ACCENT}>emmanchure</Label>
      <Label x={184} y={20}>épaule</Label>
      <Label x={184} y={64}>dessous de bras</Label>
    </>
  ),
  sleeveCap: () => (
    <>
      <path d={SLEEVE} fill="white" transform="translate(0 4)" />
      <path d="M70 74H186" stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />
      <path d={SLEEVE_CAP} stroke={ACCENT} strokeWidth={3} transform="translate(0 4)" />
      <Label x={128} y={15} anchor="middle" color={ACCENT}>tête de manche</Label>
      <Arrow a={[128, 30]} b={[128, 72]} both color={MUTED} width={1} />
      <Label x={134} y={68}>hauteur</Label>
      <Label x={128} y={104} anchor="middle">manche</Label>
    </>
  ),
  sleeveEase: () => (
    <>
      <Label x={8} y={48}>tête de manche</Label>
      <Label x={8} y={104}>emmanchure</Label>
      <path d="M96 44H216" strokeWidth={5} />
      <path d="M216 44H240" stroke={ACCENT} strokeWidth={5} />
      <path d="M96 100H216" strokeWidth={5} />
      <path d="M216 34V110" stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />
      <Label x={228} y={32} anchor="middle" color={ACCENT}>embu</Label>
      <Label x={156} y={76} anchor="middle">à coudre ensemble</Label>
    </>
  ),
  flare: () => (
    <>
      <path d="M104 16Q128 20 152 16L164 46L184 116Q128 122 72 116L92 46Z" fill="white" />
      <path d="M164 46V116M92 46V116" stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />
      <path d="M164 46L184 116M92 46L72 116" stroke={ACCENT} strokeWidth={2.5} />
      <Arrow a={[164, 108]} b={[182, 108]} both />
      <Label x={190} y={104} color={ACCENT}>évasement</Label>
      <Label x={170} y={44}>hanche</Label>
      <Label x={158} y={14}>taille</Label>
    </>
  ),
  dart: () => (
    <>
      <path d="M78 20Q128 26 178 20L184 112H72Z" fill="white" />
      <path d="M100 21.5L107 64L114 22.5ZM142 22.5L149 64L156 21.5Z" fill={TINT} stroke={ACCENT} strokeWidth={2} />
      <Label x={128} y={80} anchor="middle" color={ACCENT}>pinces</Label>
      <Label x={190} y={24}>taille</Label>
      <Label x={190} y={110}>hanches</Label>
    </>
  ),
  gather: () => (
    <>
      <path d="M88 34L52 110q6.3 5 12.7 0t12.7 0t12.7 0t12.7 0t12.7 0t12.7 0t12.7 0t12.7 0t12.7 0t12.7 0t12.7 0t12.7 0L168 34Z" fill="white" />
      {Array.from({ length: 11 }, (_, i) => (
        <path key={i} d={`M${92 + i * 7.2} 35L${64.7 + i * 12.66} 106`} stroke={PALE} strokeWidth={1} />
      ))}
      <rect x={88} y={22} width={80} height={12} rx={2} fill={TINT} stroke={ACCENT} />
      <Label x={176} y={31} color={ACCENT}>fronces</Label>
      <Label x={208} y={84}>ampleur</Label>
    </>
  ),
  allowance: () => <Allowance mark="band" />,
  seamLine: () => <Allowance mark="seam" />,
  cutLine: () => <Allowance mark="cut" />,
  hem: () => (
    <>
      <Label x={75} y={12} anchor="middle">à plat</Label>
      <path d="M30 18H120V108H30Z" fill="white" />
      <path d="M30.75 86H119.25V107.25H30.75Z" fill={TINT} stroke="none" />
      <path d="M30 86H120" stroke={ACCENT} strokeDasharray="4 3" />
      <Label x={75} y={100} anchor="middle" color={ACCENT}>marge d&apos;ourlet</Label>
      <Label x={75} y={80} anchor="middle">pliure</Label>
      <Label x={196} y={12} anchor="middle">replié, vu de côté</Label>
      <path d="M186 20V104Q186 110 192 110Q198 110 198 104V72" strokeWidth={2.5} />
      <path d="M178 80H206" stroke={ACCENT} strokeWidth={2} strokeDasharray="3 3" />
      <Label x={212} y={83} color={ACCENT}>point</Label>
      <Arrow a={[136, 64]} b={[166, 64]} color={MUTED} width={1} />
    </>
  ),
  fold: () => (
    <>
      <path d="M44 6H104V124H44Z" fill={CANVAS} stroke={LINE} />
      <path d={HALF_BODICE} fill="white" transform="translate(-84 0)" />
      <path d="M44 6V124" stroke={ACCENT} strokeWidth={2.5} strokeDasharray="8 3 2 3" />
      <Label x={36} y={67} anchor="end" color={ACCENT}>pli</Label>
      <Label x={74} y={76} anchor="middle">½</Label>
      <Arrow a={[112, 66]} b={[136, 66]} color={MUTED} width={1} />
      <Label x={124} y={58} anchor="middle">déplié</Label>
      <path d={BODICE} fill="white" transform="translate(64 0)" />
      <path d="M192 24V118" stroke={MUTED} strokeWidth={1} strokeDasharray="8 3 2 3" />
    </>
  ),
  notch: () => (
    <>
      <path d="M28 14H102V114H28Z" fill="white" />
      <path d="M154 14H228V114H154Z" fill="white" />
      <path d="M102 46H154M102 84H154" stroke={MUTED} strokeWidth={1} strokeDasharray="2 3" />
      <path d="M94 46H102M154 46H162M94 82H102M94 86H102M154 82H162M154 86H162" stroke={ACCENT} strokeWidth={2.2} />
      <Label x={62} y={67} anchor="middle">devant</Label>
      <Label x={194} y={67} anchor="middle">dos</Label>
      <Label x={128} y={38} anchor="middle" color={ACCENT}>cran</Label>
      <Label x={128} y={104} anchor="middle" color={ACCENT}>double</Label>
    </>
  ),
  grain: () => (
    <Fabric threads>
      <Laid d={BODICE} x={128} y={64} scale={0.62} />
      <Arrow a={[103, 64]} b={[153, 64]} both width={2} />
      <Label x={128} y={57} anchor="middle" color={ACCENT}>droit-fil</Label>
    </Fabric>
  ),
  fabricWidth: () => (
    <Fabric>
      <Arrow a={[128, 30]} b={[128, 98]} both width={2} />
      <Label x={136} y={67} color={ACCENT}>laize</Label>
    </Fabric>
  ),
  selvedge: () => (
    <Fabric selvedge threads>
      <Arrow a={[92, 64]} b={[164, 64]} both color={MUTED} width={1} />
      <Label x={128} y={57} anchor="middle">droit-fil</Label>
    </Fabric>
  ),
  fabricLength: () => (
    <Fabric>
      <Arrow a={[25, 64]} b={[231, 64]} both width={2} />
      <Label x={128} y={56} anchor="middle" color={ACCENT}>métrage</Label>
      <Arrow a={[204, 30]} b={[204, 52]} color={MUTED} width={1} />
      <Arrow a={[204, 98]} b={[204, 76]} color={MUTED} width={1} />
      <Label x={198} y={90} anchor="end">laize</Label>
    </Fabric>
  ),
  layout: () => (
    <Fabric fill={TINT}>
      <Laid d={BODICE} x={57} y={64} scale={0.62} />
      <Laid d={BODICE} x={126} y={64} scale={0.62} />
      <Laid d={SLEEVE} about={[128, 69]} x={184} y={45} scale={0.3} />
      <Laid d={SLEEVE} about={[128, 69]} x={184} y={83} scale={0.3} />
      <Arrow a={[40, 64]} b={[76, 64]} both color={MUTED} width={1} />
      <Arrow a={[109, 64]} b={[145, 64]} both color={MUTED} width={1} />
      <path d="M206 30V98" stroke={ACCENT} strokeDasharray="4 3" />
      <Label x={234} y={116} anchor="end" color={ACCENT}>longueur à acheter</Label>
    </Fabric>
  ),
  crossGrain: () => (
    <Fabric threads>
      <Laid d={BODICE} x={62} y={64} scale={0.6} stroke={MUTED} />
      <Arrow a={[40, 64]} b={[84, 64]} both color={MUTED} width={1} />
      <Laid d={BODICE} x={144} y={64} scale={0.6} upright />
      <Arrow a={[144, 44]} b={[144, 92]} both width={2} />
      <Label x={180} y={67} color={ACCENT}>en travers</Label>
    </Fabric>
  ),
  shrink: () => (
    <>
      <path d="M64 20H196V108H64Z" stroke={MUTED} strokeWidth={1} strokeDasharray="4 3" />
      <path d="M64 20H182V98H64Z" fill="white" />
      <Arrow a={[196, 59]} b={[184, 59]} />
      <Arrow a={[123, 108]} b={[123, 100]} />
      <Label x={123} y={62} anchor="middle" color={INK}>après lavage</Label>
      <Label x={202} y={24}>avant</Label>
    </>
  ),
  tiles: () => (
    <>
      {[0, 1, 2].flatMap((c) =>
        [0, 1].map((r) => (
          <rect key={`${c}/${r}`} x={38 + c * 60} y={20 + r * 44} width={60} height={44} fill="white" stroke={PALE} strokeWidth={1} />
        )),
      )}
      <Laid d={BODICE} x={128} y={64} scale={0.78} upright stroke={ACCENT} />
      <path d="M98 20V108M158 20V108M38 64H218" stroke={PALE} strokeWidth={1} strokeDasharray="3 3" />
      <Label x={128} y={121} anchor="middle">pages à assembler bord à bord</Label>
    </>
  ),
  woven: () => <Woven />,
  warp: () => <Woven mark="warp" />,
  weft: () => <Woven mark="weft" />,
  weaves: () => (
    <>
      <Weave x={12} y={10} n={8} pitch={8.5} over={PLAIN} />
      <Weave x={94} y={10} n={8} pitch={8.5} over={TWILL} />
      <Weave x={176} y={10} n={8} pitch={8.5} over={SATIN} />
      <Label x={46} y={96} anchor="middle" color={INK}>toile</Label>
      <Label x={128} y={96} anchor="middle" color={INK}>sergé</Label>
      <Label x={210} y={96} anchor="middle" color={INK}>satin</Label>
      <rect x={66} y={110} width={8} height={8} rx={2} fill={INK} stroke="none" />
      <Label x={78} y={117.5}>chaîne</Label>
      <rect x={138} y={110} width={8} height={8} rx={2} fill={ACCENT} stroke="none" />
      <Label x={150} y={117.5}>trame</Label>
    </>
  ),
  plain: () => <OneWeave over={PLAIN} lines={["1 dessus, 1 dessous", "en damier"]} />,
  twill: () => <OneWeave over={TWILL} lines={["3 dessus, 1 dessous", "décalé à chaque rang"]} />,
  satin: () => <OneWeave over={SATIN} n={10} lines={["4 dessus, 1 dessous", "croisements dispersés"]} />,
  knit: () => <Knit />,
  wale: () => <Knit mark="wale" />,
  course: () => <Knit mark="course" />,
  rib: () => (
    <>
      {[0, 1, 2, 3, 4].map((k) => (
        <rect key={k} x={58 + k * 28} y={8} width={28} height={90} fill={k % 2 ? CANVAS : "white"} stroke="none" />
      ))}
      <Stitches x={58} y={12} cols={10} rows={7} purl={(c) => c % 4 >= 2} />
      <path d="M58 8H198V98H58Z" stroke={LINE} />
      <Label x={72} y={113} anchor="middle" color={INK}>endroit</Label>
      <Label x={156} y={113} anchor="middle">envers</Label>
      <Arrow a={[8, 48]} b={[50, 48]} both />
      <Label x={29} y={63} anchor="middle" color={ACCENT}>élastique</Label>
    </>
  ),
  pique: () => (
    <>
      <rect x={54} y={8} width={148} height={98} rx={6} fill={TINT} stroke="none" />
      {Array.from({ length: 6 }, (_, r) =>
        Array.from({ length: r % 2 ? 8 : 9 }, (_, c) => <circle key={`${r}/${c}`} cx={64 + c * 16 + (r % 2 ? 8 : 0)} cy={19 + r * 15.2} r={6} fill="white" stroke={ACCENT} strokeWidth={1.2} />),
      )}
      <Label x={128} y={121} anchor="middle">alvéoles en relief</Label>
    </>
  ),
  pile: () => (
    <>
      {Array.from({ length: 34 }, (_, i) => (
        <path key={i} d={`M${44 + i * 5} 94L${52 + i * 5} 66`} stroke={i % 2 ? ACCENT : "#d9906f"} strokeWidth={2} />
      ))}
      <path d="M36 96H220" strokeWidth={3} />
      <Arrow a={[92, 50]} b={[164, 50]} />
      <Label x={128} y={42} anchor="middle" color={ACCENT}>sens du poil</Label>
      <Label x={128} y={114} anchor="middle">fond du tissu</Label>
    </>
  ),
  weight: () => (
    <>
      <path d="M36 28H100V92H36Z" fill={TINT} />
      <Label x={68} y={21} anchor="middle">1 m</Label>
      <Label x={30} y={63} anchor="end">1 m</Label>
      <Arrow a={[112, 60]} b={[144, 60]} color={MUTED} width={1} />
      <path d="M176 48H208V60H176Z" fill={TINT} />
      <path d="M156 61H228" strokeWidth={2.5} />
      <path d="M192 62V72" />
      <rect x={160} y={72} width={64} height={32} rx={6} fill="white" />
      <Label x={192} y={93} anchor="middle" color={ACCENT} size={13}>180 g</Label>
      <Label x={192} y={120} anchor="middle">grammage : 180 g/m²</Label>
    </>
  ),
  bending: () => (
    <>
      <path d="M100 55H218" stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />
      <path d="M36 62V116M84 62V116" stroke={MUTED} />
      <rect x={16} y={56} width={84} height={6} fill={CANVAS} />
      <path d="M40 54H100Q160 54 216 68" strokeWidth={2.5} />
      <path d="M40 50H100Q120 50 124 106" stroke={ACCENT} strokeWidth={2.5} />
      <Label x={222} y={71} color={INK}>rigide</Label>
      <Label x={132} y={106} color={ACCENT}>fluide</Label>
      <Label x={58} y={44} anchor="middle">bord de table</Label>
    </>
  ),
  drape: () => (
    <>
      <path d="M38 30C36 60 34 80 32 100q4 5 8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0C94 80 92 60 90 30Z" fill="white" />
      <path d="M48 36L44 99M56 37L54 100M64 37V100M72 37L74 100M80 36L84 99" stroke={PALE} strokeWidth={1} />
      <ellipse cx={64} cy={30} rx={26} ry={7} fill="white" />
      <Label x={64} y={121} anchor="middle" color={ACCENT}>fluide</Label>
      <path d="M162 30C156 56 146 78 136 96q13 9 26 0t26 0t26 0t26 0C230 78 220 56 214 30Z" fill="white" />
      <path d="M176 36L163 97M200 36L213 97" stroke={PALE} strokeWidth={1} />
      <ellipse cx={188} cy={30} rx={26} ry={7} fill="white" />
      <Label x={188} y={121} anchor="middle" color={INK}>rigide</Label>
    </>
  ),
  shoulders: () => (
    <Form>
      <path d="M86 24V36M170 24V36" stroke={ACCENT} />
      <Arrow a={[87, 30]} b={[169, 30]} both width={2} />
      <Label x={128} y={46} anchor="middle" color={ACCENT}>carrure</Label>
      <Label x={178} y={33}>pointe d&apos;épaule</Label>
    </Form>
  ),
  napeToWaist: () => (
    <Form>
      <Girth at="waist" />
      <Arrow a={[128, 19]} b={[128, 83]} both width={2} />
      <circle cx={128} cy={18} r={2.2} fill={ACCENT} stroke="none" />
      <Label x={146} y={16}>nuque</Label>
      <Label x={178} y={54} color={ACCENT}>nuque-taille</Label>
      <Label x={128} y={112} anchor="middle">vu de dos</Label>
    </Form>
  ),
  bust: () => (
    <Form>
      <Girth at="bust" hot />
      <Girth at="waist" />
      <Girth at="hips" />
    </Form>
  ),
  waist: () => (
    <Form>
      <Girth at="bust" />
      <Girth at="waist" hot />
      <Girth at="hips" />
    </Form>
  ),
  hips: () => (
    <Form>
      <Girth at="bust" />
      <Girth at="waist" />
      <Girth at="hips" hot />
    </Form>
  ),
};

export function GlossaryFigure({ id }: { id: GlossaryFigureId }) {
  return (
    <svg viewBox="0 0 256 128" className="block w-full" aria-hidden>
      <g fill="none" stroke={INK} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        {FIGURES[id]()}
      </g>
    </svg>
  );
}
