// The file browser every era shares: My Computer and Explorer, the Finder's
// windows, NeXT's viewer. One component; the pack names it and skins it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent } from "react"
import { Icon, iconUrl, useCtx, useDir, useDoubleClick, useEngine, useWinId, useWinProps, useWindowMenus } from "../../engine/react"
import { RenameField } from "../../engine/Desktop"
import { beginDrag, marquee } from "../../engine/dnd"
import { neighbour } from "../../engine/grid"
import { localRect } from "../../engine/anim"
import type { FilesOptions, FolderView } from "../../engine/app-options"
import type { DesktopCommands, Engine } from "../../engine/engine"
import type { Entry, MenuDef, MenuEntry } from "../../engine/types"
import { basename, dirname, extOf } from "../../fs/names"
import { eraDisk, fmtWinBig } from "./disk"
import { resolveAddress } from "./address"
import { AddressBar, FoldersPane, TaskPane, Toolbar, type Task, type TaskSection } from "./chrome"

type View = FolderView
type SortBy = "name" | "type" | "size" | "date"
type Props = { dir: string; mode?: "explorer"; view?: View; sort?: SortBy; icon?: string }

/** Windows' My Computer and Control Panel: places with no folder behind them. */
const COMPUTER = "::computer"
const CONTROLS = "::controls"
const TRASH = "/Trash"
const isVirtual = (dir: string) => dir.startsWith("::")

interface Item {
  key: string
  label: string
  icon: string
  kind: Entry["kind"] | "drive" | "control" | "app"
  entry?: Entry
  /** What opening a virtual item does. */
  open?: () => void
}

let freeCache: number | null = null
/** The era's disk: its system and the visitor's files, and the room left (see eraDisk). */
function useDisk(disks?: number[], system?: number): { used: number; free: number | null; total: number | null } | null {
  const { vol } = useEngine()
  const [free, setFree] = useState(freeCache)
  const [used, setUsed] = useState<number | null>(null)
  useEffect(() => {
    if (freeCache !== null) return
    navigator.storage?.estimate?.().then(
      (e) => {
        freeCache = Math.max(0, (e.quota ?? 0) - (e.usage ?? 0))
        setFree(freeCache)
      },
      () => {},
    )
  }, [])
  useEffect(() => {
    let live = true
    let t: ReturnType<typeof setTimeout> | undefined
    const sum = () =>
      vol.walk("/").then(
        (all) => live && setUsed(all.reduce((s, e) => s + (e.kind === "folder" ? 0 : e.size), 0)),
        () => {},
      )
    void sum()
    const off = vol.onChange(() => {
      clearTimeout(t)
      t = setTimeout(sum, 250)
    })
    return () => {
      live = false
      clearTimeout(t)
      off()
    }
  }, [vol])
  return useMemo(() => (used === null ? null : eraDisk(used, free, disks, system)), [used, free, disks, system])
}

function fmtSize(n: number, d: string): string {
  if (d === "win") return n >= 10 * 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.ceil(n / 1024)}KB`
  return `${Math.ceil(n / 1024)}K`
}
function fmtBig(n: number): string {
  if (n >= 1073741824) return `${(n / 1073741824).toFixed(1)}GB`
  if (n >= 1048576) return `${(n / 1048576).toFixed(1)}MB`
  return `${Math.ceil(n / 1024)}KB`
}
function fmtDate(t: number, d: string): string {
  const x = new Date(t)
  if (d === "win") {
    const h = x.getHours() % 12 || 12
    return `${x.getMonth() + 1}/${x.getDate()}/${String(x.getFullYear()).slice(-2)} ${h}:${String(x.getMinutes()).padStart(2, "0")} ${x.getHours() < 12 ? "AM" : "PM"}`
  }
  return x.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })
}

function ancestors(dir: string): string[] {
  if (isVirtual(dir)) return ["/"]
  const out = ["/"]
  const parts = dir.split("/").filter(Boolean)
  for (let i = 1; i < parts.length; i++) out.push(`/${parts.slice(0, i).join("/")}`)
  return out
}

export default function FilesApp() {
  const eng = useEngine()
  const id = useWinId()
  const [p, set] = useWinProps<Props>()
  const { pack } = eng
  const { vocab, behaviour: b } = pack
  const d = b.dialect
  const win = d === "win"
  const o = (pack.apps.files?.options ?? {}) as FilesOptions
  const dir = p.dir ?? "/"
  const view: View = p.view ?? o.defaultView ?? "icons"
  const browser = view === "browser"
  const sort: SortBy = p.sort ?? "name"
  const explorer = p.mode === "explorer"
  const virtual = isVirtual(dir)
  const { entries, missing } = useDir(virtual ? null : dir)
  const [sel, setSel] = useState<string[]>([])
  const [anchor, setAnchor] = useState<string | null>(null)
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const dbl = useDoubleClick()
  const typed = useRef({ s: "", t: 0 })
  const disk = useDisk(o.disks, o.diskSystem)
  const displayTitle = pack.apps.display?.title ?? "Display"
  const ch = o.chrome
  // XP's Back and Forward: this window's own trail, gone when it closes, as XP's was.
  const [hist, setHist] = useState<{ back: string[]; fwd: string[] }>({ back: [], fwd: [] })
  // The task pane's Other Places checks the root for Desktop and Documents.
  const { entries: rootList } = useDir(ch?.tasks ? "/" : null)

  const typeName = (kind: Item["kind"], name = ""): string => {
    const t = o.types ?? {}
    if (kind === "folder") return t.folder ?? (win ? "File Folder" : "folder")
    if (kind === "text") return t.text ?? (win ? "Text Document" : `${pack.apps.text?.title ?? "text"} document`)
    if (kind === "picture") return t.picture ?? (win ? "Picture" : `${pack.apps.paint?.title ?? "paint"} document`)
    if (kind === "drive") return win ? "Local Disk" : "disk"
    if (kind === "control") return win ? "Control Panel" : "control panel"
    if (kind === "app") return win ? "Application" : "application"
    return t.unknown ?? (extOf(name) ? `${extOf(name).toUpperCase()} File` : win ? "File" : "document")
  }

  const dirLabel = (path: string): string => {
    if (path === "/") return o.computer?.drive ?? vocab.disk
    if (path === COMPUTER) return vocab.computer
    if (path === CONTROLS) return o.computer?.controlPanel ?? "Control Panel"
    if (path === TRASH) return vocab.trash
    return eng.label({ name: basename(path), path })
  }
  const dirIcon = (path: string) => (path === "/" ? "drive" : path === COMPUTER ? "computer" : path === CONTROLS ? "control-panel" : path === TRASH ? "trash" : "folder")

  // Navigate: in place (Explorer, browse eras), or a window per folder (spatial eras).
  // NeXT's browser: after a move, focus follows into the new last column,
  // selecting what `pending` names ("first", a path, or "" for nothing).
  const pending = useRef<string | null>(null)
  const go = (path: string, from?: HTMLElement | null, select = "") => {
    if (explorer || b.folders === "browse") {
      if (browser && path === dir) return void listRef.current?.focus({ preventScroll: true })
      if (browser) pending.current = select
      if (path !== dir) setHist((h) => ({ back: [...h.back.slice(-49), dir], fwd: [] }))
      set({ dir: path })
      setSel([])
      setFocusKey(null)
      return
    }
    const layer = eng.screen.el
    eng.openFrom = from && layer ? localRect(layer, eng.screen.scale, from) : null
    eng.launch("files", { dir: path }, { title: dirLabel(path), reuse: (w) => w.props.dir === path && !w.props.mode })
  }
  const up = () => {
    if (browser) {
      if (dir !== "/") go(dirname(dir), null, dir)
      return
    }
    if (dir === COMPUTER) return
    if (dir === "/") {
      if (o.computer) go(COMPUTER)
      return
    }
    if (dir === CONTROLS) return go(COMPUTER)
    go(dirname(dir))
  }
  const travel = (way: "back" | "fwd") => {
    const to = way === "back" ? hist.back[hist.back.length - 1] : hist.fwd[0]
    if (to === undefined) return
    setHist(way === "back" ? { back: hist.back.slice(0, -1), fwd: [dir, ...hist.fwd] } : { back: [...hist.back, dir], fwd: hist.fwd.slice(1) })
    set({ dir: to })
    setSel([])
    setFocusKey(null)
  }
  const parentOf = (path: string): string | null => (path === COMPUTER ? null : path === CONTROLS ? COMPUTER : path === "/" ? (o.computer ? COMPUTER : null) : dirname(path))

  const items: Item[] = useMemo(() => {
    if (dir === COMPUTER)
      return [
        { key: "::drive", label: o.computer?.drive ?? vocab.disk, icon: "drive", kind: "drive" as const, open: () => go("/") },
        ...(o.computer?.controlPanel ? [{ key: CONTROLS, label: o.computer.controlPanel, icon: "control-panel", kind: "control" as const, open: () => go(CONTROLS) }] : []),
      ]
    if (dir === CONTROLS) return [{ key: "::display", label: displayTitle, icon: "display", kind: "control" as const, open: () => void eng.launch("display", {}, { reuse: () => true }) }]
    const list = (entries ?? []).filter((e) => !e.name.startsWith(".") && !(dir === "/" && e.path === TRASH))
    const names = list.map((e) => e.name)
    const out: Item[] = list.map((e) => ({ key: e.path, label: eng.label(e, names), icon: eng.iconOf(e), kind: e.kind, entry: e }))
    for (const app of o.apps?.[dir] ?? []) {
      const s = eng.pack.apps[app]
      if (s) out.push({ key: `::app:${app}`, label: s.title, icon: s.icon, kind: "app", open: () => void eng.launch(app) })
    }
    const byName = (a: Item, c: Item) => a.label.localeCompare(c.label, undefined, { sensitivity: "base", numeric: true })
    const cmp: Record<SortBy, (a: Item, c: Item) => number> = {
      name: byName,
      type: (a, c) => typeName(a.kind, a.entry?.name).localeCompare(typeName(c.kind, c.entry?.name)) || byName(a, c),
      size: (a, c) => (a.entry?.size ?? 0) - (c.entry?.size ?? 0) || byName(a, c),
      date: (a, c) => (c.entry?.mtime ?? 0) - (a.entry?.mtime ?? 0) || byName(a, c),
    }
    // Windows lists folders first; the Mac sorts them in with everything else.
    return out.sort((a, c) => (win ? (a.kind === "folder" ? 0 : 1) - (c.kind === "folder" ? 0 : 1) : 0) || cmp[sort](a, c))
    // `go` and `typeName` read only stable values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dir, entries, sort, eng, vocab, o, win, displayTitle])
  const byKey = useMemo(() => new Map(items.map((i) => [i.key, i])), [items])

  // A folder that's gone: Explorer climbs to its parent; a folder's own window closes.
  useEffect(() => {
    if (!missing) return
    if (explorer || b.folders === "browse") set({ dir: dirname(dir) })
    else void eng.closeWindow(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing])

  // Selections of items that left the folder are dropped (once it has loaded).
  useEffect(() => {
    if (!virtual && entries === null) return
    setSel((s) => (s.every((k) => byKey.has(k)) ? s : s.filter((k) => byKey.has(k))))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byKey])

  const title = explorer
    ? (o.exploring ?? "Exploring - {dir}").replace("{dir}", dirLabel(dir)).replace("{path}", virtual ? dirLabel(dir) : eng.pathLabel(dir).replace(/\\$/, ""))
    : o.titlePath && !virtual && dir !== TRASH
      ? eng.pathLabel(dir)
      : dirLabel(dir)
  const icon = dirIcon(dir)
  useEffect(() => {
    eng.desk.getState().setTitle(id, title)
    if (p.icon !== icon) set({ icon })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, icon])

  const itemEl = (k: string) => listRef.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(k)}"]`) ?? null
  const selected = () => sel.map((k) => byKey.get(k)).filter((i): i is Item => !!i)
  const paths = (list: Item[]) => list.map((i) => i.entry?.path).filter((x): x is string => !!x)

  const openItem = (it: Item) => {
    const el = itemEl(it.key)
    if (it.open) return it.open()
    if (!it.entry) return
    if (it.entry.kind === "folder") return go(it.entry.path, el?.querySelector<HTMLElement>("[data-hit]") ?? el)
    const layer = eng.screen.el
    eng.openFrom = el && layer ? localRect(layer, eng.screen.scale, el.querySelector("[data-hit]") ?? el) : null
    void eng.openEntry(it.entry, { from: id })
  }
  const openSel = () => selected().forEach(openItem)
  const trashSel = () => {
    const ps = paths(selected())
    if (ps.length) void eng.trash(ps)
  }
  const restoreSel = () => {
    const ps = paths(selected())
    if (ps.length) void eng.restoreFromTrash(ps)
  }
  const startRename = (k?: string) => {
    const key = k ?? (sel.length === 1 ? sel[0] : null)
    if (key && byKey.get(key)?.entry) setRenaming(key)
  }
  const selectAll = () => setSel(items.map((i) => i.key))
  const invert = () => setSel(items.filter((i) => !sel.includes(i.key)).map((i) => i.key))
  const canCreate = !virtual && dir !== TRASH
  const create = async (kind: "folder" | "text") => {
    if (!canCreate) return
    const e = kind === "folder" ? await eng.newFolder(dir) : await eng.newText(dir)
    if (!e) return
    setSel([e.path])
    setFocusKey(e.path)
    if (win) setRenaming(e.path)
  }
  const inTrash = dir === TRASH
  const anyFiles = items.some((i) => i.entry)
  const canDelete = sel.length > 0 && selected().every((i) => i.entry)

  const setView = (v: View) => set({ view: v })
  const viewItems = (): MenuEntry[] =>
    o.viewNames
      ? Object.entries(o.viewNames).map(([v, label]) => ({ id: `v-${v}`, label, radio: true, checked: view === v, onSelect: () => setView(v as View) }))
      : [
          { id: "v-icons", label: win ? "Lar&ge Icons" : "by Icon", radio: true, checked: view === "icons", onSelect: () => setView("icons") },
          { id: "v-list", label: win ? "&List" : "by Small Icon", radio: true, checked: view === "list", onSelect: () => setView("list") },
          { id: "v-details", label: win ? "&Details" : "by Name", radio: true, checked: view === "details", onSelect: () => setView("details") },
        ]
  const arrangeItems = (): MenuEntry[] => [
    { id: "by-name", label: win ? "by &Name" : "by Name", radio: true, checked: sort === "name", onSelect: () => set({ sort: "name" }) },
    { id: "by-type", label: win ? "by &Type" : "by Kind", radio: true, checked: sort === "type", onSelect: () => set({ sort: "type" }) },
    { id: "by-size", label: win ? "by Si&ze" : "by Size", radio: true, checked: sort === "size", onSelect: () => set({ sort: "size" }) },
    { id: "by-date", label: win ? "by &Date" : "by Date", radio: true, checked: sort === "date", onSelect: () => set({ sort: "date" }) },
  ]
  const newItems = (): MenuEntry[] => [
    { id: "new-folder", label: win ? "&Folder" : vocab.newFolder, icon: win ? pack.fileIcons.folder : undefined, onSelect: () => void create("folder") },
    { kind: "separator" },
    { id: "new-text", label: win ? "Text Document" : `New ${pack.apps.text?.title ?? "Text"} Document`, icon: win ? pack.fileIcons.text : undefined, onSelect: () => void create("text") },
  ]

  // The commands the Finder's menus act on when this window is in front.
  const cmds: DesktopCommands = {
    selection: () => sel,
    open: openSel,
    trash: trashSel,
    rename: () => startRename(),
    cleanUp: () => set({ sort: "name" }),
    arrange: (by) => set({ sort: by }),
    selectAll,
    newFolder: () => void create("folder"),
    newText: () => void create("text"),
    view: { current: view, set: setView },
    dir,
    close: () => void eng.closeWindow(id),
  }
  const cmdsRef = useRef(cmds)
  cmdsRef.current = cmds
  const live: DesktopCommands = useMemo(
    () => ({
      selection: () => cmdsRef.current.selection(),
      open: () => cmdsRef.current.open(),
      trash: () => cmdsRef.current.trash(),
      rename: () => cmdsRef.current.rename(),
      cleanUp: () => cmdsRef.current.cleanUp(),
      arrange: (by) => cmdsRef.current.arrange(by),
      selectAll: () => cmdsRef.current.selectAll(),
      newFolder: () => cmdsRef.current.newFolder(),
      newText: () => cmdsRef.current.newText(),
      get view() {
        return cmdsRef.current.view
      },
      get dir() {
        return cmdsRef.current.dir
      },
      close: () => cmdsRef.current.close?.(),
    }),
    [],
  )

  const menus = useMemo((): MenuDef[] => {
    if (!win) return pack.desktopMenus ? pack.desktopMenus(eng, live) : []
    const file: MenuEntry[] = [
      { id: "open", label: "&Open", disabled: !sel.length, onSelect: openSel },
      ...(sel.length === 1 && byKey.get(sel[0])?.kind === "folder" ? [{ id: "explore", label: "&Explore", onSelect: () => eng.launch("files", { dir: sel[0], mode: "explorer" }, { title: "" }) }] : []),
      { kind: "separator" },
    ]
    if (canCreate) file.push({ kind: "submenu", id: "new", label: "Ne&w", items: newItems() }, { kind: "separator" })
    if (inTrash) file.push({ id: "restore", label: "R&estore", disabled: !canDelete, onSelect: restoreSel }, { id: "empty", label: `Empty ${vocab.trash}`, disabled: !anyFiles, onSelect: () => void eng.emptyTrash() }, { kind: "separator" })
    file.push(
      { id: "delete", label: "&Delete", disabled: !canDelete, onSelect: trashSel },
      { id: "rename", label: "Rena&me", disabled: sel.length !== 1 || !byKey.get(sel[0])?.entry, onSelect: () => startRename() },
      { kind: "separator" },
      { id: "close", label: "&Close", onSelect: () => void eng.closeWindow(id) },
    )
    return [
      { id: "file", label: "&File", items: file },
      {
        id: "edit",
        label: "&Edit",
        items: [
          { id: "select-all", label: "Select &All", shortcut: { key: "A", mod: true }, disabled: !items.length, onSelect: selectAll },
          { id: "invert", label: "&Invert Selection", disabled: !items.length, onSelect: invert },
        ],
      },
      {
        id: "view",
        label: "&View",
        items: ch?.toolbar
          ? [
              { kind: "submenu", id: "bar", label: "E&xplorer Bar", items: [{ id: "folders", label: "F&olders", checked: explorer, onSelect: () => set({ mode: explorer ? undefined : "explorer" }) }] },
              { kind: "separator" },
              ...viewItems(),
              { kind: "separator" },
              { kind: "submenu", id: "arrange", label: "Arrange &Icons", items: arrangeItems() },
              { kind: "separator" },
              {
                kind: "submenu",
                id: "goto",
                label: "&Go To",
                items: [
                  { id: "back", label: "&Back", shortcut: { key: "ArrowLeft", alt: true }, disabled: !hist.back.length, onSelect: () => travel("back") },
                  { id: "forward", label: "&Forward", shortcut: { key: "ArrowRight", alt: true }, disabled: !hist.fwd.length, onSelect: () => travel("fwd") },
                  { id: "up", label: "&Up One Level", disabled: parentOf(dir) === null, onSelect: up },
                ],
              },
            ]
          : [
              ...viewItems(),
              { kind: "separator" },
              { kind: "submenu", id: "arrange", label: "Arrange &Icons", items: arrangeItems() },
              { kind: "separator" },
              { id: "up", label: "&Up One Level", disabled: dir === COMPUTER || (dir === "/" && !o.computer), onSelect: up },
            ],
      },
      { id: "help", label: "&Help", items: [{ id: "about", label: "&About Yesterdesk", onSelect: () => eng.about() }] },
    ]
    // Rebuilt when what they show changes; handlers read this render's state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win, sel, view, sort, dir, items, pack, eng, live, hist, explorer])
  useWindowMenus(menus)

  useCtx(`fitem:${id}`, (_at, target) => {
    const k = target.closest<HTMLElement>("[data-key]")?.dataset.key
    const it = k ? byKey.get(k) : null
    if (!it) return null
    const now = sel.includes(it.key) ? sel : [it.key]
    if (now !== sel) setSel(now)
    setFocusKey(it.key)
    const list = now.map((x) => byKey.get(x)).filter((i): i is Item => !!i)
    const out: MenuEntry[] = [{ id: "open", label: win ? "&Open" : "Open", default: true, onSelect: () => list.forEach(openItem) }]
    if (it.kind === "folder" && win) out.push({ id: "explore", label: "&Explore", onSelect: () => eng.launch("files", { dir: it.key, mode: "explorer" }, { title: "" }) })
    if (!it.entry) return out
    out.push({ kind: "separator" })
    if (inTrash) out.push({ id: "restore", label: win ? "R&estore" : "Put Away", onSelect: () => void eng.restoreFromTrash(paths(list)) })
    out.push(
      { id: "delete", label: win ? "&Delete" : inTrash ? "Delete Now" : `Move to ${vocab.trash}`, onSelect: () => void eng.trash(paths(list)) },
      { id: "rename", label: win ? "Rena&me" : "Rename", disabled: list.length !== 1, onSelect: () => startRename(it.key) },
    )
    return out
  })
  useCtx(`fbg:${id}`, () => {
    setSel([])
    const out: MenuEntry[] = [
      { kind: "submenu", id: "view", label: win ? "&View" : "View", items: viewItems() },
      { kind: "submenu", id: "arrange", label: win ? "Arrange &Icons" : "Arrange", items: arrangeItems() },
    ]
    if (canCreate) out.push({ kind: "separator" }, { kind: "submenu", id: "new", label: win ? "Ne&w" : "New", items: newItems() })
    if (inTrash) out.push({ kind: "separator" }, { id: "empty", label: win ? `E&mpty ${vocab.trash}` : `Empty ${vocab.trash}`, disabled: !anyFiles, onSelect: () => void eng.emptyTrash() })
    return out
  })

  const onBgDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.button !== 0) return
    listRef.current?.focus({ preventScroll: true })
    const base = e.ctrlKey || e.metaKey || e.shiftKey ? sel : []
    setSel(base)
    if (view !== "details" && !browser) marquee(eng, e.nativeEvent, listRef.current!, base, setSel)
  }

  const onItemDown = (e: RPointerEvent<HTMLDivElement>, it: Item) => {
    if (e.button !== 0 || renaming === it.key) return
    setFocusKey(it.key)
    if (dbl(e, `${id}:${it.key}`)) {
      if (!sel.includes(it.key)) setSel([it.key])
      ;(sel.includes(it.key) ? selected() : [it]).forEach(openItem)
      return
    }
    let next = sel
    const toggle = e.ctrlKey || e.metaKey
    if (e.shiftKey && anchor && byKey.has(anchor)) {
      const a = items.findIndex((i) => i.key === anchor)
      const z = items.findIndex((i) => i.key === it.key)
      next = items.slice(Math.min(a, z), Math.max(a, z) + 1).map((i) => i.key)
    } else if (toggle) {
      next = sel.includes(it.key) ? sel.filter((k) => k !== it.key) : [...sel, it.key]
      setAnchor(it.key)
    } else if (!sel.includes(it.key)) {
      next = [it.key]
      setAnchor(it.key)
    }
    setSel(next)
    if (!next.includes(it.key) || virtual) return
    const drag = next
      .map((k) => ({ key: k, path: byKey.get(k)?.entry?.path, el: itemEl(k) }))
      .filter((x): x is { key: string; path: string; el: HTMLElement } => !!x.el && !!x.path)
    beginDrag(eng, e.nativeEvent, drag, {
      from: "folder",
      onClick: () => {
        if (!toggle && !e.shiftKey && next.length > 1) setSel([it.key])
        // The browser opens a folder into the next column on a click.
        if (browser && !toggle && !e.shiftKey && it.kind === "folder") go(it.key)
      },
    })
  }

  const posOf = (k: string) => {
    const el = itemEl(k)
    return { x: el?.offsetLeft ?? 0, y: el?.offsetTop ?? 0 }
  }
  const moveTo = (k: string | null, extend: boolean, keep: boolean) => {
    if (!k) return
    setFocusKey(k)
    if (extend && anchor) {
      const a = items.findIndex((i) => i.key === anchor)
      const z = items.findIndex((i) => i.key === k)
      setSel(items.slice(Math.min(a, z), Math.max(a, z) + 1).map((i) => i.key))
    } else if (!keep) {
      setSel([k])
      setAnchor(k)
    }
    const el = itemEl(k)
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }

  const onKey = (e: RKeyboardEvent<HTMLDivElement>) => {
    if (renaming || (e.target as HTMLElement).closest(".yd-rename")) return
    if (ch?.toolbar && e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) return
    const cur = focusKey && byKey.has(focusKey) ? focusKey : (sel[sel.length - 1] ?? null)
    const dirs = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as const
    const mod = e.ctrlKey || e.metaKey
    if (browser && (e.key === "ArrowLeft" || e.key === "ArrowRight") && !mod && !e.shiftKey && !e.altKey) {
      // Left goes back a column with the folder you came from selected; right
      // goes into the selected folder.
      e.preventDefault()
      const it = cur ? byKey.get(cur) : null
      if (e.key === "ArrowLeft") up()
      else if (it?.kind === "folder") go(it.key, null, "first")
      return
    }
    if (e.key in dirs && !(mod && e.key === "ArrowUp" && !win)) {
      e.preventDefault()
      if (!cur) return moveTo(items[0]?.key ?? null, false, false)
      const others = items.filter((i) => i.key !== cur).map((i) => ({ key: i.key, p: posOf(i.key) }))
      moveTo(neighbour(posOf(cur), others, dirs[e.key as keyof typeof dirs]), e.shiftKey, mod)
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault()
      moveTo((e.key === "Home" ? items[0] : items[items.length - 1])?.key ?? null, e.shiftKey, mod)
    } else if (e.key === "Enter" && !e.altKey) {
      e.preventDefault()
      openSel()
    } else if (e.key === "Backspace" && !mod) {
      e.preventDefault()
      up()
    } else if (mod && e.key === "ArrowUp") {
      e.preventDefault()
      up()
    } else if (e.key === "F2") {
      e.preventDefault()
      startRename()
    } else if (e.key === "Delete" || (e.key === "Backspace" && e.metaKey)) {
      e.preventDefault()
      trashSel()
    } else if (e.key === " " && cur) {
      e.preventDefault()
      setSel(mod && sel.includes(cur) ? sel.filter((k) => k !== cur) : mod ? [...sel, cur] : [cur])
    } else if (e.key === "Escape" && !mod && !e.altKey && sel.length) {
      e.preventDefault()
      e.stopPropagation()
      setSel([])
    } else if (e.key.length === 1 && !mod && !e.altKey && /\S/.test(e.key)) {
      const now = e.timeStamp
      typed.current = { s: now - typed.current.t < 800 ? typed.current.s + e.key.toLowerCase() : e.key.toLowerCase(), t: now }
      const q = typed.current.s
      const start = cur ? items.findIndex((i) => i.key === cur) : -1
      const from = start + (q.length === 1 ? 1 : 0)
      const hit = [...items.slice(from), ...items.slice(0, from)].find((i) => i.label.toLowerCase().startsWith(q))
      if (hit) {
        e.preventDefault()
        moveTo(hit.key, false, false)
      }
    }
  }

  const tabKey = focusKey && byKey.has(focusKey) ? focusKey : (sel.find((k) => byKey.has(k)) ?? items[0]?.key)

  // Once the browser's new folder has loaded: select what `pending` names and focus it.
  useLayoutEffect(() => {
    const want = pending.current
    if (want === null || (!virtual && entries === null)) return
    pending.current = null
    const k = want === "first" ? (items[0]?.key ?? null) : want && byKey.has(want) ? want : null
    if (k) {
      setSel([k])
      setFocusKey(k)
      setAnchor(k)
    }
    const t = (k ? itemEl(k) : null) ?? listRef.current
    t?.focus({ preventScroll: true })
    t?.scrollIntoView({ block: "nearest", inline: "nearest" })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items])
  const browseRef = useRef<HTMLDivElement>(null)
  const [ncols, setNcols] = useState(3)
  const { entries: rootEntries } = useDir(browser && o.shelf?.length ? "/" : null)
  useLayoutEffect(() => {
    const el = browseRef.current
    if (!el) return
    const fit = () => setNcols(Math.max(1, Math.floor(el.clientWidth / 150)))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [browser])
  // The last column stays in view as the path grows past the window.
  useLayoutEffect(() => {
    const el = browseRef.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [dir, ncols, browser])
  const total = items.reduce((n, i) => n + (i.entry?.kind !== "folder" ? (i.entry?.size ?? 0) : 0), 0)
  const selTotal = selected().reduce((n, i) => n + (i.entry?.kind !== "folder" ? (i.entry?.size ?? 0) : 0), 0)
  const dropKey = virtual ? undefined : inTrash ? "trash" : `dir:${dir}`
  const small = view !== "icons" && view !== "tiles"

  const head =
    view === "details" ? (
        <div className="yd-files-head" role="presentation">
          {(
            [
              ["name", win ? "Name" : "Name"],
              ["size", win ? "Size" : "Size"],
              ["type", win ? "Type" : "Kind"],
              ["date", win ? "Modified" : "Last Modified"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" className={`yd-files-col yd-fcol-${k}`} aria-pressed={sort === k} tabIndex={-1} onClick={() => set({ sort: k })}>
              {label}
            </button>
          ))}
        </div>
      ) : null
  const listbox = (
      <div
        ref={listRef}
        className="yd-files-items yd-scroll"
        data-view={view}
        role="listbox"
        aria-label={dirLabel(dir)}
        aria-multiselectable="true"
        aria-orientation={view === "list" ? "horizontal" : "vertical"}
        tabIndex={-1}
        data-autofocus={items.length ? undefined : ""}
        data-drop={dropKey}
        data-ctx={`fbg:${id}`}
        onPointerDown={onBgDown}
        onKeyDown={onKey}
      >
        {items.map((it) => {
          const on = sel.includes(it.key)
          // The packs wash a selected picture in the highlight, masked to its shape.
          const spec = (small ? eng.icon(`${it.icon}-sm`) : undefined) ?? eng.icon(it.icon)
          return (
            <div
              key={it.key}
              className="yd-fitem"
              role="option"
              aria-selected={on}
              aria-label={it.label}
              tabIndex={it.key === tabKey ? 0 : -1}
              data-autofocus={it.key === tabKey ? "" : undefined}
              data-key={it.key}
              data-selected={on || undefined}
              data-kind={it.kind}
              data-ctx={`fitem:${id}`}
              data-drop={it.kind === "folder" ? `dir:${it.key}` : undefined}
              onPointerDown={(e) => onItemDown(e, it)}
              onFocus={() => setFocusKey(it.key)}
            >
              <span className="yd-fitem-img" data-hit="" style={spec ? ({ "--ico": `url("${iconUrl(spec.svg)}")` } as CSSProperties) : undefined}>
                <Icon id={it.icon} size={small ? "sm" : "lg"} />
              </span>
              {renaming === it.key && it.entry ? (
                <RenameField
                  initial={it.label}
                  isFolder={it.kind === "folder"}
                  onDone={(name) => {
                    setRenaming(null)
                    const path = it.entry!.path
                    if (name === null || name === it.label) {
                      itemEl(it.key)?.focus({ preventScroll: true })
                      return
                    }
                    void eng.rename(path, name).then((to) => {
                      const k = to ?? it.key
                      setSel([k])
                      setFocusKey(k)
                      requestAnimationFrame(() => itemEl(k)?.focus({ preventScroll: true }))
                    })
                  }}
                />
              ) : (
                <span className="yd-fitem-label" data-hit-label="">
                  {it.label}
                </span>
              )}
              {view === "tiles" ? (
                <>
                  <span className="yd-fitem-sub">{it.key === CONTROLS ? "System Folder" : typeName(it.kind, it.entry?.name)}</span>
                  {it.entry && it.kind !== "folder" ? <span className="yd-fitem-sub">{`${Math.ceil(it.entry.size / 1024).toLocaleString("en-US")} KB`}</span> : null}
                </>
              ) : null}
              {view === "details" ? (
                <>
                  <span className="yd-fcol-size">{it.entry && it.kind !== "folder" ? fmtSize(it.entry.size, d) : ""}</span>
                  <span className="yd-fcol-type">{typeName(it.kind, it.entry?.name)}</span>
                  <span className="yd-fcol-date">{it.entry ? fmtDate(it.entry.mtime, d) : ""}</span>
                </>
              ) : null}
            </div>
          )
        })}
      </div>
  )
  const list = (
    <div className="yd-files-pane">
      {head}
      {listbox}
    </div>
  )

  // NeXT's browser: the shelf, then a column per folder on the path, each
  // under its icon, with the folder you're in last; the columns past it
  // stand empty (the first shows a lone selection's icon).
  const chain = virtual ? [] : dir === "/" ? ["/"] : [...ancestors(dir), dir]
  const lone = sel.length === 1 ? byKey.get(sel[0]) : undefined
  const units = Math.max(ncols, chain.length)
  const onBrowseRow = (e: RPointerEvent<HTMLElement>, entry: Entry, col: string) => {
    if (e.button !== 0) return
    if (dbl(e, `${id}:${entry.path}`) && entry.kind !== "folder") return void eng.openEntry(entry, { from: id })
    if (entry.kind === "folder") go(entry.path)
    else go(col, null, entry.path)
  }
  const shelf = (o.shelf ?? []).filter((path) => path === "/" || rootEntries?.some((e) => e.path === path && e.kind === "folder"))
  const browserView = (
    <div className="yd-browser">
      {shelf.length ? (
        <div className="yd-browser-shelf" role="toolbar" aria-label="Shelf">
          {shelf.map((path) => (
            <button key={path} type="button" className="yd-shelf-item" data-current={path === dir || undefined} data-drop={`dir:${path}`} onClick={() => go(path)}>
              <Icon id={dirIcon(path)} size="lg" />
              <span className="yd-shelf-label">{dirLabel(path)}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div ref={browseRef} className="yd-browser-scroll" style={{ "--bcols": ncols } as CSSProperties}>
        {Array.from({ length: units }, (_, i) => {
          const path = chain[i]
          if (path === undefined) {
            const shown = i === chain.length ? lone : undefined
            return (
              <div key={`blank-${i}`} className="yd-bunit" data-blank="">
                <div className="yd-bhead" aria-hidden="true">
                  {shown ? (
                    <>
                      <Icon id={shown.icon} size="lg" />
                      <span className="yd-bhead-label">{shown.label}</span>
                    </>
                  ) : null}
                </div>
                <div className="yd-bcol" />
              </div>
            )
          }
          const last = i === chain.length - 1
          return (
            <div key={path} className="yd-bunit" data-current={last || undefined}>
              <button type="button" className="yd-bhead" tabIndex={-1} data-drop={`dir:${path}`} onClick={() => go(path)}>
                <Icon id={dirIcon(path)} size="lg" />
                <span className="yd-bhead-label">{dirLabel(path)}</span>
              </button>
              {last ? listbox : <BrowserColumn path={path} child={chain[i + 1]} label={dirLabel} onRow={onBrowseRow} />}
            </div>
          )
        })}
      </div>
    </div>
  )

  const n = sel.length || items.length
  const commas = (x: number) => x.toLocaleString("en-US")
  const kb = (x: number) => commas(Math.floor(x / 1024))
  const status =
    o.statusBar === "manager" ? (
      <div className="yd-statusbar" role="status">
        <span className="yd-status-cell">{sel.length ? `Selected ${sel.length} file(s) (${commas(selTotal)} bytes)` : disk?.free != null ? `C: ${kb(disk.free)}KB free${disk.total ? `, ${kb(disk.total)}KB total` : ""}` : ""}</span>
        <span className="yd-status-cell">{`Total ${items.length} file(s) (${commas(total)} bytes)`}</span>
      </div>
    ) : o.statusBar ? (
    <div className="yd-statusbar" role="status">
      <span className="yd-status-cell">{sel.length ? `${n} object(s) selected` : `${n} object(s)`}</span>
      <span className="yd-status-cell">{dir === COMPUTER || dir === "/" ? (disk?.free != null ? `Free Space: ${fmtWinBig(disk.free)}` : "") : fmtSize(sel.length ? selTotal : total, d)}</span>
    </div>
  ) : null
  const itemCount = `${items.length} item${items.length === 1 ? "" : "s"}`
  const header =
    o.diskInfo === "line" ? (
      <div className="yd-files-info" data-line="" aria-live="polite">
        <span>{[sel.length ? `${sel.length} of ${itemCount} selected` : itemCount, disk?.free != null ? `${fmtBig(disk.free).replace(/([KMG]B)$/, " $1")} available` : ""].filter(Boolean).join(", ")}</span>
      </div>
    ) : o.diskInfo ? (
      <div className="yd-files-info" aria-live="polite">
        <span>{itemCount}</span>
        <span>{disk ? `${commas(Math.ceil(disk.used / 1024))}K in disk` : ""}</span>
        <span>{disk?.free != null ? `${kb(disk.free)}K available` : ""}</span>
      </div>
    ) : null

  if (ch) {
    const xpSize = (x: number) => (x < 1024 ? `${commas(x)} bytes` : fmtWinBig(x).replace(/([KMG]B)$/, " $1"))
    const xpDate = (t: number) => {
      const x = new Date(t)
      const h = x.getHours() % 12 || 12
      return `${x.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "2-digit", year: "numeric" })}, ${h}:${String(x.getMinutes()).padStart(2, "0")} ${x.getHours() < 12 ? "AM" : "PM"}`
    }
    const toggleFolders = () => set({ mode: explorer ? undefined : "explorer" })
    const toolbar = ch.toolbar ? (
      <Toolbar
        buttons={[
          { id: "back", icon: "tb-back", label: "Back", showLabel: true, disabled: !hist.back.length, onClick: () => travel("back") },
          { id: "forward", icon: "tb-forward", label: "Forward", disabled: !hist.fwd.length, onClick: () => travel("fwd") },
          { id: "up", icon: "tb-up", label: "Up", disabled: parentOf(dir) === null, onClick: up },
          "sep",
          { id: "folders", icon: "tb-folders", label: "Folders", showLabel: true, pressed: explorer, onClick: toggleFolders },
          "sep",
        ]}
        views={{ id: "views", label: "Views", items: viewItems() }}
      />
    ) : null

    // XP's Address list draws the namespace as a tree: the computer, its
    // drive and the folders down to this one, then the Recycle Bin.
    const step = o.computer ? 1 : 0
    const placeItem = (path: string, indent: number) => ({ id: `place-${path}`, label: dirLabel(path), icon: dirIcon(path), indent, checked: path === dir, onSelect: () => go(path) })
    const addressPlaces: MenuDef = {
      id: "places",
      label: "Places",
      items: [
        ...(o.computer ? [placeItem(COMPUTER, 0)] : []),
        placeItem("/", step),
        ...(virtual || dir === "/" || inTrash ? [] : [...ancestors(dir).slice(1), dir].map((path, i) => placeItem(path, step + 1 + i))),
        ...(o.computer?.controlPanel ? [placeItem(CONTROLS, step)] : []),
        placeItem(TRASH, 0),
      ],
    }
    const onAddress = async (typed: string): Promise<boolean> => {
      const r = await resolveAddress(
        typed,
        virtual ? "/" : dir,
        { computer: o.computer ? vocab.computer : undefined, controls: o.computer?.controlPanel, trash: vocab.trash, drive: dirLabel("/") },
        (path) => eng.vol.list(path),
        (e, names) => eng.label(e, names),
      )
      if (r && "place" in r) {
        go(r.place === "computer" ? COMPUTER : r.place === "controls" ? CONTROLS : TRASH)
        return true
      }
      if (r?.kind === "folder") {
        go(r.path)
        return true
      }
      if (r) {
        const e = await eng.vol.stat(r.path)
        if (e) {
          void eng.openEntry(e, { from: id })
          return true
        }
      }
      await eng.alert({ icon: "error", title: typed.trim() || dirLabel(dir), message: `Yesterdesk cannot find '${typed.trim()}'. Check the spelling and try again.`, parent: id })
      return false
    }
    const address = ch.address ? (
      <AddressBar path={virtual || inTrash ? dirLabel(dir) : eng.pathLabel(dir)} icon={dirIcon(dir)} places={addressPlaces} onGo={onAddress} />
    ) : null

    const one = sel.length === 1 ? byKey.get(sel[0]) : undefined
    const what = (it: Item) => (it.kind === "folder" ? "folder" : "file")
    const tasks: Task[] = []
    let tasksTitle = "File and Folder Tasks"
    if (dir === COMPUTER) {
      tasksTitle = "System Tasks"
      tasks.push({ id: "about", label: "View system information", icon: "dlg-info", onSelect: () => eng.about() })
      if (o.computer?.controlPanel) tasks.push({ id: "settings", label: "Change a setting", icon: "control-panel", onSelect: () => go(CONTROLS) })
    } else if (inTrash) {
      tasksTitle = `${vocab.trash} Tasks`
      if (anyFiles) tasks.push({ id: "empty", label: `Empty the ${vocab.trash}`, icon: "trash", onSelect: () => void eng.emptyTrash() })
      if (canDelete) tasks.push({ id: "restore", label: sel.length === 1 ? "Restore this item" : "Restore the selected items", icon: "task-restore", onSelect: restoreSel })
      else if (anyFiles) tasks.push({ id: "restore-all", label: "Restore all items", icon: "task-restore", onSelect: () => void eng.restoreFromTrash(paths(items)) })
    } else if (canCreate) {
      if (!sel.length) tasks.push({ id: "new-folder", label: "Make a new folder", icon: "task-new-folder", onSelect: () => void create("folder") })
      else if (one?.entry) {
        tasks.push(
          { id: "rename", label: `Rename this ${what(one)}`, icon: "task-rename", onSelect: () => startRename() },
          { id: "delete", label: `Delete this ${what(one)}`, icon: "task-delete", onSelect: trashSel },
        )
      } else if (canDelete) tasks.push({ id: "delete", label: "Delete the selected items", icon: "task-delete", onSelect: trashSel })
    }

    const has = (path: string) => !!rootList?.some((e) => e.path === path && e.kind === "folder")
    const cand = [parentOf(dir), inTrash && has("/Desktop") ? "/Desktop" : null, has("/Documents") ? "/Documents" : null, o.computer ? COMPUTER : null, (dir === COMPUTER || dir === "/") && o.computer?.controlPanel ? CONTROLS : null]
    const places = cand.filter((path, i): path is string => !!path && path !== dir && cand.indexOf(path) === i)

    const freeLines =
      disk?.free != null ? (
        <>
          <p>{`Free Space: ${xpSize(disk.free)}`}</p>
          {disk.total ? <p>{`Total Size: ${xpSize(disk.total)}`}</p> : null}
        </>
      ) : null
    const details =
      sel.length > 1 ? (
        <>
          <p>{`${sel.length} items selected.`}</p>
          {selTotal ? <p>{`Total File Size: ${xpSize(selTotal)}`}</p> : null}
        </>
      ) : one ? (
        <>
          <p className="yd-tp-name">{one.label}</p>
          <p>{one.key === CONTROLS ? "System Folder" : typeName(one.kind, one.entry?.name)}</p>
          {one.kind === "drive" ? freeLines : null}
          {one.entry ? <p>{`Date Modified: ${xpDate(one.entry.mtime)}`}</p> : null}
          {one.entry && one.kind !== "folder" ? <p>{`Size: ${xpSize(one.entry.size)}`}</p> : null}
        </>
      ) : (
        <>
          <p className="yd-tp-name">{dirLabel(dir)}</p>
          <p>{dir === "/" ? typeName("drive") : virtual || inTrash ? "System Folder" : typeName("folder")}</p>
          {dir === "/" ? freeLines : null}
        </>
      )
    const sections: TaskSection[] = [
      ...(tasks.length ? [{ id: "tasks", title: tasksTitle, tasks }] : []),
      ...(places.length ? [{ id: "places", title: "Other Places", tasks: places.map((path) => ({ id: path, label: dirLabel(path), icon: dirIcon(path), onSelect: () => go(path) })) }] : []),
      { id: "details", title: "Details", body: <div className="yd-tp-details">{details}</div>, collapsed: true },
    ]
    // Alt+Left and Alt+Right are Go To's Back and Forward, routed by the
    // engine. With nowhere to go they still belong to the window: the
    // browser's own Back would leave the desk.
    const onWinKey = (e: RKeyboardEvent<HTMLDivElement>) => {
      if (!ch.toolbar || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if ((e.key === "ArrowLeft" && !hist.back.length) || (e.key === "ArrowRight" && !hist.fwd.length)) e.preventDefault()
    }
    return (
      <div className="yd-content yd-files" data-view={view} data-chrome="" data-explorer={explorer || undefined} data-dir-kind={virtual ? "virtual" : inTrash ? "trash" : "folder"} onKeyDown={onWinKey}>
        {toolbar}
        {address}
        <div className="yd-webview">
          {explorer ? (
            <FoldersPane onClose={toggleFolders}>
              <FolderTree eng={eng} dir={dir} label={dirLabel} onGo={(path) => go(path)} passAlt />
            </FoldersPane>
          ) : ch.tasks ? (
            <TaskPane key={dir} sections={sections} />
          ) : null}
          {list}
        </div>
        {status}
      </div>
    )
  }

  return (
    <div className="yd-content yd-files" data-view={view} data-explorer={explorer || undefined} data-dir-kind={virtual ? "virtual" : inTrash ? "trash" : "folder"}>
      {header}
      {explorer ? (
        <div className="yd-explorer">
          {o.driveBar ? (
            <div className="yd-drivebar">
              <button type="button" className="yd-drive" data-current="" aria-label={`Drive C, ${o.driveBar}`} onClick={() => go("/")}>
                <Icon id="drive" size="sm" />
                <span aria-hidden="true">c</span>
              </button>
              <span className="yd-drivebar-label" aria-hidden="true">
                {o.driveBar}
              </span>
            </div>
          ) : (
            <div className="yd-explorer-head">
              <span>All Folders</span>
              <span>{`Contents of '${dirLabel(dir)}'`}</span>
            </div>
          )}
          <div className="yd-explorer-panes">
            <FolderTree eng={eng} dir={dir} label={dirLabel} onGo={(path) => go(path)} />
            {list}
          </div>
        </div>
      ) : browser ? (
        browserView
      ) : (
        list
      )}
      {status}
    </div>
  )
}

/** A browser column for a folder on the path: the path's next folder stays highlighted. */
function BrowserColumn({ path, child, label, onRow }: { path: string; child: string | undefined; label: (path: string) => string; onRow: (e: RPointerEvent<HTMLElement>, entry: Entry, col: string) => void }) {
  const eng = useEngine()
  const { entries } = useDir(path)
  const ref = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => {
    const list = (entries ?? []).filter((e) => !e.name.startsWith(".") && !(path === "/" && e.path === TRASH))
    const names = list.map((e) => e.name)
    return list.map((e) => ({ e, label: eng.label(e, names) })).sort((a, c) => a.label.localeCompare(c.label, undefined, { sensitivity: "base", numeric: true }))
  }, [entries, path, eng])
  useLayoutEffect(() => {
    const col = ref.current
    const row = child ? col?.querySelector<HTMLElement>(`[data-key="${CSS.escape(child)}"]`) : null
    if (!col || !row) return
    if (row.offsetTop < col.scrollTop || row.offsetTop + row.offsetHeight > col.scrollTop + col.clientHeight) col.scrollTop = row.offsetTop - (col.clientHeight - row.offsetHeight) / 2
  }, [child, rows])
  return (
    <div ref={ref} className="yd-bcol yd-scroll" role="list" aria-label={label(path)} data-drop={`dir:${path}`}>
      {rows.map(({ e, label: l }) => (
        <div
          key={e.path}
          role="listitem"
          className="yd-fitem"
          data-key={e.path}
          data-kind={e.kind}
          data-selected={e.path === child || undefined}
          data-drop={e.kind === "folder" ? `dir:${e.path}` : undefined}
          onPointerDown={(ev) => onRow(ev, e, path)}
        >
          <span className="yd-fitem-label">{l}</span>
        </div>
      ))}
    </div>
  )
}

/** Explorer's All Folders pane: an ARIA tree, opened along the current path. */
function FolderTree({ eng, dir, label, onGo, passAlt }: { eng: Engine; dir: string; label: (path: string) => string; onGo: (path: string) => void; passAlt?: boolean }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(ancestors(dir)))
  useEffect(() => {
    setOpen((o) => (ancestors(dir).every((a) => o.has(a)) ? o : new Set([...o, ...ancestors(dir)])))
  }, [dir])
  const ref = useRef<HTMLDivElement>(null)
  const toggle = (path: string, to?: boolean) =>
    setOpen((o) => {
      const n = new Set(o)
      if (to ?? !n.has(path)) n.add(path)
      else n.delete(path)
      return n
    })
  const onKey = (e: RKeyboardEvent<HTMLDivElement>) => {
    if (passAlt && e.altKey) return
    const nodes = [...ref.current!.querySelectorAll<HTMLElement>('[role="treeitem"]')]
    const i = nodes.indexOf(document.activeElement as HTMLElement)
    const node = nodes[i]
    if (!node) return
    const path = node.dataset.path!
    const pick = (el: HTMLElement | undefined) => {
      if (!el) return
      el.focus({ preventScroll: true })
      el.scrollIntoView({ block: "nearest" })
      onGo(el.dataset.path!)
    }
    if (e.key === "ArrowDown") pick(nodes[i + 1])
    else if (e.key === "ArrowUp") pick(nodes[i - 1])
    else if (e.key === "Home") pick(nodes[0])
    else if (e.key === "End") pick(nodes[nodes.length - 1])
    else if (e.key === "ArrowRight") {
      if (node.getAttribute("aria-expanded") === "false") toggle(path, true)
      else if (node.getAttribute("aria-expanded") === "true") pick(nodes[i + 1])
    } else if (e.key === "ArrowLeft") {
      if (node.getAttribute("aria-expanded") === "true") toggle(path, false)
      else pick(nodes.find((n) => n.dataset.path === dirname(path) && path !== "/"))
    } else return
    e.preventDefault()
    e.stopPropagation()
  }
  return (
    <div ref={ref} className="yd-tree yd-scroll yd-sunken" role="tree" aria-label="All Folders" onKeyDown={onKey}>
      <TreeNode eng={eng} path="/" level={1} open={open} toggle={toggle} current={dir} label={label} onGo={onGo} />
    </div>
  )
}

function TreeNode(props: { eng: Engine; path: string; level: number; open: Set<string>; toggle: (p: string) => void; current: string; label: (path: string) => string; onGo: (path: string) => void }) {
  const { eng, path, level, open, toggle, current, label, onGo } = props
  const { entries } = useDir(path)
  const kids = (entries ?? [])
    .filter((e) => e.kind === "folder" && !e.name.startsWith(".") && !(path === "/" && e.path === TRASH))
    .sort((a, b) => label(a.path).localeCompare(label(b.path), undefined, { sensitivity: "base", numeric: true }))
  const isOpen = open.has(path)
  const here = path === current
  return (
    <div
      role="treeitem"
      aria-level={level}
      aria-expanded={kids.length ? isOpen : undefined}
      aria-selected={here}
      aria-label={label(path)}
      tabIndex={here || (isVirtual(current) && path === "/") ? 0 : -1}
      data-path={path}
      className="yd-tree-item"
      onClick={(e) => {
        e.stopPropagation()
        onGo(path)
      }}
    >
      <div className="yd-tree-row" data-current={here || undefined} style={{ ["--level" as string]: level - 1 }}>
        <span
          className="yd-tree-box"
          data-state={kids.length ? (isOpen ? "open" : "closed") : "none"}
          aria-hidden="true"
          onClick={(e) => {
            e.stopPropagation()
            if (kids.length) toggle(path)
          }}
        />
        <Icon id={path === "/" ? "drive" : here ? "folder-open" : "folder"} size="sm" />
        <span className="yd-tree-label">{label(path)}</span>
      </div>
      {isOpen && kids.length ? (
        <div role="group">
          {kids.map((k) => (
            <TreeNode key={k.path} {...props} eng={eng} path={k.path} level={level + 1} />
          ))}
        </div>
      ) : null}
    </div>
  )
}
