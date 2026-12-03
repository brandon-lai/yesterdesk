// The Dock's geometry, apart from its component so it can be tested: the
// era's 1024×768 screen, 48px icons at rest, up to 80px under the pointer.

export const SCREEN_W = 1024
export const SCREEN_H = 768
export const BASE = 48
export const MAX = 80
export const GAP = 6
export const SEP = 14
export const PAD = 8
export const REACH = 135
export const BOX = 80
export const LIFT = 7
export const PLATE_H = 60

export interface DockSlot {
  /** Centre of the item, in screen pixels. */
  cx: number
  /** The icon's side; 0 for a separator. */
  size: number
  /** The slot's own width, icon plus its share of the gaps. */
  w: number
}

/**
 * Where each Dock item sits, at rest or magnified around the pointer at x.
 * Sizes follow a raised cosine of each item's distance from the pointer;
 * the magnified row is placed so the point under the pointer stays under
 * it, then kept on the screen. A long Dock shrinks to fit.
 */
export function dockLayout(kinds: ("item" | "sep")[], px: number | null, screenW = SCREEN_W): { slots: DockSlot[]; left: number; width: number } {
  const restSlot = kinds.map((k) => (k === "sep" ? SEP : BASE + GAP))
  const restTotal = restSlot.reduce((a, b) => a + b, 0)
  const fit = Math.min(1, (screenW - 2 * PAD - 16) / restTotal)
  const base = BASE * fit
  const gap = GAP * fit
  const sep = SEP * fit
  const rest = kinds.map((k) => (k === "sep" ? sep : base + gap))
  const restLeft = (screenW - rest.reduce((a, b) => a + b, 0)) / 2
  const restStart: number[] = []
  rest.reduce((x, w, i) => ((restStart[i] = x), x + w), restLeft)

  const sizes = kinds.map((k, i) => {
    if (k === "sep") return 0
    if (px === null) return base
    const d = Math.abs(restStart[i] + rest[i] / 2 - px)
    return d >= REACH ? base : base + (MAX - base) * ((1 + Math.cos((Math.PI * d) / REACH)) / 2)
  })
  const widths = kinds.map((k, i) => (k === "sep" ? sep : sizes[i] + gap))
  const total = widths.reduce((a, b) => a + b, 0)
  let left = (screenW - total) / 2
  if (px !== null && kinds.length) {
    let j = restStart.findIndex((x, i) => px >= x && px < x + rest[i])
    if (j < 0) j = px < restLeft ? 0 : kinds.length - 1
    const u = Math.min(1, Math.max(0, (px - restStart[j]) / rest[j]))
    const before = widths.slice(0, j).reduce((a, b) => a + b, 0)
    left = px - u * widths[j] - before
    left = total > screenW ? (screenW - total) / 2 : Math.min(screenW - total, Math.max(0, left))
  }
  const slots: DockSlot[] = []
  let x = left
  for (let i = 0; i < kinds.length; i++) {
    slots.push({ cx: x + widths[i] / 2, size: sizes[i], w: widths[i] })
    x += widths[i]
  }
  return { slots, left, width: total }
}
