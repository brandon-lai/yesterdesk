// Windows 3.1, as a theme pack: data (screen, behaviour rules, metrics, words,
// icons, sounds, wallpapers, palette) plus the frame, the minimized-window
// icons, and the boot and exit screens. Program Manager is the shell: it opens
// at every boot, and closing it ends the session. Everything here is drawn or
// composed for Yesterdesk.
import "./win31.css"
import { Px, svgUrl, tileUrl } from "../../engine/pixelart"
import type { AboutOptions, DialogOptions, DisplayOptions, FilesOptions, MinesOptions, PaintOptions, ProgramsOptions, TextOptions } from "../../engine/app-options"
import type { ThemePack } from "../../engine/types"
import { Boot, Frame, Icons, Shutdown } from "./components"
import icons from "./icons"
import sounds from "./sounds"
import { wallpapers } from "./wallpapers"

/** The 16 colours of the VGA palette, the era's paint box. */
const VGA16 = ["#000000", "#ffffff", "#808080", "#c0c0c0", "#800000", "#ff0000", "#808000", "#ffff00", "#008000", "#00ff00", "#008080", "#00ffff", "#000080", "#0000ff", "#800080", "#ff00ff"]

/* ----- Chrome glyphs, drawn once and handed to win31.css as variables ----- */

const rows = (s: string) => s.trim().split(/\s+/)

/** 3.1's scroll arrows: an arrow with a stem, in a bevelled box ruled in black. */
const ARROW_UP = rows(`
...#...
..###..
.#####.
#######
..###..
..###..
..###..`)
function arrowGlyph(dir: "up" | "down" | "left" | "right", pressed: boolean): string {
  const p = new Px(17, 17)
  p.box(0, 0, 17, 17, "#c0c0c0", "#000000")
  if (pressed) p.hline(1, 1, 15, "#808080").vline(1, 1, 15, "#808080")
  else {
    p.hline(1, 1, 15, "#ffffff").vline(1, 1, 15, "#ffffff").hline(2, 2, 13, "#ffffff").vline(2, 2, 13, "#ffffff")
    p.hline(1, 15, 15, "#808080").vline(15, 1, 15, "#808080").hline(2, 14, 13, "#808080").vline(14, 2, 13, "#808080")
  }
  const o = pressed ? 1 : 0
  ARROW_UP.forEach((r, y) =>
    [...r].forEach((c, x) => {
      if (c !== "#") return
      const [px, py] = dir === "up" ? [x, y] : dir === "down" ? [x, 6 - y] : dir === "left" ? [y, x] : [6 - y, x]
      p.set(5 + px + o, 5 + py + o, "#000000")
    }),
  )
  return svgUrl(p.svg())
}

/** Option buttons: a black ring on white, with a black dot when chosen. */
function radioGlyph(on: boolean): string {
  const p = new Px(12, 12)
  for (let y = 0; y < 12; y++)
    for (let x = 0; x < 12; x++) {
      const d = Math.hypot(x + 0.5 - 6, y + 0.5 - 6)
      if (d < 5.2) p.set(x, y, "#ffffff")
      if (d >= 5.2 && d < 6.1) p.set(x, y, "#000000")
      if (on && d < 2.6) p.set(x, y, "#000000")
    }
  return svgUrl(p.svg())
}

/** File Manager's tree marks a folder that opens with a plus, and one that's open with a minus. */
function treeBox(open: boolean): string {
  const p = new Px(9, 9)
  p.box(0, 0, 9, 9, "#ffffff", "#000000")
  p.hline(2, 4, 5, "#000000")
  if (!open) p.vline(4, 2, 5, "#000000")
  return svgUrl(p.svg())
}

/** The control-menu box's bar: long on a window, short on a document inside one. */
function sysbox(w: number): string {
  const p = new Px(w + 1, 5)
  p.box(0, 0, w, 4, "#ffffff", "#000000")
  p.hline(1, 4, w, "#808080").vline(w, 1, 4, "#808080")
  return svgUrl(p.svg())
}

const CHECK = rows(`
......#
.....##
#...###
##.###.
#####..
.###...
..#....`)
const BULLET = rows(`
.##.
####
####
.##.`)
const ARROW = rows(`
#...
##..
###.
####
###.
##..
#...`)
const CHECKER = ["#.", ".#"]

/** Paintbrush's cursors are its tool pictures, with the hotspot where each one works. */
const TOOL_CURSORS: Record<string, [number, number]> = { pencil: [2, 13], fill: [12, 12], picker: [1, 12], spray: [3, 3] }

const glyphCss = `.w31{
--w31-dither:${tileUrl(CHECKER, "#ffffff", "#c0c0c0")};
--w31-dither-white:${tileUrl(CHECKER, "#ffffff")};
--w31-check:${tileUrl(CHECK, "#000000")};
--w31-check-w:${tileUrl(CHECK, "#ffffff")};
--w31-bullet:${tileUrl(BULLET, "#000000")};
--w31-bullet-w:${tileUrl(BULLET, "#ffffff")};
--w31-arrow:${tileUrl(ARROW, "#000000")};
--w31-arrow-w:${tileUrl(ARROW, "#ffffff")};
--w31-radio:${radioGlyph(false)};
--w31-radio-on:${radioGlyph(true)};
--w31-plus:${treeBox(false)};
--w31-minus:${treeBox(true)};
--w31-sysbox:${sysbox(13)};
--w31-sysbox-doc:${sysbox(9)};
--w31-cap-min:${svgUrl(icons["cap-min"].svg)};
--w31-cap-max:${svgUrl(icons["cap-max"].svg)};
--w31-cap-restore:${svgUrl(icons["cap-restore"].svg)};
${(["up", "down", "left", "right"] as const).map((d) => `--w31-sb-${d}:${arrowGlyph(d, false)};--w31-sb-${d}-on:${arrowGlyph(d, true)};`).join("\n")}
${Object.entries(TOOL_CURSORS).map(([t, [x, y]]) => `--w31-cur-${t}:${svgUrl(icons[`paint-${t}`].svg)} ${x} ${y}, crosshair;`).join("\n")}
}`
if (typeof document !== "undefined" && !document.getElementById("w31-glyphs")) {
  const style = document.createElement("style")
  style.id = "w31-glyphs"
  style.textContent = glyphCss
  document.head.appendChild(style)
}

/* ------------------------------ The pack ------------------------------ */

const pack: ThemePack = {
  id: "win31",
  className: "w31",
  screen: { width: 640, height: 480, pixelated: true, letterbox: "var(--room)" },
  workArea: { top: 0, right: 0, bottom: 0, left: 0 },
  behaviour: {
    menus: "in-window",
    dialect: "win",
    layout: "overlap",
    drag: "outline",
    resize: "outline",
    resizeHandle: "edges",
    minimize: "icon",
    maximize: true,
    titleDoubleClick: "maximize",
    doubleClickMs: 500,
    openAnimation: "none",
    minimizeAnimation: "none",
    pressDragMenus: true,
    iconGrid: { w: 76, h: 62, origin: "top-left", flow: "column", margin: 4 },
    extensions: "8.3",
    folders: "browse",
    confirmShutdown: true,
    desktopIcons: false,
  },
  metrics: { titleBar: 20, minW: 120, minH: 48, cascade: 20, menu: { sideOffset: 0, subSideOffset: -2, subAlignOffset: -1 } },
  vocab: {
    desktopApp: "Program Manager",
    disk: "C:",
    trash: "TRASH",
    folder: "Directory",
    newFolder: "NEWDIR",
    newText: "NEWFILE.TXT",
    untitledText: "(Untitled)",
    untitledPicture: "(Untitled)",
    shutDown: "Exit Windows",
    computer: "File Manager",
  },
  apps: {
    programs: {
      title: "Program Manager",
      icon: "app-progman",
      size: { w: 568, h: 372 },
      options: {
        groupIcon: "pm-group",
        groups: [
          {
            id: "main",
            title: "Main",
            items: [
              { id: "filemgr", label: "File Manager", icon: "app-filemgr", app: "files", props: { dir: "/", mode: "explorer" }, single: true },
              { id: "control", label: "Control Panel", icon: "app-control", app: "files", props: { dir: "::controls" }, single: true },
            ],
          },
          {
            id: "accessories",
            title: "Accessories",
            items: [
              { id: "notepad", label: "Notepad", icon: "app-notepad", app: "text" },
              { id: "paintbrush", label: "Paintbrush", icon: "app-paint", app: "paint" },
            ],
          },
          { id: "games", title: "Games", items: [{ id: "minesweeper", label: "Minesweeper", icon: "app-mines", app: "minesweeper", single: true }] },
          { id: "startup", title: "StartUp", items: [] },
        ],
        initial: {
          main: { x: 8, y: 8, w: 300, h: 132 },
          accessories: { x: 230, y: 112, w: 300, h: 132 },
        },
      } satisfies ProgramsOptions,
    },
    files: {
      title: "File Manager",
      icon: "app-filemgr",
      size: { w: 470, h: 300 },
      options: {
        statusBar: "manager",
        // Hard disks of 1992, about 40, 80, 120, 240 and 500 MB, as File Manager counted them.
        disks: [41_820, 81_616, 119_736, 238_288, 510_512].map((k) => k * 1024),
        // MS-DOS and Windows took about 13 MB of it.
        diskSystem: 13 * 1024 * 1024,
        // File Manager listed names with small icons; it had no large-icon view.
        defaultView: "list",
        viewNames: { list: "&Name", details: "&All File Details" },
        types: { folder: "Directory", text: "Text", picture: "Bitmap", unknown: "File" },
        exploring: "File Manager - [{path}\\*.*]",
        driveBar: "C: [YESTERDISK]",
      } satisfies FilesOptions,
    },
    text: {
      title: "Notepad",
      icon: "app-notepad",
      size: { w: 420, h: 280 },
      options: {
        titleFormat: "Notepad - {doc}",
        untitled: "(Untitled)",
        menus: "notepad",
        wrap: "off",
        timeDate: true,
        savePrompt: { message: "The text in the {doc} file has changed.", detail: "Do you want to save the changes?", buttons: ["Yes", "No", "Cancel"], icon: "warning" },
      } satisfies TextOptions,
    },
    paint: {
      title: "Paintbrush",
      icon: "app-paint",
      size: { w: 480, h: 360 },
      options: {
        newSize: { w: 320, h: 200 },
        palette: VGA16,
        tools: ["select", "spray", "text", "eraser", "fill", "brush", "line", "pencil", "rect", "frect", "rrect", "ellipse", "fellipse", "picker"],
        undo: 1,
        setAsWallpaper: true,
        titleFormat: "Paintbrush - {doc}",
        toolNames: {
          select: "Pick",
          spray: "Airbrush",
          text: "Text",
          eraser: "Eraser",
          fill: "Paint Roller",
          brush: "Brush",
          line: "Line",
          pencil: "Pencil",
          rect: "Box",
          frect: "Filled Box",
          rrect: "Rounded Box",
          ellipse: "Circle/Ellipse",
          fellipse: "Filled Circle/Ellipse",
          picker: "Color Picker",
        },
        savePrompt: { message: "Save current changes?", buttons: ["Yes", "No", "Cancel"], icon: "warning" },
      } satisfies PaintOptions,
    },
    minesweeper: {
      title: "Minesweeper",
      icon: "app-mines",
      size: { w: 164, h: 250 },
      resizable: false,
      options: {
        face: true,
        levels: [
          { id: "beginner", label: "&Beginner", w: 9, h: 9, mines: 10 },
          { id: "intermediate", label: "&Intermediate", w: 16, h: 16, mines: 40 },
          { id: "expert", label: "&Expert", w: 30, h: 16, mines: 99 },
        ],
      } satisfies MinesOptions,
    },
    display: {
      title: "Desktop",
      icon: "display",
      size: { w: 320, h: 300 },
      resizable: false,
      options: { title: "Desktop", previewMonitor: false, apply: "buttons", modes: ["tile", "center"], labels: { wallpaper: "&Wallpaper", none: "(None)" } } satisfies DisplayOptions,
    },
    about: {
      title: "About Yesterdesk",
      icon: "app-progman",
      size: { w: 380, h: 260 },
      resizable: false,
      options: {} satisfies AboutOptions,
    },
    dialog: {
      title: "",
      icon: "",
      size: { w: 436, h: 282 },
      options: {
        place: "screen",
        nameOnOpen: true,
        mnemonics: true,
        layout: "win31",
        labels: { textType: "Text Files", pictureType: "Picture Files" },
        shutdown: {
          prompt: "This will end your Windows session.",
          icon: "",
          style: "confirm",
          choices: [{ id: "shutdown", label: "OK" }],
          ok: "OK",
          cancel: "Cancel",
        },
        shutdownSize: { w: 300, h: 110 },
      } satisfies DialogOptions,
    },
  },
  icons,
  fileIcons: { folder: "folder", text: "file-text", picture: "file-picture", unknown: "file-unknown" },
  sounds,
  wallpapers,
  defaultWallpaper: { id: "none" },
  special: [],
  paint: { palette: VGA16, dither: "bayer", newSize: { w: 320, h: 200 } },
  components: { WindowFrame: Frame, Shelf: Icons, Boot, Shutdown },
  systemMenu: (api) => ({
    id: "tasks",
    label: "Task List",
    items: [{ id: "exit", label: "E&xit Windows...", onSelect: api.shutDown }],
  }),
  startup: [{ app: "programs", at: { x: 36, y: 28 }, size: { w: 568, h: 372 } }],
}

export default pack
