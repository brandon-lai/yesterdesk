// Windows XP, as a theme pack: a 1024×768 screen in the Luna manner, with
// menus inside each window, the taskbar and its two-column Start menu, live
// window dragging, rounded blue title bars and the beige face. Everything
// here is drawn or composed for Yesterdesk; no Microsoft artwork, font,
// sound, photograph or mark is used.
import "./xp.css"
import type { AboutOptions, DialogOptions, DisplayOptions, FilesOptions, MinesOptions, PaintOptions, TextOptions } from "../../engine/app-options"
import { escapeMnemonic } from "../../engine/menu-model"
import { svgUrl, tileUrl } from "../../engine/pixelart"
import { hills, pictureUrl } from "../../engine/procedural"
import type { MenuEntry, ThemePack } from "../../engine/types"
import { Boot, Frame, Shutdown, Taskbar } from "./components"
import icons from "./icons"
import sounds from "./sounds"
import { wallpapers } from "./wallpapers"

/** Paint's colours: two rows of fourteen, our own, ink and paper first. */
const PALETTE = [
  "#000000",
  "#ffffff",
  "#7b7b7b",
  "#bdbdbd",
  "#8c1a10",
  "#ec2d1f",
  "#93690c",
  "#fdd835",
  "#2b7a0b",
  "#58c234",
  "#0f6e78",
  "#3ec6d6",
  "#123f99",
  "#2f7cf6",
  "#5d2a8f",
  "#a865e6",
  "#8f2163",
  "#f06aa7",
  "#6e4320",
  "#c98e55",
  "#3d4a5c",
  "#93a4bd",
  "#f9a03f",
  "#ffe8a3",
  "#bde8a8",
  "#b9e3ff",
  "#e1d0ff",
  "#ffd0dc",
]

/* ----- Chrome glyphs, drawn once and handed to xp.css as variables ----- */

const sv = (w: number, h: number, body: string, defs = "") => svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ""}${body}</svg>`)
const grad = (a: string, b: string, diag = true) => `<linearGradient id="g" x1="0" y1="0" x2="${diag ? 1 : 0}" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`

/** A scroll-bar arrow button: a pale blue pillow with a dark chevron. */
function scrollButton(dir: "up" | "down" | "left" | "right", state: "rest" | "hover" | "down"): string {
  const [a, b] = state === "down" ? ["#a9c0f6", "#c7d7fc"] : state === "hover" ? ["#e6eefe", "#c4d5fd"] : ["#dbe6fd", "#b9cbf8"]
  const rot = { up: 0, right: 90, down: 180, left: 270 }[dir]
  return sv(
    17,
    17,
    `<rect x=".5" y=".5" width="16" height="16" rx="2.5" fill="url(#g)" stroke="#fff"/><rect x="1.5" y="1.5" width="14" height="14" rx="1.6" fill="none" stroke="#9fb6ec" stroke-opacity=".55"/><path d="M5 10.2 8.5 6.7 12 10.2" fill="none" stroke="#4d6185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="rotate(${rot} 8.5 8.5)"/>`,
    grad(a, b),
  )
}

/** The ridged grip in the middle of a scroll-bar thumb. */
function grip(vertical: boolean): string {
  const lines = [0, 2, 4, 6].map((k) => (vertical ? `<path d="M0 ${k + 0.5}h8" stroke="#eef3fe"/><path d="M1 ${k + 1.5}h8" stroke="#8cabe8"/>` : `<path d="M${k + 0.5} 0v8" stroke="#eef3fe"/><path d="M${k + 1.5} 1v8" stroke="#8cabe8"/>`))
  return sv(9, 9, lines.join(""))
}

/** A radio button: a beige-to-white well in a dark blue ring, and a green dot when chosen. */
function radio(on: boolean): string {
  return sv(
    13,
    13,
    `<circle cx="6.5" cy="6.5" r="6" fill="url(#g)" stroke="#1c5180"/>${on ? `<circle cx="6.5" cy="6.5" r="2.6" fill="url(#d)"/>` : ""}`,
    grad("#dcdcd4", "#ffffff") + `<radialGradient id="d" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#7ee27a"/><stop offset="1" stop-color="#0d8f0a"/></radialGradient>`,
  )
}

/** The tree's expand and collapse boxes. */
function treeBox(open: boolean): string {
  return sv(9, 9, `<rect x=".5" y=".5" width="8" height="8" fill="url(#g)" stroke="#7a8ea6"/><path d="M2 4.5h5" stroke="#1d2d4a"/>${open ? "" : `<path d="M4.5 2v5" stroke="#1d2d4a"/>`}`, grad("#ffffff", "#d0ccbd"))
}

const rows = (s: string) => s.trim().split(/\s+/)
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

/** Paint's cursors are its tool pictures, with the hotspot where each one works. */
const TOOL_CURSORS: Record<string, [number, number]> = { pencil: [2, 13], fill: [13, 13], picker: [2, 14], spray: [13, 4] }
const cursorUrl = (svg: string) => svgUrl(svg.replace("<svg ", '<svg width="16" height="16" '))

const glyphCss = `.xp{
${(["up", "down", "left", "right"] as const).map((d) => `--xp-sb-${d}:${scrollButton(d, "rest")};--xp-sb-${d}-hover:${scrollButton(d, "hover")};--xp-sb-${d}-on:${scrollButton(d, "down")};`).join("\n")}
--xp-grip-v:${grip(true)};
--xp-grip-h:${grip(false)};
--xp-radio:${radio(false)};
--xp-radio-on:${radio(true)};
--xp-plus:${treeBox(false)};
--xp-minus:${treeBox(true)};
--xp-check:${tileUrl(CHECK, "#000000")};
--xp-check-w:${tileUrl(CHECK, "#ffffff")};
--xp-bullet:${tileUrl(BULLET, "#000000")};
--xp-bullet-w:${tileUrl(BULLET, "#ffffff")};
--xp-arrow:${tileUrl(ARROW, "#000000")};
--xp-arrow-w:${tileUrl(ARROW, "#ffffff")};
--xp-user:${cursorUrl(icons["start-user"].svg).replace('width="16" height="16"', 'width="48" height="48"')};
${Object.entries(TOOL_CURSORS).map(([t, [x, y]]) => `--xp-cur-${t}:${cursorUrl(icons[`paint-${t}`].svg)} ${x} ${y}, crosshair;`).join("\n")}
}`
if (typeof document !== "undefined" && !document.getElementById("xp-glyphs")) {
  const style = document.createElement("style")
  style.id = "xp-glyphs"
  style.textContent = glyphCss
  document.head.appendChild(style)
}

/* ------------------------------ The pack ------------------------------ */

const iconFor = (name: string) => (/\.txt$/i.test(name) ? "file-text-sm" : /\.(png|bmp)$/i.test(name) ? "file-picture-sm" : "file-unknown-sm")

const pack: ThemePack = {
  id: "winxp",
  className: "xp",
  screen: { width: 1024, height: 768, pixelated: false, letterbox: "var(--room)" },
  workArea: { top: 0, right: 0, bottom: 30, left: 0 },
  behaviour: {
    menus: "in-window",
    dialect: "win",
    layout: "overlap",
    // XP showed window contents while dragging, where 95 and 3.1 moved an outline.
    drag: "live",
    resize: "live",
    resizeHandle: "edges",
    minimize: "taskbar",
    maximize: true,
    titleDoubleClick: "maximize",
    doubleClickMs: 500,
    openAnimation: "none",
    minimizeAnimation: "caption",
    pressDragMenus: true,
    iconGrid: { w: 75, h: 75, origin: "top-left", flow: "column", margin: 4 },
    extensions: "hide-known",
    // Each folder opens in the same window, XP's default.
    folders: "browse",
    confirmShutdown: true,
  },
  metrics: { titleBar: 30, minW: 160, minH: 60, cascade: 26, menu: { sideOffset: 0, subSideOffset: -2, subAlignOffset: -3 } },
  vocab: {
    desktopApp: "Explorer",
    disk: "Local Disk (C:)",
    trash: "Recycle Bin",
    folder: "Folder",
    newFolder: "New Folder",
    newText: "New Text Document",
    untitledText: "Untitled",
    untitledPicture: "untitled",
    shutDown: "Turn off computer",
    computer: "My Computer",
  },
  apps: {
    files: {
      title: "Windows Explorer",
      icon: "folder-open",
      size: { w: 660, h: 460 },
      options: {
        computer: { label: "My Computer", drive: "Local Disk (C:)", controlPanel: "Control Panel" },
        statusBar: true,
        // The drives of 2001 to 2004, as sold.
        disks: [20e9, 40e9, 80e9, 160e9],
        // Windows itself took about 1.5 GB.
        diskSystem: 1.5e9,
        // XP's folder window: the Standard Buttons, the Address Bar and the
        // blue task pane, opening on Tiles.
        chrome: { toolbar: true, address: true, tasks: true },
        defaultView: "tiles",
        viewNames: { tiles: "Tile&s", icons: "Ico&ns", list: "&List", details: "&Details" },
        types: { folder: "File Folder", text: "Text Document", picture: "Bitmap Image" },
        exploring: "{dir}",
      } satisfies FilesOptions,
    },
    text: {
      title: "Notepad",
      icon: "app-notepad",
      size: { w: 520, h: 360 },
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
      size: { w: 640, h: 480 },
      options: {
        newSize: { w: 400, h: 300 },
        palette: PALETTE,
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
      size: { w: 400, h: 450 },
      resizable: false,
      sheet: true,
      options: {
        previewMonitor: true,
        apply: "buttons",
        modes: ["tile", "center", "stretch"],
        tab: "Desktop",
        labels: { wallpaper: "Background:", display: "Position:" },
      } satisfies DisplayOptions,
    },
    about: {
      title: "About Yesterdesk",
      icon: "help",
      size: { w: 400, h: 320 },
      resizable: false,
      sheet: true,
      options: {
        // A band of hillside under a bright sky, drawn for the site, under our own name.
        banner: {
          h: 70,
          css: async (w, h) =>
            `url("${await pictureUrl(`xp-about-${w}x${h}`, () =>
              hills(w, h, {
                seed: 4,
                sky: [
                  [22, 96, 218],
                  [140, 196, 250],
                ],
                cloudCover: 0.45,
              }),
            )}") center / ${w}px ${h}px no-repeat`,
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
          prompt: "Turn off computer",
          icon: "start-mark",
          style: "buttons",
          // XP offered Stand By as well: a desk that saves itself has nothing to stand by for.
          choices: [
            { id: "shutdown", label: "Turn Off", icon: "start-turnoff" },
            { id: "restart", label: "Restart", icon: "start-restart" },
          ],
          cancel: "Cancel",
        },
        shutdownSize: { w: 312, h: 200 },
      } satisfies DialogOptions,
    },
  },
  icons,
  fileIcons: { folder: "folder", text: "file-text", picture: "file-picture", unknown: "file-unknown" },
  sounds,
  wallpapers,
  defaultWallpaper: { id: "hillside" },
  special: [
    { key: "computer", label: "My Computer", icon: "computer", open: { app: "files", props: { dir: "::computer" } } },
    // The Recycle Bin keeps the bottom-right corner, where XP put it.
    { key: "trash", label: "Recycle Bin", icon: "trash", drop: "trash", path: "/Trash", open: { app: "files", props: { dir: "/Trash" } }, at: { x: 945, y: 659 } },
  ],
  paint: { palette: null, dither: "none", newSize: { w: 400, h: 300 } },
  components: { WindowFrame: Frame, Shelf: Taskbar, Boot, Shutdown },
  // Two columns, as XP drew it: programs on the white left, places on the
  // pale blue right (xp.css breaks the column at My Documents), and Turn
  // Off Computer in the band along the bottom.
  systemMenu: (api) => {
    const recent: MenuEntry[] = api.recent.length
      ? api.recent.map((r) => ({ id: `doc:${r.path}`, label: escapeMnemonic(r.name), icon: iconFor(r.path), onSelect: () => api.openPath(r.path) }))
      : [{ id: "doc-empty", label: "(Empty)", disabled: true, onSelect: () => {} }]
    return {
      id: "start",
      label: "Start",
      items: [
        { id: "explorer", label: "Windows Explorer", icon: "app-explorer", default: true, onSelect: () => api.launch("files", { dir: "/", mode: "explorer" }) },
        { kind: "separator" },
        { id: "notepad", label: "Notepad", icon: "app-notepad", onSelect: () => api.launch("text") },
        { id: "paint", label: "Paint", icon: "app-paint", onSelect: () => api.launch("paint") },
        { id: "minesweeper", label: "Minesweeper", icon: "app-mines", onSelect: () => api.launch("minesweeper") },
        { kind: "separator" },
        {
          kind: "submenu",
          id: "all-programs",
          label: "All &Programs",
          icon: "start-all",
          items: [
            {
              kind: "submenu",
              id: "accessories",
              label: "Accessories",
              icon: "group",
              items: [
                { kind: "submenu", id: "games", label: "Games", icon: "group", items: [{ id: "all-minesweeper", label: "Minesweeper", icon: "app-mines", onSelect: () => api.launch("minesweeper") }] },
                { id: "all-notepad", label: "Notepad", icon: "app-notepad", onSelect: () => api.launch("text") },
                { id: "all-paint", label: "Paint", icon: "app-paint", onSelect: () => api.launch("paint") },
                { id: "all-explorer", label: "Windows Explorer", icon: "app-explorer", onSelect: () => api.launch("files", { dir: "/", mode: "explorer" }) },
              ],
            },
          ],
        },
        { id: "my-documents", label: "My &Documents", icon: "start-docs", onSelect: () => api.launch("files", { dir: "/Documents" }) },
        { kind: "submenu", id: "recent", label: "My &Recent Documents", icon: "start-recent", items: recent },
        { id: "my-pictures", label: "My P&ictures", icon: "start-pics", onSelect: () => api.launch("files", { dir: "/Pictures" }) },
        { id: "my-computer", label: "My &Computer", icon: "computer", onSelect: () => api.launch("files", { dir: "::computer" }) },
        { kind: "separator" },
        { id: "control-panel", label: "Control Pa&nel", icon: "control-panel", onSelect: () => api.launch("files", { dir: "::controls" }) },
        { id: "display", label: "D&isplay", icon: "display", onSelect: () => api.launch("display") },
        { kind: "separator" },
        { id: "help", label: "&Help and Support", icon: "help", onSelect: api.about },
        { id: "shutdown", label: "T&urn Off Computer", icon: "start-turnoff", onSelect: api.shutDown },
      ],
    }
  },
  clock: (d) => `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "AM" : "PM"}`,
}

export default pack
