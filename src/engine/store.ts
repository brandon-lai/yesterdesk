// The desk store: one per open era. Persisted state (DeskState) lives here;
// transient UI state (menus registered by apps, icon selection, the context
// menu's items) lives in the UI store beside it and is never saved.
import { createStore, type StoreApi } from "zustand/vanilla"
import type { AppId, DeskSettings, DeskState, MenuDef, MenuEntry, Point, Rect, ThemePack, WallpaperRef, WinState } from "./types"
import * as wm from "./wm"

export interface OpenOptions {
  title?: string
  size?: { w: number; h: number }
  at?: Point
  parent?: string
  dialog?: boolean
  resizable?: boolean
  /** Reuse a window of this app whose props match (folder windows, documents). */
  reuse?: (w: WinState) => boolean
  maximized?: boolean
}

export interface DeskActions {
  open(app: AppId, props?: Record<string, unknown>, opts?: OpenOptions): string
  close(id: string): void
  focus(id: string | null): void
  moveTo(id: string, x: number, y: number): void
  setRect(id: string, r: Partial<Rect>): void
  minimize(id: string): void
  restore(id: string): void
  activate(id: string): void
  toggleMaximize(id: string): void
  toggleShade(id: string): void
  setProps(id: string, patch: Record<string, unknown>): void
  setTitle(id: string, title: string): void
  setIcon(key: string, p: Point): void
  setIcons(map: Record<string, Point>): void
  forgetIcon(key: string): void
  setWallpaper(w: WallpaperRef): void
  setSetting<K extends keyof DeskSettings>(k: K, v: DeskSettings[K]): void
  setScore(key: string, value: unknown): void
  bumpBoots(): void
  addRecent(path: string): void
  /** Retarget windows and icons after a file or folder moves. */
  pathMoved(from: string, to: string): void
}

export type DeskStore = StoreApi<DeskState & DeskActions>

export function workArea(pack: ThemePack): Rect {
  const { width, height } = pack.screen
  const i = pack.workArea
  return { x: i.left, y: i.top, w: width - i.left - i.right, h: height - i.top - i.bottom }
}

let seq = 0
const winId = () => `w${Date.now().toString(36)}${(seq++).toString(36)}`

export function createDeskStore(initial: DeskState, pack: ThemePack): DeskStore {
  const area = workArea(pack)
  return createStore<DeskState & DeskActions>()((set, get) => {
    const wmOf = (s: DeskState): wm.WmState => ({ windows: s.windows, focusedId: s.focusedId, zTop: s.zTop })
    const apply = (fn: (w: wm.WmState) => wm.WmState) =>
      set((s) => {
        const r = wm.normalizeZ(fn(wmOf(s)))
        return r.windows === s.windows && r.focusedId === s.focusedId && r.zTop === s.zTop ? s : { ...r }
      })
    const mapProps = (fn: (w: WinState) => WinState) => set((s) => ({ windows: s.windows.map(fn) }))

    return {
      ...initial,
      open(app, props = {}, opts = {}) {
        const s = get()
        if (opts.reuse) {
          const hit = s.windows.find((w) => w.app === app && opts.reuse!(w))
          if (hit) {
            if (hit.minimized) get().restore(hit.id)
            else get().focus(hit.id)
            return hit.id
          }
        }
        const skin = pack.apps[app]
        const want = opts.size ?? skin?.size ?? { w: 320, h: 220 }
        const size = wm.clampSize(want, { w: pack.metrics.minW, h: pack.metrics.minH }, area)
        let at = opts.at
        if (!at && opts.parent) {
          const owner = s.windows.find((w) => w.id === opts.parent)
          at = wm.centerOver(size, owner ?? area, area)
        }
        if (!at) at = wm.cascade(wmOf(s), size, area, pack.metrics.cascade)
        const id = winId()
        const win: Omit<WinState, "z"> = {
          id,
          app,
          title: opts.title ?? skin?.title ?? app,
          x: at.x,
          y: at.y,
          w: size.w,
          h: size.h,
          props,
          parent: opts.parent,
          dialog: opts.dialog,
          resizable: opts.resizable ?? skin?.resizable ?? !opts.dialog,
          createdAt: Date.now(),
        }
        apply((w) => wm.add(w, win))
        if (opts.maximized && pack.behaviour.maximize) get().toggleMaximize(id)
        return id
      },
      close: (id) => apply((w) => wm.close(w, id)),
      focus: (id) => apply((w) => wm.focus(w, id)),
      moveTo(id, x, y) {
        set((s) => ({
          windows: s.windows.map((w) => (w.id === id ? { ...w, ...wm.clampPosition({ ...w, x, y }, area, 24, pack.metrics.titleBar) } : w)),
        }))
      },
      setRect(id, r) {
        set((s) => ({
          windows: s.windows.map((w) => {
            if (w.id !== id) return w
            const size = wm.clampSize({ w: r.w ?? w.w, h: r.h ?? w.h }, { w: pack.metrics.minW, h: pack.metrics.minH }, area)
            return { ...w, x: Math.round(r.x ?? w.x), y: Math.round(r.y ?? w.y), ...size }
          }),
        }))
      },
      minimize: (id) => apply((w) => wm.minimize(w, id)),
      restore: (id) => apply((w) => wm.restore(w, id)),
      activate: (id) => apply((w) => wm.activateFromShelf(w, id, pack.behaviour.minimize === "taskbar")),
      toggleMaximize: (id) => apply((w) => wm.toggleMaximize(w, id, area)),
      toggleShade: (id) => apply((w) => wm.toggleShade(w, id)),
      setProps: (id, patch) => mapProps((w) => (w.id === id ? { ...w, props: { ...w.props, ...patch } } : w)),
      setTitle: (id, title) => mapProps((w) => (w.id === id && w.title !== title ? { ...w, title } : w)),
      setIcon: (key, p) => set((s) => ({ icons: { ...s.icons, [key]: { x: Math.round(p.x), y: Math.round(p.y) } } })),
      setIcons: (map) => set((s) => ({ icons: { ...s.icons, ...map } })),
      forgetIcon: (key) =>
        set((s) => {
          if (!(key in s.icons)) return s
          const { [key]: _gone, ...icons } = s.icons
          return { icons }
        }),
      setWallpaper: (wallpaper) => set({ wallpaper }),
      setSetting: (k, v) => set((s) => ({ settings: { ...s.settings, [k]: v } })),
      setScore: (key, value) => set((s) => ({ scores: { ...s.scores, [key]: value } })),
      bumpBoots: () => set((s) => ({ boots: s.boots + 1 })),
      addRecent: (path) => set((s) => ({ recent: [path, ...(s.recent ?? []).filter((p) => p !== path)].slice(0, 10) })),
      pathMoved(from, to) {
        const re = (p: unknown) => (typeof p === "string" && (p === from || p.startsWith(`${from}/`)) ? to + p.slice(from.length) : p)
        set((s) => ({
          windows: s.windows.map((w) => {
            const path = re(w.props.path)
            const dir = re(w.props.dir)
            return path === w.props.path && dir === w.props.dir ? w : { ...w, props: { ...w.props, path, dir } }
          }),
          icons: Object.fromEntries(Object.entries(s.icons).map(([k, v]) => [re(k) as string, v])),
          wallpaper: s.wallpaper.path ? { ...s.wallpaper, path: re(s.wallpaper.path) as string } : s.wallpaper,
          recent: s.recent?.map((p) => re(p) as string),
        }))
      },
    }
  })
}

/** The persisted part of the store. Dialogs are transient: they're dropped,
 * and focus that sat on one goes back to its owner. */
export function snapshot(s: DeskState): DeskState {
  const windows = s.windows.filter((w) => !w.dialog)
  let focusedId = s.focusedId
  const fw = s.windows.find((w) => w.id === focusedId)
  if (fw?.dialog) focusedId = fw.parent && windows.some((w) => w.id === fw.parent) ? fw.parent : null
  return {
    v: 1,
    id: s.id,
    era: s.era,
    createdAt: s.createdAt,
    savedAt: s.savedAt,
    windows,
    focusedId,
    zTop: s.zTop,
    icons: s.icons,
    wallpaper: s.wallpaper,
    settings: s.settings,
    scores: s.scores,
    boots: s.boots,
    recent: s.recent ?? [],
  }
}

/* ------------------------------ UI store ---------------------------- */

export interface UiState {
  /** Menus each window's app registered, by window id. */
  menus: Record<string, MenuDef[]>
  /** The desktop's own menus (the Finder's, on a Mac). */
  desktopMenus: MenuDef[]
  /** Selected icons on the desktop, by key. */
  selected: string[]
  /** An icon being renamed, by key. */
  renaming: string | null
  /** The open context menu, if any. */
  context: { x: number; y: number; items: MenuEntry[] } | null
  /** Phase of the session. */
  phase: "off" | "boot" | "desk" | "shutdown"
  setMenus(id: string, menus: MenuDef[] | null): void
  setDesktopMenus(m: MenuDef[]): void
  select(keys: string[]): void
  setRenaming(key: string | null): void
  setContext(c: UiState["context"]): void
  setPhase(p: UiState["phase"]): void
}

export type UiStore = StoreApi<UiState>

export function createUiStore(phase: UiState["phase"]): UiStore {
  return createStore<UiState>()((set) => ({
    menus: {},
    desktopMenus: [],
    selected: [],
    renaming: null,
    context: null,
    phase,
    setMenus: (id, menus) =>
      set((s) => {
        if (menus) return { menus: { ...s.menus, [id]: menus } }
        if (!(id in s.menus)) return s
        const { [id]: _gone, ...rest } = s.menus
        return { menus: rest }
      }),
    setDesktopMenus: (desktopMenus) => set({ desktopMenus }),
    select: (selected) => set({ selected }),
    setRenaming: (renaming) => set({ renaming }),
    setContext: (context) => set({ context }),
    setPhase: (phase) => set({ phase }),
  }))
}
