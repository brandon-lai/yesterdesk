// Aqua's genie: the window pours into its Dock tile. The window is copied
// into horizontal strips, and each strip is mapped by a projective
// transform (matrix3d) onto the slice of a funnel whose sides bend toward
// the tile. Phase one bends the sides; phase two slides the window down
// the funnel, bottom first. Without effects, or with nowhere to go, it
// falls back to the engine's plain scale.
import { localRect, scaleTo } from "../../engine/anim"
import type { AnimOpts, Rect } from "../../engine/types"

const STRIPS = 24
const MINIMIZE_MS = 520
const RESTORE_MS = 460

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (x: number) => {
  const t = clamp01(x)
  return t * t * (3 - 2 * t)
}
const easeInOut = (x: number) => {
  const t = clamp01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const frame = () => new Promise<number>((r) => requestAnimationFrame(r))

/**
 * A still copy of a window for animation and Dock thumbnails: no ids, no
 * engine hooks, nothing focusable, with canvas pixels, field values and
 * scroll positions carried over.
 */
export function snapshot(el: HTMLElement): HTMLElement {
  const copy = el.cloneNode(true) as HTMLElement
  for (const a of ["data-win", "id", "data-ctx", "data-drop", "tabindex", "role", "aria-label", "aria-modal"]) copy.removeAttribute(a)
  for (const n of copy.querySelectorAll("[id], [data-ctx], [data-drop], [data-key], [tabindex]")) {
    n.removeAttribute("id")
    n.removeAttribute("data-ctx")
    n.removeAttribute("data-drop")
    n.removeAttribute("data-key")
    n.removeAttribute("tabindex")
  }
  copy.inert = true
  copy.setAttribute("aria-hidden", "true")
  Object.assign(copy.style, { transform: "none", display: "block", visibility: "visible", position: "absolute", left: "0", top: "0", margin: "0", zIndex: "auto" })
  const from = el.querySelectorAll("canvas")
  copy.querySelectorAll("canvas").forEach((c, i) => {
    const src = from[i]
    if (!src || !src.width || !src.height) return
    try {
      c.getContext("2d")?.drawImage(src, 0, 0)
    } catch {
      /* a tainted or lost canvas stays blank in the copy */
    }
  })
  const fields = el.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>("textarea, input")
  copy.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>("textarea, input").forEach((f, i) => {
    if (fields[i]) f.value = fields[i].value
  })
  return copy
}

/** Where the window's scrolled boxes sit, by document order, so copies can match. */
export function scrollMarks(src: HTMLElement): [number, number, number][] {
  const out: [number, number, number][] = []
  src.querySelectorAll<HTMLElement>("*").forEach((n, i) => {
    if (n.scrollTop || n.scrollLeft) out.push([i, n.scrollTop, n.scrollLeft])
  })
  return out
}

/** Copy scroll offsets once the copy is in the document (they can't be set before). */
export function applyScroll(copy: HTMLElement, marks: [number, number, number][]) {
  if (!marks.length) return
  const all = copy.querySelectorAll<HTMLElement>("*")
  for (const [i, top, left] of marks) {
    const n = all[i]
    if (!n) continue
    n.scrollTop = top
    n.scrollLeft = left
  }
}

/**
 * Heckbert's square-to-quad mapping, composed with the strip's own size so
 * the strip's corners land on p0 (top-left), p1, p2, p3 (bottom-left).
 */
export function quadMatrix(w: number, h: number, p: [number, number][]): string {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p
  const dx1 = x1 - x2
  const dx2 = x3 - x2
  const dx3 = x0 - x1 + x2 - x3
  const dy1 = y1 - y2
  const dy2 = y3 - y2
  const dy3 = y0 - y1 + y2 - y3
  let a: number, b: number, d: number, e: number
  let g = 0
  let hh = 0
  const det = dx1 * dy2 - dx2 * dy1
  if (Math.abs(det) < 1e-9 || (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9)) {
    a = x1 - x0
    b = x3 - x0
    d = y1 - y0
    e = y3 - y0
  } else {
    g = (dx3 * dy2 - dx2 * dy3) / det
    hh = (dx1 * dy3 - dx3 * dy1) / det
    a = x1 - x0 + g * x1
    b = x3 - x0 + hh * x3
    d = y1 - y0 + g * y1
    e = y3 - y0 + hh * y3
  }
  const n = (v: number) => (Number.isFinite(v) ? +v.toFixed(8) : 0)
  return `matrix3d(${n(a / w)},${n(d / w)},0,${n(g / w)},${n(b / h)},${n(e / h)},0,${n(hh / h)},0,0,1,0,${n(x0)},${n(y0)},0,1)`
}

/** The window fitted, keeping its shape, inside the Dock tile. */
function fitInto(win: Rect, tile: Rect): Rect {
  const k = Math.min(tile.w / win.w, tile.h / win.h)
  const w = win.w * k
  const h = win.h * k
  return { x: tile.x + (tile.w - w) / 2, y: tile.y + (tile.h - h) / 2, w, h }
}

/**
 * Where each strip goes at time t (0 = the window, 1 = in the tile). The
 * funnel's sides run from the window's edges at its top to the tile's
 * edges at the tile's top, along a smoothstep.
 */
export function genieQuads(W: Rect, T: Rect, t: number, strips = STRIPS): [number, number][][] {
  const bend = smooth(t / 0.45)
  const u = clamp01((t - 0.22) / 0.78)
  const top = lerp(W.y, T.y, easeInOut(u))
  const bottom = lerp(W.y + W.h, T.y + T.h, easeInOut(u / 0.8))
  const span = Math.max(1, T.y - W.y)
  const side = (y: number, from: number, to: number) => lerp(from, lerp(from, to, smooth((y - W.y) / span)), bend)
  const L = (y: number) => side(y, W.x, T.x)
  const R = (y: number) => side(y, W.x + W.w, T.x + T.w)
  const out: [number, number][][] = []
  for (let i = 0; i < strips; i++) {
    const ya = lerp(top, bottom, i / strips)
    const yb = lerp(top, bottom, (i + 1) / strips)
    out.push([
      [L(ya), ya],
      [R(ya), ya],
      [R(yb), yb],
      [L(yb), yb],
    ])
  }
  return out
}

function screenOf(el: HTMLElement): { screen: HTMLElement; k: number } | null {
  const screen = el.closest<HTMLElement>(".yd-screen")
  if (!screen || !screen.offsetWidth) return null
  return { screen, k: screen.getBoundingClientRect().width / screen.offsetWidth }
}

/** Build the strips over the screen, each a clipped copy of the window. */
function buildStrips(el: HTMLElement, screen: HTMLElement, W: Rect) {
  const layer = document.createElement("div")
  layer.className = "aq-genie"
  layer.setAttribute("aria-hidden", "true")
  Object.assign(layer.style, { position: "absolute", left: "0", top: "0", width: "0", height: "0", zIndex: "2147483000", pointerEvents: "none" })
  const sh = W.h / STRIPS
  const strips: HTMLDivElement[] = []
  const copies: HTMLElement[] = []
  for (let i = 0; i < STRIPS; i++) {
    const s = document.createElement("div")
    // A hair of overlap hides the seams between neighbouring strips.
    Object.assign(s.style, { position: "absolute", left: "0", top: "0", width: `${W.w}px`, height: `${sh + 0.75}px`, overflow: "hidden", transformOrigin: "0 0", backfaceVisibility: "hidden" })
    const c = snapshot(el)
    Object.assign(c.style, { width: `${W.w}px`, height: `${W.h}px`, top: `${-i * sh}px` })
    s.appendChild(c)
    layer.appendChild(s)
    strips.push(s)
    copies.push(c)
  }
  screen.appendChild(layer)
  const marks = scrollMarks(el)
  for (const c of copies) applyScroll(c, marks)
  return { layer, strips, sh }
}

function place(strips: HTMLDivElement[], W: Rect, sh: number, quads: [number, number][][]) {
  // Map the strip's nominal height, so its extra hair spills past the quad and overlaps the next.
  for (let i = 0; i < strips.length; i++) strips[i].style.transform = quadMatrix(W.w, sh, quads[i])
}

async function run(el: HTMLElement, tile: Rect | null, opts: AnimOpts, reverse: boolean): Promise<boolean> {
  const at = screenOf(el)
  if (!at || !tile || !opts.effects) return false
  const W = localRect(at.screen, at.k, el)
  if (!W.w || !W.h) return false
  const T = fitInto(W, tile)
  // The funnel needs room: a window sitting on the Dock just scales.
  if (T.y < W.y + 40) return false
  el.style.visibility = "hidden"
  const { layer, strips, sh } = buildStrips(el, at.screen, W)
  const ms = reverse ? RESTORE_MS : MINIMIZE_MS
  const t0 = performance.now()
  place(strips, W, sh, genieQuads(W, T, reverse ? 1 : 0))
  for (;;) {
    const now = await frame()
    const p = clamp01((now - t0) / ms)
    place(strips, W, sh, genieQuads(W, T, reverse ? 1 - p : p))
    if (p >= 1) break
  }
  if (reverse) {
    el.style.visibility = ""
    layer.remove()
  } else {
    // The engine hides the window once this resolves; the strips stay a
    // frame longer so the tile's thumbnail takes over without a gap.
    void frame()
      .then(frame)
      .then(() => {
        layer.remove()
        el.style.visibility = ""
      })
  }
  return true
}

export async function genieMinimize(el: HTMLElement, to: Rect | null, opts: AnimOpts) {
  if (await run(el, to, opts, false)) return
  const at = screenOf(el)
  if (!at) return
  await scaleTo(el, localRect(at.screen, at.k, el), to)
}

export async function genieRestore(el: HTMLElement, from: Rect | null, opts: AnimOpts) {
  // The window is in the document but not yet painted: hide it before anything awaits.
  const prev = el.style.visibility
  el.style.visibility = "hidden"
  const ok = await run(el, from, opts, true).catch(() => false)
  el.style.visibility = prev
  if (ok) return
  const at = screenOf(el)
  if (!at) return
  await scaleTo(el, localRect(at.screen, at.k, el), from, { reverse: true })
}
