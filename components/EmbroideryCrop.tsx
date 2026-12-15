"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { contentBox, WHOLE, type CropBox } from "@/lib/images/crop";
import { messages } from "@/lib/i18n";
import { useT } from "./hooks/useT";

const T = messages({
  fr: { title: "Recadrer l'image", note: "Ce qui reste dans le cadre est brodé, à la taille choisie : sans marges vides, le motif est le plus grand possible.", fit: "Ajuster au motif", whole: "Image entière", cancel: "Annuler", apply: "Recadrer" },
  en: { title: "Crop the image", note: "What stays inside the frame is embroidered at the size chosen: without empty margins, the motif is as large as it can be.", fit: "Fit to the motif", whole: "Whole image", cancel: "Cancel", apply: "Crop" },
  es: { title: "Recortar la imagen", note: "Lo que queda en el marco se borda al tamaño elegido: sin márgenes vacíos, el motivo es lo más grande posible.", fit: "Ajustar al motivo", whole: "Imagen entera", cancel: "Cancelar", apply: "Recortar" },
  de: { title: "Bild zuschneiden", note: "Was im Rahmen bleibt, wird in der gewählten Größe gestickt: ohne leere Ränder wird das Motiv so groß wie möglich.", fit: "An Motiv anpassen", whole: "Ganzes Bild", cancel: "Abbrechen", apply: "Zuschneiden" },
});

/** The least a side of the box may be (a fraction of the image). */
const MIN = 0.04;
type Handle = "move" | "nw" | "ne" | "sw" | "se";

/**
 * The embroidery's image, to crop by hand (EmbroideryPanel.tsx): a frame over it, moved by its
 * middle and drawn out by its corners; "Ajuster au motif" sets it around what is drawn. Escape or
 * a click outside leaves the image as it is.
 */
export function EmbroideryCrop({ bitmap, url, onApply, onClose }: { bitmap: ImageBitmap; url: string; onApply: (box: CropBox) => void; onClose: () => void }) {
  const t = useT(T);
  const [box, setBox] = useState<CropBox>(() => contentBox(bitmap));
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: Handle; from: [number, number]; start: CropBox } | null>(null);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  const point = (e: React.PointerEvent): [number, number] => {
    const r = frame.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  const down = (handle: Handle, e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    frame.current?.setPointerCapture(e.pointerId);
    drag.current = { handle, from: point(e), start: box };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [px, py] = point(e);
    const dx = px - d.from[0], dy = py - d.from[1], s = d.start;
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    if (d.handle === "move") return setBox({ ...s, x: clamp(s.x + dx, 0, 1 - s.w), y: clamp(s.y + dy, 0, 1 - s.h) });
    let { x, y } = s, right = s.x + s.w, bottom = s.y + s.h;
    if (d.handle === "nw" || d.handle === "sw") x = clamp(s.x + dx, 0, right - MIN);
    if (d.handle === "ne" || d.handle === "se") right = clamp(right + dx, x + MIN, 1);
    if (d.handle === "nw" || d.handle === "ne") y = clamp(s.y + dy, 0, bottom - MIN);
    if (d.handle === "sw" || d.handle === "se") bottom = clamp(bottom + dy, y + MIN, 1);
    setBox({ x, y, w: right - x, h: bottom - y });
  };
  const up = () => {
    drag.current = null;
  };

  const pct = (v: number) => `${v * 100}%`;
  const corner = (h: Exclude<Handle, "move">, style: React.CSSProperties) => (
    <span
      onPointerDown={(e) => down(h, e)}
      style={style}
      className={`absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-ink shadow ${h === "nw" || h === "se" ? "cursor-nwse-resize" : "cursor-nesw-resize"}`}
    />
  );
  // Shown as large as the window allows, in the image's proportions.
  const ratio = bitmap.width / bitmap.height;
  // Over the whole window (not inside the side panel, whose layer the island floats above).
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="embroidery-crop-title" onClick={(e) => e.stopPropagation()} className="flex max-h-full w-full max-w-2xl flex-col gap-4 rounded-3xl border border-line bg-panel p-5 shadow-2xl">
        <div>
          <h2 id="embroidery-crop-title" className="font-serif text-3xl leading-none">
            {t.title}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-muted">{t.note}</p>
        </div>
        <div className="grid min-h-0 place-items-center rounded-2xl bg-[repeating-conic-gradient(#e9e4dc_0_25%,#f6f3ee_0_50%)] bg-[length:16px_16px] p-3">
          <div
            ref={frame}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className="relative touch-none select-none"
            style={{ aspectRatio: `${ratio}`, width: `min(100%, calc(60dvh * ${ratio}))` }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- an object URL */}
            <img src={url} alt="" draggable={false} className="size-full" />
            {/* What is left out, dimmed. */}
            <div className="pointer-events-none absolute inset-0 bg-ink/45" style={{ clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${pct(box.x)} ${pct(box.y)}, ${pct(box.x)} ${pct(box.y + box.h)}, ${pct(box.x + box.w)} ${pct(box.y + box.h)}, ${pct(box.x + box.w)} ${pct(box.y)}, ${pct(box.x)} ${pct(box.y)})` }} />
            <div onPointerDown={(e) => down("move", e)} className="absolute cursor-move border-2 border-white outline outline-1 outline-ink/60" style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }} />
            {corner("nw", { left: pct(box.x), top: pct(box.y) })}
            {corner("ne", { left: pct(box.x + box.w), top: pct(box.y) })}
            {corner("sw", { left: pct(box.x), top: pct(box.y + box.h) })}
            {corner("se", { left: pct(box.x + box.w), top: pct(box.y + box.h) })}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setBox(contentBox(bitmap))} className="rounded-full border border-line px-3.5 py-2 text-xs font-medium transition-colors hover:border-ink">
            {t.fit}
          </button>
          <button type="button" onClick={() => setBox(WHOLE)} className="rounded-full border border-line px-3.5 py-2 text-xs font-medium transition-colors hover:border-ink">
            {t.whole}
          </button>
          <span className="flex-1" />
          <button type="button" onClick={onClose} className="rounded-full px-3.5 py-2 text-xs font-medium text-muted transition-colors hover:text-ink">
            {t.cancel}
          </button>
          <button type="button" onClick={() => onApply(box)} className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90">
            {t.apply}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
