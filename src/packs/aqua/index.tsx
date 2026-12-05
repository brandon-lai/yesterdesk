// Mac OS X, as a theme pack: a 1024×768 screen in the Aqua manner, with one
// menu bar at the top that follows the active app (its bold application
// menu included), gel buttons, pinstripes, sheets, and the Dock with its
// magnification and genie. Everything here is drawn or composed for
// Yesterdesk; no Apple artwork, font, sound or mark is used.
import "./aqua.css"
import type { AboutOptions, DialogOptions, DisplayOptions, FilesOptions, PaintOptions, PuzzleOptions, TextOptions } from "../../engine/app-options"
import type { DesktopCommands, Engine } from "../../engine/engine"
import { escapeMnemonic } from "../../engine/menu-model"
import { svgUrl } from "../../engine/pixelart"
import type { MenuDef, MenuEntry, ThemePack } from "../../engine/types"
import { Boot, Dock, Frame, Shutdown, TopBar } from "./components"
import { genieMinimize, genieRestore } from "./genie"
import icons from "./icons"
import sounds from "./sounds"
import { wallpapers } from "./wallpapers"

/* ----- Paint's cursors: its tool pictures, with the hotspot where each one works ----- */

const TOOL_CURSORS: Record<string, [number, number]> = { pencil: [3, 13], fill: [13, 13], picker: [2, 13], spray: [12, 3] }
const cursorUrl = (svg: string) => svgUrl(svg.replace("<svg ", '<svg width="16" height="16" '))

const glyphCss = `.aq{
${Object.entries(TOOL_CURSORS).map(([t, [x, y]]) => `--aq-cur-${t}:${cursorUrl(icons[`paint-${t}`].svg)} ${x} ${y}, crosshair;`).join("\n")}
}`
if (typeof document !== "undefined" && !document.getElementById("aq-glyphs")) {
  const style = document.createElement("style")
  style.id = "aq-glyphs"
  style.textContent = glyphCss
  document.head.appendChild(style)
}

/** Paint's colours: two rows of our own, ink and paper first. */
const PALETTE = [
  "#000000",
  "#ffffff",
  "#4a4a4a",
  "#9a9a9a",
  "#7d1d1d",
  "#e23b2e",
  "#9c4a0c",
  "#f28c28",
  "#8a7400",
  "#f5d327",
  "#25612a",
  "#43b54c",
  "#0e5560",
  "#2bb3c0",
  "#16397f",
  "#3c7fe0",
  "#4a237a",
  "#9157c9",
  "#7a1d55",
  "#e0569a",
  "#5a3a20",
  "#b98a5e",
  "#c9c9c9",
  "#ffb3a7",
  "#fff1a8",
  "#c2f2b0",
  "#b5dcff",
  "#e7c9ff",
]

/* ------------------------------ The Finder's menus ------------------------------ */

/** Open a folder in its own window, or bring its window forward. */
function goTo(eng: Engine, dir: string) {
  eng.launch("files", { dir }, { title: eng.pathLabel(dir), reuse: (w) => w.props.dir === dir && !w.props.mode })
}

function finderMenus(eng: Engine, view: DesktopCommands): MenuDef[] {
  const sel = view.selection()
  const v = view.view
  const sortBy = (by: "name" | "type" | "size" | "date") => () => {
    v?.set("details")
    view.arrange(by)
  }
  const s = eng.desk.getState()
  const front = s.windows.find((w) => w.id === s.focusedId && !w.dialog && !w.minimized)
  const windows = s.windows.filter((w) => !w.dialog).sort((a, b) => a.createdAt - b.createdAt)
  const windowItems: MenuEntry[] = windows.map((w) => ({
    id: `win:${w.id}`,
    label: escapeMnemonic(w.title || eng.pack.apps[w.app]?.title || ""),
    checked: w.id === s.focusedId,
    onSelect: () => eng.activateWindow(w.id),
  }))
  return [
    {
      id: "file",
      label: "File",
      items: [
        { id: "new-window", label: "New Finder Window", shortcut: { key: "N", mod: true }, onSelect: () => eng.launch("files", { dir: "/" }, { title: eng.pathLabel("/") }) },
        { id: "new-folder", label: "New Folder", shortcut: { key: "N", mod: true, shift: true }, onSelect: () => view.newFolder() },
        { id: "open", label: "Open", shortcut: { key: "O", mod: true }, disabled: !sel.length, onSelect: () => view.open() },
        { id: "close", label: "Close Window", shortcut: { key: "W", mod: true }, disabled: !view.close, onSelect: () => view.close?.() },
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
        { id: "select-all", label: "Select All", shortcut: { key: "A", mod: true }, onSelect: () => view.selectAll() },
      ],
    },
    {
      id: "view",
      label: "View",
      items: [
        // No ⌘1 and ⌘2: the browser keeps those for its tabs.
        { id: "as-icons", label: "as Icons", radio: true, checked: v?.current === "icons", disabled: !v, onSelect: () => v?.set("icons") },
        { id: "as-list", label: "as List", radio: true, checked: v?.current === "details", disabled: !v, onSelect: sortBy("name") },
        { kind: "separator" },
        { id: "clean-up", label: "Clean Up", disabled: v?.current === "details", onSelect: () => view.cleanUp() },
        {
          kind: "submenu",
          id: "arrange",
          label: "Arrange by",
          items: [
            { id: "by-name", label: "Name", onSelect: () => view.arrange("name") },
            { id: "by-date", label: "Date Modified", onSelect: () => view.arrange("date") },
            { id: "by-size", label: "Size", onSelect: () => view.arrange("size") },
            { id: "by-kind", label: "Kind", onSelect: () => view.arrange("type") },
          ],
        },
        { kind: "separator" },
        { id: "sort-date", label: "Sort List by Date", disabled: !v, onSelect: sortBy("date") },
      ],
    },
    {
      id: "go",
      label: "Go",
      // No shortcuts: ⇧⌘C, ⇧⌘H and the rest belong to the browser.
      items: [
        { id: "go-disk", label: eng.pack.vocab.disk, icon: "drive-sm", onSelect: () => goTo(eng, "/") },
        { id: "go-desktop", label: "Desktop", icon: "folder-sm", onSelect: () => goTo(eng, "/Desktop") },
        { id: "go-documents", label: "Documents", icon: "folder-sm", onSelect: () => goTo(eng, "/Documents") },
        { id: "go-pictures", label: "Pictures", icon: "folder-sm", onSelect: () => goTo(eng, "/Pictures") },
        { kind: "separator" },
        { id: "go-trash", label: "Trash", icon: "trash-sm", onSelect: () => goTo(eng, "/Trash") },
      ],
    },
    {
      id: "window",
      label: "Window",
      items: [
        { id: "minimize", label: "Minimize Window", shortcut: { key: "M", mod: true }, disabled: !front || front.app === "puzzle", onSelect: () => front && void eng.minimizeWindow(front.id) },
        ...(windowItems.length ? [{ kind: "separator" as const }, ...windowItems] : []),
      ],
    },
  ]
}

/* ------------------------------ The pack ------------------------------ */

const savePrompt = { message: "Do you want to save changes to “{doc}” before closing?", detail: "If you don't save, your changes will be lost.", buttons: ["Save", "Don't Save", "Cancel"] as [string, string, string], icon: "warning" as const }

const pack: ThemePack = {
  id: "macosx",
  className: "aq",
  screen: { width: 1024, height: 768, pixelated: false, letterbox: "var(--room)" },
  // Zooming, desktop icons and title bars stay clear of the Dock.
  workArea: { top: 22, right: 0, bottom: 64, left: 0 },
  behaviour: {
    menus: "global-bar",
    dialect: "mac",
    layout: "overlap",
    drag: "live",
    resize: "live",
    resizeHandle: "grow-box",
    minimize: "dock",
    maximize: true,
    titleDoubleClick: "minimize",
    doubleClickMs: 500,
    openAnimation: "scale",
    minimizeAnimation: "genie",
    pressDragMenus: true,
    iconGrid: { w: 90, h: 90, origin: "top-right", flow: "column", margin: 8 },
    extensions: "hide-known",
    folders: "spatial",
    confirmShutdown: true,
  },
  metrics: { titleBar: 22, minW: 160, minH: 100, cascade: 22, menu: { sideOffset: 0, alignOffset: 0, subSideOffset: 0, subAlignOffset: -5 } },
  vocab: {
    desktopApp: "Finder",
    disk: "Yesterdisk",
    trash: "Trash",
    folder: "Folder",
    newFolder: "untitled folder",
    newText: "Untitled",
    untitledText: "Untitled",
    untitledPicture: "Untitled",
    shutDown: "Shut Down",
    computer: "Computer",
  },
  apps: {
    files: {
      title: "Finder",
      icon: "app-finder",
      size: { w: 520, h: 340 },
      options: {
        diskInfo: "line",
        // An iBook's or a Power Mac's disk in 2001.
        disks: [10e9, 20e9, 40e9, 80e9],
        // The system took about 1.5 GB.
        diskSystem: 1.5e9,
        views: ["icons", "details"],
        types: { folder: "Folder", text: "Plain text document", picture: "Picture", unknown: "Document" },
      } satisfies FilesOptions,
    },
    text: {
      title: "TextEdit",
      icon: "app-notepad",
      size: { w: 480, h: 360 },
      options: { titleFormat: "{doc}", untitled: "Untitled", menus: "mac", wrap: "always", savePrompt } satisfies TextOptions,
    },
    paint: {
      // No paint program came with the system; ours takes a plain name.
      title: "Paint",
      icon: "app-paint",
      size: { w: 600, h: 440 },
      options: {
        newSize: { w: 480, h: 360 },
        palette: PALETTE,
        tools: ["select", "eraser", "fill", "picker", "pencil", "brush", "spray", "text", "line", "rect", "ellipse", "rrect"],
        fillStyles: true,
        undo: 20,
        titleFormat: "{doc}",
        toolNames: { select: "Select", eraser: "Eraser", fill: "Paint Bucket", picker: "Eyedropper", pencil: "Pencil", brush: "Brush", spray: "Spray", text: "Text", line: "Line", rect: "Rectangle", ellipse: "Oval", rrect: "Rounded Rectangle" },
        savePrompt,
      } satisfies PaintOptions,
    },
    puzzle: {
      title: "Puzzle",
      icon: "app-puzzle",
      size: { w: 200, h: 226 },
      resizable: false,
      options: { size: 4, tile: 44 } satisfies PuzzleOptions,
    },
    display: {
      title: "System Preferences",
      icon: "control-panel",
      size: { w: 460, h: 300 },
      resizable: false,
      // An application in its own right here, not a desk accessory: the bar names it.
      ownsBar: true,
      options: {
        title: "Desktop",
        previewMonitor: false,
        apply: "live",
        modes: ["tile", "center", "stretch"],
        labels: { wallpaper: "Desktop Picture", browse: "Choose…", display: "Position", stretch: "Stretch to Fill Screen", tile: "Tile", center: "Center" },
      } satisfies DisplayOptions,
    },
    about: {
      title: "About Yesterdesk",
      icon: "help",
      size: { w: 360, h: 300 },
      resizable: false,
      options: { caption: "{era}, as it looked in {year}." } satisfies AboutOptions,
    },
    dialog: {
      title: "",
      icon: "",
      size: { w: 420, h: 260 },
      options: {
        place: "sheet",
        nameOnOpen: false,
        labels: { lookIn: "From:", saveAs: "Save as:", up: "Enclosing folder" },
        shutdown: {
          prompt: "Are you sure you want to shut down your computer now?",
          icon: "dlg-question",
          style: "confirm",
          choices: [{ id: "shutdown", label: "Shut Down" }],
          ok: "Shut Down",
          cancel: "Cancel",
        },
        shutdownSize: { w: 420, h: 130 },
      } satisfies DialogOptions,
    },
  },
  icons,
  fileIcons: { folder: "folder", text: "file-text", picture: "file-picture", unknown: "file-unknown" },
  sounds,
  wallpapers,
  defaultWallpaper: { id: "tide" },
  // The Trash lives in the Dock, not on the desktop.
  special: [{ key: "disk", label: "Yesterdisk", icon: "drive", open: { app: "files", props: { dir: "/" } }, at: { x: 926, y: 30 } }],
  paint: { palette: null, dither: "none", newSize: { w: 480, h: 360 } },
  components: { WindowFrame: Frame, TopBar, Shelf: Dock, Boot, Shutdown },
  systemMenu: (api) => {
    const recent: MenuEntry[] = api.recent.length
      ? api.recent.map((r) => ({ id: `recent:${r.path}`, label: escapeMnemonic(r.name), onSelect: () => api.openPath(r.path) }))
      : [{ id: "recent-empty", label: "(Empty)", disabled: true, onSelect: () => {} }]
    return {
      id: "system",
      label: "Yesterdesk",
      icon: "sys-mark",
      items: [
        { id: "about", label: "About Yesterdesk…", onSelect: api.about },
        { kind: "separator" },
        { id: "prefs", label: "System Preferences…", onSelect: () => api.launch("display") },
        { kind: "separator" },
        { kind: "submenu", id: "recent", label: "Recent Items", items: recent },
        { kind: "separator" },
        { id: "shut-down", label: "Shut Down…", onSelect: api.shutDown },
      ],
    }
  },
  desktopMenus: finderMenus,
  clock: (d) => `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "AM" : "PM"}`,
  animations: { minimize: genieMinimize, restore: genieRestore },
}

export default pack
