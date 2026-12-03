// Program Manager's group layout: pure, so the Window menu's commands are tested.
import type { ProgramsOptions } from "../../engine/app-options"

export type Box = { x: number; y: number; w: number; h: number }
export type GroupState = Box & { z: number; min?: boolean; max?: boolean; cols?: number }

export const MIN_W = 120
export const MIN_H = 64
export const TITLE = 19

/** The groups' first layout: those the pack places start open, the rest minimized. */
export function initialGroups(o: ProgramsOptions): Record<string, GroupState> {
  const out: Record<string, GroupState> = {}
  ;(o.groups ?? []).forEach((g, i) => {
    const at = o.initial?.[g.id]
    out[g.id] = at ? { ...at, z: i + 1 } : { x: 12 + i * 22, y: 12 + i * 22, w: 300, h: 150, z: 0, min: true }
  })
  return out
}

/** Cascade: restored groups step down and right from the corner, in their stacking order. */
export function cascade(ids: string[], ws: { w: number; h: number }): Record<string, Box> {
  const step = TITLE + 3
  const w = Math.max(MIN_W, Math.round(ws.w * 0.62))
  const h = Math.max(MIN_H, Math.round(ws.h * 0.62))
  return Object.fromEntries(ids.map((id, i) => [id, { x: (i * step) % Math.max(step, ws.w - w), y: (i * step) % Math.max(step, ws.h - h), w, h }]))
}

/** Tile: restored groups share the workspace in a grid, above the row of group icons. */
export function tile(ids: string[], ws: { w: number; h: number }, iconRow: number): Record<string, Box> {
  const n = ids.length
  if (!n) return {}
  const cols = Math.ceil(Math.sqrt(n))
  const rows = Math.ceil(n / cols)
  const h = Math.floor((ws.h - iconRow) / rows)
  return Object.fromEntries(
    ids.map((id, i) => {
      const r = Math.floor(i / cols)
      // The last row's groups stretch to share its width.
      const inRow = r === rows - 1 ? n - r * cols : cols
      const c = i - r * cols
      const w = Math.floor(ws.w / inRow)
      return [id, { x: c * w, y: r * h, w: c === inRow - 1 ? ws.w - c * w : w, h }]
    }),
  )
}
