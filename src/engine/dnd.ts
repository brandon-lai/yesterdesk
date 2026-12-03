// Dragging files and icons, and the drag-select rectangle. Shared by the
// desktop and folder windows. Drop targets are elements with data-drop:
// "trash", "desktop", or "dir:<path>".
import type { Engine } from "./engine"
import type { Point, Rect } from "./types"
import { localRect } from "./anim"
import { dirname } from "../fs/names"

export interface DragItem {
  key: string
  /** Volume path; special icons (My Computer) have none and can only be moved on the desktop. */
  path?: string
  el: HTMLElement
}

export interface DragSource {
  /** Where the items come from: the desktop, or a folder window showing dir. */
  from: "desktop" | "folder"
  onClick?: (e: PointerEvent) => void
}

const SLOP = 4

function dropTarget(x: number, y: number, ghost: HTMLElement, skip: HTMLElement[]): HTMLElement | null {
  for (const el of document.elementsFromPoint(x, y)) {
    // The ghost, and the icons being dragged, are never their own target.
    if (ghost.contains(el) || skip.some((s) => s.contains(el))) continue
    const t = (el as HTMLElement).closest<HTMLElement>("[data-drop]")
    if (t) return t
    // A window that isn't a folder swallows the drop.
    if ((el as HTMLElement).closest(".yd-win")) return null
  }
  return null
}

export function beginDrag(eng: Engine, e: PointerEvent, items: DragItem[], src: DragSource) {
  const screen = eng.screen.el
  if (!screen || !items.length) return
  const p0 = eng.toLocal(e.clientX, e.clientY)
  let ghost: HTMLDivElement | null = null
  let hover: HTMLElement | null = null
  let raf = 0
  let last: Point = p0
  let cancelled = false
  const rects = items.map((it) => localRect(screen, eng.screen.scale, it.el))
  const dragged = new Set(items.map((i) => i.path).filter(Boolean) as string[])
  const skip = items.map((i) => i.el)

  const start = () => {
    ghost = document.createElement("div")
    ghost.className = "yd-drag"
    ghost.setAttribute("aria-hidden", "true")
    items.forEach((it, i) => {
      const c = it.el.cloneNode(true) as HTMLElement
      c.removeAttribute("id")
      c.removeAttribute("data-drop")
      c.className = `${c.className} yd-ghost`
      Object.assign(c.style, { position: "absolute", left: "0", top: "0", margin: "0", transform: `translate(${rects[i].x}px, ${rects[i].y}px)`, width: `${rects[i].w}px`, height: `${rects[i].h}px` })
      ghost!.appendChild(c)
    })
    screen.appendChild(ghost)
    document.documentElement.dataset.ydDragging = ""
  }

  const paint = () => {
    raf = 0
    if (!ghost) return
    ghost.style.transform = `translate(${last.x - p0.x}px, ${last.y - p0.y}px)`
  }

  const setHover = (t: HTMLElement | null) => {
    if (t === hover) return
    if (hover) delete hover.dataset.dropHover
    hover = t
    // A folder can't take itself, and the desktop doesn't light up.
    if (hover && hover.dataset.drop !== "desktop" && !(hover.dataset.drop?.startsWith("dir:") && dragged.has(hover.dataset.drop.slice(4)))) hover.dataset.dropHover = ""
  }

  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return
    last = eng.toLocal(ev.clientX, ev.clientY)
    if (!ghost) {
      if (Math.abs(last.x - p0.x) < SLOP && Math.abs(last.y - p0.y) < SLOP) return
      start()
    }
    setHover(dropTarget(ev.clientX, ev.clientY, ghost!, skip))
    if (!raf) raf = requestAnimationFrame(paint)
  }

  const key = (ev: KeyboardEvent) => {
    if (ev.key === "Escape" && ghost) {
      ev.preventDefault()
      cancelled = true
      cleanup()
    }
  }

  const cleanup = () => {
    window.removeEventListener("pointermove", move)
    window.removeEventListener("pointerup", up)
    window.removeEventListener("pointercancel", up)
    window.removeEventListener("keydown", key, true)
    if (raf) cancelAnimationFrame(raf)
    ghost?.remove()
    setHover(null)
    delete document.documentElement.dataset.ydDragging
  }

  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return
    const wasDrag = !!ghost
    const target = ghost ? dropTarget(ev.clientX, ev.clientY, ghost, skip) : null
    cleanup()
    if (!wasDrag) {
      src.onClick?.(ev)
      return
    }
    if (cancelled) return
    void drop(eng, items, rects, target, { x: last.x - p0.x, y: last.y - p0.y }, src)
  }

  window.addEventListener("pointermove", move)
  window.addEventListener("pointerup", up)
  window.addEventListener("pointercancel", up)
  window.addEventListener("keydown", key, true)
}

async function drop(eng: Engine, items: DragItem[], rects: Rect[], target: HTMLElement | null, delta: Point, src: DragSource) {
  const desk = eng.desk.getState()
  const paths = items.map((i) => i.path).filter((p): p is string => !!p)
  const kind = target?.dataset.drop
  if (!kind) return
  if (kind === "trash") {
    await eng.trash(paths)
    return
  }
  if (kind.startsWith("dir:")) {
    const dir = kind.slice(4)
    const movable = paths.filter((p) => p !== dir && dirname(p) !== dir)
    if (movable.length) await eng.move(movable, dir)
    if (dir !== "/Desktop") return
  }
  if (kind === "desktop" || kind === "dir:/Desktop") {
    const area = eng.pack.workArea
    const W = eng.pack.screen.width
    const H = eng.pack.screen.height
    const g = eng.pack.behaviour.iconGrid
    const clamp = (p: Point): Point => ({
      x: Math.round(Math.max(area.left, Math.min(p.x, W - area.right - g.w))),
      y: Math.round(Math.max(area.top, Math.min(p.y, H - area.bottom - g.h))),
    })
    if (src.from === "desktop") {
      const next: Record<string, Point> = {}
      items.forEach((it) => {
        const cur = desk.icons[it.key]
        if (cur) next[it.key] = clamp({ x: cur.x + delta.x, y: cur.y + delta.y })
      })
      desk.setIcons(next)
      return
    }
    // From a folder window onto the desktop: move the files, and put each
    // icon where its ghost was dropped.
    const fromElsewhere = items.filter((it) => it.path && dirname(it.path) !== "/Desktop")
    const moved = await eng.move(fromElsewhere.map((i) => i.path!), "/Desktop")
    const next: Record<string, Point> = {}
    moved.forEach((to, i) => {
      const r = rects[items.indexOf(fromElsewhere[i])]
      next[to] = clamp({ x: r.x + delta.x + r.w / 2 - g.w / 2, y: r.y + delta.y })
    })
    desk.setIcons(next)
  }
}

/** The drag-select rectangle. Items are elements with data-key inside the container. */
export function marquee(eng: Engine, e: PointerEvent, container: HTMLElement, base: string[], onSelect: (keys: string[]) => void, onDone?: () => void) {
  const screen = eng.screen.el
  if (!screen) return
  const p0 = eng.toLocal(e.clientX, e.clientY)
  const box = document.createElement("div")
  box.className = "yd-marquee"
  box.setAttribute("aria-hidden", "true")
  box.hidden = true
  screen.appendChild(box)
  const items = [...container.querySelectorAll<HTMLElement>("[data-key]")].map((el) => {
    const target = el.querySelector<HTMLElement>("[data-hit]") ?? el
    return { key: el.dataset.key!, r: localRect(screen, eng.screen.scale, target), r2: target === el ? null : localRect(screen, eng.screen.scale, el.querySelector("[data-hit-label]") ?? el) }
  })
  let raf = 0
  let last = p0
  let started = false
  const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  const paint = () => {
    raf = 0
    const r: Rect = { x: Math.min(p0.x, last.x), y: Math.min(p0.y, last.y), w: Math.abs(last.x - p0.x), h: Math.abs(last.y - p0.y) }
    box.style.transform = `translate(${r.x}px, ${r.y}px)`
    box.style.width = `${r.w}px`
    box.style.height = `${r.h}px`
    const keys = items.filter((it) => hit(r, it.r) || (it.r2 && hit(r, it.r2))).map((it) => it.key)
    onSelect([...new Set([...base, ...keys])])
  }
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return
    last = eng.toLocal(ev.clientX, ev.clientY)
    if (!started && Math.abs(last.x - p0.x) < 2 && Math.abs(last.y - p0.y) < 2) return
    if (!started) {
      started = true
      box.hidden = false
    }
    if (!raf) raf = requestAnimationFrame(paint)
  }
  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return
    window.removeEventListener("pointermove", move)
    window.removeEventListener("pointerup", up)
    window.removeEventListener("pointercancel", up)
    if (raf) cancelAnimationFrame(raf)
    box.remove()
    onDone?.()
  }
  window.addEventListener("pointermove", move)
  window.addEventListener("pointerup", up)
  window.addEventListener("pointercancel", up)
}
