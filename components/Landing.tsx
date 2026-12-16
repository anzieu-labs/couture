"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, type CSSProperties, type ReactNode } from "react";
import { messages } from "@/lib/i18n";
import dress from "@/public/garments/dress-femme.webp";
import longskirt from "@/public/garments/longskirt-femme.webp";
import trousers from "@/public/garments/trousers-femme.webp";
import tshirt from "@/public/garments/tshirt-homme.webp";
import { useLanguage, useT } from "./hooks/useT";
import { LanguageSelect } from "./LanguageSelect";

/**
 * The landing page (app/page.tsx): "la table de coupe". A tape measure, then the workshop's
 * features laid on a cutting mat, each tile opening on a question a sewer asks before cutting.
 * One action, repeated: open the workshop (/workshop). No picture of the interface, which
 * changes often: the garments are the catalogue's renders (public/garments), the rest is drawn.
 */

const T = messages({
  fr: {
    open: "Ouvrir l'atelier",
    language: "Langue",
    title: ["Le vêtement, sur le corps, ", "avant", " le premier coup de ciseaux."],
    lede: "Patrons à vos mesures, essayés en 3D dans votre tissu, imprimés avec leur notice de montage.",
    free: "Gratuit, sans compte, rien à installer.",
    fitQ: "« Est-ce que ça m'ira ? »",
    fitH: "Essayez-le sur votre corps.",
    fitP: "Le mannequin prend vos mesures. Le vêtement y est cousu, le tissu tombe et se plisse en temps réel. Faites-le marcher, s'asseoir, courir. La carte de serrage montre où il est à l'aise, près du corps ou trop serré pour ce tissu, et l'aisance s'affiche à la poitrine, à la taille, aux hanches.",
    poses: ["Debout", "Marche", "Assise", "Accroupie", "Course"],
    dressAlt: "Robe en jersey portée sur le mannequin 3D",
    catalogueQ: "« Je ne sais pas tracer un patron. »",
    catalogueH: "Dix-huit sont déjà tracés.",
    catalogueP: "T-shirts (col rond, col V, oversize à épaules tombantes), robe, jupes, pantalon, cape, sac banane, tote bag, coussins… selon les règles d'Aldrich : pinces, angles droits, aisances justes.",
    trousersAlt: "Pantalon",
    tshirtAlt: "T-shirt",
    skirtAlt: "Jupe longue",
    fabricQ: "« Et dans mon tissu ? »",
    fabricH: "Dix matières, tout réglable",
    fabricP: "Jersey, lin, denim, velours… couleur, motif, poids, tombé.",
    priceQ: "« C'est payant ? »",
    priceA: "Non.",
    priceP: "Tout est gratuit, sans abonnement. Un compte sert seulement à garder votre travail.",
    editQ: "« Il faudrait deux centimètres de plus. »",
    editH: "Retouchez à plat, voyez-le porté.",
    editP: "Un point déplacé, une courbe adoucie, une pince ajoutée : le vêtement se recoud aussitôt.",
    sketchQ: "« J'ai juste un croquis. »",
    sketchH: "C'est assez.",
    sketchP: "Photographiez-le : l'assistant le trace en patron avec les règles du catalogue, le pose sur le mannequin et répond à vos questions de couture. Il suffit d'être connecté.",
    embroideryQ: "« Ma brodeuse lira le fichier ? »",
    embroideryH: "Oui, à son format",
    embroideryP: "Brother, Janome, Bernina, Pfaff, Singer… cadre vérifié.",
    pocketQ: "« Une poche, ici. »",
    pocketH: "Poches, fermoirs, ceintures",
    pocketP: "Posés sur le patron, vus en volume.",
    hello: ["Bonjour.", "Hello.", "Hola.", "Hallo."],
    languagesH: "En quatre langues",
    languagesP: "L'atelier, les notices et l'assistant. Centimètres ou pouces.",
    keepQ: "« Et si je reviens demain ? »",
    keepH: "Tout est gardé sur votre compte",
    keepCard: "Robe d'été",
    keepCardSub: "jersey · broderie · ma morpho",
    printQ: "« Et après, comment je l'assemble ? »",
    printH: "Vous imprimez, la notice suit.",
    printP: "PDF à assembler en A4 ou Letter avec carré test, SVG pour le projecteur, DXF pour les logiciels. Pièces numérotées, crans, droit-fil, et l'ordre de montage pas à pas. Chaque bord a sa finition, ourlet, bord-côte, biais ou parementure, avec ses pièces en plus et son étape.",
    orderH: "Ordre de montage",
    order: ["Fermer les pinces", "Assembler les épaules", "Monter les manches", "Fermer les côtés", "Faire les ourlets"],
    end: "La table est dressée.",
    endP: "Gratuit, sans compte. Connectez-vous avec anzieu pour tout garder.",
  },
  en: {
    open: "Open the workshop",
    language: "Language",
    title: ["The garment, on the body, ", "before", " the first snip of the scissors."],
    lede: "Patterns made to your measurements, tried on in 3D in your fabric, printed with their sewing instructions.",
    free: "Free, no account, nothing to install.",
    fitQ: "“Will it suit me?”",
    fitH: "Try it on your own body.",
    fitP: "The mannequin takes your measurements. The garment is sewn onto it, and the fabric falls and creases in real time. Make it walk, sit, run. The snugness map shows where it is comfortable, close-fitting or too tight for that fabric, and the ease is shown at the chest, waist and hips.",
    poses: ["Standing", "Walking", "Sitting", "Crouching", "Running"],
    dressAlt: "Jersey dress worn on the 3D mannequin",
    catalogueQ: "“I can't draft a pattern.”",
    catalogueH: "Eighteen are already drafted.",
    catalogueP: "T-shirts (crew neck, V-neck, oversized with dropped shoulders), dress, skirts, trousers, cape, belt bag, tote bag, cushions… by Aldrich's rules: darts, square corners, the right ease.",
    trousersAlt: "Trousers",
    tshirtAlt: "T-shirt",
    skirtAlt: "Long skirt",
    fabricQ: "“And in my fabric?”",
    fabricH: "Ten fabrics, all adjustable",
    fabricP: "Jersey, linen, denim, velvet… colour, print, weight, drape.",
    priceQ: "“Does it cost anything?”",
    priceA: "No.",
    priceP: "Everything is free, no subscription. An account only keeps your work.",
    editQ: "“It needs two more centimetres.”",
    editH: "Alter it flat, see it worn.",
    editP: "Move a point, soften a curve, add a dart: the garment is sewn again at once.",
    sketchQ: "“I only have a sketch.”",
    sketchH: "That's enough.",
    sketchP: "Take a photo: the assistant drafts it as a pattern by the catalogue's rules, puts it on the mannequin and answers your sewing questions. Just sign in.",
    embroideryQ: "“Will my machine read the file?”",
    embroideryH: "Yes, in its own format",
    embroideryP: "Brother, Janome, Bernina, Pfaff, Singer… hoop checked.",
    pocketQ: "“A pocket, here.”",
    pocketH: "Pockets, clasps, waistbands",
    pocketP: "Placed on the pattern, seen in 3D.",
    hello: ["Bonjour.", "Hello.", "Hola.", "Hallo."],
    languagesH: "In four languages",
    languagesP: "The workshop, the instructions and the assistant. Centimetres or inches.",
    keepQ: "“What if I come back tomorrow?”",
    keepH: "Everything is kept on your account",
    keepCard: "Summer dress",
    keepCardSub: "jersey · embroidery · my body",
    printQ: "“And then, how do I put it together?”",
    printH: "You print, the instructions follow.",
    printP: "PDF to tile on A4 or Letter with a test square, SVG for the projector, DXF for pattern software. Numbered pieces, notches, grainlines, and the sewing order step by step. Every edge gets its finish, turned hem, rib band, bias binding or facing, with its extra pieces and its step.",
    orderH: "Sewing order",
    order: ["Sew the darts", "Join the shoulders", "Set in the sleeves", "Close the sides", "Hem"],
    end: "The table is set.",
    endP: "Free, no account. Sign in with anzieu to keep everything.",
  },
  es: {
    open: "Abrir el taller",
    language: "Idioma",
    title: ["La prenda, sobre el cuerpo, ", "antes", " del primer corte de tijera."],
    lede: "Patrones a tu medida, probados en 3D en tu tela, impresos con sus instrucciones de montaje.",
    free: "Gratis, sin cuenta, nada que instalar.",
    fitQ: "«¿Me quedará bien?»",
    fitH: "Pruébatelo en tu cuerpo.",
    fitP: "El maniquí toma tus medidas. La prenda se cose sobre él y la tela cae y se arruga en tiempo real. Hazlo caminar, sentarse, correr. El mapa de ajuste muestra dónde queda holgada, ceñida o demasiado ajustada para esa tela, y la holgura se indica en el pecho, la cintura y la cadera.",
    poses: ["De pie", "Caminando", "Sentada", "En cuclillas", "Corriendo"],
    dressAlt: "Vestido de punto en el maniquí 3D",
    catalogueQ: "«No sé trazar un patrón.»",
    catalogueH: "Dieciocho ya están trazados.",
    catalogueP: "Camisetas (cuello redondo, cuello en pico, oversize de hombro caído), vestido, faldas, pantalón, capa, riñonera, bolso tote, cojines… según las reglas de Aldrich: pinzas, ángulos rectos, holguras justas.",
    trousersAlt: "Pantalón",
    tshirtAlt: "Camiseta",
    skirtAlt: "Falda larga",
    fabricQ: "«¿Y en mi tela?»",
    fabricH: "Diez tejidos, todo ajustable",
    fabricP: "Punto, lino, denim, terciopelo… color, estampado, peso, caída.",
    priceQ: "«¿Cuesta algo?»",
    priceA: "No.",
    priceP: "Todo es gratis, sin suscripción. Una cuenta solo sirve para guardar tu trabajo.",
    editQ: "«Le faltan dos centímetros.»",
    editH: "Retoca en plano, míralo puesto.",
    editP: "Mueve un punto, suaviza una curva, añade una pinza: la prenda se vuelve a coser al instante.",
    sketchQ: "«Solo tengo un boceto.»",
    sketchH: "Es suficiente.",
    sketchP: "Hazle una foto: el asistente lo traza como patrón con las reglas del catálogo, lo pone en el maniquí y responde a tus dudas de costura. Basta con iniciar sesión.",
    embroideryQ: "«¿Mi bordadora leerá el archivo?»",
    embroideryH: "Sí, en su formato",
    embroideryP: "Brother, Janome, Bernina, Pfaff, Singer… bastidor comprobado.",
    pocketQ: "«Un bolsillo, aquí.»",
    pocketH: "Bolsillos, cierres, cinturillas",
    pocketP: "Colocados en el patrón, vistos en 3D.",
    hello: ["Bonjour.", "Hello.", "Hola.", "Hallo."],
    languagesH: "En cuatro idiomas",
    languagesP: "El taller, las instrucciones y el asistente. Centímetros o pulgadas.",
    keepQ: "«¿Y si vuelvo mañana?»",
    keepH: "Todo se guarda en tu cuenta",
    keepCard: "Vestido de verano",
    keepCardSub: "punto · bordado · mi cuerpo",
    printQ: "«¿Y luego, cómo lo monto?»",
    printH: "Imprimes, y las instrucciones vienen con él.",
    printP: "PDF para unir en A4 o Letter con cuadrado de prueba, SVG para el proyector, DXF para programas de patronaje. Piezas numeradas, piquetes, hilo recto y el orden de montaje paso a paso. Cada borde tiene su acabado, dobladillo, canalé, bies o vista, con sus piezas de más y su paso.",
    orderH: "Orden de montaje",
    order: ["Coser las pinzas", "Unir los hombros", "Montar las mangas", "Cerrar los costados", "Hacer los dobladillos"],
    end: "La mesa está lista.",
    endP: "Gratis, sin cuenta. Inicia sesión con anzieu para guardarlo todo.",
  },
  de: {
    open: "Atelier öffnen",
    language: "Sprache",
    title: ["Das Kleidungsstück, am Körper, ", "vor", " dem ersten Scherenschnitt."],
    lede: "Schnittmuster nach Ihren Maßen, in 3D in Ihrem Stoff anprobiert, gedruckt mit Nähanleitung.",
    free: "Kostenlos, ohne Konto, nichts zu installieren.",
    fitQ: "„Steht mir das?“",
    fitH: "Probieren Sie es an Ihrem eigenen Körper.",
    fitP: "Die Puppe übernimmt Ihre Maße. Das Kleidungsstück wird darauf genäht, der Stoff fällt und knittert in Echtzeit. Lassen Sie sie gehen, sitzen, laufen. Die Engekarte zeigt, wo es bequem, körpernah oder für diesen Stoff zu eng sitzt, und die Bewegungszugabe steht an Brust, Taille und Hüfte.",
    poses: ["Stehend", "Gehend", "Sitzend", "Hockend", "Laufend"],
    dressAlt: "Jerseykleid an der 3D-Puppe",
    catalogueQ: "„Ich kann keinen Schnitt konstruieren.“",
    catalogueH: "Achtzehn sind schon konstruiert.",
    catalogueP: "T-Shirts (Rundhals, V-Ausschnitt, oversize mit überschnittener Schulter), Kleid, Röcke, Hosen, Cape, Bauchtasche, Tragetasche, Kissen… nach Aldrichs Regeln: Abnäher, rechte Winkel, die richtige Bewegungszugabe.",
    trousersAlt: "Hose",
    tshirtAlt: "T-Shirt",
    skirtAlt: "Langer Rock",
    fabricQ: "„Und in meinem Stoff?“",
    fabricH: "Zehn Stoffe, alle einstellbar",
    fabricP: "Jersey, Leinen, Denim, Samt… Farbe, Druck, Gewicht, Fall.",
    priceQ: "„Kostet das etwas?“",
    priceA: "Nein.",
    priceP: "Alles ist kostenlos, ohne Abo. Ein Konto bewahrt nur Ihre Arbeit auf.",
    editQ: "„Es fehlen zwei Zentimeter.“",
    editH: "Flach ändern, getragen sehen.",
    editP: "Einen Punkt verschieben, eine Kurve glätten, einen Abnäher hinzufügen: Das Kleidungsstück wird sofort neu genäht.",
    sketchQ: "„Ich habe nur eine Skizze.“",
    sketchH: "Das genügt.",
    sketchP: "Machen Sie ein Foto: Der Assistent zeichnet daraus ein Schnittmuster nach den Regeln des Katalogs, zieht es der Puppe an und beantwortet Ihre Nähfragen. Einfach anmelden.",
    embroideryQ: "„Liest meine Maschine die Datei?“",
    embroideryH: "Ja, in ihrem eigenen Format",
    embroideryP: "Brother, Janome, Bernina, Pfaff, Singer… Rahmen geprüft.",
    pocketQ: "„Eine Tasche, hier.“",
    pocketH: "Taschen, Verschlüsse, Bünde",
    pocketP: "Auf dem Schnittmuster platziert, in 3D gesehen.",
    hello: ["Bonjour.", "Hello.", "Hola.", "Hallo."],
    languagesH: "In vier Sprachen",
    languagesP: "Das Atelier, die Anleitungen und der Assistent. Zentimeter oder Zoll.",
    keepQ: "„Und wenn ich morgen wiederkomme?“",
    keepH: "Alles bleibt in Ihrem Konto",
    keepCard: "Sommerkleid",
    keepCardSub: "Jersey · Stickerei · meine Figur",
    printQ: "„Und dann, wie nähe ich es zusammen?“",
    printH: "Sie drucken, die Anleitung kommt mit.",
    printP: "PDF zum Zusammenkleben auf A4 oder Letter mit Testquadrat, SVG für den Beamer, DXF für Schnittsoftware. Nummerierte Teile, Knipsmarken, Fadenläufe und die Nähreihenfolge Schritt für Schritt. Jede Kante bekommt ihren Abschluss, Saum, Bündchen, Schrägband oder Beleg, mit ihren zusätzlichen Teilen und ihrem Schritt.",
    orderH: "Nähreihenfolge",
    order: ["Abnäher nähen", "Schultern schließen", "Ärmel einsetzen", "Seiten schließen", "Saum"],
    end: "Der Tisch ist gedeckt.",
    endP: "Kostenlos, ohne Konto. Melden Sie sich mit anzieu an, um alles zu behalten.",
  },
});

/** The tape measure's yellow and the thread's terracotta: the page's two accents. */
const TAPE = "oklch(0.84 0.13 88)";
const THREAD = "oklch(0.62 0.15 40)";

/** Fabric cut with pinking shears: a zigzag along the bottom edge. */
const PINKED: CSSProperties = {
  WebkitMask: "conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/14px 100%",
  mask: "conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/14px 100%",
};

/** The cutting mat: a 1 cm grid, heavier every 5 cm. */
const MAT: CSSProperties = {
  backgroundColor: "oklch(0.36 0.05 165)",
  backgroundImage:
    "linear-gradient(rgba(240,232,190,.22) 1px,transparent 1px),linear-gradient(90deg,rgba(240,232,190,.22) 1px,transparent 1px),linear-gradient(rgba(240,232,190,.08) 1px,transparent 1px),linear-gradient(90deg,rgba(240,232,190,.08) 1px,transparent 1px)",
  backgroundSize: "100px 100px,100px 100px,20px 20px,20px 20px",
};

const OPEN =
  "inline-flex items-center justify-center rounded-full bg-ink px-10 py-5 text-lg font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink sm:px-12";

/** A piece of paper or cloth laid on the mat. */
function Tile({ className = "", style, children, id }: { className?: string; style?: CSSProperties; children: ReactNode; id?: string }) {
  return (
    <article id={id} className={`relative rounded-lg shadow-[0_18px_40px_rgba(0,0,0,.25)] ${className}`} style={style}>
      {children}
    </article>
  );
}

/** What a sewer asks, in italics, above the answer. */
function Question({ children, className = "text-[#5c574f]" }: { children: ReactNode; className?: string }) {
  return <p className={`font-serif text-lg italic leading-snug ${className}`}>{children}</p>;
}

export default function Landing() {
  const t = useT(T);
  const language = useLanguage();
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <div className="min-h-full bg-panel text-ink">
      <header className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-8">
        <span className="font-serif text-[28px] leading-none">Couture</span>
        <div className="flex items-center gap-3">
          <LanguageSelect label={t.language} />
          <Link href="/workshop" className="hidden rounded-full bg-ink px-5 py-3 text-sm sm:inline-flex font-semibold text-white transition-opacity hover:opacity-90">
            {t.open}
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-[1240px] px-4 pt-10 text-center sm:px-8">
        <h1 className="mx-auto max-w-[1000px] text-balance font-serif text-[clamp(48px,7.4vw,104px)] leading-[.96] tracking-[-0.015em]">
          {t.title[0]}
          <i>{t.title[1]}</i>
          {t.title[2]}
        </h1>
        <p className="mx-auto mt-6 max-w-[600px] text-pretty text-lg text-[#3d3a35] sm:text-xl">{t.lede}</p>
        <div className="mt-8 flex flex-col items-center gap-3">
          <Link href="/workshop" className={OPEN}>
            {t.open}
          </Link>
          <span className="text-sm text-[#5c574f]">{t.free}</span>
        </div>
      </section>

      <TapeMeasure />

      <section style={MAT}>
        <div className="mx-auto grid max-w-[1320px] grid-cols-1 gap-[18px] px-4 pb-24 pt-14 sm:grid-cols-2 sm:px-8 lg:auto-rows-[minmax(280px,auto)] lg:grid-cols-4">
          {/* Will it suit me: the dress on the mannequin (the tile is the render's own background). */}
          <Tile className="min-h-[600px] overflow-hidden bg-[#e5e2db] sm:col-span-2 lg:row-span-2 lg:min-h-0">
            <Image src={dress} alt={t.dressAlt} priority className="absolute -right-6 bottom-0 h-[62%] w-auto lg:-right-4 lg:top-1.5 lg:h-[570px]" />
            <div className="relative max-w-[300px] p-8">
              <Question className="text-[22px] text-[#5c574f]">{t.fitQ}</Question>
              <h2 className="mt-2 font-serif text-[clamp(40px,4vw,52px)] leading-[.98]">{t.fitH}</h2>
              <p className="mt-3.5 text-pretty text-[#3d3a35]">{t.fitP}</p>
            </div>
            <ul className="absolute bottom-8 left-8 flex max-w-[300px] flex-wrap gap-1.5 text-[13px]">
              {t.poses.map((pose) => (
                <li key={pose} className="rounded-full bg-panel px-3 py-1.5">
                  {pose}
                </li>
              ))}
            </ul>
          </Tile>

          {/* I can't draft a pattern: the catalogue. */}
          <Tile className="grid grid-cols-3 gap-2.5 bg-panel p-6 sm:col-span-2 lg:grid-cols-[1.2fr_repeat(3,1fr)] lg:-rotate-[0.6deg]">
            <div className="col-span-3 flex flex-col justify-between gap-3 lg:col-span-1">
              <Question>{t.catalogueQ}</Question>
              <div>
                <h2 className="font-serif text-[32px] leading-none">{t.catalogueH}</h2>
                <p className="mt-1.5 text-[13px] text-[#3d3a35]">{t.catalogueP}</p>
              </div>
            </div>
            {[
              { src: trousers, alt: t.trousersAlt },
              { src: tshirt, alt: t.tshirtAlt },
              { src: longskirt, alt: t.skirtAlt },
            ].map((g) => (
              <Image key={g.alt} src={g.src} alt={g.alt} className="h-44 w-full rounded object-cover lg:h-full" sizes="(min-width: 1024px) 15vw, 30vw" />
            ))}
          </Tile>

          {/* And in my fabric: swatches cut with pinking shears. */}
          <article className="relative min-h-[260px]">
            <span
              aria-hidden
              className="absolute left-[6%] top-[4%] h-[56%] w-[56%] -rotate-[8deg] shadow-[0_10px_20px_rgba(0,0,0,.25)]"
              style={{ ...PINKED, background: "repeating-linear-gradient(0deg,#f3eedd 0 9px,#1f2c4d 9px 18px)" }}
            />
            <span
              aria-hidden
              className="absolute right-[4%] top-[10%] h-[50%] w-[52%] rotate-[7deg] shadow-[0_10px_20px_rgba(0,0,0,.25)]"
              style={{
                ...PINKED,
                backgroundColor: "#f3eedd",
                backgroundImage: "linear-gradient(90deg,rgba(176,58,46,.6) 50%,transparent 50%),linear-gradient(rgba(176,58,46,.6) 50%,transparent 50%)",
                backgroundSize: "16px 16px",
              }}
            />
            <div className="absolute inset-x-0 bottom-0 rounded-lg bg-panel px-[18px] py-4 shadow-[0_18px_40px_rgba(0,0,0,.25)]">
              <Question>{t.fabricQ}</Question>
              <h2 className="mt-1 font-semibold">{t.fabricH}</h2>
              <p className="mt-0.5 text-[13px] text-[#3d3a35]">{t.fabricP}</p>
            </div>
          </article>

          {/* Does it cost anything: no. */}
          <Tile className="flex min-h-[260px] flex-col justify-between p-6 lg:rotate-1" style={{ background: TAPE }}>
            <Question className="text-xl">{t.priceQ}</Question>
            <p className="font-serif text-[84px] leading-[.85]">{t.priceA}</p>
            <p className="text-sm">{t.priceP}</p>
          </Tile>

          {/* Two more centimetres: the pattern editor. */}
          <Tile className="grid items-center gap-5 bg-[#fbf8f1] p-[26px] sm:col-span-2 md:grid-cols-[1fr_1.3fr]">
            <div>
              <Question className="text-xl text-[#5c574f]">{t.editQ}</Question>
              <h2 className="mt-2 font-serif text-4xl leading-none">{t.editH}</h2>
              <p className="mt-2.5 text-sm text-[#3d3a35]">{t.editP}</p>
            </div>
            <PatternAlteration />
          </Tile>

          {/* Only a sketch: the assistant. */}
          <Tile className="flex min-h-[560px] flex-col gap-3 bg-ink p-[26px] text-[#f3eedd] shadow-[0_18px_40px_rgba(0,0,0,.3)] lg:row-span-2 lg:min-h-0">
            <Question className="text-xl text-[#b8b1a6]">{t.sketchQ}</Question>
            <h2 className="font-serif text-[38px] leading-none">{t.sketchH}</h2>
            <p className="text-sm text-[#d6d0c6]">{t.sketchP}</p>
            <SketchToPattern />
          </Tile>

          {/* Will my machine read it: embroidery. */}
          <Tile className="flex min-h-[260px] flex-col justify-between bg-[#2b2824] p-[22px] text-[#f3eedd] shadow-[0_18px_40px_rgba(0,0,0,.3)] lg:-rotate-1">
            <Hoop />
            <div>
              <Question className="text-[17px] text-[#b8b1a6]">{t.embroideryQ}</Question>
              <h2 className="mt-1 font-semibold">{t.embroideryH}</h2>
              <p className="mt-0.5 text-[13px] text-[#d6d0c6]">{t.embroideryP}</p>
              <p className="mt-1 font-mono text-xs text-[#d6d0c6]">.pes .jef .exp .vp3 .xxx .dst</p>
            </div>
          </Tile>

          {/* A pocket, here: pockets, clasps, waistbands. */}
          <Tile className="flex min-h-[260px] flex-col justify-between bg-canvas p-[22px] outline-[1.5px] outline-offset-[-9px] outline-dashed outline-[#9c9383]">
            <Trousers />
            <div>
              <Question className="text-[17px] text-[#5c574f]">{t.pocketQ}</Question>
              <h2 className="mt-1 font-semibold">{t.pocketH}</h2>
              <p className="mt-0.5 text-[13px] text-[#3d3a35]">{t.pocketP}</p>
            </div>
          </Tile>

          {/* Four languages. */}
          <Tile className="flex min-h-[260px] flex-col justify-between bg-panel p-[22px] lg:rotate-[.8deg]">
            <p className="font-serif text-[36px] leading-[1.02]">
              <span lang="fr">{t.hello[0]}</span>
              <br />
              <i lang="en">{t.hello[1]}</i>
              <br />
              <span lang="es">{t.hello[2]}</span>
              <br />
              <i lang="de">{t.hello[3]}</i>
            </p>
            <div>
              <h2 className="font-semibold">{t.languagesH}</h2>
              <p className="mt-0.5 text-[13px] text-[#3d3a35]">{t.languagesP}</p>
            </div>
          </Tile>

          {/* Coming back tomorrow: projects and library. */}
          <Tile className="flex min-h-[260px] flex-col justify-between bg-panel p-[22px]">
            <div className="relative h-[118px]" aria-hidden>
              <span className="absolute left-6 right-0 top-0 h-[60px] rounded-md bg-[#e3dccf]" />
              <span className="absolute left-3 right-3 top-[22px] h-[60px] rounded-md bg-[#d5ccbb]" />
              <span className="absolute left-0 right-6 top-11 h-[70px] rounded-md bg-ink px-3.5 py-3 text-[13px] text-[#f3eedd]">
                {t.keepCard}
                <br />
                <span className="text-[#b8b1a6]">{t.keepCardSub}</span>
              </span>
            </div>
            <div>
              <Question className="text-[17px] text-[#5c574f]">{t.keepQ}</Question>
              <h2 className="mt-1 font-semibold">{t.keepH}</h2>
            </div>
          </Tile>

          {/* How do I put it together: the printed pattern and its instructions. */}
          <Tile className="grid items-center gap-7 bg-[#f3eedd] p-[30px] sm:col-span-2 lg:col-span-4 lg:grid-cols-[1fr_1.5fr]">
            <div>
              <Question className="text-[22px] text-[#5c574f]">{t.printQ}</Question>
              <h2 className="mt-2 font-serif text-[clamp(36px,3.4vw,48px)] leading-none">{t.printH}</h2>
              <p className="mt-3 text-[15px] text-[#3d3a35]">{t.printP}</p>
            </div>
            <PrintedSheets title={t.orderH} steps={t.order} />
          </Tile>
        </div>
      </section>

      <footer className="mx-auto max-w-[1240px] px-4 pb-10 pt-20 text-center sm:px-8">
        <h2 className="font-serif text-[clamp(44px,5.6vw,76px)] leading-none">{t.end}</h2>
        <Link href="/workshop" className={`${OPEN} mt-7`}>
          {t.open}
        </Link>
        <p className="mt-3 text-sm text-[#5c574f]">{t.endP}</p>
        <p className="mt-16 flex flex-wrap justify-between gap-3 border-t border-line pt-5 text-[13px] text-[#5c574f]">
          <span>Couture · couture.anzieu.com</span>
          <span>Français · English · Español · Deutsch</span>
        </p>
      </footer>
    </div>
  );
}

/** The yellow tape measure between the hero and the mat, numbered every 10 cm. */
function TapeMeasure() {
  return (
    <div
      aria-hidden
      className="relative mt-14 h-14 overflow-hidden shadow-[0_6px_0_rgba(28,26,23,.08)]"
      style={{
        backgroundColor: TAPE,
        backgroundImage: "repeating-linear-gradient(90deg,#1c1a17 0 1.5px,transparent 1.5px 10px),repeating-linear-gradient(90deg,#1c1a17 0 2px,transparent 2px 50px)",
        backgroundSize: "100% 14px,100% 26px",
        backgroundRepeat: "repeat-x",
      }}
    >
      {/* A tick every 10 px, a long one every 50 px: "1 cm" is 10 px, numbered under every 100 px. */}
      {Array.from({ length: 30 }, (_, i) => (
        <span key={i} className="absolute bottom-2 -translate-x-1/2 font-mono text-[13px]" style={{ left: (i + 1) * 100 }}>
          {(i + 1) * 10}
        </span>
      ))}
    </div>
  );
}

/** A bodice piece before (dashed) and after (+2 cm at the side) an alteration. */
function PatternAlteration() {
  return (
    <svg viewBox="0 0 320 220" className="h-auto w-full" aria-hidden>
      <path d="M30 30 L140 20 Q160 60 196 70 L204 112 L186 128 L196 206 L46 210 L42 128 L20 112 Z" fill="none" stroke="#b9b09e" strokeWidth="1.5" strokeDasharray="6 5" />
      <path d="M30 30 L140 20 Q150 78 222 82 L230 118 L204 134 L214 206 L46 210 L42 128 L20 112 Z" fill="#f0ebdf" stroke="#1c1a17" strokeWidth="2" />
      <path d="M110 210 L122 150 L134 210" fill="none" stroke="#1c1a17" strokeWidth="1.5" />
      <path d="M80 190 L80 60 M74 72 L80 58 L86 72" fill="none" stroke="#1c1a17" strokeWidth="1.2" />
      <circle cx="222" cy="82" r="6" fill="#1c1a17" />
      <circle cx="222" cy="82" r="13" fill="none" stroke="#1c1a17" />
      <path d="M200 74 L216 80" stroke={THREAD} strokeWidth="2" />
      <text x="236" y="70" fontFamily="var(--font-geist-mono), monospace" fontSize="13" fill={THREAD}>
        +2 cm
      </text>
      <text x="120" y="120" fontFamily="var(--font-instrument-serif), serif" fontSize="34" fill="#1c1a17">
        1
      </text>
    </svg>
  );
}

/** A pencil sketch of a skirt on paper, an arrow, and the pattern piece it becomes. */
function SketchToPattern() {
  return (
    <svg viewBox="0 0 240 290" className="min-h-0 w-full flex-1" aria-hidden>
      <g transform="rotate(-5 89 72)">
        <rect x="14" y="8" width="150" height="128" rx="3" fill="#f3eedd" />
        <path d="M54 42 Q88 34 120 42 L132 112 Q88 122 42 112 Z M62 46 Q64 80 56 110 M88 42 L88 116" fill="none" stroke="#3d3a35" strokeWidth="2" strokeLinecap="round" />
      </g>
      <path d="M124 150 Q152 170 152 198" fill="none" stroke={THREAD} strokeWidth="2" strokeDasharray="5 5" />
      <path d="M144 190 L152 202 L160 190" fill="none" stroke={THREAD} strokeWidth="2" />
      <path d="M72 212 L152 208 L192 284 L42 288 Z" fill="none" stroke="#f3eedd" strokeWidth="2" />
      <path d="M102 210 L108 238 L114 209" fill="none" stroke="#f3eedd" strokeWidth="1.5" />
      <text x="106" y="272" fontFamily="var(--font-instrument-serif), serif" fontSize="24" fill="#f3eedd">
        1
      </text>
    </svg>
  );
}

/** An embroidery hoop with a running stitch in it. */
function Hoop() {
  return (
    <svg viewBox="0 0 200 96" className="h-auto w-full" aria-hidden>
      <ellipse cx="100" cy="48" rx="92" ry="42" fill="none" stroke="#c9b48a" strokeWidth="7" />
      <ellipse cx="100" cy="48" rx="78" ry="31" fill="none" stroke="#5a534a" strokeWidth="1.5" />
      <path d="M58 56 Q78 16 100 46 T146 38" fill="none" stroke={THREAD} strokeWidth="5" strokeDasharray="7 4" strokeLinecap="round" />
      <path d="M70 64 L130 64" stroke={TAPE} strokeWidth="4" strokeDasharray="5 3" />
    </svg>
  );
}

/** Trousers with a topstitched patch pocket, a waistband and its button. */
function Trousers() {
  return (
    <svg viewBox="0 0 200 116" className="h-auto w-full" aria-hidden>
      <path d="M50 6 L150 6 L160 112 L112 112 L100 40 L88 112 L40 112 Z" fill="#3b5a85" />
      <rect x="50" y="6" width="100" height="12" fill="#1c1a17" />
      <rect x="92" y="4" width="16" height="16" rx="2" fill="none" stroke={TAPE} strokeWidth="3" />
      <path d="M60 30 L84 30 L82 58 L62 58 Z" fill="none" stroke="#f3eedd" strokeWidth="2" strokeDasharray="3 3" />
      <circle cx="100" cy="28" r="3" fill="#f3eedd" />
    </svg>
  );
}

/** Three printed sheets: the tiled assembly (not on a phone), a numbered piece, the sewing order. */
function PrintedSheets({ title, steps }: { title: string; steps: string[] }) {
  const sheet = "absolute rounded-[3px] bg-white shadow-[0_8px_20px_rgba(28,26,23,.14)]";
  return (
    <div className="relative h-[220px]" aria-hidden>
      <div className={`${sheet} left-[2%] top-[22px] hidden h-[190px] w-[30%] -rotate-6 sm:grid grid-cols-2 grid-rows-2 gap-1 p-2.5`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="border border-dashed border-[#c9c1b1]" />
        ))}
      </div>
      <div className={`${sheet} left-0 top-0 grid h-[204px] w-[46%] place-items-center sm:left-[34%] sm:w-[30%]`}>
        <svg viewBox="0 0 100 130" className="h-auto w-[68%]">
          <path d="M15 10 L60 6 Q66 26 80 28 L84 48 L76 54 L80 124 L20 126 L18 54 L8 48 Z" fill="none" stroke="#1c1a17" strokeWidth="2" />
          <text x="38" y="84" fontFamily="var(--font-instrument-serif), serif" fontSize="26">
            3
          </text>
          <path d="M30 104 L30 40" stroke="#1c1a17" strokeWidth="1" />
          <path d="M6 70 L12 70 M78 90 L84 90" stroke="#1c1a17" strokeWidth="2" />
        </svg>
      </div>
      <div className={`${sheet} left-[52%] top-[26px] h-[186px] w-[48%] rotate-[5deg] sm:left-[67%] sm:w-[31%] overflow-hidden p-3.5 text-[11px] leading-[1.7] text-[#3d3a35]`}>
        <b className="text-xs text-ink">{title}</b>
        <ol>
          {steps.map((step, i) => (
            <li key={step}>
              {i + 1}. {step}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
