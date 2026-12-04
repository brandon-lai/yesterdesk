// NeXTSTEP, as a theme pack: a 1120×832 megapixel screen in four greys, the
// application's menus as a column at the top left that follows the active
// app, the Dock down the right edge, miniwindows along the bottom, and the
// Workspace's column browser. Everything here is drawn or composed for
// Yesterdesk; no NeXT artwork, font, sound or mark is used.
import "./nextstep.css"
import type { AboutOptions, DialogOptions, DisplayOptions, FilesOptions, PaintOptions, PuzzleOptions, TextOptions } from "../../engine/app-options"
import type { DesktopCommands, Engine } from "../../engine/engine"
import { svgUrl } from "../../engine/pixelart"
import type { MenuDef, ThemePack } from "../../engine/types"
import { Boot, Dock, Frame, Shutdown, TopBar } from "./components"
import icons, { D, K, L, W } from "./icons"
import sounds from "./sounds"
import { wallpapers } from "./wallpapers"

/* ----- Paint's cursors: its tool pictures, with the hotspot where each one works ----- */

const TOOL_CURSORS: Record<string, [number, number]> = { pencil: [3, 13], fill: [13, 13], picker: [2, 13], spray: [12, 3] }
const cursorUrl = (svg: string) => svgUrl(svg.replace("<svg ", '<svg width="16" height="16" '))

const glyphCss = `.nx{
${Object.entries(TOOL_CURSORS)
  .map(([t, [x, y]]) => `--nx-cur-${t}:${cursorUrl(icons[`paint-${t}`].svg)} ${x} ${y}, crosshair;`)
  .join("\n")}
}`
if (typeof document !== "undefined" && !document.getElementById("nx-glyphs")) {
  const style = document.createElement("style")
  style.id = "nx-glyphs"
  style.textContent = glyphCss
  document.head.appendChild(style)
}

/** The display's four greys, which is all Paint has: ink and paper first. */
const GREYS = [K, W, D, L]

/* ------------------------------ The Workspace's menus ------------------------------ */

function workspaceMenus(eng: Engine, view: DesktopCommands): MenuDef[] {
  const sel = view.selection()
  const v = view.view
  return [
    {
      id: "file",
      label: "File",
      items: [
        { id: "open", label: "Open", shortcut: { key: "O", mod: true }, disabled: !sel.length, onSelect: () => view.open() },
        { id: "new-folder", label: "New Folder", shortcut: { key: "N", mod: true }, onSelect: () => view.newFolder() },
        { id: "rename", label: "Rename", disabled: sel.length !== 1, onSelect: () => view.rename() },
        { kind: "separator" },
        // The era's Destroy deleted at once; ours keeps the Recycler's safety net.
        { id: "trash", label: "Move to Recycler", disabled: !sel.length, onSelect: () => view.trash() },
        { id: "empty-trash", label: "Empty Recycler", onSelect: () => void eng.emptyTrash() },
      ],
    },
    {
      id: "edit",
      label: "Edit",
      items: [
        { id: "cut", label: "Cut", shortcut: { key: "X", mod: true }, disabled: true, onSelect: () => {} },
        { id: "copy", label: "Copy", shortcut: { key: "C", mod: true }, disabled: true, onSelect: () => {} },
        { id: "paste", label: "Paste", shortcut: { key: "V", mod: true }, disabled: true, onSelect: () => {} },
        { id: "select-all", label: "Select All", shortcut: { key: "A", mod: true }, onSelect: () => view.selectAll() },
      ],
    },
    {
      id: "view",
      label: "View",
      items: [
        { id: "as-browser", label: "Browser", radio: true, checked: v?.current === "browser", disabled: !v, onSelect: () => v?.set("browser") },
        { id: "as-icons", label: "Icon", radio: true, checked: v?.current === "icons", disabled: !v, onSelect: () => v?.set("icons") },
        { id: "as-listing", label: "Listing", radio: true, checked: v?.current === "details", disabled: !v, onSelect: () => v?.set("details") },
      ],
    },
  ]
}

/* ------------------------------ The pack ------------------------------ */

const savePrompt = { message: "Save changes to {doc}?", buttons: ["Save", "Don't Save", "Cancel"] as [string, string, string], icon: "question" as const }

const pack: ThemePack = {
  id: "nextstep",
  className: "nx",
  screen: { width: 1120, height: 832, pixelated: false, letterbox: "var(--room)" },
  // New windows open clear of the menu column at the left and the Dock at the right.
  workArea: { top: 0, right: 72, bottom: 0, left: 128 },
  behaviour: {
    menus: "vertical-column",
    dialect: "next",
    layout: "overlap",
    drag: "live",
    resize: "live",
    // No grips on the borders: a NeXT window resized from the bar along its
    // bottom, which the Frame draws and wires to the sw, s and se handles.
    resizeHandle: "grow-box",
    minimize: "icon",
    maximize: false,
    titleDoubleClick: "minimize",
    doubleClickMs: 500,
    openAnimation: "none",
    minimizeAnimation: "scale",
    pressDragMenus: true,
    iconGrid: { w: 84, h: 80, origin: "top-left", flow: "column", margin: 8 },
    extensions: "show",
    folders: "browse",
    confirmShutdown: true,
    // The workspace was bare: files lived in the Workspace's browser.
    desktopIcons: false,
  },
  metrics: { titleBar: 23, minW: 160, minH: 96, cascade: 24, menu: { sideOffset: 0, alignOffset: 0, subSideOffset: 0, subAlignOffset: 0 } },
  vocab: {
    desktopApp: "Workspace",
    disk: "me",
    trash: "Recycler",
    folder: "Folder",
    newFolder: "NewFolder",
    newText: "UNTITLED",
    untitledText: "UNTITLED",
    untitledPicture: "UNTITLED",
    shutDown: "Log Out",
    computer: "me",
  },
  apps: {
    files: {
      title: "Workspace",
      icon: "app-workspace",
      size: { w: 640, h: 380 },
      options: {
        defaultView: "browser",
        viewNames: { browser: "Browser", icons: "Icon", details: "Listing" },
        shelf: ["/", "/Desktop", "/Documents"],
        titlePath: true,
        types: { folder: "folder", text: "text", picture: "picture", unknown: "file" },
      } satisfies FilesOptions,
    },
    text: {
      title: "Edit",
      icon: "app-notepad",
      size: { w: 500, h: 380 },
      options: { titleFormat: "{doc}", untitled: "UNTITLED", menus: "next", wrap: "always", savePrompt } satisfies TextOptions,
    },
    paint: {
      // No paint program came with the system; ours takes a plain name.
      title: "Paint",
      icon: "app-paint",
      size: { w: 620, h: 460 },
      options: {
        newSize: { w: 480, h: 360 },
        palette: GREYS,
        tools: ["select", "eraser", "fill", "picker", "pencil", "brush", "spray", "text", "line", "rect", "ellipse", "rrect"],
        fillStyles: true,
        undo: 20,
        titleFormat: "{doc}",
        toolNames: { select: "Select", eraser: "Eraser", fill: "Fill", picker: "Pick Grey", pencil: "Pencil", brush: "Brush", spray: "Spray", text: "Text", line: "Line", rect: "Rectangle", ellipse: "Oval", rrect: "Rounded Rectangle" },
        savePrompt,
      } satisfies PaintOptions,
    },
    puzzle: {
      title: "Puzzle",
      icon: "app-puzzle",
      size: { w: 204, h: 238 },
      resizable: false,
      options: { size: 4, tile: 44 } satisfies PuzzleOptions,
    },
    display: {
      title: "Preferences",
      icon: "display",
      size: { w: 440, h: 300 },
      resizable: false,
      // An application in its own right: the menu column names it.
      ownsBar: true,
      options: {
        title: "Workspace Background",
        previewMonitor: false,
        apply: "live",
        modes: ["tile", "center", "stretch"],
        labels: { wallpaper: "Background", browse: "Choose...", display: "Placement", stretch: "Stretch", tile: "Tile", center: "Center" },
      } satisfies DisplayOptions,
    },
    about: {
      title: "Info",
      icon: "help",
      size: { w: 380, h: 300 },
      resizable: false,
      options: { caption: "{era}, as it looked in {year}." } satisfies AboutOptions,
    },
    dialog: {
      title: "",
      icon: "",
      size: { w: 420, h: 260 },
      options: {
        place: "screen",
        nameOnOpen: false,
        labels: { lookIn: "Folder:", saveAs: "Name:", up: "Up a folder", open: "OK", save: "OK" },
        shutdown: {
          prompt: "Do you really want to log out?",
          icon: "dlg-question",
          style: "confirm",
          choices: [{ id: "shutdown", label: "Log Out" }],
          ok: "Log Out",
          cancel: "Cancel",
        },
        shutdownSize: { w: 400, h: 128 },
      } satisfies DialogOptions,
    },
  },
  icons,
  fileIcons: { folder: "folder", text: "file-text", picture: "file-picture", unknown: "file-unknown" },
  sounds,
  wallpapers,
  defaultWallpaper: { id: "grey" },
  // The Recycler lives in the Dock, and the workspace holds no icons.
  special: [],
  paint: { palette: GREYS, dither: "atkinson", newSize: { w: 480, h: 360 } },
  components: { WindowFrame: Frame, TopBar, Shelf: Dock, Boot, Shutdown },
  systemMenu: (api) => ({
    id: "system",
    label: "Info",
    items: [
      { id: "about", label: "Info Panel...", onSelect: api.about },
      { id: "prefs", label: "Preferences...", onSelect: () => api.launch("display") },
    ],
  }),
  desktopMenus: workspaceMenus,
  clock: (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
  // The Workspace's File Viewer opens with the session.
  startup: [{ app: "files", props: { dir: "/" }, at: { x: 150, y: 36 } }],
}

export default pack
