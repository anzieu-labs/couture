"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { messages } from "@/lib/i18n";
import type { Hoop } from "@/lib/embroidery/machines";
import type { Design } from "@/lib/embroidery/pes";
import { drawJumps, JUMP_COLOR, jumpsOf } from "@/lib/embroidery/plan";
import { hexRgb, rgbHex, type ThreadColor } from "@/lib/embroidery/threads";
import { useT } from "./hooks/useT";

const T = messages({
  fr: { title: "Broderie en détail", close: "Fermer", zoomIn: "Zoomer", zoomOut: "Dézoomer", fit: "Tout voir", hint: "Molette ou pincement pour zoomer, glisser pour se déplacer.", jumpLegend: "Saut : fil à couper" },
  en: { title: "Embroidery in detail", close: "Close", zoomIn: "Zoom in", zoomOut: "Zoom out", fit: "Show all", hint: "Scroll or pinch to zoom, drag to move around.", jumpLegend: "Jump: thread to trim" },
  es: { title: "Bordado en detalle", close: "Cerrar", zoomIn: "Acercar", zoomOut: "Alejar", fit: "Ver todo", hint: "Rueda o pellizco para acercar, arrastra para moverte.", jumpLegend: "Salto: hilo que cortar" },
  de: { title: "Stickerei im Detail", close: "Schließen", zoomIn: "Vergrößern", zoomOut: "Verkleinern", fit: "Alles zeigen", hint: "Mausrad oder Pinch zum Zoomen, ziehen zum Verschieben.", jumpLegend: "Sprung: Faden abschneiden" },
});

/** A 40 wt thread lying on the fabric (mm). */
const THREAD = 0.4;
/** The closest view: a thread then this many pixels wide. */
const MAX_THREAD_PX = 90;
/** Past this many threads in view, they are drawn without their rounded light (a gradient each): the view stays quick. */
const DETAILED = 12000;

type Segment = { ax: number; ay: number; bx: number; by: number; color: number };

/** The threads laid by the machine, in the order they are sewn (mm): a stitch from one needle point to the next. */
function segmentsOf(design: Design): Segment[] {
  const out: Segment[] = [];
  let color = 0;
  let prev: { x: number; y: number } | null = null;
  for (const st of design.stitches) {
    if (st.cmd === "stitch") {
      if (prev) out.push({ ax: prev.x / 10, ay: prev.y / 10, bx: st.x / 10, by: st.y / 10, color });
      prev = st;
    } else {
      // A jump or a trim moves the needle without laying thread; a colour change starts afresh.
      prev = null;
      if (st.cmd === "color") color++;
    }
  }
  return out;
}

/** What a preview's red threads and dots are, small, over the preview: a switch that shows or hides them. */
export function JumpLegend({ on, onChange, className = "" }: { on: boolean; onChange: (on: boolean) => void; className?: string }) {
  const t = useT(T);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!on);
      }}
      className={`pointer-events-auto flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1 text-[11px] text-ink shadow-sm transition-opacity hover:bg-white ${on ? "" : "opacity-60"} ${className}`}
    >
      <span className="size-2 rounded-full" style={on ? { background: JUMP_COLOR, boxShadow: "0 0 0 1px #fff" } : { boxShadow: `inset 0 0 0 1.5px ${JUMP_COLOR}` }} aria-hidden />
      <span className={on ? "" : "line-through"}>{t.jumpLegend}</span>
    </button>
  );
}

const mix = (rgb: [number, number, number], to: number, t: number) => rgbHex(rgb.map((c) => Math.round(c + (to - c) * t)) as [number, number, number]);

/**
 * The embroidery drawn thread by thread, over the whole window: each stitch a rounded, twisted
 * thread with its sheen and its shadow on what lies under it, its needle holes, on the garment's
 * fabric — to be zoomed into (wheel, pinch, buttons) and moved around (drag). Escape or a click
 * on the backdrop closes it.
 */
export function StitchDetail({
  design,
  threads,
  fabric,
  hoop,
  picture,
  showJumps,
  onShowJumps,
  onClose,
}: {
  design: Design;
  threads: ThreadColor[];
  fabric: string;
  /** The machine's hoop, outlined around the design (centred, as the machine places it). */
  hoop: Hoop;
  /** The image under the stitches, faint, when it is shown (mm). */
  picture: { bitmap: ImageBitmap; w: number; h: number } | null;
  /** The jumps drawn (their threads in red, a dot where each lands), and the switch that shows or hides them. */
  showJumps: boolean;
  onShowJumps: (on: boolean) => void;
  onClose: () => void;
}) {
  const t = useT(T);
  const ref = useRef<HTMLCanvasElement>(null);
  const segments = useRef<Segment[]>([]);
  const jumps = useMemo(() => jumpsOf(design), [design]);
  const bounds = useRef({ x0: 0, y0: 0, x1: 1, y1: 1 });
  // The view: pixels a mm, and the mm shown at the canvas's centre.
  const [view, setView] = useState<{ k: number; cx: number; cy: number } | null>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  // The fingers on the canvas (pointer id → position): two pinch to zoom.
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  /** The zoom kept within reach: from the whole canvas a 40 cm wide, to a thread MAX_THREAD_PX wide. */
  const clampK = (k: number) => {
    const c = ref.current;
    const minK = c ? Math.min(c.clientWidth, c.clientHeight) / 400 : 0.1;
    return Math.min(MAX_THREAD_PX / THREAD, Math.max(minK, k));
  };
  const fit = () => {
    const c = ref.current;
    if (!c) return;
    const b = bounds.current;
    const w = Math.max(1, b.x1 - b.x0), h = Math.max(1, b.y1 - b.y0);
    const k = clampK(Math.min(c.clientWidth / (w * 1.15), c.clientHeight / (h * 1.15)));
    setView({ k, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2 });
  };

  const fitNow = useEffectEvent(fit);

  // Focus in the dialog while it is open, back where it was after.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    return () => before?.focus();
  }, []);

  // The design's threads and extent, then the view framed on it.
  useEffect(() => {
    const segs = segmentsOf(design);
    segments.current = segs;
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const s of segs)
      for (const [x, y] of [
        [s.ax, s.ay],
        [s.bx, s.by],
      ]) {
        b.x0 = Math.min(b.x0, x);
        b.y0 = Math.min(b.y0, y);
        b.x1 = Math.max(b.x1, x);
        b.y1 = Math.max(b.y1, y);
      }
    bounds.current = Number.isFinite(b.x0) ? b : { x0: -10, y0: -10, x1: 10, y1: 10 };
    const timer = setTimeout(fitNow);
    return () => clearTimeout(timer);
  }, [design]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      // Tab stays among the dialog's buttons.
      if (e.key === "Tab") {
        const buttons = [...(ref.current?.parentElement?.querySelectorAll("button") ?? [])];
        if (!buttons.length) return;
        const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
        e.preventDefault();
        buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  // Drawn again whenever the view, the threads' colours or the window's size change.
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !view) return;
    let frame = 0;
    const draw = () => {
      const dpr = devicePixelRatio;
      const W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
      if (!W || !H) return;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d")!;
      const k = view.k * dpr;
      const X = (mm: number) => W / 2 + (mm - view.cx) * k, Y = (mm: number) => H / 2 + (mm - view.cy) * k;
      const w = THREAD * k;

      // The fabric, with its weave once it can be seen.
      const fab = hexRgb(fabric);
      ctx.fillStyle = fabric;
      ctx.fillRect(0, 0, W, H);
      if (w > 4) {
        const pitch = 0.3 * k;
        ctx.lineWidth = Math.max(1, pitch * 0.35);
        ctx.strokeStyle = mix(fab, 0, 0.12);
        ctx.beginPath();
        const ox = X(0) % pitch, oy = Y(0) % pitch;
        for (let x = ox; x < W; x += pitch) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, H);
        }
        for (let y = oy; y < H; y += pitch) {
          ctx.moveTo(0, y);
          ctx.lineTo(W, y);
        }
        ctx.stroke();
      }

      // The image, faint, under the stitches; the hoop around them (the design is centred in it).
      if (picture) {
        ctx.globalAlpha = 0.3;
        ctx.drawImage(picture.bitmap, X(-picture.w / 2), Y(-picture.h / 2), picture.w * k, picture.h * k);
        ctx.globalAlpha = 1;
      }
      const [fr, fg, fb] = fab;
      const darkFabric = 0.2126 * fr + 0.7152 * fg + 0.0722 * fb < 110;
      ctx.strokeStyle = darkFabric ? "rgba(255,255,255,0.45)" : "rgba(60,50,40,0.4)";
      ctx.lineWidth = Math.max(1, dpr);
      ctx.setLineDash([6 * dpr, 6 * dpr]);
      ctx.strokeRect(X(-hoop.w / 2), Y(-hoop.h / 2), hoop.w * k, hoop.h * k);
      ctx.setLineDash([]);

      const colours = design.threads.map((th, i) => (threads[i] ?? th).rgb);
      const margin = w * 2;
      const shown = segments.current.filter((s) => {
        const ax = X(s.ax), ay = Y(s.ay), bx = X(s.bx), by = Y(s.by);
        return !(Math.max(ax, bx) < -margin || Math.min(ax, bx) > W + margin || Math.max(ay, by) < -margin || Math.min(ay, by) > H + margin);
      });
      const detailed = shown.length <= DETAILED;
      ctx.lineCap = "round";
      for (const s of shown) {
        const ax = X(s.ax), ay = Y(s.ay), bx = X(s.bx), by = Y(s.by);
        const rgb = colours[s.color] ?? [0, 0, 0];
        const len = Math.hypot(bx - ax, by - ay);
        // Its shadow, on the fabric and on the threads sewn before it.
        ctx.strokeStyle = "rgba(0,0,0,0.2)";
        ctx.lineWidth = w * 1.06;
        ctx.beginPath();
        ctx.moveTo(ax + w * 0.06, ay + w * 0.1);
        ctx.lineTo(bx + w * 0.06, by + w * 0.1);
        ctx.stroke();
        // The thread, rounded: darker at its edges, lit along its middle.
        if (detailed && w > 3 && len > 0.5) {
          const nx = -(by - ay) / len, ny = (bx - ax) / len;
          const g = ctx.createLinearGradient(ax + nx * w * 0.5, ay + ny * w * 0.5, ax - nx * w * 0.5, ay - ny * w * 0.5);
          g.addColorStop(0, mix(rgb, 0, 0.45));
          g.addColorStop(0.35, rgbHex(rgb));
          g.addColorStop(0.55, mix(rgb, 255, 0.35));
          g.addColorStop(0.75, rgbHex(rgb));
          g.addColorStop(1, mix(rgb, 0, 0.5));
          ctx.strokeStyle = g;
        } else ctx.strokeStyle = rgbHex(rgb);
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
        // Its twist: the plies catching the light, at an angle, along it.
        if (detailed && w > 10 && len > w) {
          const ux = (bx - ax) / len, uy = (by - ay) / len, nx = -uy, ny = ux;
          ctx.strokeStyle = mix(rgb, 255, 0.5);
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = Math.max(1, w * 0.09);
          ctx.beginPath();
          for (let d = w * 0.4; d < len - w * 0.4; d += w * 0.55) {
            const cx = ax + ux * d, cy = ay + uy * d;
            ctx.moveTo(cx - nx * w * 0.32 - ux * w * 0.14, cy - ny * w * 0.32 - uy * w * 0.14);
            ctx.lineTo(cx + nx * w * 0.32 + ux * w * 0.14, cy + ny * w * 0.32 + uy * w * 0.14);
          }
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      // The needle holes, where the thread goes through.
      if (w > 6) {
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        for (const s of shown) {
          const x = X(s.bx), y = Y(s.by);
          if (x < -w || x > W + w || y < -w || y > H + w) continue;
          ctx.beginPath();
          ctx.arc(x, y, w * 0.16, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Each jump: its thread in red, to be cut, and a red dot where the needle lands (over everything, never hiding much).
      if (showJumps)
        drawJumps(
          ctx,
          jumps.map(({ from, to }) => ({ from: { x: X(from.x / 10), y: Y(from.y / 10) }, to: { x: X(to.x / 10), y: Y(to.y / 10) } })),
          Math.min(10 * dpr, Math.max(4 * dpr, 0.35 * k)),
          Math.min(4 * dpr, Math.max(1.5 * dpr, w * 0.5)),
        );
    };
    // Once a frame at most, however fast the view moves.
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };
    later();
    const observer = new ResizeObserver(later);
    observer.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [view, design, jumps, showJumps, threads, fabric, hoop, picture]);

  // Zoomed around a point of the canvas (CSS px), by a factor.
  const zoomAt = (px: number, py: number, factor: number) =>
    setView((v) => {
      const c = ref.current;
      if (!v || !c) return v;
      const k = clampK(v.k * factor);
      // The mm under the pointer stays under it.
      const mx = v.cx + (px - c.clientWidth / 2) / v.k, my = v.cy + (py - c.clientHeight / 2) / v.k;
      return { k, cx: mx - (px - c.clientWidth / 2) / k, cy: my - (py - c.clientHeight / 2) / k };
    });

  const zoomNow = useEffectEvent(zoomAt);
  // The wheel zooms (a passive listener could not stop the page scrolling).
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      zoomNow(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
    };
    c.addEventListener("wheel", wheel, { passive: false });
    return () => c.removeEventListener("wheel", wheel);
  }, []);

  const centre = () => {
    const c = ref.current;
    return c ? [c.clientWidth / 2, c.clientHeight / 2] : [0, 0];
  };
  const button = "grid size-10 place-items-center rounded-full bg-white/90 text-ink shadow transition-colors hover:bg-white";

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-ink/80 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={t.title} onClick={onClose}>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <canvas
          ref={ref}
          className="size-full cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={(e) => {
            if (!view) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            pinch.current = null;
            drag.current = fingers.current.size === 1 ? { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy } : null;
          }}
          onPointerMove={(e) => {
            if (!fingers.current.has(e.pointerId)) return;
            fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            // Two fingers: zoomed by how much they spread, around their middle.
            if (fingers.current.size === 2) {
              const [p, q] = [...fingers.current.values()];
              const d = Math.hypot(q.x - p.x, q.y - p.y);
              const r = e.currentTarget.getBoundingClientRect();
              if (pinch.current) zoomAt((p.x + q.x) / 2 - r.left, (p.y + q.y) / 2 - r.top, d / pinch.current);
              pinch.current = d;
              return;
            }
            const g = drag.current;
            if (!g) return;
            setView((v) => (v ? { ...v, cx: g.cx - (e.clientX - g.x) / v.k, cy: g.cy - (e.clientY - g.y) / v.k } : v));
          }}
          onPointerUp={(e) => {
            fingers.current.delete(e.pointerId);
            pinch.current = null;
            drag.current = null;
          }}
          onPointerCancel={(e) => {
            fingers.current.delete(e.pointerId);
            pinch.current = null;
            drag.current = null;
          }}
        />
        <div className="absolute right-3 top-3 flex gap-2">
          <button type="button" className={button} title={t.zoomOut} aria-label={t.zoomOut} onClick={() => zoomAt(centre()[0], centre()[1], 1 / 1.6)}>
            <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
              <path d="M5 10h10" />
            </svg>
          </button>
          <button type="button" className={button} title={t.zoomIn} aria-label={t.zoomIn} onClick={() => zoomAt(centre()[0], centre()[1], 1.6)}>
            <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
              <path d="M5 10h10M10 5v10" />
            </svg>
          </button>
          <button type="button" className={`${button} w-auto px-4 text-xs font-medium`} onClick={fit}>
            {t.fit}
          </button>
          <button ref={closeButton} type="button" className={button} title={t.close} aria-label={t.close} onClick={onClose}>
            <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>
        <div className="pointer-events-none absolute bottom-3 left-3 flex flex-col items-start gap-1.5">
          {jumps.length > 0 && <JumpLegend on={showJumps} onChange={onShowJumps} />}
          <p className="rounded-full bg-white/85 px-3 py-1 text-[11px] text-ink">{t.hint}</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
