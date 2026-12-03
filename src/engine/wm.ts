// The window manager as pure functions over { windows, focusedId, zTop }.
// The desk store calls these; the unit tests call them directly.
import type { Rect, Size, WinState } from "./types"

export interface WmState {
  windows: WinState[]
  focusedId: string | null
  zTop: number
}

const byZ = (a: WinState, b: WinState) => a.z - b.z

export function stackOrder(s: WmState): WinState[] {
  return [...s.windows].sort(byZ)
}

/** The highest window that's on screen (not minimized), optionally excluding one. */
export function topmostVisible(s: WmState, exclude?: string): WinState | undefined {
  let best: WinState | undefined
  for (const w of s.windows) {
    if (w.minimized || w.id === exclude) continue
    if (!best || w.z > best.z) best = w
  }
  return best
}

/** The deepest open modal dialog owned (directly or not) by a window. */
export function modalFor(s: WmState, id: string): WinState | undefined {
  let found: WinState | undefined
  for (const w of s.windows) {
    if (w.parent === id && (!found || w.z > found.z)) found = w
  }
  return found ? (modalFor(s, found.id) ?? found) : undefined
}

function descendants(s: WmState, id: string): WinState[] {
  const out: WinState[] = []
  for (const w of s.windows)
    if (w.parent === id) {
      out.push(w)
      out.push(...descendants(s, w.id))
    }
  return out
}

/**
 * Focus a window: it and its dialogs rise to the top, keeping their relative
 * order. A window with an open modal dialog hands focus to the dialog.
 * Focusing null focuses the desktop.
 */
export function focus(s: WmState, id: string | null): WmState {
  if (id === null) return s.focusedId === null ? s : { ...s, focusedId: null }
  const target = s.windows.find((w) => w.id === id)
  if (!target) return s
  const owner = target.parent ? rootOwner(s, target.id) : target
  const group = [owner, ...descendants(s, owner.id)].sort(byZ)
  const modal = modalFor(s, owner.id)
  const focusId = modal ? modal.id : id
  const already = s.focusedId === focusId && isOnTop(s, group)
  if (already) return s
  let z = s.zTop
  const newZ = new Map<string, number>()
  for (const w of group) newZ.set(w.id, ++z)
  return {
    windows: s.windows.map((w) => (newZ.has(w.id) ? { ...w, z: newZ.get(w.id)! } : w)),
    focusedId: focusId,
    zTop: z,
  }
}

function rootOwner(s: WmState, id: string): WinState {
  let w = s.windows.find((x) => x.id === id)!
  while (w.parent) {
    const p = s.windows.find((x) => x.id === w.parent)
    if (!p) break
    w = p
  }
  return w
}

function isOnTop(s: WmState, group: WinState[]): boolean {
  const ids = new Set(group.map((w) => w.id))
  const maxOther = Math.max(-Infinity, ...s.windows.filter((w) => !ids.has(w.id)).map((w) => w.z))
  return group.every((w) => w.z > maxOther)
}

/** Add a window on top and focus it. */
export function add(s: WmState, win: Omit<WinState, "z">): WmState {
  const next: WmState = { ...s, windows: [...s.windows, { ...win, z: s.zTop + 1 } as WinState], zTop: s.zTop + 1 }
  return focus(next, win.id)
}

/** Close a window and its dialogs; focus falls to the next window down. */
export function close(s: WmState, id: string): WmState {
  const gone = new Set([id, ...descendants(s, id).map((w) => w.id)])
  const closing = s.windows.find((w) => w.id === id)
  const windows = s.windows.filter((w) => !gone.has(w.id))
  const next: WmState = { ...s, windows }
  if (s.focusedId && !gone.has(s.focusedId)) return next
  // A closed dialog hands focus back to its owner.
  if (closing?.parent && windows.some((w) => w.id === closing.parent)) return focus(next, closing.parent)
  const below = topmostVisible(next)
  return { ...next, focusedId: below ? (modalFor(next, below.id)?.id ?? below.id) : null }
}

/** Minimize: the window leaves the screen, and focus falls to the next one down. */
export function minimize(s: WmState, id: string): WmState {
  const group = new Set([id, ...descendants(s, id).map((w) => w.id)])
  const windows = s.windows.map((w) => (group.has(w.id) ? { ...w, minimized: true } : w))
  const next: WmState = { ...s, windows }
  if (s.focusedId && !group.has(s.focusedId)) return next
  const below = topmostVisible(next)
  return { ...next, focusedId: below ? (modalFor(next, below.id)?.id ?? below.id) : null }
}

/** Restore a minimized window (and its dialogs) and focus it. */
export function restore(s: WmState, id: string): WmState {
  const group = new Set([id, ...descendants(s, id).map((w) => w.id)])
  const windows = s.windows.map((w) => (group.has(w.id) ? { ...w, minimized: false } : w))
  return focus({ ...s, windows }, id)
}

/**
 * A taskbar button: restores a minimized window, minimizes the active one,
 * and otherwise brings the window forward.
 */
export function activateFromShelf(s: WmState, id: string, minimizeActive = true): WmState {
  const w = s.windows.find((x) => x.id === id)
  if (!w) return s
  if (w.minimized) return restore(s, id)
  const active = s.focusedId === id || modalFor(s, id)?.id === s.focusedId
  if (active && minimizeActive) return minimize(s, id)
  return focus(s, id)
}

export function toggleMaximize(s: WmState, id: string, area: Rect): WmState {
  return mapWin(s, id, (w) =>
    w.maximized
      ? { ...w, maximized: false, ...(w.restore ?? {}), restore: null }
      : { ...w, maximized: true, shaded: false, restore: { x: w.x, y: w.y, w: w.w, h: w.h }, ...area },
  )
}

export function toggleShade(s: WmState, id: string): WmState {
  return mapWin(s, id, (w) => ({ ...w, shaded: !w.shaded }))
}

export function mapWin(s: WmState, id: string, fn: (w: WinState) => WinState): WmState {
  return { ...s, windows: s.windows.map((w) => (w.id === id ? fn(w) : w)) }
}

/**
 * Keep enough of a window on screen to grab it again: its title bar can't
 * leave the top of the work area, and `grip` pixels stay visible sideways
 * and at the bottom.
 */
export function clampPosition(r: Rect, area: Rect, grip = 24, titleBar = 18): { x: number; y: number } {
  const x = Math.min(Math.max(r.x, area.x - r.w + grip), area.x + area.w - grip)
  const y = Math.min(Math.max(r.y, area.y), area.y + area.h - Math.min(titleBar, grip))
  return { x: Math.round(x), y: Math.round(y) }
}

export function clampSize(size: Size, min: Size, area: Rect): Size {
  return {
    w: Math.round(Math.min(Math.max(size.w, min.w), Math.max(min.w, area.w))),
    h: Math.round(Math.min(Math.max(size.h, min.h), Math.max(min.h, area.h))),
  }
}

/**
 * Where the next window opens: cascading down-right from the work area's
 * corner, skipping spots another window already holds, and wrapping back
 * when the window would run off the screen.
 */
export function cascade(s: WmState, size: Size, area: Rect, step: number): { x: number; y: number } {
  const taken = new Set(s.windows.filter((w) => !w.minimized).map((w) => `${w.x},${w.y}`))
  const maxSteps = Math.max(1, Math.floor(Math.min(area.w - size.w, area.h - size.h) / step) + 1)
  for (let i = 0; i < 64; i++) {
    const k = i % maxSteps
    const wrap = Math.floor(i / maxSteps)
    const x = area.x + step / 2 + k * step + wrap * step * 2
    const y = area.y + step / 2 + k * step
    if (x + size.w > area.x + area.w) break
    if (!taken.has(`${x},${y}`)) return { x, y }
  }
  return { x: area.x + Math.max(0, (area.w - size.w) / 2), y: area.y + Math.max(0, (area.h - size.h) / 2) }
}

/** Centre a dialog over its owner (or the work area), kept inside the screen. */
export function centerOver(size: Size, over: Rect, area: Rect): { x: number; y: number } {
  const x = over.x + (over.w - size.w) / 2
  const y = over.y + (over.h - size.h) / 2
  return {
    x: Math.round(Math.min(Math.max(x, area.x), area.x + area.w - size.w)),
    y: Math.round(Math.min(Math.max(y, area.y), area.y + area.h - size.h)),
  }
}

/**
 * The tiling rule (Windows 1.0): windows can't overlap. Visible windows are
 * laid out in columns across the work area in the order they opened; the
 * newest takes the right-hand column and the rest share the left.
 */
export function tile(windows: WinState[], area: Rect): Map<string, Rect> {
  const vis = windows.filter((w) => !w.minimized && !w.dialog).sort((a, b) => a.createdAt - b.createdAt)
  const out = new Map<string, Rect>()
  if (!vis.length) return out
  if (vis.length === 1) {
    out.set(vis[0].id, { ...area })
    return out
  }
  const leftW = Math.floor(area.w / 2)
  const newest = vis[vis.length - 1]
  out.set(newest.id, { x: area.x + leftW, y: area.y, w: area.w - leftW, h: area.h })
  const rest = vis.slice(0, -1)
  const each = Math.floor(area.h / rest.length)
  rest.forEach((w, i) =>
    out.set(w.id, { x: area.x, y: area.y + i * each, w: leftW, h: i === rest.length - 1 ? area.h - each * i : each }),
  )
  return out
}

/** True if any two tiled rectangles overlap (used by the tiling tests). */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/** Compress z values once they grow large; keeps the order. */
export function normalizeZ(s: WmState): WmState {
  if (s.zTop < 10000) return s
  const order = stackOrder(s)
  const z = new Map(order.map((w, i) => [w.id, i + 1]))
  return { ...s, windows: s.windows.map((w) => ({ ...w, z: z.get(w.id)! })), zTop: order.length }
}
