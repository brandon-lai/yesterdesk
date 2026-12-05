// What a pack may say about each shared app: part of the theme-pack
// interface. Apps read these from pack.apps[id].options; packs write them
// with `satisfies`. Every field is optional, with a sensible default.

import type { AppId } from "./types"

export interface DialogOptions {
  /**
   * Where alerts appear: centred on the screen, in its upper third (the
   * Macs), over their window, or as a sheet hanging from their window's
   * title bar (Mac OS X). A sheet with no window to hang from goes in the
   * upper third.
   */
  place?: "screen" | "upper-third" | "parent" | "sheet"
  labels?: Partial<Record<"lookIn" | "fileName" | "saveAs" | "fileType" | "open" | "save" | "cancel" | "up" | "textType" | "pictureType" | "anyType", string>>
  /** Open dialogs with a name field (Windows) or without one (the Macs). */
  nameOnOpen?: boolean
  /**
   * The Open and Save layout. Left out: a "Look in" folder menu over one
   * list (Windows 95 onwards, and the Macs). "win31": File Name over the
   * files that match its pattern, Directories over the path as a tree, the
   * type and the drive below, OK and Cancel down the right.
   */
  layout?: "win31"
  /** Windows button mnemonics: Yes becomes &Yes. */
  mnemonics?: boolean
  shutdown?: {
    prompt: string
    icon?: string
    style: "radios" | "buttons" | "confirm"
    choices: { id: "shutdown" | "restart"; label: string; icon?: string }[]
    ok?: string
    cancel?: string
  }
  shutdownSize?: { w: number; h: number }
}

export interface TextOptions {
  /** The window title: "{doc} - {app}" (Windows 95), "{app} - {doc}" (Windows 3.1), "{doc}" (the Macs). */
  titleFormat?: string
  /** The name of a new document. */
  untitled?: string
  /** Notepad's menus, a Mac editor's, or NeXT's Document menu. */
  menus?: "notepad" | "mac" | "next"
  /** Word wrap: on, off (Notepad's default), or always on with no menu item (the Macs). */
  wrap?: "on" | "off" | "always"
  /** Asked when closing unsaved work; "{doc}" is the document's name. Buttons: save, discard, cancel. */
  savePrompt?: { message: string; detail?: string; buttons: [string, string, string]; icon?: "warning" | "question" | "info" }
  /** How Time/Date (F5) writes the time. */
  timeDate?: boolean
}

/** How a folder window shows its contents; "browser" is NeXT's columns, "tiles" XP's large icons with their type and size. */
export type FolderView = "icons" | "list" | "details" | "browser" | "tiles"

export interface FilesOptions {
  /** Windows 95's My Computer: a root of drives, plus Control Panel. */
  computer?: { label: string; drive: string; controlPanel?: string }
  /** A status bar: Explorer's item count and size, or File Manager's free space and file total. */
  statusBar?: boolean | "manager"
  /** The menu labels of the view modes. */
  views?: ("icons" | "small" | "list" | "details")[]
  /** Window chrome inside the window: a toolbar of the folder's path. */
  header?: "none" | "path" | "toolbar" | "mac-info"
  /** The Mac's window header: "5 items   120K in disk   280K available", or one line: "5 items, 1.2 GB available" (Mac OS X). */
  diskInfo?: boolean | "line"
  /**
   * The disks of the era, in bytes, smallest first. The free space shown is
   * the room left on the first that holds the visitor's files with a quarter
   * to spare, never more than the browser will store; without this, the
   * browser's own figure, which no 1984 Finder could have printed.
   */
  disks?: number[]
  /** What the era's own system and apps take on its disk, in bytes, counted as used alongside the visitor's files. */
  diskSystem?: number
  /** The Type column's words: "Text Document", "File Folder". */
  types?: Partial<Record<"folder" | "text" | "picture" | "unknown", string>>
  /** Explorer's title: "Exploring - {dir}", or File Manager's "File Manager - [{path}\\*.*]" ({path} is C:\\DOCS). */
  exploring?: string
  /** File Manager's drive bar, in place of Explorer's pane headings: the drive's label, "C: [YESTERDISK]". */
  driveBar?: string
  /** Applications shown as icons in a folder (System 1's disk held MacPaint): folder path to app ids. */
  apps?: Record<string, AppId[]>
  /** The view a folder opens in. */
  defaultView?: FolderView
  /** The view modes a folder offers, in menu order, with the era's names: { browser: "Browser", icons: "Icon" }. */
  viewNames?: Partial<Record<FolderView, string>>
  /** NeXT's shelf: folders kept above the browser, one click away. */
  shelf?: string[]
  /** Title the window with the folder's path (/me/Documents) instead of its name. */
  titlePath?: boolean
  /**
   * XP's folder window. `toolbar`: Back, Forward, Up, Folders (the folder
   * tree in place of the task pane) and Views. `address`: the folder's path,
   * which takes a typed path and Go. `tasks`: the pane down the left, with
   * tasks for the selection, other places and details. The pack draws the
   * pictures: tb-back, tb-forward, tb-up, tb-folders, tb-views, go,
   * tp-collapse, tp-expand, task-new-folder, task-rename and task-delete.
   */
  chrome?: { toolbar?: boolean; address?: boolean; tasks?: boolean }
}

export interface PaintOptions {
  /** The size of a new picture, in pixels. */
  newSize?: { w: number; h: number }
  /** The palette shown, as hex colours; the first two are the default ink and paper. */
  palette?: string[]
  /** MacPaint's 8x8 fill patterns (1-bit rows, top to bottom), instead of colours. */
  patterns?: number[][]
  /** The tool box, in order. */
  tools?: PaintTool[]
  /** Windows' option box under the tools: outline, outline and fill, or fill, for the shape tools. */
  fillStyles?: boolean
  /** How many steps Undo goes back (Windows 95 Paint kept three, MacPaint one). */
  undo?: number
  /** File menu items that set the picture as the wallpaper. */
  setAsWallpaper?: boolean
  /** The window title: "{doc} - {app}" (Windows 95), "{doc}" (the Macs). */
  titleFormat?: string
  /** The era's names for the tools, shown in tooltips and read by screen readers. */
  toolNames?: Partial<Record<PaintTool, string>>
  /** Asked when closing unsaved work; "{doc}" is the picture's name. Buttons: save, discard, cancel. */
  savePrompt?: TextOptions["savePrompt"]
}

export type PaintTool = "pencil" | "brush" | "eraser" | "line" | "rect" | "frect" | "rrect" | "ellipse" | "fellipse" | "fill" | "spray" | "text" | "select" | "picker"

export interface MinesOptions {
  /** The smiley and LED counters (Windows), or a plainer header. */
  face?: boolean
  levels?: { id: string; label: string; w: number; h: number; mines: number }[]
}

export interface PuzzleOptions {
  /** Tiles across (and down): 4 is the 15-puzzle. */
  size?: number
  /** One tile's side, in screen pixels. The look comes from the pack's CSS (--pz-* properties). */
  tile?: number
  /** A line under the board counting moves (the Macs' desk accessory had none). */
  status?: boolean
}

export interface DisplayOptions {
  /** The control panel's title and wording. */
  title?: string
  /** A drawn monitor around the preview (Windows 95 and XP). */
  previewMonitor?: boolean
  /** Windows waits for OK or Apply; a Mac control panel changes the desktop as you click. */
  apply?: "buttons" | "live"
  /** How a picture wallpaper may sit: Tile and Center in Windows 95; Stretch from XP. */
  modes?: ("tile" | "center" | "stretch")[]
  /** Pictures as wallpaper (Browse and the placement choices); false where the desktop was a pattern only (System 1). */
  pictures?: boolean
  /** The property sheet's tab label. */
  tab?: string
  labels?: Partial<Record<"wallpaper" | "display" | "browse" | "tile" | "center" | "stretch" | "ok" | "cancel" | "apply" | "none", string>>
}

export interface AboutOptions {
  /** A picture across the top, drawn for the era: a CSS background for a box of that size. */
  banner?: { h: number; css: (w: number, h: number) => Promise<string> }
  /** The line under the name; "{era}" and "{year}" fill in. */
  caption?: string
  labels?: Partial<Record<"ok" | "credits" | "storage" | "kept" | "mayClear", string>>
}

export interface ProgramItem {
  id: string
  label: string
  icon: string
  app: AppId
  props?: Record<string, unknown>
  /** Bring its window forward instead of opening a second one (File Manager, Control Panel). */
  single?: boolean
}

export interface ProgramsOptions {
  /** The program groups, in order: each a small window of icons inside Program Manager. */
  groups?: { id: string; title: string; items: ProgramItem[] }[]
  /** Where each group starts, in the workspace's pixels; a group not listed starts minimized. */
  initial?: Record<string, { x: number; y: number; w: number; h: number }>
  /** The icon of a minimized group. */
  groupIcon?: string
}
