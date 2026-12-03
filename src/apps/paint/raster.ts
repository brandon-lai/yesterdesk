// The paint app's pixels: hard-edged primitives on a 32-bit RGBA buffer, as
// the period programs drew them. No anti-aliasing anywhere: a line is
// Bresenham's, an ellipse is the set of pixel centres inside it, and a fill
// takes exactly the connected pixels of one colour.

export interface Img {
  w: number
  h: number
  /** One RGBA pixel per entry, little-endian (ABGR when read as a number). */
  px: Uint32Array
}

/** What a primitive paints at a pixel: a colour, or MacPaint's 8x8 pattern. */
export type Ink = (x: number, y: number) => number

export function rgba(r: number, g: number, b: number, a = 255): number {
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0
}
export function hexToU32(hex: string): number {
  const h = hex.replace("#", "")
  return rgba(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16))
}
export function u32ToHex(c: number): string {
  const v = [c & 255, (c >>> 8) & 255, (c >>> 16) & 255]
  return `#${v.map((n) => n.toString(16).padStart(2, "0")).join("")}`
}

export const solid =
  (c: number): Ink =>
  () =>
    c
/** An 8x8 pattern: each row a byte, the high bit on the left. */
export const pattern =
  (rows: number[], on: number, off: number): Ink =>
  (x, y) =>
    (rows[y & 7] >> (7 - (x & 7))) & 1 ? on : off

export function blank(w: number, h: number, c: number): Img {
  const px = new Uint32Array(w * h)
  px.fill(c)
  return { w, h, px }
}
export function clone(img: Img): Img {
  return { w: img.w, h: img.h, px: img.px.slice() }
}
export function fromRGBA(w: number, h: number, data: Uint8ClampedArray): Img {
  const px = new Uint32Array(w * h)
  px.set(new Uint32Array(data.buffer, data.byteOffset, w * h))
  return { w, h, px }
}
export function toRGBA(img: Img): Uint8ClampedArray<ArrayBuffer> {
  return new Uint8ClampedArray(img.px.slice().buffer)
}

export function plot(img: Img, x: number, y: number, ink: Ink) {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return
  img.px[y * img.w + x] = ink(x, y)
}
export function get(img: Img, x: number, y: number): number | undefined {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return undefined
  return img.px[y * img.w + x]
}

/** Bresenham's line, calling `at` for every pixel from one end to the other. */
export function line(x0: number, y0: number, x1: number, y1: number, at: (x: number, y: number) => void) {
  const dx = Math.abs(x1 - x0)
  const dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  for (;;) {
    at(x0, y0)
    if (x0 === x1 && y0 === y1) return
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x0 += sx
    }
    if (e2 <= dx) {
      err += dx
      y0 += sy
    }
  }
}

/** A brush tip as pixel offsets from its centre. */
export type Tip = [number, number][]
export function roundTip(d: number): Tip {
  if (d <= 1) return [[0, 0]]
  const out: Tip = []
  const r = d / 2
  const o = Math.floor((d - 1) / 2)
  for (let y = 0; y < d; y++)
    for (let x = 0; x < d; x++) {
      const cx = x + 0.5 - r
      const cy = y + 0.5 - r
      if (cx * cx + cy * cy <= r * r + 0.25) out.push([x - o, y - o])
    }
  return out
}
export function squareTip(d: number): Tip {
  const out: Tip = []
  const o = Math.floor((d - 1) / 2)
  for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) out.push([x - o, y - o])
  return out
}
/** A slanted tip, like Paint's calligraphy brushes: `dir` 1 leans right, -1 left. */
export function slashTip(d: number, dir: 1 | -1): Tip {
  const out: Tip = []
  const o = Math.floor((d - 1) / 2)
  for (let i = 0; i < d; i++) out.push([dir === 1 ? d - 1 - i - o : i - o, i - o])
  return out
}

export function stamp(img: Img, x: number, y: number, tip: Tip, ink: Ink) {
  for (const [dx, dy] of tip) plot(img, x + dx, y + dy, ink)
}
export function stroke(img: Img, x0: number, y0: number, x1: number, y1: number, tip: Tip, ink: Ink) {
  line(x0, y0, x1, y1, (x, y) => stamp(img, x, y, tip, ink))
}

export type ShapeKind = "rect" | "ellipse" | "rrect"

/**
 * The span [left, right] of a shape on row y, or null. The shape fills the
 * box from (x0, y0) to (x1, y1), corners included; a pixel is inside when its
 * centre is.
 */
export function span(kind: ShapeKind, x0: number, y0: number, x1: number, y1: number, y: number, radius = 8): [number, number] | null {
  if (x1 < x0 || y1 < y0 || y < y0 || y > y1) return null
  if (kind === "rect") return [x0, x1]
  const w = x1 - x0 + 1
  const h = y1 - y0 + 1
  if (kind === "ellipse") {
    const rx = w / 2
    const ry = h / 2
    const dy = (y + 0.5 - (y0 + ry)) / ry
    const k = 1 - dy * dy
    if (k < 0) return null
    const half = rx * Math.sqrt(k)
    const cx = x0 + rx
    const l = Math.ceil(cx - half - 0.5)
    const r = Math.floor(cx + half - 0.5)
    if (r < l) {
      // A sliver too thin to cover a pixel centre still shows its middle.
      const m = Math.floor(cx)
      return [Math.max(x0, Math.min(x1, m)), Math.max(x0, Math.min(x1, m))]
    }
    return [Math.max(x0, l), Math.min(x1, r)]
  }
  // A rectangle with quarter-circle corners, the radius limited by its size.
  const rr = Math.min(radius, w / 2, h / 2)
  const top = y0 + rr
  const bottom = y1 + 1 - rr
  const cy = y + 0.5
  let inset = 0
  if (cy < top || cy > bottom) {
    const dy = cy < top ? top - cy : cy - bottom
    const k = rr * rr - dy * dy
    if (k < 0) return null
    inset = Math.ceil(rr - Math.sqrt(k) - 0.5)
  }
  return x0 + inset <= x1 - inset ? [x0 + inset, x1 - inset] : null
}

/**
 * Draw a shape inside its box: an outline `t` pixels thick and, optionally,
 * a fill inside it. Either ink may be absent (outline only, fill only).
 */
export function shape(img: Img, kind: ShapeKind, x0: number, y0: number, x1: number, y1: number, opts: { t: number; outline?: Ink; fill?: Ink; radius?: number }) {
  const ax = Math.min(x0, x1)
  const bx = Math.max(x0, x1)
  const ay = Math.min(y0, y1)
  const by = Math.max(y0, y1)
  const t = Math.max(1, opts.t)
  const r = opts.radius ?? 8
  for (let y = Math.max(0, ay); y <= Math.min(img.h - 1, by); y++) {
    const outer = span(kind, ax, ay, bx, by, y, r)
    if (!outer) continue
    const inner = span(kind, ax + t, ay + t, bx - t, by - t, y, Math.max(0, r - t))
    for (let x = Math.max(0, outer[0]); x <= Math.min(img.w - 1, outer[1]); x++) {
      const inside = inner !== null && x >= inner[0] && x <= inner[1]
      const ink = inside ? opts.fill : (opts.outline ?? opts.fill)
      if (ink) img.px[y * img.w + x] = ink(x, y)
    }
  }
}

/**
 * Fill the pixels connected to (x, y) that share its colour. The region is
 * found first and painted after, so a pattern containing the old colour
 * can't leak or stop the fill. Returns false when nothing could change.
 */
export function flood(img: Img, x: number, y: number, ink: Ink): boolean {
  const target = get(img, x, y)
  if (target === undefined) return false
  const { w, h, px } = img
  const seen = new Uint8Array(w * h)
  const stack = [y * w + x]
  const region: number[] = []
  seen[y * w + x] = 1
  while (stack.length) {
    const i = stack.pop()!
    region.push(i)
    const cx = i % w
    const cy = (i - cx) / w
    if (cx > 0 && !seen[i - 1] && px[i - 1] === target) (seen[i - 1] = 1), stack.push(i - 1)
    if (cx < w - 1 && !seen[i + 1] && px[i + 1] === target) (seen[i + 1] = 1), stack.push(i + 1)
    if (cy > 0 && !seen[i - w] && px[i - w] === target) (seen[i - w] = 1), stack.push(i - w)
    if (cy < h - 1 && !seen[i + w] && px[i + w] === target) (seen[i + w] = 1), stack.push(i + w)
  }
  let changed = false
  for (const i of region) {
    const cx = i % w
    const v = ink(cx, (i - cx) / w)
    if (px[i] !== v) changed = true
    px[i] = v
  }
  return changed
}

/** The airbrush: `count` random dots inside a circle of radius r. */
export function spray(img: Img, x: number, y: number, r: number, count: number, ink: Ink, rand: () => number = Math.random) {
  for (let n = 0; n < count; n++) {
    const a = rand() * Math.PI * 2
    const d = Math.sqrt(rand()) * r
    plot(img, Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), ink)
  }
}

export function invert(img: Img, x0 = 0, y0 = 0, x1 = img.w - 1, y1 = img.h - 1) {
  for (let y = Math.max(0, y0); y <= Math.min(img.h - 1, y1); y++)
    for (let x = Math.max(0, x0); x <= Math.min(img.w - 1, x1); x++) {
      const i = y * img.w + x
      img.px[i] = ((img.px[i] & 0xff000000) | (~img.px[i] & 0x00ffffff)) >>> 0
    }
}

export function fillRect(img: Img, x0: number, y0: number, x1: number, y1: number, ink: Ink) {
  for (let y = Math.max(0, Math.min(y0, y1)); y <= Math.min(img.h - 1, Math.max(y0, y1)); y++)
    for (let x = Math.max(0, Math.min(x0, x1)); x <= Math.min(img.w - 1, Math.max(x0, x1)); x++) img.px[y * img.w + x] = ink(x, y)
}

/** A copy of part of the picture; the parts outside it come back as `bg`. */
export function crop(img: Img, x: number, y: number, w: number, h: number, bg = 0): Img {
  const out = blank(w, h, bg)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const v = get(img, x + i, y + j)
      if (v !== undefined) out.px[j * w + i] = v
    }
  return out
}

/** Paste src at (x, y). With `transparent`, pixels of that colour are skipped. */
export function blit(dst: Img, src: Img, x: number, y: number, transparent?: number) {
  for (let j = 0; j < src.h; j++) {
    const dy = y + j
    if (dy < 0 || dy >= dst.h) continue
    for (let i = 0; i < src.w; i++) {
      const dx = x + i
      if (dx < 0 || dx >= dst.w) continue
      const v = src.px[j * src.w + i]
      if (v !== transparent) dst.px[dy * dst.w + dx] = v
    }
  }
}

/** The picture on a new canvas size, anchored top left; new room is `bg`. */
export function resize(img: Img, w: number, h: number, bg: number): Img {
  const out = blank(w, h, bg)
  blit(out, img, 0, 0)
  return out
}

/** Constrain the end of a drag: 45-degree lines, squares and circles (Shift). */
export function constrain(x0: number, y0: number, x1: number, y1: number, kind: "line" | "box"): [number, number] {
  const dx = x1 - x0
  const dy = y1 - y0
  if (kind === "box") {
    const d = Math.max(Math.abs(dx), Math.abs(dy))
    return [x0 + Math.sign(dx || 1) * d, y0 + Math.sign(dy || 1) * d]
  }
  const ang = Math.atan2(dy, dx)
  const snap = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4)
  const len = Math.hypot(dx, dy)
  if (Math.abs(Math.cos(snap)) < 1e-9) return [x0, y0 + Math.round(Math.sin(snap) * len)]
  if (Math.abs(Math.sin(snap)) < 1e-9) return [x0 + Math.round(Math.cos(snap) * len), y0]
  const d = Math.round(Math.max(Math.abs(dx), Math.abs(dy)))
  return [x0 + Math.sign(Math.cos(snap)) * d, y0 + Math.sign(Math.sin(snap)) * d]
}
