// Engine animations, drawn in the screen's effects layer. Packs can replace
// minimize and restore; open uses the era's openAnimation rule.
import type { Rect } from "./types"

const frame = () => new Promise<number>((r) => requestAnimationFrame(r))

function box(layer: HTMLElement, cls: string, r: Rect): HTMLDivElement {
  const d = document.createElement("div")
  d.className = cls
  d.setAttribute("aria-hidden", "true")
  Object.assign(d.style, { position: "absolute", left: "0", top: "0", width: `${r.w}px`, height: `${r.h}px`, transform: `translate(${r.x}px, ${r.y}px)`, pointerEvents: "none", zIndex: "2147483000" })
  layer.appendChild(d)
  return d
}

const lerp = (a: Rect, b: Rect, t: number): Rect => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t })

/** System 1's zoom rectangles: outlines stepping from the icon to the window. */
export async function zoomRects(layer: HTMLElement, from: Rect, to: Rect, opts: { steps?: number; trail?: number; reverse?: boolean } = {}) {
  const steps = opts.steps ?? 10
  const trail = opts.trail ?? 3
  const live: HTMLDivElement[] = []
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const r = opts.reverse ? lerp(to, from, t) : lerp(from, to, t)
    live.push(box(layer, "yd-zoomrect", { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) }))
    if (live.length > trail) live.shift()!.remove()
    await frame()
  }
  live.forEach((d) => d.remove())
}

/** Windows 95's minimize: the caption bar flies to its taskbar button. */
export async function flyCaption(layer: HTMLElement, from: Rect, to: Rect, cls: string, title: string, ms = 220) {
  const d = box(layer, cls, from)
  d.textContent = title
  const anim = d.animate(
    [
      { transform: `translate(${from.x}px, ${from.y}px)`, width: `${from.w}px`, height: `${from.h}px` },
      { transform: `translate(${to.x}px, ${to.y}px)`, width: `${to.w}px`, height: `${to.h}px` },
    ],
    { duration: ms, easing: "linear", fill: "forwards" },
  )
  await anim.finished.catch(() => {})
  d.remove()
}

/** A plain scale-and-fade toward a target: the fallback for genie. */
export async function scaleTo(el: HTMLElement, from: Rect, to: Rect | null, opts: { reverse?: boolean; ms?: number } = {}) {
  const target = to ?? { x: from.x + from.w / 2 - 8, y: from.y + from.h, w: 16, h: 16 }
  const sx = target.w / from.w
  const sy = target.h / from.h
  const dx = target.x - from.x
  const dy = target.y - from.y
  const small = { transform: `translate(${from.x + dx}px, ${from.y + dy}px) scale(${sx}, ${sy})`, opacity: 0 }
  const full = { transform: `translate(${from.x}px, ${from.y}px) scale(1, 1)`, opacity: 1 }
  const prevOrigin = el.style.transformOrigin
  el.style.transformOrigin = "0 0"
  const anim = el.animate(opts.reverse ? [small, full] : [full, small], { duration: opts.ms ?? 250, easing: "cubic-bezier(0.22, 1, 0.36, 1)" })
  await anim.finished.catch(() => {})
  el.style.transformOrigin = prevOrigin
}

/** Convert an element's client rect into screen-local coordinates. */
export function localRect(screen: HTMLElement, scale: number, el: Element): Rect {
  const s = screen.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  return { x: (r.left - s.left) / scale, y: (r.top - s.top) / scale, w: r.width / scale, h: r.height / scale }
}
