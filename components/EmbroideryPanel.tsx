"use client";

import { accountDocument, saveDocument, useAccount } from "@/lib/account/client";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { DEFAULT_OPTIONS, type DigitizeOptions, type Plan } from "@/lib/embroidery/digitize";
import type { DigitizeRequest, DigitizeResponse } from "@/lib/embroidery/digitize.worker";
import { FORMATS, writeDesign, type FormatId } from "@/lib/embroidery/formats";
import { DEFAULT_MACHINE, hoopName, machineById, MACHINES, maxSize, transferOf, type Hoop } from "@/lib/embroidery/machines";
import { pecName, type Design } from "@/lib/embroidery/pes";
import { designOf, drawJumps, jumpsOf } from "@/lib/embroidery/plan";
import { hexRgb, PALETTES, rgbHex, type ThreadColor } from "@/lib/embroidery/threads";
import type { EmbroideryPlacement } from "@/lib/viewer/EmbroideryDecal";
import type { GarmentViewer } from "@/lib/viewer/GarmentViewer";
import { LOCALE, messages, plural, tr, currentLanguage } from "@/lib/i18n";
import { EMBROIDERY, shrinkImage } from "@/lib/images/shrink";
import { contentBox, cropImage, crops, type CropBox } from "@/lib/images/crop";
import { EmbroideryCrop } from "./EmbroideryCrop";
import { embroideryImageUrl, onEmbroideryRequest, useMyEmbroideries, type MyEmbroidery } from "./hooks/useMyEmbroideries";
import type { ProjectEmbroidery } from "./hooks/useMyProjects";
import { useLanguage } from "./hooks/useT";
import { RangeField } from "./RangeField";
import { JumpLegend, StitchDetail } from "./StitchDetail";
import { Section } from "./Section";
import { Gloss, GlossaryScopeProvider } from "./Term";

/** Raster resolution the image is digitized at (mm a pixel): finer than a row of stitches. */
const PX_MM = 0.2;

const ANGLES = [0, 45, 90, 135];
/** A 40 wt embroidery thread lying on the fabric (mm): as wide as the preview draws it, so that what touches there touches on the fabric. */
const THREAD_MM = 0.4;

const T = messages({
  fr: {
    unreadable: "Cette image ne peut pas être lue. Essayez un PNG ou un JPEG.",
    notKept: "L'image n'a pas pu être enregistrée sur votre compte : elle reste le temps de cette visite.",
    mine: "Mes broderies",
    forget: (name: string) => `Supprimer « ${name} » de mes broderies`,
    machine: "Machine",
    machineLabel: "Machine à broder",
    hoop: "Cadre",
    hoopNote: (several: boolean, size: string, ext: string, transfer: string) => `Cadre ${several ? "choisi" : "de la machine"} : ${size} mm · fichier ${ext} · ${transfer}`,
    image: "Image",
    chooseImage: "Choisir une image",
    crop: "Recadrer l'image",
    imageNote: "PNG, JPEG, WebP… Un logo ou un dessin aux couleurs franches donne le meilleur résultat.",
    preview: "Aperçu",
    computing: "Calcul…",
    enlarge: "Agrandir",
    overlay: "Superposer l'image d'origine",
    onGarment: "Sur le vêtement",
    embroider: "Broder sur le vêtement",
    embroiderNote: "Faites glisser le motif sur le vêtement en 3D pour le placer ; la taille se règle plus bas.",
    rotation: "Rotation",
    centre: "Ramener au milieu de la vue",
    rotationNote: "La rotation ne sert qu'à l'aperçu : le fichier reste droit, c'est le tissu qu'on tourne dans le cadre.",
    sizeAndStitches: "Taille et points",
    size: "Taille (plus grand côté)",
    hoopEnd: (cm: string, hoop: string) => `${cm} cm (cadre ${hoop} mm)`,
    colours: "Couleurs",
    threadsAtMost: (n: number) => `${n} ${plural(n, "fil", "fils")} au plus`,
    density: "Densité",
    spacing: (mm: string) => `${mm} mm entre les rangs`,
    dense: "Dense",
    light: "Léger",
    fewColours: "Simple",
    manyColours: "Fidèle à l'image",
    short: "Court, suit les courbes",
    long: "Long, plus brillant",
    noSatin: "Tout en remplissage",
    wideSatin: "Plus de satin",
    noPull: "Aucune",
    strongPull: "Forte (maille, tissu souple)",
    anticlockwise: "↺ Sens inverse des aiguilles",
    clockwise: "Sens des aiguilles ↻",
    stitchLength: "Longueur de point",
    pull: "Compensation de traction",
    satin: "Colonnes satin",
    satinUpTo: (mm: string) => `jusqu'à ${mm} mm de large`,
    satinNever: "jamais",
    direction: "Direction des rangs",
    noBackground: "Ne pas broder le fond",
    noBackgroundNote: "La couleur qui borde l'image reste le tissu. Les zones transparentes ne sont jamais brodées.",
    underlay: "Sous-couche",
    underlayNote: "Des rangs légers croisés, sous le remplissage : il tient mieux le tissu et couvre mieux.",
    relief: "Colonnes en relief",
    reliefNote: "Un rembourrage de points sous les colonnes satin : elles ressortent, bombées et serrées.",
    threads: "Fils",
    inOrder: "dans l'ordre de broderie",
    threadColour: "Couleur de l'image / couleur du fil",
    thread: (n: number) => `Fil ${n}`,
    paletteNote: (palette: string) => `Numéros de la palette ${palette} : la machine affiche les mêmes à chaque changement de fil.`,
    noColours: "Ce format ne garde pas les couleurs : la machine s'arrête à chaque changement de fil, dans cet ordre.",
    keepsColours: "Le fichier garde ces couleurs telles quelles : choisissez le fil le plus proche dans votre boîte.",
    file: "Fichier",
    stitches: "Points",
    changes: "Changements de fil",
    jumps: "Sauts (fils à couper)",
    duration: "Durée estimée",
    format: "Format",
    download: (ext: string) => `Télécharger le fichier .${ext}`,
    forMachine: (machine: string, hoop: string) =>
      `Pour la ${machine} : motif dans le cadre de ${hoop} mm, points de 0,3 à 7 mm, fil arrêté au début et à la fin de chaque passage. Le fichier est vérifié contre pyembroidery, la référence libre de ces formats.`,
    send: (transfer: string) => `Pour l'envoyer à la machine : ${transfer}`,
    trial: "C'est une numérisation automatique, pas le travail d'un numériseur : faites un essai sur une chute du même tissu, avec un entoilage de broderie.",
    previewLabel: "Aperçu de la broderie",
    defaultName: "broderie",
  },
  en: {
    unreadable: "This image cannot be read. Try a PNG or a JPEG.",
    notKept: "The image could not be saved to your account: it stays for this visit only.",
    mine: "My embroideries",
    forget: (name: string) => `Delete “${name}” from my embroideries`,
    machine: "Machine",
    machineLabel: "Embroidery machine",
    hoop: "Hoop",
    hoopNote: (several: boolean, size: string, ext: string, transfer: string) => `${several ? "Chosen hoop" : "Machine's hoop"}: ${size} mm · ${ext} file · ${transfer}`,
    image: "Image",
    chooseImage: "Choose an image",
    crop: "Crop the image",
    imageNote: "PNG, JPEG, WebP… A logo or a drawing in bold colours gives the best result.",
    preview: "Preview",
    computing: "Computing…",
    enlarge: "Enlarge",
    overlay: "Overlay the original image",
    onGarment: "On the garment",
    embroider: "Embroider on the garment",
    embroiderNote: "Drag the design on the 3D garment to place it; the size is set below.",
    rotation: "Rotation",
    centre: "Bring back to the middle of the view",
    rotationNote: "The rotation is only for the preview: the file stays straight, it is the fabric that is turned in the hoop.",
    sizeAndStitches: "Size and stitches",
    size: "Size (longest side)",
    hoopEnd: (cm: string, hoop: string) => `${cm} cm (hoop ${hoop} mm)`,
    colours: "Colours",
    threadsAtMost: (n: number) => `${n} ${plural(n, "thread", "threads")} at most`,
    density: "Density",
    spacing: (mm: string) => `${mm} mm between rows`,
    dense: "Dense",
    light: "Light",
    fewColours: "Simple",
    manyColours: "True to the image",
    short: "Short, follows curves",
    long: "Long, shinier",
    noSatin: "All fill",
    wideSatin: "More satin",
    noPull: "None",
    strongPull: "Strong (knit, soft fabric)",
    anticlockwise: "↺ Anticlockwise",
    clockwise: "Clockwise ↻",
    stitchLength: "Stitch length",
    pull: "Pull compensation",
    satin: "Satin columns",
    satinUpTo: (mm: string) => `up to ${mm} mm wide`,
    satinNever: "never",
    direction: "Row direction",
    noBackground: "Do not embroider the background",
    noBackgroundNote: "The colour around the image stays fabric. Transparent areas are never embroidered.",
    underlay: "Underlay",
    underlayNote: "Light rows laid across, under the fill: it holds the fabric better and covers better.",
    relief: "Raised columns",
    reliefNote: "A padding of stitches across the satin columns, underneath: they stand out, domed and close.",
    threads: "Threads",
    inOrder: "in embroidery order",
    threadColour: "Image colour / thread colour",
    thread: (n: number) => `Thread ${n}`,
    paletteNote: (palette: string) => `Numbers of the ${palette} palette: the machine shows the same ones at each thread change.`,
    noColours: "This format does not keep the colours: the machine stops at each thread change, in this order.",
    keepsColours: "The file keeps these colours as they are: choose the closest thread in your box.",
    file: "File",
    stitches: "Stitches",
    changes: "Thread changes",
    jumps: "Jumps (threads to trim)",
    duration: "Estimated time",
    format: "Format",
    download: (ext: string) => `Download the .${ext} file`,
    forMachine: (machine: string, hoop: string) =>
      `For the ${machine}: design within the ${hoop} mm hoop, stitches from 0.3 to 7 mm, thread tied off at the start and end of each pass. The file is checked against pyembroidery, the free reference for these formats.`,
    send: (transfer: string) => `To send it to the machine: ${transfer}`,
    trial: "This is automatic digitizing, not a digitizer's work: do a test on a scrap of the same fabric, with an embroidery stabiliser.",
    previewLabel: "Embroidery preview",
    defaultName: "embroidery",
  },
  es: {
    unreadable: "No se puede leer esta imagen. Prueba con un PNG o un JPEG.",
    notKept: "No se pudo guardar la imagen en tu cuenta: se queda solo durante esta visita.",
    mine: "Mis bordados",
    forget: (name: string) => `Eliminar «${name}» de mis bordados`,
    machine: "Máquina",
    machineLabel: "Máquina de bordar",
    hoop: "Bastidor",
    hoopNote: (several: boolean, size: string, ext: string, transfer: string) => `Bastidor ${several ? "elegido" : "de la máquina"}: ${size} mm · archivo ${ext} · ${transfer}`,
    image: "Imagen",
    chooseImage: "Elegir una imagen",
    crop: "Recortar la imagen",
    imageNote: "PNG, JPEG, WebP… Un logotipo o un dibujo de colores francos da el mejor resultado.",
    preview: "Vista previa",
    computing: "Calculando…",
    enlarge: "Ampliar",
    overlay: "Superponer la imagen original",
    onGarment: "En la prenda",
    embroider: "Bordar en la prenda",
    embroiderNote: "Arrastra el motivo sobre la prenda en 3D para colocarlo; el tamaño se ajusta más abajo.",
    rotation: "Rotación",
    centre: "Volver al centro de la vista",
    rotationNote: "La rotación solo sirve para la vista previa: el archivo queda recto, es la tela la que se gira en el bastidor.",
    sizeAndStitches: "Tamaño y puntadas",
    size: "Tamaño (lado más largo)",
    hoopEnd: (cm: string, hoop: string) => `${cm} cm (bastidor ${hoop} mm)`,
    colours: "Colores",
    threadsAtMost: (n: number) => `${n} ${plural(n, "hilo", "hilos")} como máximo`,
    density: "Densidad",
    spacing: (mm: string) => `${mm} mm entre pasadas`,
    dense: "Denso",
    light: "Ligero",
    fewColours: "Simple",
    manyColours: "Fiel a la imagen",
    short: "Corta, sigue las curvas",
    long: "Larga, más brillante",
    noSatin: "Todo relleno",
    wideSatin: "Más satén",
    noPull: "Ninguna",
    strongPull: "Fuerte (punto, tela blanda)",
    anticlockwise: "↺ Sentido antihorario",
    clockwise: "Sentido horario ↻",
    stitchLength: "Largo de puntada",
    pull: "Compensación de tirón",
    satin: "Columnas de satén",
    satinUpTo: (mm: string) => `hasta ${mm} mm de ancho`,
    satinNever: "nunca",
    direction: "Dirección de las pasadas",
    noBackground: "No bordar el fondo",
    noBackgroundNote: "El color que rodea la imagen queda como tela. Las zonas transparentes nunca se bordan.",
    underlay: "Capa base",
    underlayNote: "Puntadas ligeras cruzadas, bajo el relleno: sujeta mejor la tela y cubre mejor.",
    relief: "Columnas en relieve",
    reliefNote: "Un relleno de puntadas bajo las columnas de satén: resaltan, abombadas y apretadas.",
    threads: "Hilos",
    inOrder: "en el orden de bordado",
    threadColour: "Color de la imagen / color del hilo",
    thread: (n: number) => `Hilo ${n}`,
    paletteNote: (palette: string) => `Números de la paleta ${palette}: la máquina muestra los mismos en cada cambio de hilo.`,
    noColours: "Este formato no guarda los colores: la máquina se detiene en cada cambio de hilo, en este orden.",
    keepsColours: "El archivo guarda estos colores tal cual: elige el hilo más parecido de tu caja.",
    file: "Archivo",
    stitches: "Puntadas",
    changes: "Cambios de hilo",
    jumps: "Saltos (hilos que cortar)",
    duration: "Duración estimada",
    format: "Formato",
    download: (ext: string) => `Descargar el archivo .${ext}`,
    forMachine: (machine: string, hoop: string) =>
      `Para la ${machine}: motivo dentro del bastidor de ${hoop} mm, puntadas de 0,3 a 7 mm, hilo rematado al principio y al final de cada pasada. El archivo se comprueba con pyembroidery, la referencia libre de estos formatos.`,
    send: (transfer: string) => `Para enviarlo a la máquina: ${transfer}`,
    trial: "Es una digitalización automática, no el trabajo de un digitalizador: haz una prueba en un retal de la misma tela, con entretela de bordado.",
    previewLabel: "Vista previa del bordado",
    defaultName: "bordado",
  },
  de: {
    unreadable: "Dieses Bild kann nicht gelesen werden. Versuchen Sie ein PNG oder JPEG.",
    notKept: "Das Bild konnte nicht in Ihrem Konto gespeichert werden: Es bleibt nur für diesen Besuch.",
    mine: "Meine Stickereien",
    forget: (name: string) => `„${name}“ aus meinen Stickereien löschen`,
    machine: "Maschine",
    machineLabel: "Stickmaschine",
    hoop: "Rahmen",
    hoopNote: (several: boolean, size: string, ext: string, transfer: string) => `${several ? "Gewählter Rahmen" : "Rahmen der Maschine"}: ${size} mm · ${ext}-Datei · ${transfer}`,
    image: "Bild",
    chooseImage: "Bild auswählen",
    crop: "Bild zuschneiden",
    imageNote: "PNG, JPEG, WebP… Ein Logo oder eine Zeichnung in kräftigen Farben ergibt das beste Ergebnis.",
    preview: "Vorschau",
    computing: "Wird berechnet…",
    enlarge: "Vergrößern",
    overlay: "Originalbild überlagern",
    onGarment: "Auf dem Kleidungsstück",
    embroider: "Auf das Kleidungsstück sticken",
    embroiderNote: "Ziehen Sie das Motiv auf dem 3D-Kleidungsstück an seinen Platz; die Größe wird unten eingestellt.",
    rotation: "Drehung",
    centre: "In die Mitte der Ansicht zurückholen",
    rotationNote: "Die Drehung gilt nur für die Vorschau: Die Datei bleibt gerade, gedreht wird der Stoff im Rahmen.",
    sizeAndStitches: "Größe und Stiche",
    size: "Größe (längste Seite)",
    hoopEnd: (cm: string, hoop: string) => `${cm} cm (Rahmen ${hoop} mm)`,
    colours: "Farben",
    threadsAtMost: (n: number) => `${n} ${plural(n, "Garn", "Garne")} höchstens`,
    density: "Dichte",
    spacing: (mm: string) => `${mm} mm zwischen den Reihen`,
    dense: "Dicht",
    light: "Locker",
    fewColours: "Einfach",
    manyColours: "Bildgetreu",
    short: "Kurz, folgt Kurven",
    long: "Lang, glänzender",
    noSatin: "Nur Füllung",
    wideSatin: "Mehr Satin",
    noPull: "Keiner",
    strongPull: "Stark (Strick, weicher Stoff)",
    anticlockwise: "↺ Gegen den Uhrzeigersinn",
    clockwise: "Im Uhrzeigersinn ↻",
    stitchLength: "Stichlänge",
    pull: "Zugausgleich",
    satin: "Satinsäulen",
    satinUpTo: (mm: string) => `bis ${mm} mm breit`,
    satinNever: "nie",
    direction: "Stichrichtung",
    noBackground: "Hintergrund nicht sticken",
    noBackgroundNote: "Die Farbe rund um das Bild bleibt Stoff. Transparente Bereiche werden nie gestickt.",
    underlay: "Unterlage",
    underlayNote: "Lockere Querreihen unter der Füllung: Sie halten den Stoff besser und decken besser.",
    relief: "Erhabene Säulen",
    reliefNote: "Eine Polsterung aus Querstichen unter den Satinsäulen: Sie treten hervor, gewölbt und dicht.",
    threads: "Garne",
    inOrder: "in Stickreihenfolge",
    threadColour: "Bildfarbe / Garnfarbe",
    thread: (n: number) => `Garn ${n}`,
    paletteNote: (palette: string) => `Nummern der Palette ${palette}: Die Maschine zeigt bei jedem Garnwechsel dieselben an.`,
    noColours: "Dieses Format speichert keine Farben: Die Maschine hält bei jedem Garnwechsel an, in dieser Reihenfolge.",
    keepsColours: "Die Datei behält diese Farben unverändert: Wählen Sie das ähnlichste Garn aus Ihrer Box.",
    file: "Datei",
    stitches: "Stiche",
    changes: "Garnwechsel",
    jumps: "Sprünge (Fäden abschneiden)",
    duration: "Geschätzte Dauer",
    format: "Format",
    download: (ext: string) => `.${ext}-Datei herunterladen`,
    forMachine: (machine: string, hoop: string) =>
      `Für die ${machine}: Motiv innerhalb des Rahmens von ${hoop} mm, Stiche von 0,3 bis 7 mm, Faden am Anfang und Ende jedes Durchgangs vernäht. Die Datei wird mit pyembroidery geprüft, der freien Referenz für diese Formate.`,
    send: (transfer: string) => `So kommt sie an die Maschine: ${transfer}`,
    trial: "Das ist automatisches Punchen, keine Arbeit eines Punchers: Machen Sie einen Test auf einem Rest desselben Stoffs, mit Stickvlies.",
    previewLabel: "Stickvorschau",
    defaultName: "Stickerei",
  },
});


type Settings = typeof DEFAULT_OPTIONS & { size: number };

interface Picture {
  name: string;
  bitmap: ImageBitmap;
  url: string;
  /** The embroidery of the account it is (hooks/useMyEmbroideries.ts), once kept there. */
  id?: string;
}

/**
 * The embroidery tab: an image of one's own made into a file for one's embroidery machine
 * (lib/embroidery/machines.ts: Brother, Janome, Bernina, Husqvarna Viking, Pfaff, Singer).
 * The image is sized for the machine's hoop, its colours reduced to a few threads (of the
 * format's palette, when it has one), and each patch filled with stitches (lib/embroidery/digitize.ts, in a worker); the
 * stitches are drawn as they will be sewn, and the file is downloaded. The design is also sewn
 * on the garment in 3D, where it is dragged into place (lib/viewer/EmbroideryDecal.ts).
 */
/** The embroidery on the garment, as the workshop's summary tells it (WorkshopSheet.tsx). */
export interface EmbroideryShown {
  name: string;
  /** Its larger side (mm). */
  size: number;
  /** Its thread colours (hex), in the order they are sewn. */
  colors: string[];
}

/** Changes to the embroidery of the account not saved yet, and how to save them (the island's save button, Studio.tsx). */
export interface EmbroideryPending {
  name: string;
  save: () => void;
}


/** The machine kept on the account (key "embroidery"), with the hoop and the file's format chosen for it, while it still has them. */
function readMachine(doc: { machine?: unknown; hoop?: unknown; format?: unknown } | undefined): { machine?: string; hoop?: number; format?: FormatId } {
  const machine = typeof doc?.machine === "string" ? MACHINES.find((m) => m.id === doc.machine) : undefined;
  if (!machine) return {};
  const hoop = typeof doc?.hoop === "number" && Number.isInteger(doc.hoop) && doc.hoop >= 0 && doc.hoop < machine.hoops.length ? doc.hoop : undefined;
  const format = typeof doc?.format === "string" && machine.formats.includes(doc.format as FormatId) ? (doc.format as FormatId) : undefined;
  return { machine: machine.id, ...(hoop !== undefined && { hoop }), ...(format && { format }) };
}

export function EmbroideryPanel({
  viewerRef,
  ready,
  onShown,
  onPending,
  onState,
  onRestored,
  fabric = "#fbfaf7",
}: {
  viewerRef: RefObject<GarmentViewer | null>;
  /** The colour of the garment's fabric (hex): the preview is drawn on it, as the embroidery will be. */
  fabric?: string;
  ready: boolean;
  onShown?: (shown: EmbroideryShown | null) => void;
  onPending?: (pending: EmbroideryPending | null) => void;
  /** The embroidery as a project keeps it (hooks/useMyProjects.ts): null when there is none, or its image is not on the account. */
  onState?: (state: ProjectEmbroidery | null) => void;
  /** The embroidery left on the garment taken up again (or none to take up), once the account was read. */
  onRestored?: () => void;
}) {
  const [picture, setPicture] = useState<Picture | null>(null);
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_OPTIONS, size: 80 });
  // The machine, its hoop and the file written for it.
  const [machineId, setMachineId] = useState(DEFAULT_MACHINE.id);
  const [hoopIndex, setHoopIndex] = useState(0);
  const [formatChoice, setFormatChoice] = useState<FormatId | null>(null);
  const language = useLanguage();
  const t = T[language];
  const machine = machineById(machineId);
  const hoop: Hoop = machine.hoops[Math.min(hoopIndex, machine.hoops.length - 1)];
  const format: FormatId = formatChoice && machine.formats.includes(formatChoice) ? formatChoice : machine.formats[0];
  const paletteId = FORMATS[format].palette;
  // The machine kept on the account (lib/account/client.ts), read once it has come.
  const { status: accountStatus, saving } = useAccount();
  const mine = useMyEmbroideries();
  // The workshop's embroidery as the account keeps it (key "embroidery"): the machine, and the embroidery on the garment.
  type Kept = { machine?: string; hoop?: number; format?: FormatId | null; current?: string | null };
  const kept = useRef<Kept>({});
  const keep = (change: Kept) => {
    kept.current = { ...kept.current, ...change };
    saveDocument("embroidery", kept.current);
  };
  const chooseMachine = (id: string) => {
    setMachineId(id);
    setHoopIndex(0);
    setFormatChoice(null);
    keep({ machine: id, hoop: 0, format: null });
  };

  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Threads chosen by hand, by colour (layer) index; the others are the nearest to the image's colour.
  const [chosen, setChosen] = useState<Record<number, ThreadColor>>({});
  const [showImage, setShowImage] = useState(false);
  // The jumps shown on the previews (their threads in red, a dot where each lands): the legend switches them.
  const [showJumps, setShowJumps] = useState(true);
  const [large, setLarge] = useState(false);
  const set = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));

  const restoringThreads = useRef<Record<number, ThreadColor> | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  useEffect(() => {
    const worker = new Worker(new URL("../lib/embroidery/digitize.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<DigitizeResponse>) => {
      if (e.data.id !== requestRef.current) return;
      setBusy(false);
      setPlan(e.data.plan);
      // The threads of an embroidery taken up again are its own, once; then the image's.
      setChosen(restoringThreads.current ?? {});
      restoringThreads.current = null;
      setError(e.data.error ?? null);
    };
    workerRef.current = worker;
    return () => worker.terminate();
  }, []);

  // The largest the image can be in the hoop, and its size there (mm), its longest side `size`.
  const largest = picture ? maxSize(hoop, picture.bitmap.width / picture.bitmap.height) : Math.min(hoop.w, hoop.h) - 2;
  const size = Math.min(settings.size, largest);
  const dims = useMemo(() => {
    if (!picture) return null;
    const { width, height } = picture.bitmap;
    const k = size / Math.max(width, height);
    return { w: width * k, h: height * k };
  }, [picture, size]);

  // Digitized again, a moment after the last change.
  useEffect(() => {
    if (!picture || !dims || !workerRef.current) return;
    const timer = setTimeout(() => {
      const width = Math.max(2, Math.round(dims.w / PX_MM)), height = Math.max(2, Math.round(dims.h / PX_MM));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(picture.bitmap, 0, 0, width, height);
      const { data } = ctx.getImageData(0, 0, width, height);
      const { size: _size, ...rest } = settings;
      void _size;
      const options: DigitizeOptions = { ...rest, width, height, pxMm: PX_MM, palette: paletteId ? PALETTES[paletteId].threads : null };
      const req: DigitizeRequest = { id: ++requestRef.current, rgba: data, options };
      setBusy(true);
      workerRef.current!.postMessage(req, [data.buffer]);
    }, 250);
    return () => clearTimeout(timer);
  }, [picture, dims, settings, paletteId]);

  const threads = useMemo(() => plan?.layers.map((l, i) => chosen[i] ?? l.thread) ?? [], [plan, chosen]);
  const built = useMemo(
    () => (plan && picture ? designOf(plan, pecName(baseName(picture.name)), threads, hoop, machine.speed) : null),
    [plan, picture, threads, hoop, machine.speed],
  );

  const open = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      // Made light first, kept large enough to embroider the largest hoop (lib/images/shrink.ts): what is shown, digitized and kept is the same.
      let image = await shrinkImage(file, EMBROIDERY);
      let bitmap = await createImageBitmap(image);
      // Cut to what is drawn (lib/images/crop.ts): the motif fills the size asked for, not its empty margins.
      const box = contentBox(bitmap);
      const cropped = crops(box) ? await cropImage(bitmap, box) : null;
      if (cropped) {
        bitmap.close();
        image = cropped;
        bitmap = await createImageBitmap(image);
      }
      await take(image, bitmap, file.name, null);
    } catch {
      setError(tr(T).unreadable);
    }
  };
  // Cropped by hand (EmbroideryCrop.tsx): the image cut, in the place it had on the garment.
  const [cropping, setCropping] = useState(false);
  const recrop = async (box: CropBox) => {
    setCropping(false);
    if (!picture) return;
    setError(null);
    try {
      const image = await cropImage(picture.bitmap, box);
      if (!image) return;
      // Added as a new one: the image it was cut from stays among Mes broderies, as projects saved with it still show it.
      await take(image, await createImageBitmap(image), picture.name, placement);
    } catch {
      setError(tr(T).unreadable);
    }
  };
  /** An image shown and embroidered, and kept on the account (signed in). */
  const take = async (image: Blob, bitmap: ImageBitmap, name: string, at: EmbroideryPlacement | null) => {
    {
      const url = URL.createObjectURL(image);
      const file = { name };
      show({ name, bitmap, url });
      setPlacement(at);
      // Signed in, the image is kept on the account at once: the embroidered garment is saved with the workshop.
      if (saving)
        mine
          .add(image, file.name, { settings, chosen: {}, placement: at, onGarment })
          .then((entry) => {
            // Another image may be shown by now: only the one still shown becomes the workshop's.
            if (shownUrl.current === url) keep({ current: entry.id });
            setPicture((p) => (p && p.url === url ? { ...p, id: entry.id } : p));
          })
          .catch(() => setError(tr(T).notKept));
    }
  };
  const shownUrl = useRef<string | null>(null);
  const show = (next: Picture) => {
    shownUrl.current = next.url;
    setPicture((old) => {
      if (old) {
        old.bitmap.close();
        URL.revokeObjectURL(old.url);
      }
      return next;
    });
  };
  /** An embroidery of the account taken up again: its image, its settings, its threads, where it sits. */
  // Each embroidery asked for (or taken off) counts one: an image still loading for an earlier one is dropped.
  const opening = useRef(0);
  const reopen = async (asked: MyEmbroidery & { imageUrl?: string }) => {
    const seq = ++opening.current;
    setError(null);
    try {
      const r = await fetch(asked.imageUrl ?? embroideryImageUrl(asked.id));
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      // The image of a project shared with them: kept among the person's own embroideries, theirs from then on
      // (not signed in, it cannot be: it is shown as it is).
      const { imageUrl, ...plain } = asked;
      if (seq !== opening.current) return;
      // Not copied (signed out, or the copy failed): shown without an id, the owner's being of no use to them.
      const entry: MyEmbroidery | (Omit<MyEmbroidery, "id"> & { id?: undefined }) = imageUrl
        ? saving
          ? await mine
              .add(blob, asked.name, { settings: asked.settings, chosen: asked.chosen, placement: asked.placement, onGarment: asked.onGarment })
              .catch(() => ({ ...plain, id: undefined }))
          : { ...plain, id: undefined }
        : plain;
      const bitmap = await createImageBitmap(blob);
      if (seq !== opening.current) return bitmap.close();
      // Its threads at once, as saved — not only once digitized again: the project sees it as it was saved.
      setChosen(entry.chosen ?? {});
      show({ name: entry.name, bitmap, url: URL.createObjectURL(blob), id: entry.id });
      setSettings((s) => ({ ...s, ...(entry.settings as Partial<Settings>) }));
      restoringThreads.current = entry.chosen;
      setPlacement(entry.placement);
      setOnGarment(entry.onGarment);
      keep({ current: entry.id });
    } catch {
      if (seq === opening.current) setError(tr(T).unreadable);
    }
  };
  const forget = (entry: MyEmbroidery) => {
    mine.remove(entry.id);
    if (picture?.id === entry.id) keep({ current: null });
  };

  const download = () => {
    if (!built || !picture) return;
    const bytes = writeDesign(format, built.design);
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/octet-stream" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileSafe(baseName(picture.name))}.${FORMATS[format].ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // On the garment: shown, and where (null: where the middle of the view falls, once there is cloth there).
  const [onGarment, setOnGarment] = useState(true);
  const [placement, setPlacement] = useState<EmbroideryPlacement | null>(null);
  // The account read: its machine, and the embroidery left on the garment, taken up again as it was.
  const restored = useRef(false);
  useEffect(() => {
    if (accountStatus === "loading" || restored.current) return;
    restored.current = true;
    const doc = accountDocument("embroidery") as { machine?: unknown; hoop?: unknown; format?: unknown; current?: unknown } | undefined;
    const machineKept = readMachine(doc);
    kept.current = { ...machineKept, ...(typeof doc?.current === "string" && { current: doc.current }) };
    if (machineKept.machine) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once the account is there
      setMachineId(machineKept.machine);
      if (machineKept.hoop !== undefined) setHoopIndex(machineKept.hoop);
      if (machineKept.format) setFormatChoice(machineKept.format);
    }
    // Not when a project already asked for its own (Studio.tsx).
    const entry = typeof doc?.current === "string" && opening.current === 0 ? mine.read().find((e) => e.id === doc.current) : undefined;
    if (entry) void reopen(entry).finally(() => onRestored?.());
    else onRestored?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the account has come
  }, [accountStatus]);
  // The hoop and the file's format chosen, kept with the machine (once the account was read: not the defaults over what it kept).
  useEffect(() => {
    if (!restored.current || (kept.current.hoop === hoopIndex && (kept.current.format ?? null) === formatChoice)) return;
    keep({ hoop: hoopIndex, format: formatChoice });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `keep` writes a ref
  }, [hoopIndex, formatChoice]);
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    viewer.onEmbroideryPlace = (p, done) => done && setPlacement(p);
    return () => {
      viewer.onEmbroideryPlace = undefined;
    };
  }, [ready, viewerRef]);
  useEffect(() => {
    if (!ready) return;
    const colors = threads.map((t) => rgbHex(t.rgb));
    viewerRef.current?.setEmbroidery(onGarment && built ? built.design : null, colors, size);
  }, [ready, viewerRef, built, threads, onGarment, size]);
  // Told to the workshop's summary: what is embroidered on the garment, if anything.
  const pictureName = picture?.name;
  useEffect(() => {
    onShown?.(onGarment && built && pictureName ? { name: pictureName, size, colors: threads.map((t) => rgbHex(t.rgb)) } : null);
  }, [onShown, onGarment, built, pictureName, size, threads]);
  useEffect(() => {
    if (ready) viewerRef.current?.setEmbroideryPlacement(placement);
  }, [ready, viewerRef, placement]);
  // An embroidery asked for from Ma bibliothèque (LibraryModal.tsx) or a project (Studio.tsx): taken up here; none: the image is taken off.
  useEffect(
    () =>
      onEmbroideryRequest((asked) => {
        if (asked === null) {
          opening.current++;
          shownUrl.current = null;
          setPicture((old) => {
            if (old) {
              old.bitmap.close();
              URL.revokeObjectURL(old.url);
            }
            return null;
          });
          setPlacement(null);
          keep({ current: null });
          return;
        }
        const id = typeof asked === "string" ? asked : asked.id;
        const entry = mine.read().find((e) => e.id === id);
        if (typeof asked === "string") return entry && void reopen(entry);
        void reopen({ ...(entry ?? { updatedAt: 0 }), ...asked });
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reopen reads the panel as it is when asked
    [],
  );
  // What is made of an embroidery of the account (its settings, threads, place) is kept with it when the
  // user saves (the island's save button): until then it is told as a change not saved.
  const pictureId = picture?.id;
  // Told to the workshop: the embroidery as a project keeps it.
  useEffect(() => {
    onState?.(pictureId && pictureName ? { id: pictureId, name: pictureName, settings, chosen, placement, onGarment } : null);
  }, [onState, pictureId, pictureName, settings, chosen, placement, onGarment]);
  const { embroideries, update: keepEmbroidery } = mine;
  const stored = pictureId ? embroideries.find((e) => e.id === pictureId) : undefined;
  const now = JSON.stringify([settings, chosen, placement, onGarment]);
  const changed = !!stored && now !== JSON.stringify([{ ...settings, ...stored.settings }, stored.chosen, stored.placement, stored.onGarment]);
  const storedName = stored?.name;
  useEffect(() => {
    if (!changed || !pictureId) return onPending?.(null);
    onPending?.({ name: storedName ?? "", save: () => keepEmbroidery(pictureId, { settings, chosen, placement, onGarment }) });
  }, [changed, pictureId, storedName, settings, chosen, placement, onGarment, keepEmbroidery, onPending]);

  const summary = built?.summary;
  const blocked = !built || summary!.problems.length > 0;

  const brands = [...new Set(MACHINES.map((m) => m.brand))];
  return (
    // Its own words ("cadre", "densité"…) explained here, and only here (lib/glossary.ts scope).
    <GlossaryScopeProvider value="embroidery">
      <Section title={t.machine}>
        <select
          value={machine.id}
          onChange={(e) => chooseMachine(e.target.value)}
          className="w-full rounded-md border border-line bg-white/70 px-2 py-2 text-sm outline-none focus:border-ink"
          aria-label={t.machineLabel}
        >
          {brands.map((brand) => (
            <optgroup key={brand} label={brand}>
              {MACHINES.filter((m) => m.brand === brand).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.brand} {m.model}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {machine.hoops.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t.hoop}>
            {machine.hoops.map((h, i) => (
              <button
                key={h.name}
                type="button"
                onClick={() => setHoopIndex(i)}
                aria-pressed={h === hoop}
                className="rounded-full border border-line px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
              >
                {hoopName(h)}
              </button>
            ))}
          </div>
        )}
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          <Gloss>{t.hoopNote(machine.hoops.length > 1, `${hoop.w} × ${hoop.h}`, FORMATS[format].ext.toUpperCase(), transferOf(machine))}</Gloss>
        </p>
      </Section>

      {/* The person's embroideries (hooks/useMyEmbroideries.ts): every image embroidered while signed in. */}
      {mine.embroideries.length > 0 && (
        <Section title={t.mine}>
          <ul className="grid grid-cols-4 gap-2">
            {mine.embroideries.map((e) => (
              <li key={e.id} className="relative">
                <button
                  type="button"
                  onClick={() => void reopen(e)}
                  aria-pressed={picture?.id === e.id}
                  title={e.name}
                  className="block aspect-square w-full overflow-hidden rounded-lg border border-line bg-white p-1 transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:ring-1 aria-pressed:ring-ink"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={embroideryImageUrl(e.id)} alt={e.name} loading="lazy" className="size-full object-contain" />
                </button>
                <button
                  type="button"
                  onClick={() => forget(e)}
                  aria-label={t.forget(e.name)}
                  title={t.forget(e.name)}
                  className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full border border-line bg-white text-[10px] text-muted transition-colors hover:border-[#b2442f] hover:text-[#b2442f]"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={t.image}>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line bg-white/60 p-3 transition-colors hover:border-ink">
          {picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picture.url} alt="" className="size-14 shrink-0 rounded-lg object-contain ring-1 ring-line" />
          ) : (
            <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-white text-muted ring-1 ring-line">
              <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
                <path d="M10 13V4M6.5 7.5 10 4l3.5 3.5M4 13v2.5h12V13" />
              </svg>
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{picture ? picture.name : t.chooseImage}</span>
            <span className="block text-[11px] text-muted">{t.imageNote}</span>
          </span>
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => void open(e.target.files?.[0])} />
        </label>
        {picture && (
          <button type="button" onClick={() => setCropping(true)} className="mt-2 rounded-full border border-line px-3.5 py-1.5 text-xs font-medium transition-colors hover:border-ink">
            {t.crop}
          </button>
        )}
        {cropping && picture && <EmbroideryCrop bitmap={picture.bitmap} url={picture.url} onApply={(box) => void recrop(box)} onClose={() => setCropping(false)} />}
      </Section>

      {picture && dims && (
        <>
          <Section title={t.preview} aside={busy ? t.computing : summary ? `${fmt(summary.widthMm)} × ${fmt(summary.heightMm)} mm` : undefined}>
            <div className="relative">
              <button type="button" onClick={() => setLarge(true)} disabled={!built?.design} className="block w-full enabled:cursor-zoom-in" title={t.enlarge}>
                <StitchPreview design={built?.design ?? null} threads={threads} hoop={hoop} picture={showImage ? picture : null} dims={dims} fabric={fabric} showJumps={showJumps} className="aspect-square w-full rounded-xl ring-1 ring-line" />
              </button>
              {!!summary?.jumps && <JumpLegend on={showJumps} onChange={setShowJumps} className="absolute bottom-2 left-2" />}
            </div>
            <label className="mt-2 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={showImage} onChange={(e) => setShowImage(e.target.checked)} className="accent-ink" />
              {t.overlay}
            </label>
          </Section>

          <Section title={t.onGarment}>
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={onGarment} onChange={(e) => setOnGarment(e.target.checked)} className="mt-0.5 accent-ink" />
              <span>
                <span className="font-medium">{t.embroider}</span>
                <span className="block text-[11px] text-muted">{t.embroiderNote}</span>
              </span>
            </label>
            {onGarment && (
              <div className="mt-4 space-y-3">
                <RangeField
                  label={t.rotation}
                  value={placement?.angle ?? 0}
                  min={-180}
                  max={180}
                  step={5}
                  disabled={!placement}
                  onChange={(angle) => placement && setPlacement({ ...placement, angle })}
                  onDoubleClick={() => placement && setPlacement({ ...placement, angle: 0 })}
                  display={`${placement?.angle ?? 0}°`}
                  ends={[t.anticlockwise, t.clockwise]}
                />
                <button
                  type="button"
                  onClick={() => setPlacement(null)}
                  className="rounded-full border border-line px-3 py-1.5 text-xs font-medium transition-colors hover:border-ink"
                >
                  {t.centre}
                </button>
                <p className="text-[11px] leading-relaxed text-muted">
                  <Gloss>{t.rotationNote}</Gloss>
                </p>
              </div>
            )}
          </Section>

          <Section title={t.sizeAndStitches}>
            <div className="space-y-4">
              <RangeField
                label={t.size}
                value={size}
                min={20}
                max={largest}
                onChange={(size) => set({ size })}
                display={`${fmt(dims.w)} × ${fmt(dims.h)} mm`}
                ends={["2 cm", t.hoopEnd(fmt(largest / 10), `${hoop.w} × ${hoop.h}`)]}
              />
              <RangeField
                label={t.colours}
                value={settings.colors}
                min={1}
                max={8}
                onChange={(colors) => set({ colors })}
                ends={[t.fewColours, t.manyColours]}
                display={t.threadsAtMost(settings.colors)}
              />
              <RangeField
                label={t.density}
                value={settings.spacing}
                min={0.25}
                max={0.7}
                step={0.05}
                onChange={(spacing) => set({ spacing })}
                display={t.spacing(fmt(settings.spacing, 2))}
                ends={[t.dense, t.light]}
              />
              <RangeField
                label={t.stitchLength}
                value={settings.stitchLength}
                min={2}
                max={5}
                step={0.5}
                onChange={(stitchLength) => set({ stitchLength })}
                display={`${fmt(settings.stitchLength)} mm`}
                ends={[t.short, t.long]}
              />
              <RangeField
                label={t.satin}
                value={settings.satinWidth}
                min={0}
                max={7}
                step={0.5}
                onChange={(satinWidth) => set({ satinWidth })}
                display={settings.satinWidth > 0 ? t.satinUpTo(fmt(settings.satinWidth)) : t.satinNever}
                ends={[t.noSatin, t.wideSatin]}
              />
              <RangeField
                label={t.pull}
                value={settings.pull}
                min={0}
                max={0.6}
                step={0.05}
                onChange={(pull) => set({ pull })}
                display={`${fmt(settings.pull, 2)} mm`}
                ends={[t.noPull, t.strongPull]}
              />
              <div>
                <span className="mb-1 block text-xs font-medium"><Gloss>{t.direction}</Gloss></span>
                <div className="inline-flex gap-1 rounded-full border border-line bg-white/60 p-1" role="group" aria-label={t.direction}>
                  {ANGLES.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => set({ angle: a })}
                      aria-pressed={settings.angle === a}
                      className="rounded-full px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-white"
                    >
                      {a}°
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-start gap-2 text-xs">
                <input type="checkbox" checked={settings.removeBackground} onChange={(e) => set({ removeBackground: e.target.checked })} className="mt-0.5 accent-ink" />
                <span>
                  <span className="font-medium">{t.noBackground}</span>
                  <span className="block text-[11px] text-muted"><Gloss passive>{t.noBackgroundNote}</Gloss></span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-xs">
                <input type="checkbox" checked={settings.relief} disabled={settings.satinWidth === 0} onChange={(e) => set({ relief: e.target.checked })} className="mt-0.5 accent-ink" />
                <span className={settings.satinWidth === 0 ? "opacity-50" : ""}>
                  <span className="font-medium">{t.relief}</span>
                  <span className="block text-[11px] text-muted"><Gloss passive>{t.reliefNote}</Gloss></span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-xs">
                <input type="checkbox" checked={settings.underlay} onChange={(e) => set({ underlay: e.target.checked })} className="mt-0.5 accent-ink" />
                <span>
                  <span className="font-medium"><Gloss passive>{t.underlay}</Gloss></span>
                  <span className="block text-[11px] text-muted"><Gloss passive>{t.underlayNote}</Gloss></span>
                </span>
              </label>
            </div>
          </Section>

          {plan && plan.layers.length > 0 && (
            <Section title={t.threads} aside={t.inOrder}>
              <ol className="space-y-2">
                {plan.layers.map((layer, i) => {
                  const th = threads[i];
                  const palette = paletteId ? PALETTES[paletteId].threads : null;
                  return (
                    <li key={i} className="flex items-center gap-2.5 text-xs">
                      <span className="w-4 shrink-0 tabular-nums text-muted">{i + 1}</span>
                      <span
                        className="size-6 shrink-0 rounded-full ring-1 ring-line"
                        style={{ background: `linear-gradient(135deg, rgb(${layer.rgb.join(",")}) 50%, ${rgbHex(th.rgb)} 50%)` }}
                        title={t.threadColour}
                      />
                      {palette ? (
                        <select
                          value={th.code}
                          onChange={(e) => {
                            const p = palette.find((b) => b.code === Number(e.target.value))!;
                            setChosen((c) => ({ ...c, [i]: { rgb: p.rgb, code: p.code } }));
                          }}
                          className="min-w-0 flex-1 rounded-md border border-line bg-white/70 px-2 py-1.5 text-xs outline-none focus:border-ink"
                          aria-label={t.thread(i + 1)}
                        >
                          {palette.map((b) => (
                            <option key={b.code} value={b.code}>
                              {b.catalog ?? b.code} · {language === "fr" ? b.fr : b.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <label className="flex min-w-0 flex-1 items-center gap-2">
                          <input
                            type="color"
                            value={rgbHex(th.rgb)}
                            onChange={(e) => setChosen((c) => ({ ...c, [i]: { rgb: hexRgb(e.target.value) } }))}
                            className="h-7 w-10 cursor-pointer rounded border border-line bg-white/70"
                            aria-label={t.thread(i + 1)}
                          />
                          <span className="font-mono text-muted">{rgbHex(th.rgb)}</span>
                        </label>
                      )}
                      <span className="w-14 shrink-0 text-right tabular-nums text-muted">{fmt(layer.area / 100)} cm²</span>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                <Gloss>{paletteId ? t.paletteNote(PALETTES[paletteId].label) : format === "exp" || format === "dst" ? t.noColours : t.keepsColours}</Gloss>
              </p>
            </Section>
          )}

          {summary && (
            <Section title={t.file}>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                <dt className="text-muted"><Gloss>{t.stitches}</Gloss></dt>
                <dd className="text-right tabular-nums">{summary.stitches.toLocaleString(LOCALE[language])}</dd>
                <dt className="text-muted"><Gloss>{t.changes}</Gloss></dt>
                <dd className="text-right tabular-nums">{Math.max(0, summary.colors - 1)}</dd>
                <dt className="text-muted"><Gloss>{t.jumps}</Gloss></dt>
                <dd className="text-right tabular-nums">{summary.jumps}</dd>
                <dt className="text-muted">{t.duration}</dt>
                <dd className="text-right tabular-nums">≈ {summary.minutes} min</dd>
              </dl>
              {summary.problems.map((p) => (
                <p key={p} className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
                  {p}
                </p>
              ))}
              {machine.formats.length > 1 && (
                <label className="mt-4 block text-xs">
                  <span className="font-medium">{t.format}</span>
                  <select
                    value={format}
                    onChange={(e) => setFormatChoice(e.target.value as FormatId)}
                    className="mt-1 w-full rounded-md border border-line bg-white/70 px-2 py-1.5 text-xs outline-none focus:border-ink"
                  >
                    {machine.formats.map((f) => (
                      <option key={f} value={f}>
                        {FORMATS[f].label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="button"
                onClick={download}
                disabled={blocked || busy}
                className="mt-4 w-full rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white transition-opacity disabled:opacity-40"
              >
                {t.download(FORMATS[format].ext.toUpperCase())}
              </button>
              <div className="mt-3 space-y-2 text-[11px] leading-relaxed text-muted">
                <p><Gloss>{t.forMachine(`${machine.brand} ${machine.model}`, `${hoop.w} × ${hoop.h}`)}</Gloss></p>
                <p><Gloss>{t.send(transferOf(machine))}</Gloss></p>
                <p><Gloss>{t.trial}</Gloss></p>
              </div>
            </Section>
          )}
        </>
      )}

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{error}</p>}

      {/* Enlarged: drawn thread by thread, to zoom into (StitchDetail.tsx). */}
      {large && built?.design && dims && (
        <StitchDetail
          design={built.design}
          threads={threads}
          fabric={fabric}
          hoop={hoop}
          picture={showImage && picture ? { bitmap: picture.bitmap, w: dims.w, h: dims.h } : null}
          showJumps={showJumps}
          onShowJumps={setShowJumps}
          onClose={() => setLarge(false)}
        />
      )}
    </GlossaryScopeProvider>
  );
}

const fmt = (v: number, digits = 1) => v.toLocaleString(LOCALE[currentLanguage()], { maximumFractionDigits: digits });
const baseName = (name: string) => name.replace(/\.[^.]+$/, "") || tr(T).defaultName;
const fileSafe = (name: string) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_").slice(0, 40) || tr(T).defaultName;

/**
 * The stitches as they will be sewn, on the machine's hoop and the garment's fabric: each thread in its colour, as wide
 * as a real thread lies on the fabric.
 */
function StitchPreview({
  design,
  threads,
  hoop,
  picture,
  dims,
  fabric,
  showJumps,
  className,
}: {
  design: Design | null;
  threads: ThreadColor[];
  hoop: Hoop;
  picture: Picture | null;
  dims: { w: number; h: number };
  fabric: string;
  /** The jumps drawn: their threads in red, a dot where each lands. */
  showJumps: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const jumps = useMemo(() => (design ? jumpsOf(design) : []), [design]);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const size = Math.round(canvas.clientWidth * devicePixelRatio);
      if (!size) return;
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      const margin = 4; // mm around the hoop
      const k = size / (Math.max(hoop.w, hoop.h) + margin * 2); // pixels a mm
      const hw = hoop.w / 2, hh = hoop.h / 2;
      // On the garment's fabric; the grid and the hoop drawn light on a dark one, dark on a light one.
      ctx.fillStyle = fabric;
      ctx.fillRect(0, 0, size, size);
      const [fr, fg, fb] = hexRgb(fabric);
      const dark = 0.2126 * fr + 0.7152 * fg + 0.0722 * fb < 110;
      ctx.save();
      ctx.translate(size / 2, size / 2);
      // The hoop's field, with a 1 cm grid.
      ctx.strokeStyle = dark ? "rgba(255,255,255,0.12)" : "rgba(60,50,40,0.1)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let mm = 0; mm <= hw; mm += 10)
        for (const x of [mm, -mm]) {
          ctx.moveTo(x * k, -hh * k);
          ctx.lineTo(x * k, hh * k);
        }
      for (let mm = 0; mm <= hh; mm += 10)
        for (const y of [mm, -mm]) {
          ctx.moveTo(-hw * k, y * k);
          ctx.lineTo(hw * k, y * k);
        }
      ctx.stroke();
      ctx.strokeStyle = dark ? "rgba(255,255,255,0.45)" : "rgba(60,50,40,0.35)";
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(-hw * k, -hh * k, hoop.w * k, hoop.h * k);
      ctx.setLineDash([]);

      if (picture) {
        ctx.globalAlpha = 0.35;
        ctx.drawImage(picture.bitmap, (-dims.w / 2) * k, (-dims.h / 2) * k, dims.w * k, dims.h * k);
        ctx.globalAlpha = 1;
      }

      if (design) {
        const s = k / 10; // the design is in 0.1 mm
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(0.6, THREAD_MM * k);
        let color = 0;
        let pen = false;
        const hex = (i: number) => rgbHex((threads[i] ?? design.threads[i] ?? { rgb: [0, 0, 0] }).rgb);
        ctx.strokeStyle = hex(0);
        ctx.beginPath();
        for (const st of design.stitches) {
          if (st.cmd === "stitch") {
            if (pen) ctx.lineTo(st.x * s, st.y * s);
            else ctx.moveTo(st.x * s, st.y * s);
            pen = true;
          } else {
            pen = false;
            if (st.cmd === "color") {
              ctx.stroke();
              color++;
              ctx.strokeStyle = hex(color);
              ctx.beginPath();
            }
          }
        }
        ctx.stroke();
        // Each jump: its thread in red, to be cut, and a red dot where the needle lands.
        if (showJumps)
          drawJumps(
            ctx,
            jumps.map(({ from, to }) => ({ from: { x: from.x * s, y: from.y * s }, to: { x: to.x * s, y: to.y * s } })),
            Math.max(2.5 * devicePixelRatio, 0.5 * k),
            Math.max(1, THREAD_MM * k),
          );
      }
      ctx.restore();
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [design, jumps, showJumps, threads, hoop, picture, dims, fabric]);
  return <canvas ref={ref} className={className} />;
}
