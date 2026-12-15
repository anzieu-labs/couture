import { localized } from "../i18n";
/**
 * The embroidery file formats of the machines offered (machines.ts), besides Brother's PES
 * (pes.ts): Tajima DST (read by most machines), Janome JEF, Bernina EXP, Husqvarna Viking /
 * Pfaff VP3 and Singer XXX.
 *
 * Ports of pyembroidery's writers (DstWriter.py, JefWriter.py, ExpWriter.py, Vp3Writer.py,
 * XxxWriter.py; MIT, https://github.com/EmbroidePy/pyembroidery): the same stitches give the
 * same bytes (tools/embroidery/check.py compares them). Each format has its longest move: the
 * jumps are cut into steps short enough first (`forFormat`).
 *
 * Units: 0.1 mm; y grows downward (the files that count it upward are written flipped).
 */

import { nearestThread } from "./digitize";
import { boundsOf, Bytes, pecName, writePes, type Design, type Stitch } from "./pes";
import { JANOME_THREADS, rgbHex, type ThreadColor } from "./threads";

export type FormatId = "pes" | "dst" | "jef" | "exp" | "vp3" | "xxx";

export const FORMATS: Record<FormatId, { ext: string; label: string; /** Longest move one record can hold (0.1 mm). */ maxMove: number; palette: "brother" | "janome" | null }> = {
  pes: { ext: "pes", label: "PES (Brother, Baby Lock)", maxMove: 2047, palette: "brother" },
  dst: { ext: "dst", label: "DST (Tajima, universel, sans couleurs)", maxMove: 121, palette: null },
  jef: { ext: "jef", label: "JEF (Janome, Elna)", maxMove: 127, palette: "janome" },
  exp: { ext: "exp", label: "EXP (Bernina)", maxMove: 127, palette: null },
  vp3: { ext: "vp3", label: "VP3 (Husqvarna Viking, Pfaff)", maxMove: 3200, palette: null },
  xxx: { ext: "xxx", label: "XXX (Singer)", maxMove: 124, palette: null },
};

/** The file of a design in a format. */
export function writeDesign(format: FormatId, design: Design, date = new Date()): Uint8Array {
  const d = forFormat(format, design);
  switch (format) {
    case "pes":
      return writePes(d);
    case "dst":
      return writeDst(d);
    case "jef":
      return writeJef(d, date);
    case "exp":
      return writeExp(d);
    case "vp3":
      return writeVp3(d);
    case "xxx":
      return writeXxx(d);
  }
}

/** The design with its jumps cut into steps the format can hold (as pyembroidery's encoder does, on whole 0.1 mm). */
export function forFormat(format: FormatId, design: Design): Design {
  const max = FORMATS[format].maxMove;
  const out: Stitch[] = [];
  let x = 0, y = 0;
  for (const s of design.stitches) {
    if (s.cmd === "jump" || s.cmd === "stitch") {
      const dx = s.x - x, dy = s.y - y;
      if (Math.abs(dx) > max || Math.abs(dy) > max) {
        const steps = Math.max(Math.ceil(Math.abs(dx / max)), Math.ceil(Math.abs(dy / max)));
        for (let q = 1; q < steps; q++) out.push({ x: Math.round(x + (dx * q) / steps), y: Math.round(y + (dy * q) / steps), cmd: "jump" });
      }
      x = s.x;
      y = s.y;
    }
    out.push(s);
  }
  return { ...design, stitches: out };
}

const i8 = (v: number) => v & 0xff;

// ------------------------------------------------------------------ DST

function dstRecord(x: number, y: number, cmd: Stitch["cmd"]): [number, number, number] {
  y = -y;
  let b0 = 0, b1 = 0, b2 = 0;
  const bit = (b: number) => 1 << b;
  if (cmd === "jump") b2 += bit(7);
  if (cmd === "stitch" || cmd === "jump") {
    b2 += bit(0) + bit(1);
    if (x > 40) { b2 += bit(2); x -= 81; }
    if (x < -40) { b2 += bit(3); x += 81; }
    if (x > 13) { b1 += bit(2); x -= 27; }
    if (x < -13) { b1 += bit(3); x += 27; }
    if (x > 4) { b0 += bit(2); x -= 9; }
    if (x < -4) { b0 += bit(3); x += 9; }
    if (x > 1) { b1 += bit(0); x -= 3; }
    if (x < -1) { b1 += bit(1); x += 3; }
    if (x > 0) { b0 += bit(0); x -= 1; }
    if (x < 0) { b0 += bit(1); x += 1; }
    if (y > 40) { b2 += bit(5); y -= 81; }
    if (y < -40) { b2 += bit(4); y += 81; }
    if (y > 13) { b1 += bit(5); y -= 27; }
    if (y < -13) { b1 += bit(4); y += 27; }
    if (y > 4) { b0 += bit(5); y -= 9; }
    if (y < -4) { b0 += bit(4); y += 9; }
    if (y > 1) { b1 += bit(7); y -= 3; }
    if (y < -1) { b1 += bit(6); y += 3; }
    if (y > 0) { b0 += bit(7); y -= 1; }
    if (y < 0) { b0 += bit(6); y += 1; }
    if (x !== 0 || y !== 0) throw new Error("DST: move too long for one record");
  } else if (cmd === "color") b2 = 0b11000011;
  else if (cmd === "end") b2 = 0b11110011;
  return [b0, b1, b2];
}

function writeDst(design: Design): Uint8Array {
  const out = new Bytes();
  const st = design.stitches;
  const [x0, y0, x1, y1] = boundsOf(st);
  const num = (v: number, w: number) => String(v).padStart(w, " ");
  out.ascii(`LA:${pecName(design.name).padEnd(16, " ")}\r`);
  out.ascii(`ST:${num(st.length, 7)}\r`);
  out.ascii(`CO:${num(st.filter((s) => s.cmd === "color").length, 3)}\r`);
  out.ascii(`+X:${num(Math.abs(x1), 5)}\r`);
  out.ascii(`-X:${num(Math.abs(x0), 5)}\r`);
  out.ascii(`+Y:${num(Math.abs(y1), 5)}\r`);
  out.ascii(`-Y:${num(Math.abs(y0), 5)}\r`);
  const last = st[st.length - 1];
  const ax = last ? Math.trunc(last.x) : 0, ay = last ? -Math.trunc(last.y) : 0;
  out.ascii(`AX:${ax >= 0 ? "+" : "-"}${num(Math.abs(ax), 5)}\r`);
  out.ascii(`AY:${ay >= 0 ? "+" : "-"}${num(Math.abs(ay), 5)}\r`);
  out.ascii(`MX:+${num(0, 5)}\r`);
  out.ascii(`MY:+${num(0, 5)}\r`);
  out.ascii(`PD:******\r`);
  out.u8(0x1a);
  while (out.length < 512) out.u8(0x20);
  let xx = 0, yy = 0;
  for (const s of st) {
    const dx = Math.round(s.x - xx), dy = Math.round(s.y - yy);
    xx += dx;
    yy += dy;
    if (s.cmd === "trim") {
      // Three little jumps there and back: the machines that cut on jumps cut here.
      out.bytes(dstRecord(2, 2, "jump"));
      out.bytes(dstRecord(-4, -4, "jump"));
      out.bytes(dstRecord(2, 2, "jump"));
    } else out.bytes(dstRecord(dx, dy, s.cmd));
  }
  return out.done();
}

// ------------------------------------------------------------------ EXP

function writeExp(design: Design): Uint8Array {
  const out = new Bytes();
  let xx = 0, yy = 0;
  for (const s of design.stitches) {
    const dx = Math.round(s.x - xx), dy = Math.round(s.y - yy);
    xx += dx;
    yy += dy;
    if (s.cmd === "stitch") out.bytes([i8(dx), i8(-dy)]);
    else if (s.cmd === "jump") out.bytes([0x80, 0x04, i8(dx), i8(-dy)]);
    else if (s.cmd === "trim") out.bytes([0x80, 0x80, 0x07, 0x00]);
    else if (s.cmd === "color") out.bytes([0x80, 0x01, 0x00, 0x00]);
  }
  return out.done();
}

// ------------------------------------------------------------------ JEF

/** Each thread's index in Janome's palette (1–78): its own, or the closest. */
const janomeCodes = (threads: ThreadColor[]) => threads.map((t) => t.code ?? nearestThread(t.rgb, JANOME_THREADS).code);

/** The hoop a JEF file names: the smallest of Janome's that holds the design. */
function jefHoop(w: number, h: number) {
  if (w < 500 && h < 500) return 1; // 50 × 50
  if (w < 1260 && h < 1100) return 3; // 126 × 110
  if (w < 1400 && h < 2000) return 2; // 140 × 200
  if (w < 2000 && h < 2000) return 4; // 200 × 200
  return 0; // 110 × 110
}

function writeJef(design: Design, date: Date): Uint8Array {
  const out = new Bytes();
  const st = design.stitches;
  const palette = janomeCodes(design.threads);
  const colorCount = palette.length;
  out.u32(0x74 + colorCount * 8);
  out.u32(0x14);
  const p2 = (v: number) => String(v).padStart(2, "0");
  out.ascii(`${date.getFullYear()}${p2(date.getMonth() + 1)}${p2(date.getDate())}${p2(date.getHours())}${p2(date.getMinutes())}${p2(date.getSeconds())}`);
  out.u8(0);
  out.u8(0);
  out.u32(colorCount);
  let points = 1;
  for (const s of st) {
    if (s.cmd === "stitch") points += 1;
    else if (s.cmd === "jump" || s.cmd === "color") points += 2;
    else if (s.cmd === "end") break;
  }
  out.u32(points);
  const [x0, y0, x1, y1] = boundsOf(st);
  const w = Math.round(x1 - x0), h = Math.round(y1 - y0);
  out.u32(jefHoop(w, h));
  const hw = Math.round(w / 2), hh = Math.round(h / 2);
  out.u32(hw);
  out.u32(hh);
  out.u32(hw);
  out.u32(hh);
  const edge = (x: number, y: number) => {
    const v = Math.min(x, y) >= 0 ? [x, y, x, y] : [-1, -1, -1, -1];
    v.forEach((n) => out.u32(n));
  };
  edge(550 - hw, 550 - hh); // from the edges of the 110 × 110 hoop
  edge(250 - hw, 250 - hh); // 50 × 50
  edge(700 - hw, 1000 - hh); // 140 × 200
  edge(700 - hw, 1000 - hh); // custom
  palette.forEach((c) => out.u32(c));
  for (let i = 0; i < colorCount; i++) out.u32(0x0d);
  let xx = 0, yy = 0;
  for (const s of st) {
    const dx = Math.round(s.x - xx), dy = Math.round(s.y - yy);
    xx += dx;
    yy += dy;
    if (s.cmd === "stitch") out.bytes([i8(dx), i8(-dy)]);
    else if (s.cmd === "color") out.bytes([0x80, 0x01, i8(dx), i8(-dy)]);
    else if (s.cmd === "jump") out.bytes([0x80, 0x02, i8(dx), i8(-dy)]);
    else if (s.cmd === "end") break;
  }
  out.bytes([0x80, 0x10]);
  return out.done();
}

// ------------------------------------------------------------------ VP3

const PRODUCER = "Produced by     Software Ltd";

function vp3String16(out: Bytes, s: string) {
  out.u16be(s.length * 2);
  for (let i = 0; i < s.length; i++) out.u16be(s.charCodeAt(i));
}

function vp3String8(out: Bytes, s: string) {
  out.u16be(s.length);
  out.ascii(s);
}

/** Writes, at `at`, how far the block that starts after it runs (to here). */
function vp3Patch(out: Bytes, at: number) {
  out.patch32be(at, out.length - at - 4);
}

function writeVp3(design: Design): Uint8Array {
  const out = new Bytes();
  const st = design.stitches;
  out.ascii("%vsm%");
  out.u8(0);
  vp3String16(out, PRODUCER);
  out.bytes([0x00, 0x02, 0x00]);
  const fileAt = out.length;
  out.u32be(0);
  vp3String16(out, "");
  // Colour blocks: each from its colour change (included) to the next.
  const blocks: { stitches: Stitch[]; thread: ThreadColor }[] = [];
  let last = 0, ti = 0;
  st.forEach((s, i) => {
    if (s.cmd !== "color") return;
    blocks.push({ stitches: st.slice(last, i), thread: design.threads[ti++] ?? { rgb: [0, 0, 0] } });
    last = i;
  });
  blocks.push({ stitches: st.slice(last), thread: design.threads[ti++] ?? { rgb: [0, 0, 0] } });
  const [x0, y0, x1, y1] = boundsOf(st);
  out.u32be(Math.trunc(x1 * 100));
  out.u32be(Math.trunc(y0 * -100));
  out.u32be(Math.trunc(x0 * 100));
  out.u32be(Math.trunc(y1 * -100));
  out.u32be(st.length - st.filter((s) => s.cmd === "end").length);
  out.u8(0);
  out.u8(blocks.length);
  out.u8(12);
  out.u8(0);
  out.u8(1); // one design

  out.bytes([0x00, 0x03, 0x00]);
  const designAt = out.length;
  out.u32be(0);
  const width = x1 - x0, height = y1 - y0;
  const hw = width / 2, hh = height / 2;
  const cx = x1 - hw, cy = y1 - hh;
  out.u32be(Math.trunc(cx) * 100);
  out.u32be(Math.trunc(cy) * -100);
  out.bytes([0, 0, 0]);
  out.u32be(Math.trunc(hw) * -100);
  out.u32be(Math.trunc(hw) * 100);
  out.u32be(Math.trunc(hh) * -100);
  out.u32be(Math.trunc(hh) * 100);
  out.u32be(Math.trunc(width) * 100);
  out.u32be(Math.trunc(height) * 100);
  vp3String16(out, "");
  out.bytes([0x64, 0x64]);
  out.u32be(4096);
  out.u32be(0);
  out.u32be(0);
  out.u32be(4096);
  out.ascii("xxPP");
  out.bytes([0x01, 0x00]);
  vp3String16(out, PRODUCER);
  out.u16be(blocks.length);
  blocks.forEach((block, bi) => {
    out.bytes([0x00, 0x05, 0x00]);
    const blockAt = out.length;
    out.u32be(0);
    const s = block.stitches;
    let fx = 0, fy = 0, lx = 0, ly = 0;
    if (s.length) {
      [fx, fy] = bi === 0 ? [0, 0] : [s[0].x, s[0].y];
      [lx, ly] = [s[s.length - 1].x, s[s.length - 1].y];
    }
    out.u32be(Math.trunc(fx - cx) * 100);
    out.u32be(Math.trunc(-(fy - cy)) * 100);
    // The thread: one colour, Rayon 40; its number, its name (the colour, written out), no brand.
    out.bytes([0x01, 0x00]);
    out.u24be((block.thread.rgb[0] << 16) | (block.thread.rgb[1] << 8) | block.thread.rgb[2]);
    out.bytes([0x00, 0x00, 0x00, 0x05, 0x28]);
    vp3String8(out, "");
    vp3String8(out, rgbHex(block.thread.rgb));
    vp3String8(out, "");
    out.u32be(Math.trunc(lx - fx) * 100);
    out.u32be(Math.trunc(-(ly - fy)) * 100);
    out.bytes([0x00, 0x01, 0x00]);
    const stitchesAt = out.length;
    out.u32be(0);
    out.bytes([0x0a, 0xf6, 0x00]);
    let px = fx, py = fy;
    for (const p of s) {
      if (p.cmd === "end") {
        out.bytes([0x80, 0x03]);
        break;
      }
      if (p.cmd === "trim") {
        out.bytes([0x80, 0x03]);
        continue;
      }
      if (p.cmd !== "stitch") continue; // VP3 has no jumps: the next stitch moves there
      const dx = Math.trunc(p.x - px), dy = Math.trunc(p.y - py);
      px += dx;
      py += dy;
      if (dx >= -127 && dx <= 127 && dy >= -127 && dy <= 127) out.bytes([i8(dx), i8(dy)]);
      else {
        out.bytes([0x80, 0x01]);
        out.u16be(dx & 0xffff);
        out.u16be(dy & 0xffff);
        out.bytes([0x80, 0x02]);
      }
    }
    vp3Patch(out, stitchesAt);
    out.u8(0);
    vp3Patch(out, blockAt);
  });
  vp3Patch(out, designAt);
  vp3Patch(out, fileAt);
  return out.done();
}

// ------------------------------------------------------------------ XXX

function writeXxx(design: Design): Uint8Array {
  const out = new Bytes();
  const st = design.stitches;
  const zeros = (n: number) => {
    for (let i = 0; i < n; i++) out.u8(0);
  };
  zeros(0x17);
  out.u32(st.length - 1);
  zeros(0x0c);
  out.u32(design.threads.length);
  out.u16(0);
  const [bx0, by0, bx1, by1] = boundsOf(st);
  out.u16(Math.trunc(bx1 - bx0));
  out.u16(Math.trunc(by1 - by0));
  const last = st[st.length - 1];
  out.u16(Math.trunc(last.x));
  out.u16(Math.trunc(-last.y));
  out.u16(Math.trunc(-bx0));
  out.u16(Math.trunc(by1));
  zeros(0x42);
  out.u16(0);
  out.u16(0);
  zeros(0x73);
  out.u16(0x20);
  zeros(0x08);
  const endAt = out.length;
  out.u32(0);
  let xx = 0, yy = 0;
  for (const s of st) {
    const dx = Math.round(s.x - xx), dy = Math.round(s.y - yy);
    xx += dx;
    yy += dy;
    if (s.cmd === "color") out.bytes([0x7f, 0x08, i8(dx), i8(-dy)]);
    else if (s.cmd === "end") break;
    else if (s.cmd === "stitch") {
      if (dx > -124 && dx < 124 && dy > -124 && dy < 124) out.bytes([i8(dx), i8(-dy)]);
      else {
        out.u8(0x7d);
        out.u16(dx);
        out.u16(-dy);
      }
    } else if (s.cmd === "trim") out.bytes([0x7f, 0x03, i8(dx), i8(-dy)]);
    else if (s.cmd === "jump") out.bytes([0x7f, 0x01, i8(dx), i8(-dy)]);
  }
  out.patch32(endAt, out.length);
  out.bytes([0x7f, 0x7f, 0x02, 0x14]);
  out.bytes([0, 0]);
  for (const t of design.threads) out.bytes([0, ...t.rgb]);
  for (let i = 0; i < 21 - design.threads.length; i++) out.u32(0);
  out.u32(0xffffff00);
  out.bytes([0, 1]);
  return out.done();
}

// In the language of the page (lib/i18n).
localized(FORMATS.dst, { en: { label: "DST (Tajima, universal, no colours)" }, es: { label: "DST (Tajima, universal, sin colores)" }, de: { label: "DST (Tajima, universell, ohne Farben)" } });
