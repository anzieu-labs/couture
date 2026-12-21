"use client";

import { useLayoutEffect, useRef, useState } from "react";

/** Space kept between the place pointed at and the bubble, and between the bubble and the drawing's edges (px). */
const GAP = 16;
const MARGIN = 8;

/**
 * What can be done where the pattern was clicked (an edge, or a piece), beside that place: under
 * it, or above it where there is no room left, always whole within the drawing (`room`, px).
 */
export function Bubble({ x, y, room, label, children }: { x: number; y: number; room: { w: number; h: number }; label: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 264, h: 120 });
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize((s) => (s.w === el.offsetWidth && s.h === el.offsetHeight ? s : { w: el.offsetWidth, h: el.offsetHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const clamp = (v: number, most: number) => Math.max(MARGIN, Math.min(v, most - MARGIN));
  const under = y + GAP + size.h <= room.h - MARGIN || y - GAP - size.h < MARGIN;
  return (
    <div
      ref={box}
      role="dialog"
      aria-label={label}
      className="absolute z-20 w-66 max-w-[calc(100%-1rem)] rounded-2xl border border-line bg-panel p-3 text-xs shadow-lg"
      style={{ left: clamp(x - size.w / 2, room.w - size.w), top: clamp(under ? y + GAP : y - GAP - size.h, room.h - size.h) }}
    >
      {children}
    </div>
  );
}

/** Something to do there: its icon (24 × 24, drawn in lines) and its name. */
export function BubbleAction({ label, title, icon, active, onClick }: { label: string; title?: string; icon: React.ReactNode; active?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      onClick={onClick}
      className="flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1.5 font-medium transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
    >
      <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
        {icon}
      </svg>
      {label}
    </button>
  );
}
