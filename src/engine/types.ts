// The theme-pack interface: the one contract between the shell engine, the
// eras and the apps. A theme pack is data (screen, behaviour rules, metrics,
// vocabulary, icons, sounds, wallpapers, paint palette) plus a few components
// (window chrome, top bar, shelf, boot and shutdown). Packs and apps import
// only from src/engine, never from each other, so adding an era never touches
// another era's code.
import type { ComponentType, ReactNode } from "react"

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
export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

/* ------------------------------------------------------------------ */
/* Behaviour rules: each is a setting the engine supports for any era. */
/* ------------------------------------------------------------------ */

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

/* ------------------------- Menus as data -------------------------- */

export interface Shortcut {
  /** 'S', 'F2', 'Delete' */
  key: string
  /** Ctrl on Windows, Command on Mac and NeXT */
  mod?: boolean
  shift?: boolean
  alt?: boolean
}
export interface MenuItemDef {
  kind?: "item"
  id: string
  /** '&' marks the Windows mnemonic: 'E&xit' */
  label: string
  icon?: string
  shortcut?: Shortcut
  disabled?: boolean
  checked?: boolean
  radio?: boolean
  /** The command a double-click would run; Windows shows it bold. */
  default?: boolean
  onSelect: () => void
}
export interface MenuSeparator {
  kind: "separator"
}
export interface SubmenuDef {
  kind: "submenu"
  id: string
  label: string
  icon?: string
  items: MenuEntry[]
  disabled?: boolean
}
export type MenuEntry = MenuItemDef | MenuSeparator | SubmenuDef
export interface MenuDef {
  id: string
  label: string
  /** Shown instead of the label (the system menu slot on the Macs). */
  icon?: string
  items: MenuEntry[]
  /** A command in the bar itself, with no menu behind it (NeXT's Hide and Quit). */
  onSelect?: () => void
  disabled?: boolean
}

/* ------------------------- Windows ------------------------------- */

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

/* ------------------------- Files ---------------------------------- */

export type FileKind = "folder" | "text" | "picture" | "unknown"
export interface Entry {
  name: string
  path: string
  kind: FileKind
  size: number
  mtime: number
}

/* ------------------------- Sounds --------------------------------- */

/** A sound is a recipe composed with Web Audio, rendered once, lazily. */
export interface SoundRecipe {
  duration: number
  render: (ctx: OfflineAudioContext) => void
}
export type SoundEvent =
  | "startup"
  | "shutdown"
  | "click"
  | "open"
  | "close"
  | "minimize"
  | "restore"
  | "error"
  | "alert"
  | "menu"
  | "trash"
  | "empty-trash"
  | "win"
  | "lose"

/* ------------------------- Pack components ------------------------ */

export type ResizeEdge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw"

export interface FrameProps {
  win: WinState
  active: boolean
  title: string
  icon?: string
  canMinimize: boolean
  canMaximize: boolean
  canResize: boolean
  /** The window's menu bar, when menus are in-window. */
  menubar?: ReactNode
  children: ReactNode
  onClose: () => void
  onMinimize: () => void
  onMaximize: () => void
  onShade: () => void
  /** Spread on the title bar: it becomes the drag handle. */
  dragHandle: Record<string, unknown>
  /** Spread on a resize grip for one edge or corner. */
  resizeHandle: (edge: ResizeEdge) => Record<string, unknown>
}

export interface TopBarProps {
  /** The menus of the active app, or the desktop's when no window is active. */
  menus: MenuDef[]
  /** The system menu: the slot at the far left. */
  systemMenu: MenuDef
  appName: string
  /** A dialog is in front: `menus` arrive dimmed, and the pack dims its own slots to match. */
  modal?: boolean
  renderMenubar: (menus: MenuDef[], opts?: { orientation?: "horizontal" | "vertical"; className?: string }) => ReactNode
  clock: string
  sound: boolean
  onToggleSound: () => void
}

export interface ShelfItem {
  id: string
  /** The window's app: a dock groups windows under their app's icon. */
  app: AppId
  title: string
  icon: string
  active: boolean
  minimized: boolean
}
export interface ShelfProps {
  items: ShelfItem[]
  onActivate: (id: string) => void
  onLaunch: (app: AppId, props?: Record<string, unknown>) => void
  renderMenu: (menu: MenuDef, trigger: (props: Record<string, unknown>) => ReactNode, opts?: { side?: "top" | "bottom" | "right" }) => ReactNode
  systemMenu: MenuDef
  clock: string
  sound: boolean
  onToggleSound: () => void
  icon: (id: string) => string
  /** Refs the engine uses as minimize targets, by window id. */
  registerTarget: (id: string, el: HTMLElement | null) => void
}

export interface BootProps {
  /** The first boot of a desk plays the full sequence, later ones a quick one. */
  mode: "full" | "quick"
  /** Call when the sequence finishes or the visitor skips it. */
  onDone: () => void
  playSound: (e: SoundEvent) => void
  reducedMotion: boolean
}
export interface ShutdownProps {
  onDone: () => void
  playSound: (e: SoundEvent) => void
  reducedMotion: boolean
}

export interface IconSpec {
  /** An SVG drawn on the era's pixel grid. */
  svg: string
  w: number
  h: number
}

export interface WallpaperDef {
  id: string
  name: string
  /** CSS background for the desktop: colours, patterns or a generated image. */
  css: (size: Size) => Promise<string> | string
  /** Generated at runtime and excluded from the pack-size budget. */
  heavy?: boolean
}

export interface AppSkin {
  title: string
  icon: string
  /** Default window size in screen pixels. */
  size: Size
  /** False for fixed-size windows (a game board, a control panel). */
  resizable?: boolean
  /** A property sheet: fixed size, Close only (no Minimize or Maximize), still on the taskbar. */
  sheet?: boolean
  /**
   * Under a screen-level bar, an app with no menus of its own still takes the
   * bar, showing only its name (Aqua's System Preferences). Without it the
   * desktop's menus stay up, as they did for System 1's desk accessories.
   */
  ownsBar?: boolean
  /** Era options for the app (paint tools, game look, open dialog style). */
  options?: Record<string, unknown>
}

export interface SpecialIcon {
  key: string
  label: string
  icon: string
  open: { app: AppId; props?: Record<string, unknown> }
  /** The trash accepts drops; so does a folder. */
  drop?: "trash" | "folder"
  path?: string
  /** A fixed home on the desktop (the Mac's disk top-right, its Trash bottom-right). */
  at?: Point
}

export interface ThemePack {
  id: EraId
  /** Root class that scopes this pack's CSS. */
  className: string
  screen: { width: number; height: number; pixelated: boolean; letterbox: string }
  /** Insets of the area windows may use (a menu bar above, a taskbar below). */
  workArea: Insets
  behaviour: BehaviourRules
  metrics: {
    titleBar: number
    minW: number
    minH: number
    cascade: number
    /** Menu placement: offsets of drop-downs from the bar, and of submenus from their item. */
    menu?: { sideOffset?: number; alignOffset?: number; subSideOffset?: number; subAlignOffset?: number }
  }
  vocab: {
    /** The desktop's own app, named in the global menu bar: 'Finder'. */
    desktopApp: string
    disk: string
    trash: string
    folder: string
    /** The name a new folder gets ('untitled folder' in Aqua), not the command's label. */
    newFolder: string
    newText: string
    untitledText: string
    untitledPicture: string
    shutDown: string
    computer: string
  }
  apps: Partial<Record<AppId, AppSkin>>
  icons: Record<string, IconSpec>
  /** The icon id each file kind uses in this era. */
  fileIcons: Record<FileKind, string>
  sounds: Partial<Record<SoundEvent, SoundRecipe>>
  wallpapers: WallpaperDef[]
  defaultWallpaper: WallpaperRef
  special: SpecialIcon[]
  /** The palette paint apps quantise to; null means full colour. */
  paint: { palette: string[] | null; dither: "atkinson" | "bayer" | "none"; newSize: Size }
  components: {
    WindowFrame: ComponentType<FrameProps>
    TopBar?: ComponentType<TopBarProps>
    Shelf?: ComponentType<ShelfProps>
    Boot: ComponentType<BootProps>
    Shutdown: ComponentType<ShutdownProps>
  }
  /** The system menu: the Start menu's contents, or the Apple-menu slot's. */
  systemMenu: (api: SystemMenuApi) => MenuDef
  /**
   * The desktop's own menus in a global menu bar (the Finder's). They show
   * when no window is active, and over a folder window, acting on `view`:
   * the desktop's commands or the front folder window's.
   */
  desktopMenus?: (eng: import("./engine").Engine, view: import("./engine").DesktopCommands) => MenuDef[]
  /** How the clock in the taskbar or menu bar reads: '3:27 PM'. */
  clock?: (d: Date) => string
  /**
   * Apps the era runs at every boot when none of their windows is open: the
   * shell itself, such as Windows 3.1's Program Manager or NeXTSTEP's File
   * Viewer.
   */
  startup?: { app: AppId; props?: Record<string, unknown>; at?: Point; size?: Size }[]
  /** Optional overrides of the engine's minimize and restore animations. */
  animations?: {
    minimize?: (el: HTMLElement, to: Rect | null, opts: AnimOpts) => Promise<void>
    restore?: (el: HTMLElement, from: Rect | null, opts: AnimOpts) => Promise<void>
  }
}
export interface AnimOpts {
  effects: boolean
  reduced: boolean
}

export interface SystemMenuApi {
  launch: (app: AppId, props?: Record<string, unknown>) => void
  shutDown: () => void
  openPath: (path: string) => void
  about: () => void
  recent: { name: string; path: string }[]
}

/** A pack's manifest: enough for the timeline, plus a lazy loader. */
export interface PackManifest {
  id: EraId
  route: string
  name: string
  maker: string
  year: number
  tier: 1 | 2 | 3
  /** One line on why this era matters, for the timeline's placard. */
  blurb: string
  screen: Size
  /** Colours for the sleeping preview before the pack loads. */
  swatch: { desktop: string; chrome: string }
  /** A still of the desk a visitor gets the first time they open the era, at
   *  its own resolution, rendered by scripts/posters.mjs into the pack's folder.
   *  The timeline shows it while the exhibit sleeps. */
  poster: string
  /** An emulator elsewhere that runs the real system. Only ever a link out:
   *  nothing of theirs is embedded or fetched. */
  realThing?: { by: string; url: string }
  load: () => Promise<{ default: ThemePack }>
}
