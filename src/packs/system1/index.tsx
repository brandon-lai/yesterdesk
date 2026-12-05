// Mac System 1, as a theme pack: a 512×342 1-bit screen, one menu bar at the
// top that follows the active window, windows with a close box and a grow
// box, zoom rectangles when a window opens, and the Finder's spatial folders.
// Everything here is drawn or composed for Yesterdesk; no Apple artwork,
// font, sound or mark is used.
import "./system1.css"
import type { AboutOptions, DialogOptions, DisplayOptions, FilesOptions, PaintOptions, PuzzleOptions, TextOptions } from "../../engine/app-options"
import type { DesktopCommands, Engine } from "../../engine/engine"
import { Px, svgUrl, tileUrl } from "../../engine/pixelart"
import type { MenuDef, ThemePack } from "../../engine/types"
import { Boot, Frame, Shutdown, TopBar } from "./components"
import icons, { K, W } from "./icons"
import sounds from "./sounds"
import { wallpapers } from "./wallpapers"

/* ----- Chrome glyphs, drawn once and handed to system1.css as variables ----- */

const rows = (s: string) => s.trim().split(/\s+/)

/** The scroll arrows: hollow, filled black while pressed. Drawn pointing up, then turned. */
const ARROW_UP = rows(`
.....#.....
....#o#....
...#ooo#...
..#ooooo#..
.#ooooooo#.
####ooo####
...#ooo#...
...#ooo#...
...#####...`)

function turn(art: string[], dir: "up" | "down" | "left" | "right"): string[] {
  const h = art.length
  const w = art[0].length
  if (dir === "up") return art
  if (dir === "down") return [...art].reverse()
  const out: string[] = []
  for (let x = 0; x < w; x++) {
    let line = ""
    for (let y = 0; y < h; y++) line += dir === "left" ? art[y][x] : art[h - 1 - y][w - 1 - x]
    out.push(line)
  }
  return out
}

/** One 16×16 scroll-bar button: its arrow, and the lines that close it off from the track. */
function scrollButton(dir: "up" | "down" | "left" | "right", pressed: boolean): string {
  const p = new Px(16, 16)
  p.rect(0, 0, 16, 16, W)
  const art = turn(ARROW_UP, dir).map((r) => (pressed ? r.replace(/o/g, "#") : r))
  const aw = art[0].length
  const ah = art.length
  if (dir === "up" || dir === "down") {
    p.vline(0, 0, 16, K)
    p.hline(0, dir === "up" ? 15 : 0, 16, K)
    p.stamp(Math.floor((17 - aw) / 2), Math.floor((16 - ah) / 2) + (dir === "up" ? 0 : 1), art, { "#": K, o: W })
  } else {
    p.hline(0, 0, 16, K)
    p.vline(dir === "left" ? 15 : 0, 0, 16, K)
    p.stamp(Math.floor((16 - aw) / 2) + (dir === "left" ? 0 : 1), Math.floor((17 - ah) / 2), art, { "#": K, o: W })
  }
  return svgUrl(p.svg())
}

/** The grow box: two overlapping squares in the window's corner. */
function growBox(): string {
  const p = new Px(16, 16)
  p.rect(0, 0, 16, 16, W)
  p.hline(0, 0, 16, K).vline(0, 0, 16, K)
  p.frame(3, 3, 7, 7, K)
  p.box(5, 5, 8, 8, W, K)
  return svgUrl(p.svg())
}

/** The close box, and the star it shows while held down. */
function closeBox(pressed: boolean): string {
  const p = new Px(13, 13)
  p.rect(0, 0, 13, 13, W)
  p.frame(1, 1, 11, 11, K)
  if (pressed) {
    p.line(3, 3, 9, 9, K).line(9, 3, 3, 9, K)
    p.hline(3, 6, 7, K).vline(6, 3, 7, K)
  }
  return svgUrl(p.svg())
}

const CHECK = rows(`
......#
.....##
#...##.
##.##..
.###...
..#....`)
const RADIO = (on: boolean) => {
  const p = new Px(12, 12)
  p.ellipse(6, 6, 5.5, 5.5, W, K)
  if (on) p.ellipse(6, 6, 2.5, 2.5, K)
  return svgUrl(p.svg())
}
const CHECKBOX = (on: boolean) => {
  const p = new Px(12, 12)
  p.box(0, 0, 12, 12, W, K)
  if (on) p.line(2, 2, 9, 9, K).line(9, 2, 2, 9, K)
  return svgUrl(p.svg())
}
const ARROW = rows(`
#....
##...
###..
####.
#####
####.
###..
##...
#....`)
const CHECKER = ["#.", ".#"]

/** MacPaint's cursors are its tool pictures, with the hotspot where each one works. */
const TOOL_CURSORS: Record<string, [number, number]> = { pencil: [4, 13], fill: [13, 14], spray: [2, 2], brush: [4, 12] }

const glyphCss = `.s1{
--s1-gray:${tileUrl(CHECKER, K, W)};
--s1-dots:${tileUrl(CHECKER, K)};
--s1-dots-w:${tileUrl(CHECKER, W)};
--s1-check:${tileUrl(CHECK, K)};
--s1-check-w:${tileUrl(CHECK, W)};
--s1-arrow:${tileUrl(ARROW, K)};
--s1-arrow-w:${tileUrl(ARROW, W)};
--s1-radio:${RADIO(false)};
--s1-radio-on:${RADIO(true)};
--s1-checkbox:${CHECKBOX(false)};
--s1-checkbox-on:${CHECKBOX(true)};
--s1-grow:${growBox()};
--s1-close:${closeBox(false)};
--s1-close-on:${closeBox(true)};
${(["up", "down", "left", "right"] as const).map((d) => `--s1-sb-${d}:${scrollButton(d, false)};--s1-sb-${d}-on:${scrollButton(d, true)};`).join("\n")}
${Object.entries(TOOL_CURSORS).map(([t, [x, y]]) => `--s1-cur-${t}:${svgUrl(icons[`paint-${t}`].svg)} ${x} ${y}, crosshair;`).join("\n")}
}`
if (typeof document !== "undefined" && !document.getElementById("s1-glyphs")) {
  const style = document.createElement("style")
  style.id = "s1-glyphs"
  style.textContent = glyphCss
  document.head.appendChild(style)
}

/* ----- MacPaint's pattern palette: 32 of our own, 8×8, top row first ----- */

const x4 = (r: number[]) => [...r, ...r, ...r, ...r]
const x2 = (r: number[]) => [...r, ...r]
const PATTERNS: number[][] = [
  x4([0xff, 0xff]),
  x4([0x00, 0x00]),
  x4([0xaa, 0x55]),
  x2([0x88, 0x00, 0x22, 0x00]),
  x2([0x77, 0xff, 0xdd, 0xff]),
  [0x80, 0, 0, 0, 0x08, 0, 0, 0],
  x4([0xff, 0x00]),
  Array(8).fill(0xaa),
  x2([0xff, 0, 0, 0]),
  Array(8).fill(0x88),
  x2([0x11, 0x22, 0x44, 0x88]),
  x2([0x88, 0x44, 0x22, 0x11]),
  x2([0x33, 0x66, 0xcc, 0x99]),
  x2([0xcc, 0x66, 0x33, 0x99]),
  [0xff, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80],
  x2([0xff, 0x88, 0x88, 0x88]),
  [0x18, 0x24, 0x42, 0x81, 0x81, 0x42, 0x24, 0x18],
  [0xff, 0x80, 0x80, 0x80, 0xff, 0x08, 0x08, 0x08],
  [0, 0x10, 0x10, 0x7c, 0x10, 0x10, 0, 0],
  x2([0x18, 0x24, 0xc3, 0]),
  [0xf0, 0xf0, 0xf0, 0xf0, 0x0f, 0x0f, 0x0f, 0x0f],
  [0x3c, 0x42, 0x81, 0x81, 0x81, 0x81, 0x42, 0x3c],
  [0x11, 0x22, 0x44, 0x88, 0x88, 0x44, 0x22, 0x11],
  [0, 0x81, 0x42, 0x24, 0x18, 0, 0, 0],
  [0x80, 0xc0, 0xe0, 0xf0, 0xf8, 0xfc, 0xfe, 0xff],
  [0, 0x18, 0x3c, 0x3c, 0x18, 0, 0, 0],
  Array(8).fill(0xcc),
  x2([0xff, 0xff, 0, 0]),
  [0xc0, 0xc0, 0x30, 0x30, 0x0c, 0x0c, 0x03, 0x03],
  [0x80, 0, 0, 0, 0, 0, 0, 0],
  [0x7f, 0xff, 0xff, 0xff, 0xf7, 0xff, 0xff, 0xff],
  x4([0xee, 0xbb]),
]

/* ------------------------------ The Finder's menus ------------------------------ */

function finderMenus(eng: Engine, view: DesktopCommands): MenuDef[] {
  const sel = view.selection()
  const v = view.view
  const sortBy = (by: "name" | "type" | "size" | "date") => () => {
    v?.set("details")
    view.arrange(by)
  }
  return [
    {
      id: "file",
      label: "File",
      items: [
        { id: "open", label: "Open", shortcut: { key: "O", mod: true }, disabled: !sel.length, onSelect: () => view.open() },
        { id: "new-folder", label: "New Folder", shortcut: { key: "N", mod: true }, onSelect: () => view.newFolder() },
        { id: "close", label: "Close", shortcut: { key: "W", mod: true }, disabled: !view.close, onSelect: () => view.close?.() },
        { kind: "separator" },
        { id: "trash", label: "Move to Trash", disabled: !sel.length, onSelect: () => view.trash() },
        { id: "rename", label: "Rename", disabled: sel.length !== 1, onSelect: () => view.rename() },
      ],
    },
    {
      id: "edit",
      label: "Edit",
      items: [
        { id: "undo", label: "Undo", shortcut: { key: "Z", mod: true }, disabled: true, onSelect: () => {} },
        { kind: "separator" },
        { id: "cut", label: "Cut", shortcut: { key: "X", mod: true }, disabled: true, onSelect: () => {} },
        { id: "copy", label: "Copy", shortcut: { key: "C", mod: true }, disabled: true, onSelect: () => {} },
        { id: "paste", label: "Paste", shortcut: { key: "V", mod: true }, disabled: true, onSelect: () => {} },
        { id: "clear", label: "Clear", disabled: true, onSelect: () => {} },
        { id: "select-all", label: "Select All", shortcut: { key: "A", mod: true }, onSelect: () => view.selectAll() },
      ],
    },
    {
      id: "view",
      label: "View",
      items: [
        { id: "by-icon", label: "by Icon", radio: true, checked: v?.current === "icons", disabled: !v, onSelect: () => v?.set("icons") },
        { id: "by-small", label: "by Small Icon", radio: true, checked: v?.current === "list", disabled: !v, onSelect: () => v?.set("list") },
        { id: "by-name", label: "by Name", radio: true, checked: v?.current === "details", disabled: !v, onSelect: sortBy("name") },
        { id: "by-date", label: "by Date", disabled: !v, onSelect: sortBy("date") },
        { id: "by-size", label: "by Size", disabled: !v, onSelect: sortBy("size") },
        { id: "by-kind", label: "by Kind", disabled: !v, onSelect: sortBy("type") },
      ],
    },
    {
      id: "special",
      label: "Special",
      items: [
        { id: "clean-up", label: "Clean Up", onSelect: () => view.cleanUp() },
        { id: "empty-trash", label: "Empty Trash", onSelect: () => void eng.emptyTrash() },
        { kind: "separator" },
        // The era had no Shut Down here (you ejected the disk and switched off); ours ends the session.
        { id: "shut-down", label: "Shut Down", onSelect: () => eng.shutDown() },
      ],
    },
  ]
}

/* ------------------------------ The pack ------------------------------ */

const pack: ThemePack = {
  id: "system1",
  className: "s1",
  screen: { width: 512, height: 342, pixelated: true, letterbox: "var(--room)" },
  workArea: { top: 20, right: 0, bottom: 0, left: 0 },
  behaviour: {
    menus: "global-bar",
    dialect: "mac",
    layout: "overlap",
    drag: "outline",
    resize: "outline",
    resizeHandle: "grow-box",
    minimize: "none",
    maximize: false,
    titleDoubleClick: "none",
    doubleClickMs: 500,
    openAnimation: "zoom-rects",
    minimizeAnimation: "none",
    pressDragMenus: true,
    iconGrid: { w: 72, h: 56, origin: "top-right", flow: "column", margin: 4 },
    extensions: "hide-known",
    folders: "spatial",
    confirmShutdown: false,
  },
  metrics: { titleBar: 19, minW: 96, minH: 64, cascade: 20, menu: { sideOffset: 0, alignOffset: 0, subSideOffset: -1, subAlignOffset: -1 } },
  vocab: {
    desktopApp: "Finder",
    disk: "Yesterdisk",
    trash: "Trash",
    folder: "Folder",
    newFolder: "New Folder",
    newText: "Note",
    untitledText: "Untitled",
    untitledPicture: "Untitled",
    shutDown: "Shut Down",
    computer: "Yesterdisk",
  },
  apps: {
    files: {
      title: "Finder",
      icon: "folder",
      size: { w: 300, h: 170 },
      options: {
        diskInfo: true,
        // The Mac's 400K floppy, the 800K one, then a 20 MB hard disk.
        disks: [400, 800, 20480].map((k) => k * 1024),
        // The System, the Finder and MacPaint took about half the floppy.
        diskSystem: 200 * 1024,
        header: "mac-info",
        views: ["icons", "list", "details"],
        types: { folder: "folder", text: "Note Pad document", picture: "MacPaint document", unknown: "document" },
        apps: { "/": ["paint", "text"] },
      } satisfies FilesOptions,
    },
    text: {
      title: "Note Pad",
      icon: "app-notepad",
      size: { w: 300, h: 190 },
      options: {
        titleFormat: "{doc}",
        untitled: "Untitled",
        menus: "mac",
        wrap: "always",
        savePrompt: { message: "Save changes to “{doc}” before closing?", buttons: ["Yes", "No", "Cancel"], icon: "warning" },
      } satisfies TextOptions,
    },
    paint: {
      title: "MacPaint",
      icon: "app-paint",
      // MacPaint filled the screen and didn't resize.
      size: { w: 510, h: 320 },
      resizable: false,
      options: {
        newSize: { w: 576, h: 720 },
        palette: [K, W],
        patterns: PATTERNS,
        tools: ["select", "text", "fill", "spray", "brush", "pencil", "line", "eraser", "rect", "frect", "rrect", "ellipse", "fellipse"],
        undo: 1,
        titleFormat: "{doc}",
        toolNames: {
          select: "Selection Rectangle",
          text: "Text",
          fill: "Paint Bucket",
          spray: "Spray Can",
          brush: "Paintbrush",
          pencil: "Pencil",
          line: "Line",
          eraser: "Eraser",
          rect: "Rectangle",
          frect: "Filled Rectangle",
          rrect: "Rounded Rectangle",
          ellipse: "Oval",
          fellipse: "Filled Oval",
        },
        savePrompt: { message: "Save changes to “{doc}” before closing?", buttons: ["Yes", "No", "Cancel"], icon: "warning" },
      } satisfies PaintOptions,
    },
    puzzle: {
      title: "Puzzle",
      icon: "app-puzzle",
      size: { w: 118, h: 130 },
      resizable: false,
      options: { size: 4, tile: 24 } satisfies PuzzleOptions,
    },
    display: {
      title: "Control Panel",
      icon: "control-panel",
      size: { w: 260, h: 180 },
      resizable: false,
      options: { previewMonitor: false, apply: "live", modes: [], pictures: false, labels: { wallpaper: "Desktop Pattern" } } satisfies DisplayOptions,
    },
    about: {
      title: "About Yesterdesk",
      icon: "help",
      size: { w: 320, h: 220 },
      resizable: false,
      options: { caption: "{era}, as it looked in {year}." } satisfies AboutOptions,
    },
    dialog: {
      title: "",
      icon: "",
      size: { w: 320, h: 180 },
      options: { place: "upper-third", nameOnOpen: false, labels: { lookIn: "", saveAs: "Save document as:", up: "Up one folder" } } satisfies DialogOptions,
    },
  },
  icons,
  fileIcons: { folder: "folder", text: "file-text", picture: "file-picture", unknown: "file-unknown" },
  sounds,
  wallpapers,
  defaultWallpaper: { id: "pattern-gray" },
  special: [
    { key: "disk", label: "Yesterdisk", icon: "disk", open: { app: "files", props: { dir: "/" } }, at: { x: 436, y: 24 } },
    { key: "trash", label: "Trash", icon: "trash", drop: "trash", path: "/Trash", open: { app: "files", props: { dir: "/Trash" } }, at: { x: 436, y: 282 } },
  ],
  paint: { palette: [K, W], dither: "atkinson", newSize: { w: 576, h: 720 } },
  components: { WindowFrame: Frame, TopBar, Boot, Shutdown },
  systemMenu: (api) => ({
    id: "system",
    label: "Yesterdesk",
    icon: "sys-mark",
    items: [
      { id: "about", label: "About Yesterdesk…", onSelect: api.about },
      { kind: "separator" },
      { id: "note-pad", label: "Note Pad", onSelect: () => api.launch("text") },
      { id: "puzzle", label: "Puzzle", onSelect: () => api.launch("puzzle") },
      { id: "control-panel", label: "Control Panel", onSelect: () => api.launch("display") },
    ],
  }),
  desktopMenus: finderMenus,
}

export default pack
