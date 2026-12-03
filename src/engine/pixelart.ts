// A pixel canvas for drawing icons in code. Every era's icons are original
// drawings made with these primitives, on the era's own palette, and come
// out as SVG rects (one per horizontal run), crisp at any whole scale.
import type { IconSpec } from "./types"

export type Col = string | null

export class Px {
  readonly w: number
  readonly h: number
  private c: Col[]
  constructor(w: number, h: number = w) {
    this.w = w
    this.h = h
    this.c = new Array(w * h).fill(null)
  }
  set(x: number, y: number, col: Col) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this
    this.c[y * this.w + x] = col
    return this
  }
  get(x: number, y: number): Col {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.c[y * this.w + x]
  }
  rect(x: number, y: number, w: number, h: number, col: Col) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, col)
    return this
  }
  hline(x: number, y: number, len: number, col: Col) {
    return this.rect(x, y, len, 1, col)
  }
  vline(x: number, y: number, len: number, col: Col) {
    return this.rect(x, y, 1, len, col)
  }
  /** A 1px outline. */
  frame(x: number, y: number, w: number, h: number, col: Col) {
    this.hline(x, y, w, col).hline(x, y + h - 1, w, col)
    return this.vline(x, y, h, col).vline(x + w - 1, y, h, col)
  }
  /** A filled box with an outline. */
  box(x: number, y: number, w: number, h: number, fill: Col, line: Col) {
    return this.rect(x, y, w, h, fill).frame(x, y, w, h, line)
  }
  /** Windows' raised bevel: light top-left, dark bottom-right. */
  bevel(x: number, y: number, w: number, h: number, light: Col, dark: Col) {
    this.hline(x, y, w - 1, light).vline(x, y, h - 1, light)
    return this.hline(x, y + h - 1, w, dark).vline(x + w - 1, y, h, dark)
  }
  line(x0: number, y0: number, x1: number, y1: number, col: Col) {
    const dx = Math.abs(x1 - x0)
    const dy = -Math.abs(y1 - y0)
    const sx = x0 < x1 ? 1 : -1
    const sy = y0 < y1 ? 1 : -1
    let err = dx + dy
    for (;;) {
      this.set(x0, y0, col)
      if (x0 === x1 && y0 === y1) break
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
    return this
  }
  /** Fill a polygon (pixel centres inside, even-odd), then optionally outline it. */
  poly(pts: [number, number][], fill: Col, line?: Col) {
    const ys = pts.map((p) => p[1])
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
      const cy = y + 0.5
      const xs: number[] = []
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i]
        const [bx, by] = pts[(i + 1) % pts.length]
        if (ay <= cy !== by <= cy) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax))
      }
      xs.sort((a, b) => a - b)
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) this.set(x, y, fill)
    }
    if (line !== undefined) for (let i = 0; i < pts.length; i++) this.line(pts[i][0], pts[i][1], pts[(i + 1) % pts.length][0], pts[(i + 1) % pts.length][1], line)
    return this
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, fill: Col, line?: Col) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const v = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2
        if (v <= 1) this.set(x, y, fill)
      }
    if (line !== undefined)
      for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++)
        for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) {
          const inside = (i: number, j: number) => ((i + 0.5 - cx) / rx) ** 2 + ((j + 0.5 - cy) / ry) ** 2 <= 1
          if (inside(x, y) && (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1))) this.set(x, y, line)
        }
    return this
  }
  /** A 50% checkerboard of one colour over what's there: period dithering. */
  dither(x: number, y: number, w: number, h: number, col: Col, phase = 0) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if ((i + j + phase) % 2 === 0) this.set(i, j, col)
    return this
  }
  /** Stamp rows of characters through a palette; ' ' and '.' leave pixels alone. */
  stamp(x: number, y: number, rows: string[], pal: Record<string, Col>) {
    rows.forEach((r, j) => [...r].forEach((ch, i) => ch !== " " && ch !== "." && this.set(x + i, y + j, pal[ch] ?? null)))
    return this
  }
  /** Copy another canvas onto this one at (x, y); transparent pixels skip. */
  draw(o: Px, x: number, y: number) {
    for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) {
      const v = o.get(i, j)
      if (v) this.set(x + i, y + j, v)
    }
    return this
  }
  /** Draw a 1px outline around everything opaque (a sticker edge). */
  outline(col: Col) {
    const add: [number, number][] = []
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (!this.get(x, y) && (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1))) add.push([x, y])
    for (const [x, y] of add) this.set(x, y, col)
    return this
  }
  svg(): string {
    let out = ""
    for (let y = 0; y < this.h; y++) {
      let x = 0
      while (x < this.w) {
        const col = this.c[y * this.w + x]
        let run = 1
        while (x + run < this.w && this.c[y * this.w + x + run] === col) run++
        if (col) out += `<rect x="${x}" y="${y}" width="${run}" height="1" fill="${col}"/>`
        x += run
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" shape-rendering="crispEdges">${out}</svg>`
  }
  icon(): IconSpec {
    return { svg: this.svg(), w: this.w, h: this.h }
  }
}

/** Build an icon from a drawing function. */
export const pixelIcon = (w: number, h: number, draw: (p: Px) => void): IconSpec => {
  const p = new Px(w, h)
  draw(p)
  return p.icon()
}

/** A small tile ('#' is ink) as a CSS url(): desktop patterns, dithers, glyphs. */
export function tileUrl(rows: string[], ink: string, paper: string | null = null): string {
  const p = new Px(rows[0].length, rows.length)
  if (paper) p.rect(0, 0, p.w, p.h, paper)
  p.stamp(0, 0, rows, { "#": ink })
  return svgUrl(p.svg())
}

/** An SVG string as a CSS url(). */
export const svgUrl = (svg: string) => `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`
