/**
 * Brother PES files (version 1, "#PES0001"), the format the SE700 and Brother's other home
 * embroidery machines read from a USB key or their cable.
 *
 * A PES file is two files in one: the PES part, which Brother's design software (PE-Design)
 * edits, and the PEC part, which is what the machine sews — its thread colours (indices in the
 * Brother palette: threads.ts), its stitches as small moves, and the little pictures shown on
 * the machine's screen. Both are written, so the file opens in PE-Design as well.
 *
 * This is a port of pyembroidery's writers (PesWriter.py, PecWriter.py, PecGraphics.py; MIT,
 * https://github.com/EmbroidePy/pyembroidery), byte for byte: the same stitches give the same
 * file (tools/embroidery checks it against pyembroidery itself).
 *
 * Units: 0.1 mm, integers; y grows downward.
 */

import { nearestThread } from "./digitize";
import { BROTHER_THREADS, type ThreadColor } from "./threads";

/** Each thread's index in Brother's palette (1–64): its own, or the closest. */
const brotherCodes = (threads: ThreadColor[]) => threads.map((t) => t.code ?? nearestThread(t.rgb, BROTHER_THREADS).code);

export type Command = "stitch" | "jump" | "trim" | "color" | "end";

/** A needle position and what the machine does to get there. */
export interface Stitch {
  x: number;
  y: number;
  cmd: Command;
}

export interface Design {
  /** Shown on the machine's screen: up to 8 ASCII characters are kept. */
  name: string;
  /** Each colour block's thread, in sewing order. */
  threads: ThreadColor[];
  /** Absolute positions in 0.1 mm, already in the shape the machine expects (designStitches in plan.ts). */
  stitches: Stitch[];
}

export class Bytes {
  private buf = new Uint8Array(1 << 16);
  private view = new DataView(this.buf.buffer);
  length = 0;

  private room(n: number) {
    if (this.length + n <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.length + n) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf.subarray(0, this.length));
    this.buf = next;
    this.view = new DataView(next.buffer);
  }
  u8(v: number) {
    this.room(1);
    this.buf[this.length++] = v & 0xff;
  }
  bytes(list: ArrayLike<number>) {
    for (let i = 0; i < list.length; i++) this.u8(list[i]);
  }
  ascii(s: string) {
    for (let i = 0; i < s.length; i++) this.u8(s.charCodeAt(i));
  }
  u16(v: number) {
    this.u8(v);
    this.u8(v >> 8);
  }
  u24(v: number) {
    this.u16(v);
    this.u8(v >> 16);
  }
  u32(v: number) {
    this.u16(v);
    this.u16(v >>> 16);
  }
  u16be(v: number) {
    this.u8(v >> 8);
    this.u8(v);
  }
  u24be(v: number) {
    this.u8(v >> 16);
    this.u16be(v);
  }
  u32be(v: number) {
    this.u16be(v >>> 16);
    this.u16be(v);
  }
  patch32be(at: number, v: number) {
    this.buf[at] = (v >>> 24) & 0xff;
    this.buf[at + 1] = (v >> 16) & 0xff;
    this.buf[at + 2] = (v >> 8) & 0xff;
    this.buf[at + 3] = v & 0xff;
  }
  f32(v: number) {
    this.room(4);
    this.view.setFloat32(this.length, v, true);
    this.length += 4;
  }
  /** Writes over bytes already written. */
  patch16(at: number, v: number) {
    this.buf[at] = v & 0xff;
    this.buf[at + 1] = (v >> 8) & 0xff;
  }
  patch24(at: number, v: number) {
    this.patch16(at, v);
    this.buf[at + 2] = (v >> 16) & 0xff;
  }
  patch32(at: number, v: number) {
    this.patch16(at, v);
    this.patch16(at + 2, v >>> 16);
  }
  done() {
    return this.buf.slice(0, this.length);
  }
}

export type Bounds = [number, number, number, number];

export function boundsOf(stitches: Stitch[]): Bounds {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of stitches) {
    if (s.x < x0) x0 = s.x;
    if (s.x > x1) x1 = s.x;
    if (s.y < y0) y0 = s.y;
    if (s.y > y1) y1 = s.y;
  }
  return [x0, y0, x1, y1];
}

/** The machine-readable label: 8 ASCII characters at most. */
export function pecName(name: string) {
  return (
    name
      .normalize("NFD")
      .replace(/[^\x20-\x7e]/g, "")
      .trim()
      .slice(0, 8) || "Couture"
  );
}

/** The PES v1 file of a design. */
export function writePes(design: Design): Uint8Array {
  const { stitches } = design;
  const out = new Bytes();
  out.ascii("#PES0001");
  const [x0, y0, x1, y1] = boundsOf(stitches);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const left = x0 - cx, top = y0 - cy, right = x1 - cx, bottom = y1 - cy;

  const pecAt = out.length;
  out.u32(0);
  if (stitches.length === 0) {
    pesHeader(out, 0);
    out.u16(0);
    out.u16(0);
  } else {
    pesHeader(out, 1);
    out.u16(0xffff);
    out.u16(0);
    pesBlocks(out, design, left, top, right, bottom, cx, cy);
  }
  out.patch32(pecAt, out.length);
  writePec(out, design);
  return out.done();
}

function pesHeader(out: Bytes, blocks: number) {
  out.u16(1); // scale to fit
  out.u16(1); // hoop: 0 = 100×100, 1 = 130×180
  out.u16(blocks);
}

function pesString16(out: Bytes, s: string) {
  out.u16(s.length);
  out.ascii(s);
}

function pesBlocks(out: Bytes, design: Design, left: number, top: number, right: number, bottom: number, cx: number, cy: number) {
  pesString16(out, "CEmbOne");
  const width = right - left, height = bottom - top;
  const hoopWidth = 1300, hoopHeight = 1800;
  for (let i = 0; i < 8; i++) out.u16(0);
  const transX = 350 + hoopWidth / 2 - width / 2;
  const transY = 100 + height + hoopHeight / 2 - height / 2;
  out.f32(1);
  out.f32(0);
  out.f32(0);
  out.f32(1);
  out.f32(transX);
  out.f32(transY);
  out.u16(1);
  out.u16(0);
  out.u16(0);
  out.u16(Math.trunc(width));
  out.u16(Math.trunc(height));
  out.bytes([0, 0, 0, 0, 0, 0, 0, 0]);
  const sectionsAt = out.length;
  out.u16(0);
  out.u16(0xffff);
  out.u16(0); // more blocks follow

  pesString16(out, "CSewSeg");
  const adjustX = left + cx, adjustY = bottom + cy;
  let section = 0;
  const colorLog: [number, number][] = [];
  let previousCode = -1;
  let flag = -1;
  for (const seg of segments(design, adjustX, adjustY)) {
    if (flag !== -1) out.u16(0x8003); // section end
    flag = seg.flag;
    if (previousCode !== seg.code) {
      colorLog.push([section, seg.code]);
      previousCode = seg.code;
    }
    out.u16(seg.flag);
    out.u16(seg.code);
    out.u16(seg.points.length);
    for (const [x, y] of seg.points) {
      out.u16(Math.trunc(x));
      out.u16(Math.trunc(y));
    }
    section++;
  }
  out.u16(colorLog.length);
  for (const [s, c] of colorLog) {
    out.u16(s);
    out.u16(c);
  }
  out.patch16(sectionsAt, section);
  out.u16(0);
  out.u16(0); // no more blocks
}

/** Runs of one command, as pyembroidery's get_as_command_blocks gives them. */
function commandBlocks(stitches: Stitch[]): Stitch[][] {
  const blocks: Stitch[][] = [];
  let start = 0;
  for (let i = 1; i < stitches.length; i++)
    if (stitches[i].cmd !== stitches[i - 1].cmd) {
      blocks.push(stitches.slice(start, i));
      start = i;
    }
  if (stitches.length) blocks.push(stitches.slice(start));
  return blocks;
}

function* segments(design: Design, ax: number, ay: number) {
  const codes = brotherCodes(design.threads);
  let colorIndex = 0;
  let code = codes[colorIndex++] ?? 20;
  let sx = 0, sy = 0;
  for (const block of commandBlocks(design.stitches)) {
    const cmd = block[0].cmd;
    if (cmd === "jump") {
      const last = block[block.length - 1];
      yield { points: [[sx - ax, sy - ay], [last.x - ax, last.y - ay]] as [number, number][], code, flag: 1 };
    } else if (cmd === "color") {
      code = codes[colorIndex++] ?? 20;
    } else if (cmd === "stitch") {
      const points: [number, number][] = [];
      for (const s of block) {
        sx = s.x;
        sy = s.y;
        points.push([sx - ax, sy - ay]);
      }
      yield { points, code, flag: 0 };
    }
  }
}

// ------------------------------------------------------------------ PEC

const ICON_W = 48, ICON_H = 38, STRIDE = ICON_W / 8;

function writePec(out: Bytes, design: Design) {
  const extents = boundsOf(design.stitches);
  // Header: the label, then the thread colours.
  out.ascii(`LA:${pecName(design.name).padEnd(16, " ")}\r`);
  out.bytes([0x20, 0x20, 0x20, 0x20, 0x20, 0x20, 0x20, 0x20, 0x20, 0x20, 0x20, 0x20, 0xff, 0x00]);
  out.u8(STRIDE);
  out.u8(ICON_H);
  const count = design.threads.length;
  if (count) {
    for (let i = 0; i < 12; i++) out.u8(0x20);
    out.u8(count - 1);
    out.bytes(brotherCodes(design.threads));
  } else {
    out.bytes([0x20, 0x20, 0x20, 0x20, 0x64, 0x20, 0x00, 0x20, 0x00, 0x20, 0x20, 0x20, 0xff]);
  }
  for (let i = count; i < 463; i++) out.u8(0x20);

  // The stitches.
  const width = extents[2] - extents[0], height = extents[3] - extents[1];
  const start = out.length;
  out.bytes([0, 0]);
  out.u24(0);
  out.bytes([0x31, 0xff, 0xf0]);
  out.u16(Math.round(width));
  out.u16(Math.round(height));
  out.u16(0x1e0);
  out.u16(0x1b0);
  pecEncode(out, design.stitches);
  out.patch24(start + 2, out.length - start);

  // The pictures on the machine's screen: the whole design, then each colour.
  const all = blankIcon();
  for (const block of stitchBlocks(design.stitches)) drawScaled(extents, block, all, 4);
  out.bytes(all);
  for (const block of colorBlocks(design.stitches)) {
    const icon = blankIcon();
    drawScaled(extents, block.filter((s) => s.cmd === "stitch"), icon, 5);
    out.bytes(icon);
  }
}

const SHORT = (v: number) => v > -64 && v < 63;

function pecValue(out: Bytes, value: number, long: boolean, flag = 0) {
  if (!long && SHORT(value)) {
    out.u8(value & 0x7f);
  } else {
    let v = value & 0x0fff;
    v |= 0x8000;
    v |= flag << 8;
    out.u8((v >> 8) & 0xff);
    out.u8(v & 0xff);
  }
}

const JUMP_CODE = 0x10, TRIM_CODE = 0x20;

function pecEncode(out: Bytes, stitches: Stitch[]) {
  let colorTwo = true, jumping = true, init = true;
  let xx = 0, yy = 0;
  const stitch = (dx: number, dy: number) => {
    pecValue(out, dx, false);
    pecValue(out, dy, false);
  };
  for (const s of stitches) {
    const dx = Math.round(s.x - xx), dy = Math.round(s.y - yy);
    xx += dx;
    yy += dy;
    if (s.cmd === "stitch") {
      if (jumping) {
        if (dx !== 0 && dy !== 0) stitch(0, 0);
        jumping = false;
      }
      stitch(dx, dy);
    } else if (s.cmd === "jump") {
      jumping = true;
      const flag = init ? JUMP_CODE : TRIM_CODE;
      pecValue(out, dx, true, flag);
      pecValue(out, dy, true, flag);
    } else if (s.cmd === "color") {
      if (jumping) {
        stitch(0, 0);
        jumping = false;
      }
      out.bytes([0xfe, 0xb0, colorTwo ? 2 : 1]);
      colorTwo = !colorTwo;
    } else if (s.cmd === "end") {
      out.u8(0xff);
      break;
    }
    init = false;
  }
}

function* stitchBlocks(stitches: Stitch[]) {
  let block: Stitch[] = [];
  for (const s of stitches) {
    if (s.cmd === "stitch") block.push(s);
    else if (block.length) {
      yield block;
      block = [];
    }
  }
  if (block.length) yield block;
}

function* colorBlocks(stitches: Stitch[]) {
  let start = 0;
  for (let i = 0; i < stitches.length; i++)
    if (stitches[i].cmd === "color") {
      yield stitches.slice(start, i + 1);
      start = i + 1;
    }
  if (start !== stitches.length) yield stitches.slice(start);
}

/** The frame the machine draws its pictures in: a 48×38 one-bit image with rounded corners. */
function blankIcon(): number[] {
  const icon = new Array<number>(STRIDE * ICON_H).fill(0);
  const row = (y: number, bytes: number[]) => bytes.forEach((b, i) => (icon[y * STRIDE + i] = b));
  row(1, [0xf0, 0xff, 0xff, 0xff, 0xff, 0x0f]);
  row(2, [0x08, 0, 0, 0, 0, 0x10]);
  row(3, [0x04, 0, 0, 0, 0, 0x20]);
  for (let y = 4; y <= 33; y++) row(y, [0x02, 0, 0, 0, 0, 0x40]);
  row(34, [0x04, 0, 0, 0, 0, 0x20]);
  row(35, [0x08, 0, 0, 0, 0, 0x10]);
  row(36, [0xf0, 0xff, 0xff, 0xff, 0xff, 0x0f]);
  return icon;
}

function drawScaled(extents: Bounds, points: Stitch[], icon: number[], buffer: number) {
  const [left, top, right, bottom] = extents;
  const dw = right - left || 1, dh = bottom - top || 1;
  const scale = Math.min((ICON_W - buffer) / dw, (ICON_H - buffer) / dh);
  const tx = -((right + left) / 2) * scale + ICON_W / 2;
  const ty = -((bottom + top) / 2) * scale + ICON_H / 2;
  for (const p of points) {
    const x = Math.floor(p.x * scale + tx), y = Math.floor(p.y * scale + ty);
    const at = y * STRIDE + Math.trunc(x / 8);
    if (x >= 0 && at >= 0 && at < icon.length) icon[at] |= 1 << (x % 8);
  }
}
