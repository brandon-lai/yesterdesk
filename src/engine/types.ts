// The theme-pack interface: the one contract between the shell engine, the
// eras and the apps. A theme pack is data (screen, behaviour rules, metrics,
// vocabulary, icons, sounds, wallpapers, paint palette) plus a few components
// (window chrome, top bar, shelf, boot and shutdown). Packs and apps import
// only from src/engine, never from each other, so adding an era never touches
// another era's code.
import type { ComponentType, ReactNode } from "react"
import type { EraId, AppId, Point, Size, Rect, BehaviourRules, WinState, WallpaperRef, FileKind } from "./data-types"

export type { EraId, AppId, Point, Size, Rect, BehaviourRules, WinState, WallpaperRef, DeskSettings, DeskState, FileKind } from "./data-types"

export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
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
  /** Steps in from the left, for a list that draws a hierarchy (XP's Address list). */
  indent?: number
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

/* ------------------------- Files ---------------------------------- */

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
  /** Tuning for the CRT glow, one of the optional effects; the engine's defaults otherwise. */
  crt?: Partial<CrtSettings>
  /** Optional overrides of the engine's minimize and restore animations. */
  animations?: {
    minimize?: (el: HTMLElement, to: Rect | null, opts: AnimOpts) => Promise<void>
    restore?: (el: HTMLElement, from: Rect | null, opts: AnimOpts) => Promise<void>
  }
}
/** How the era's tube draws when effects are on (src/engine/Screen.tsx). */
export interface CrtSettings {
  /** How much light the bright parts spread into the dark beside them. */
  bloom: number
  /** How dark the gap between scan lines is, 0 to 1. */
  lines: number
  /** The light the screen throws into the room around it. */
  glow: string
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
