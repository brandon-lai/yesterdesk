// Desktop icon placement on the era's grid. Pure, so it's tested.
import type { BehaviourRules, Point, Rect } from "./types"

type Grid = BehaviourRules["iconGrid"]

/** Every slot of the grid inside the area, in the order the era fills them. */
export function gridSlots(area: Rect, g: Grid): Point[] {
  const cols = Math.max(1, Math.floor((area.w - g.margin * 2) / g.w))
  const rows = Math.max(1, Math.floor((area.h - g.margin * 2) / g.h))
  const out: Point[] = []
  const at = (c: number, r: number): Point => ({
    x: g.origin === "top-left" ? area.x + g.margin + c * g.w : area.x + area.w - g.margin - (c + 1) * g.w,
    y: area.y + g.margin + r * g.h,
  })
  if (g.flow === "column") for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) out.push(at(c, r))
  else for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push(at(c, r))
  return out
}

const near = (a: Point, b: Point, g: Grid) => Math.abs(a.x - b.x) < g.w * 0.7 && Math.abs(a.y - b.y) < g.h * 0.7

/** Positions for icons that have none yet: the first free slots, in order. */
export function placeNew(keys: string[], taken: Point[], area: Rect, g: Grid): Record<string, Point> {
  const used = [...taken]
  const out: Record<string, Point> = {}
  const slots = gridSlots(area, g)
  let i = 0
  for (const k of keys) {
    while (i < slots.length && used.some((p) => near(p, slots[i], g))) i++
    const s = slots[i] ?? slots[slots.length - 1] ?? { x: area.x, y: area.y }
    out[k] = s
    used.push(s)
  }
  return out
}

/** Clean Up / Line up Icons: snap each icon to the nearest free slot, keeping their rough layout. Slots near `taken` (fixed icons) stay empty. */
export function snapToGrid(icons: Record<string, Point>, area: Rect, g: Grid, taken: Point[] = []): Record<string, Point> {
  const slots = gridSlots(area, g)
  const free = new Set(slots.map((_, i) => i).filter((i) => !taken.some((t) => near(t, slots[i], g))))
  const out: Record<string, Point> = {}
  const order = Object.entries(icons).sort(([, a], [, b]) => a.y - b.y || a.x - b.x)
  for (const [k, p] of order) {
    let best = -1
    let bd = Infinity
    for (const i of free) {
      const d = (slots[i].x - p.x) ** 2 + (slots[i].y - p.y) ** 2
      if (d < bd) {
        bd = d
        best = i
      }
    }
    if (best < 0) {
      out[k] = p
      continue
    }
    free.delete(best)
    out[k] = slots[best]
  }
  return out
}

/** Arrange Icons: refill the grid from the first slot in the given order. */
export function arrangeInOrder(keys: string[], area: Rect, g: Grid, fixed: Record<string, Point> = {}): Record<string, Point> {
  const out: Record<string, Point> = { ...fixed }
  Object.assign(out, placeNew(keys.filter((k) => !(k in fixed)), Object.values(fixed), area, g))
  return out
}

/** The icon nearest in a direction, for arrow keys on the desktop. */
export function neighbour(from: Point, others: { key: string; p: Point }[], dir: "up" | "down" | "left" | "right"): string | null {
  let best: string | null = null
  let bd = Infinity
  for (const o of others) {
    const dx = o.p.x - from.x
    const dy = o.p.y - from.y
    const ahead = dir === "up" ? -dy : dir === "down" ? dy : dir === "left" ? -dx : dx
    const side = dir === "up" || dir === "down" ? Math.abs(dx) : Math.abs(dy)
    if (ahead <= 2) continue
    const d = ahead + side * 2
    if (d < bd) {
      bd = d
      best = o.key
    }
  }
  return best
}
