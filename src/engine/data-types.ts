// The plain data the engine keeps and the server reads: a desk's state, and
// what the cross-era file rules need. No imports, so the API's Node build can
// check snapshots against it. types.ts re-exports all of it as part of the
// theme-pack interface.

export type EraId = string
export type AppId = "files" | "text" | "paint" | "minesweeper" | "puzzle" | "display" | "about" | "dialog" | "programs"

export interface Point {
  x: number
  y: number
}
export interface Size {
  w: number
  h: number
}
export interface Rect extends Point, Size {}

/** Behaviour rules: each is a setting the engine supports for any era. */
export interface BehaviourRules {
  /** Where menus live: inside each window (Windows), one bar at the top of
   * the screen that follows the active app (Mac), or a vertical column at
   * the top left (NeXTSTEP). */
  menus: "in-window" | "global-bar" | "vertical-column"
  /** Command vocabulary and shortcut modifier: Windows, Mac or NeXT. */
  dialect: "win" | "mac" | "next"
  /** Overlapping windows, or tiled windows that can't overlap (Windows 1.0). */
  layout: "overlap" | "tiled"
  /** Outline: only a rectangle follows the pointer until release. */
  drag: "outline" | "live"
  resize: "outline" | "live"
  /** edges: any border resizes; grow-box: only the box in the bottom-right corner. */
  resizeHandle: "edges" | "grow-box"
  /** Where a minimized window goes. Shade rolls it up into its title bar. */
  minimize: "taskbar" | "dock" | "icon" | "shade" | "none"
  maximize: boolean
  /** What a double-click on a title bar does. */
  titleDoubleClick: "maximize" | "shade" | "minimize" | "none"
  /** The era's double-click interval, also used for double-taps. */
  doubleClickMs: number
  /** Zoom rectangles when a window opens (System 1), a scale, or nothing. */
  openAnimation: "zoom-rects" | "scale" | "none"
  /** Minimize animation; genie needs effects on, and falls back to scale. */
  minimizeAnimation: "genie" | "scale" | "caption" | "none"
  /** Menus open on click; with this set, press-drag-release works too. */
  pressDragMenus: boolean
  /** Desktop icon grid and where new icons are placed first. */
  iconGrid: { w: number; h: number; origin: "top-left" | "top-right"; flow: "column" | "row"; margin: number }
  /** Show or hide file extensions, or squeeze names into 8.3 (Windows 3.1). */
  extensions: "hide-known" | "show" | "8.3"
  /** How a folder opens: in its own window (spatial) or in place (browse). */
  folders: "spatial" | "browse"
  /** Ask before shutting down (Windows asks; the Macs just do it). */
  confirmShutdown: boolean
  /**
   * Icons on the desktop: the shared Desktop folder's files and the era's
   * special icons. Windows 3.1 and NeXTSTEP kept the desktop bare, and their
   * files live in File Manager or the File Viewer. Defaults to true.
   */
  desktopIcons?: boolean
}

export interface WinState {
  id: string
  app: AppId
  title: string
  x: number
  y: number
  w: number
  h: number
  z: number
  minimized?: boolean
  maximized?: boolean
  shaded?: boolean
  restore?: Rect | null
  /** Modal owner: while this window is open, the owner can't take focus. */
  parent?: string
  dialog?: boolean
  resizable?: boolean
  /** App state, JSON only. Saved with the desk, so drafts survive a close. */
  props: Record<string, unknown>
  createdAt: number
}

export interface WallpaperRef {
  /** A pack wallpaper id, or 'file' with a picture path from the volume. */
  id: string
  path?: string
  mode?: "tile" | "center" | "stretch"
}

export interface DeskSettings {
  sound: boolean
  /** Visual effects: auto decides from the device. */
  effects: "auto" | "on" | "off"
  /** Skip the boot screens (the startup sound still plays). */
  skipBoot: boolean
}

export interface DeskState {
  v: 1
  id: string
  era: EraId
  createdAt: number
  savedAt: number
  windows: WinState[]
  focusedId: string | null
  zTop: number
  /** Icon positions on this era's desktop, keyed by volume path or '@special'. */
  icons: Record<string, Point>
  wallpaper: WallpaperRef
  settings: DeskSettings
  scores: Record<string, unknown>
  boots: number
  /** Documents opened lately, newest first (Start > Documents, the Apple menu). */
  recent?: string[]
}

export type FileKind = "folder" | "text" | "picture" | "unknown"
