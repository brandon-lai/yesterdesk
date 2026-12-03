// React bindings for the engine. Apps and packs reach the engine only
// through these hooks and the Engine object.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useStore } from "zustand"
import type { Engine } from "./engine"
import type { DeskActions, UiState } from "./store"
import type { DeskState, Entry, MenuDef, MenuEntry, Point, WinState } from "./types"

export { claimFocus } from "./focus"

export const EngineContext = createContext<Engine | null>(null)
export const WinContext = createContext<string | null>(null)

export function useEngine(): Engine {
  const e = useContext(EngineContext)
  if (!e) throw new Error("useEngine outside a desk")
  return e
}

export function useDesk<T>(sel: (s: DeskState & DeskActions) => T): T {
  return useStore(useEngine().desk, sel)
}

export function useUi<T>(sel: (s: UiState) => T): T {
  return useStore(useEngine().ui, sel)
}

export function useWinId(): string {
  const id = useContext(WinContext)
  if (!id) throw new Error("useWinId outside a window")
  return id
}

const NO_WIN: WinState = { id: "", app: "about", title: "", x: 0, y: 0, w: 0, h: 0, z: 0, props: {}, createdAt: 0 }

export function useWin(): WinState {
  const id = useWinId()
  return useDesk((s) => s.windows.find((w) => w.id === id) ?? NO_WIN)
}

export function useActive(): boolean {
  const id = useWinId()
  return useDesk((s) => s.focusedId === id)
}

/** The window's saved props, and a setter that merges a patch into them. */
export function useWinProps<T extends Record<string, unknown>>(): [T, (patch: Partial<T>) => void] {
  const eng = useEngine()
  const id = useWinId()
  const props = useDesk((s) => (s.windows.find((w) => w.id === id) ?? NO_WIN).props) as T
  const set = useRef((patch: Partial<T>) => eng.desk.getState().setProps(id, patch as Record<string, unknown>)).current
  return [props, set]
}

/** Register this window's menus. Memoize them: a new array re-registers. */
export function useWindowMenus(menus: MenuDef[]) {
  const eng = useEngine()
  const id = useWinId()
  useEffect(() => {
    eng.ui.getState().setMenus(id, menus)
  }, [eng, id, menus])
  useEffect(() => () => eng.ui.getState().setMenus(id, null), [eng, id])
}

export type CtxHandler = (at: Point, target: HTMLElement) => MenuEntry[] | null

/** Register the items of a right-click menu for elements with data-ctx={key}. */
export function useCtx(key: string, fn: CtxHandler) {
  const eng = useEngine()
  const ref = useRef(fn)
  useLayoutEffect(() => {
    ref.current = fn
  })
  useEffect(() => {
    const h: CtxHandler = (a, t) => ref.current(a, t)
    eng.ctx.set(key, h)
    return () => {
      if (eng.ctx.get(key) === h) eng.ctx.delete(key)
    }
  }, [eng, key])
}

/** A folder's entries, kept current as the shared volume changes (in any tab). */
export function useDir(dir: string | null): { entries: Entry[] | null; missing: boolean } {
  const { vol } = useEngine()
  const [state, setState] = useState<{ dir: string | null; entries: Entry[] | null; missing: boolean }>({ dir: null, entries: null, missing: false })
  useEffect(() => {
    if (!dir) return
    let live = true
    const load = () =>
      vol.list(dir).then(
        (entries) => live && setState({ dir, entries, missing: false }),
        () => live && setState({ dir, entries: [], missing: true }),
      )
    void load()
    const off = vol.onChange((dirs) => {
      if (dirs.some((d) => d === dir || d === "/" || dir.startsWith(`${d}/`))) void load()
    })
    return () => {
      live = false
      off()
    }
  }, [vol, dir])
  return state.dir === dir ? state : { entries: null, missing: false }
}

/** The era's own double-click: two clicks within doubleClickMs, close together. */
export function useDoubleClick() {
  const eng = useEngine()
  const last = useRef<{ t: number; x: number; y: number; key: string } | null>(null)
  return (e: { clientX: number; clientY: number; pointerType?: string; timeStamp: number }, key: string): boolean => {
    const touch = e.pointerType === "touch"
    const ms = touch ? Math.max(eng.pack.behaviour.doubleClickMs, 400) : eng.pack.behaviour.doubleClickMs
    const slop = touch ? 24 : 5
    const l = last.current
    const now = e.timeStamp
    if (l && l.key === key && now - l.t <= ms && Math.abs(e.clientX - l.x) <= slop && Math.abs(e.clientY - l.y) <= slop) {
      last.current = null
      return true
    }
    last.current = { t: now, x: e.clientX, y: e.clientY, key }
    return false
  }
}

/** Tick once a minute on the minute, for menu-bar and taskbar clocks. */
export function useClock(fmt: (d: Date) => string): string {
  const [now, setNow] = useState(() => fmt(new Date()))
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const tick = () => {
      setNow(fmt(new Date()))
      t = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 20)
    }
    t = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 20)
    return () => clearTimeout(t)
  }, [fmt])
  return now
}

/** A data URL for an icon, for <img> and CSS masks. */
const urlCache = new Map<string, string>()
export function iconUrl(svg: string): string {
  let u = urlCache.get(svg)
  if (!u) {
    u = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    urlCache.set(svg, u)
  }
  return u
}

/** An era icon as an <img>; small="sm" asks the pack for its 16px variant first. */
export function Icon({ id, size = "lg", className }: { id: string; size?: "lg" | "sm"; className?: string }) {
  const eng = useEngine()
  const spec = (size === "sm" ? eng.icon(`${id}-sm`) : undefined) ?? eng.icon(id)
  if (!spec) return null
  const w = size === "sm" && !eng.icon(`${id}-sm`) ? Math.round(spec.w / 2) : spec.w
  const h = size === "sm" && !eng.icon(`${id}-sm`) ? Math.round(spec.h / 2) : spec.h
  return <img className={className} src={iconUrl(spec.svg)} width={w} height={h} alt="" draggable={false} />
}

/**
 * Size the window to its content before the first paint: dialogs, Display
 * Properties, a game board. `ref` is the element whose natural size the
 * window should wrap. Centred on the parent window, or on the work area.
 *
 * It fits again when the content box changes by itself: a window's menu bar
 * registers in an effect, after the first fit, and takes its height out of
 * the content. A window the user can resize is only fitted on `deps`.
 */
export function useFitWindow(ref: { current: HTMLElement | null }, opts: { center?: "screen" | "parent" | "upper-third" | "sheet" | false; deps?: unknown[] } = {}) {
  const eng = useEngine()
  const id = useWinId()
  const deps = opts.deps ?? []
  const placed = useRef<Point | null>(null)
  const fit = useRef<(later: boolean) => void>(() => {})
  fit.current = (later) => {
    const inner = ref.current
    const win = eng.winEl(id)
    if (!inner || !win) return
    const s = eng.desk.getState()
    const me = s.windows.find((w) => w.id === id)
    if (!me || me.maximized || (later && me.resizable)) return
    const content = inner.parentElement ?? inner
    const chromeW = win.offsetWidth - content.clientWidth
    const chromeH = win.offsetHeight - content.clientHeight
    const w = Math.ceil(chromeW + inner.offsetWidth)
    const h = Math.ceil(chromeH + inner.offsetHeight)
    const { width: W, height: H } = eng.pack.screen
    const a = eng.pack.workArea
    const areaW = W - a.left - a.right
    const areaH = H - a.top - a.bottom
    let x = me.x
    let y = me.y
    // Place it on the first fit, and again later only if nobody has moved it since.
    const place = !placed.current || (placed.current.x === me.x && placed.current.y === me.y)
    const parent = me.parent ? s.windows.find((p) => p.id === me.parent) : undefined
    if (!place) {
      // Keep it where the user put it.
    } else if (opts.center === "parent" && parent && !parent.minimized) {
      x = parent.x + (parent.w - w) / 2
      y = parent.y + (parent.h - h) / 2
    } else if (opts.center === "sheet" && parent && !parent.minimized) {
      // A sheet hangs from the bottom of its window's title bar.
      x = parent.x + (parent.w - w) / 2
      y = parent.y + eng.pack.metrics.titleBar
    } else if (opts.center === "screen" || (opts.center === "parent" && !parent)) {
      x = a.left + (areaW - w) / 2
      y = a.top + (areaH - h) / 2
    } else if (opts.center === "upper-third" || opts.center === "sheet") {
      x = a.left + (areaW - w) / 2
      y = a.top + Math.max(8, (areaH - h) / 3)
    }
    x = Math.round(Math.max(a.left, Math.min(x, a.left + areaW - w)))
    y = Math.round(Math.max(a.top, Math.min(y, a.top + areaH - h)))
    placed.current = { x, y }
    if (w !== me.w || h !== me.h || x !== me.x || y !== me.y) s.setRect(id, { x, y, w, h })
  }
  useLayoutEffect(() => {
    fit.current(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => {
    const inner = ref.current
    const content = inner?.parentElement
    if (!inner || !content || typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(() => fit.current(true))
    ro.observe(inner)
    ro.observe(content)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
