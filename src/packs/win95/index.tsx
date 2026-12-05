// Windows 95, as a theme pack: data (screen, behaviour rules, metrics, words,
// icons, sounds, wallpapers, palette) plus the frame, taskbar, boot and
// shutdown components. Everything here is drawn or composed for Yesterdesk.
import "./win95.css"
import { Px, svgUrl, tileUrl } from "../../engine/pixelart"
import { escapeMnemonic } from "../../engine/menu-model"
import type { AboutOptions, DialogOptions, DisplayOptions, FilesOptions, MinesOptions, PaintOptions, TextOptions } from "../../engine/app-options"
import { clouds, pictureUrl } from "../../engine/procedural"
import type { MenuEntry, ThemePack } from "../../engine/types"
import { Boot, Frame, Shutdown, Taskbar } from "./components"
import icons from "./icons"
import sounds from "./sounds"
import { wallpapers } from "./wallpapers"

/** The 16 colours of the VGA palette, the era's paint box. */
const VGA16 = ["#000000", "#ffffff", "#808080", "#c0c0c0", "#800000", "#ff0000", "#808000", "#ffff00", "#008000", "#00ff00", "#008080", "#00ffff", "#000080", "#0000ff", "#800080", "#ff00ff"]

/* ----- Chrome glyphs, drawn once and handed to win95.css as variables ----- */

const rows = (s: string) => s.trim().split(/\s+/)
function arrowGlyph(dir: "up" | "down" | "left" | "right", pressed: boolean): string {
  const p = new Px(16, 16)
  p.rect(0, 0, 16, 16, "#c0c0c0")
  if (pressed) p.frame(0, 0, 16, 16, "#808080")
  else {
    p.hline(0, 0, 15, "#dfdfdf").vline(0, 0, 15, "#dfdfdf")
    p.hline(1, 1, 13, "#ffffff").vline(1, 1, 13, "#ffffff")
    p.hline(0, 15, 16, "#000000").vline(15, 0, 16, "#000000")
    p.hline(1, 14, 14, "#808080").vline(14, 1, 14, "#808080")
  }
  const o = pressed ? 1 : 0
  for (let k = 0; k < 4; k++) {
    if (dir === "up") p.hline(7 - k + o, 6 + k + o, 1 + 2 * k, "#000000")
    if (dir === "down") p.hline(4 + k + o, 6 + k + o, 7 - 2 * k, "#000000")
    if (dir === "left") p.vline(6 + k + o, 7 - k + o, 1 + 2 * k, "#000000")
    if (dir === "right") p.vline(6 + k + o, 4 + k + o, 7 - 2 * k, "#000000")
  }
  return svgUrl(p.svg())
}

/** Concentric pixel rings split along the diagonal: light one way, dark the other. */
function radioGlyph(on: boolean): string {
  const p = new Px(12, 12)
  const c = 6
  for (let y = 0; y < 12; y++)
    for (let x = 0; x < 12; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c)
      const tl = x + y < 11
      if (d < 4.4) p.set(x, y, "#ffffff")
      else if (d < 5.2) p.set(x, y, tl ? "#000000" : "#dfdfdf")
      else if (d < 6.1) p.set(x, y, tl ? "#808080" : "#ffffff")
      if (on && d < 2.1) p.set(x, y, "#000000")
    }
  return svgUrl(p.svg())
}

function treeBox(open: boolean): string {
  const p = new Px(9, 9)
  p.box(0, 0, 9, 9, "#ffffff", "#808080")
  p.hline(2, 4, 5, "#000000")
  if (!open) p.vline(4, 2, 5, "#000000")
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

/** Paint's cursors are its tool pictures, with the hotspot where each one works. */
const TOOL_CURSORS: Record<string, [number, number]> = { pencil: [2, 13], fill: [12, 12], picker: [1, 12], spray: [3, 3] }

const glyphCss = `.w95{
--w95-dither:${tileUrl(CHECKER, "#ffffff", "#c0c0c0")};
--w95-dither-navy:${tileUrl(CHECKER, "#000080")};
--w95-dither-white:${tileUrl(CHECKER, "#ffffff")};
--w95-dither-black:${tileUrl(CHECKER, "#000000")};
--w95-check:${tileUrl(CHECK, "#000000")};
--w95-check-w:${tileUrl(CHECK, "#ffffff")};
--w95-bullet:${tileUrl(BULLET, "#000000")};
--w95-bullet-w:${tileUrl(BULLET, "#ffffff")};
--w95-arrow:${tileUrl(ARROW, "#000000")};
--w95-arrow-w:${tileUrl(ARROW, "#ffffff")};
--w95-radio:${radioGlyph(false)};
--w95-radio-on:${radioGlyph(true)};
--w95-plus:${treeBox(false)};
--w95-minus:${treeBox(true)};
${(["up", "down", "left", "right"] as const).map((d) => `--w95-sb-${d}:${arrowGlyph(d, false)};--w95-sb-${d}-on:${arrowGlyph(d, true)};`).join("\n")}
${Object.entries(TOOL_CURSORS).map(([t, [x, y]]) => `--w95-cur-${t}:${svgUrl(icons[`paint-${t}`].svg)} ${x} ${y}, crosshair;`).join("\n")}
}`
if (typeof document !== "undefined" && !document.getElementById("w95-glyphs")) {
  const style = document.createElement("style")
  style.id = "w95-glyphs"
  style.textContent = glyphCss
  document.head.appendChild(style)
}

/* ------------------------------ The pack ------------------------------ */

const iconFor = (name: string) => (/\.txt$/i.test(name) ? "file-text-sm" : /\.(png|bmp)$/i.test(name) ? "file-picture-sm" : "file-unknown-sm")

const pack: ThemePack = {
  id: "win95",
  className: "w95",
  screen: { width: 640, height: 480, pixelated: true, letterbox: "var(--room)" },
  workArea: { top: 0, right: 0, bottom: 28, left: 0 },
  behaviour: {
    menus: "in-window",
    dialect: "win",
    layout: "overlap",
    drag: "outline",
    resize: "outline",
    resizeHandle: "edges",
    minimize: "taskbar",
    maximize: true,
    titleDoubleClick: "maximize",
    doubleClickMs: 500,
    openAnimation: "none",
    minimizeAnimation: "caption",
    pressDragMenus: true,
    iconGrid: { w: 75, h: 70, origin: "top-left", flow: "column", margin: 4 },
    extensions: "hide-known",
    folders: "spatial",
    confirmShutdown: true,
  },
  metrics: { titleBar: 18, minW: 120, minH: 46, cascade: 22, menu: { sideOffset: 0, subSideOffset: -3, subAlignOffset: -3 } },
  vocab: {
    desktopApp: "Explorer",
    disk: "(C:)",
    trash: "Recycle Bin",
    folder: "Folder",
    newFolder: "New Folder",
    newText: "New Text Document",
    untitledText: "Untitled",
    untitledPicture: "untitled",
    shutDown: "Shut Down Windows",
    computer: "My Computer",
  },
  apps: {
    files: {
      title: "Explorer",
      icon: "folder-open",
      size: { w: 340, h: 230 },
      options: {
        computer: { label: "My Computer", drive: "(C:)", controlPanel: "Control Panel" },
        statusBar: true,
        // The drives of 1995 to 1997, as sold: 540 MB to 4.3 GB.
        disks: [540e6, 850e6, 1.2e9, 2.1e9, 4.3e9],
        // Windows itself took about 75 MB.
        diskSystem: 75e6,
        views: ["icons", "list", "details"],
        types: { folder: "File Folder", text: "Text Document", picture: "Bitmap Image" },
        exploring: "Exploring - {dir}",
      } satisfies FilesOptions,
    },
    text: {
      title: "Notepad",
      icon: "app-notepad",
      size: { w: 420, h: 280 },
      options: {
        titleFormat: "{doc} - Notepad",
        untitled: "Untitled",
        menus: "notepad",
        wrap: "off",
        timeDate: true,
        savePrompt: { message: "The text in the {doc} file has changed.", detail: "Do you want to save the changes?", buttons: ["Yes", "No", "Cancel"], icon: "warning" },
      } satisfies TextOptions,
    },
    paint: {
      title: "Paint",
      icon: "app-paint",
      size: { w: 480, h: 360 },
      options: {
        newSize: { w: 320, h: 200 },
        palette: VGA16,
        tools: ["select", "eraser", "fill", "picker", "pencil", "brush", "spray", "text", "line", "rect", "ellipse", "rrect"],
        fillStyles: true,
        undo: 3,
        setAsWallpaper: true,
        titleFormat: "{doc} - Paint",
        toolNames: { select: "Select", eraser: "Eraser/Color Eraser", fill: "Fill With Color", picker: "Pick Color", pencil: "Pencil", brush: "Brush", spray: "Airbrush", text: "Text", line: "Line", rect: "Rectangle", ellipse: "Ellipse", rrect: "Rounded Rectangle" },
        savePrompt: { message: "Save changes to {doc}?", buttons: ["Yes", "No", "Cancel"], icon: "warning" },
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
      title: "Display Properties",
      icon: "display",
      size: { w: 360, h: 410 },
      resizable: false,
      sheet: true,
      options: { previewMonitor: true, apply: "buttons", modes: ["tile", "center"], tab: "Background" } satisfies DisplayOptions,
    },
    about: {
      title: "About Yesterdesk",
      icon: "help",
      size: { w: 380, h: 300 },
      resizable: false,
      sheet: true,
      options: {
        // A band of the boot screen's sky, drawn for the site, under our own name.
        banner: {
          h: 64,
          css: async (w, h) => `url("${await pictureUrl(`w95-about-${w}x${h}`, () => clouds(w, h, { seed: 21, cover: 0.62, levels: 6, top: [8, 40, 168], bottom: [96, 150, 232] }))}") center / ${w}px ${h}px no-repeat`,
        },
      } satisfies AboutOptions,
    },
    dialog: {
      title: "",
      icon: "",
      size: { w: 420, h: 260 },
      options: {
        place: "screen",
        nameOnOpen: true,
        mnemonics: true,
        shutdown: {
          prompt: "Are you sure you want to:",
          icon: "start-shutdown",
          style: "radios",
          choices: [
            { id: "shutdown", label: "&Shut down the computer?" },
            { id: "restart", label: "&Restart the computer?" },
          ],
          ok: "&Yes",
          cancel: "&No",
        },
        shutdownSize: { w: 360, h: 150 },
      } satisfies DialogOptions,
    },
  },
  icons,
  fileIcons: { folder: "folder", text: "file-text", picture: "file-picture", unknown: "file-unknown" },
  sounds,
  wallpapers,
  defaultWallpaper: { id: "none" },
  special: [
    { key: "computer", label: "My Computer", icon: "computer", open: { app: "files", props: { dir: "::computer" } } },
    { key: "trash", label: "Recycle Bin", icon: "trash", drop: "trash", path: "/Trash", open: { app: "files", props: { dir: "/Trash" } } },
  ],
  paint: { palette: VGA16, dither: "bayer", newSize: { w: 320, h: 200 } },
  components: { WindowFrame: Frame, Shelf: Taskbar, Boot, Shutdown },
  systemMenu: (api) => {
    const documents: MenuEntry[] = api.recent.length
      ? api.recent.map((r) => ({ id: `doc:${r.path}`, label: escapeMnemonic(r.name), icon: iconFor(r.path), onSelect: () => api.openPath(r.path) }))
      : [{ id: "doc-empty", label: "(Empty)", disabled: true, onSelect: () => {} }]
    return {
      id: "start",
      label: "Start",
      items: [
        {
          kind: "submenu",
          id: "programs",
          label: "&Programs",
          icon: "start-programs",
          items: [
            {
              kind: "submenu",
              id: "accessories",
              label: "Accessories",
              icon: "group-sm",
              items: [
                { kind: "submenu", id: "games", label: "Games", icon: "group-sm", items: [{ id: "minesweeper", label: "Minesweeper", icon: "app-mines-sm", onSelect: () => api.launch("minesweeper") }] },
                { id: "notepad", label: "Notepad", icon: "app-notepad-sm", onSelect: () => api.launch("text") },
                { id: "paint", label: "Paint", icon: "app-paint-sm", onSelect: () => api.launch("paint") },
              ],
            },
            { id: "explorer", label: "Windows Explorer", icon: "app-explorer-sm", onSelect: () => api.launch("files", { dir: "/", mode: "explorer" }) },
          ],
        },
        { kind: "submenu", id: "documents", label: "&Documents", icon: "start-documents", items: documents },
        {
          kind: "submenu",
          id: "settings",
          label: "&Settings",
          icon: "start-settings",
          items: [
            { id: "control-panel", label: "&Control Panel", icon: "control-panel-sm", onSelect: () => api.launch("files", { dir: "::controls" }) },
            { id: "display", label: "&Display", icon: "display-sm", onSelect: () => api.launch("display") },
          ],
        },
        { id: "help", label: "&Help", icon: "start-help", onSelect: api.about },
        { kind: "separator" },
        { id: "shutdown", label: "Sh&ut Down...", icon: "start-shutdown", onSelect: api.shutDown },
      ],
    }
  },
  clock: (d) => `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "AM" : "PM"}`,
}

export default pack
