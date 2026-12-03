// The desktop: the era's wallpaper, its special icons (My Computer, the
// Trash, the disk) and an icon for every entry in the shared /Desktop
// folder. The files are shared by every era; where their icons sit is kept
// per era. A listbox to assistive tech: arrows move, Enter opens, F2
// renames, Delete throws away, letters jump.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent } from "react"
import { iconUrl, useCtx, useDesk, useDir, useDoubleClick, useEngine, useUi } from "./react"
import { beginDrag, marquee } from "./dnd"
import { localRect } from "./anim"
import { arrangeInOrder, neighbour, placeNew, snapToGrid } from "./grid"
import { workArea } from "./store"
import { decodePng, encodePng, eraView } from "./picture"
import type { Engine } from "./engine"
import type { Entry, MenuEntry, Point, SpecialIcon } from "./types"
import { extOf } from "../fs/names"

export const DESKTOP_DIR = "/Desktop"

export interface DeskItem {
  key: string
  label: string
  icon: string
  path?: string
  entry?: Entry
  special?: SpecialIcon
  drop?: string
}

/**
 * The CSS background of the desktop: a pack wallpaper, or a picture from the
 * volume in the era's palette. `view` renders it for a smaller screen (the
 * Display preview): patterns stay at their own pixel size, pictures scale.
 */
export function useWallpaperCss(eng: Engine, ref: { id: string; path?: string; mode?: string }, view?: { w: number; h: number }): string {
  const [css, setCss] = useState("")
  // A picture saved over the wallpaper's file shows at once.
  const [rev, setRev] = useState(0)
  const vw = view?.w
  const vh = view?.h
  useEffect(() => {
    if (ref.id !== "file" || !ref.path) return
    const dir = ref.path.slice(0, ref.path.lastIndexOf("/")) || "/"
    return eng.vol.onChange((dirs) => {
      if (dirs.includes(dir)) setRev((r) => r + 1)
    })
  }, [eng, ref.id, ref.path])
  useEffect(() => {
    let live = true
    let url: string | null = null
    const { pack, vol } = eng
    const W = vw ?? pack.screen.width
    const H = vh ?? pack.screen.height
    const k = W / pack.screen.width
    const baseId = ref.id === "file" ? pack.defaultWallpaper.id : ref.id
    const base = pack.wallpapers.find((w) => w.id === baseId) ?? pack.wallpapers[0]
    void (async () => {
      const baseCss = base ? await base.css({ w: W, h: H }) : "transparent"
      if (ref.id === "file" && ref.path) {
        try {
          const px = eraView(pack, await decodePng(await vol.readBytes(ref.path)))
          url = URL.createObjectURL(new Blob([(await encodePng(px)) as BlobPart], { type: "image/png" }))
          const size = `${px.width * k}px ${px.height * k}px`
          const m = ref.mode ?? "center"
          const layer = m === "tile" ? `url("${url}") 0 0 / ${size} repeat` : m === "stretch" ? `url("${url}") center / 100% 100% no-repeat` : `url("${url}") center / ${size} no-repeat`
          if (live) setCss(`${layer}, ${baseCss}`)
          return
        } catch {
          // A picture that can't be read falls back to the era's own wallpaper.
        }
      }
      if (live) setCss(baseCss)
    })()
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [eng, ref.id, ref.path, ref.mode, vw, vh, rev])
  return css
}

export function RenameField({ initial, isFolder, onDone }: { initial: string; isFolder: boolean; onDone: (name: string | null) => void }) {
  const [v, setV] = useState(initial)
  const ref = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  useLayoutEffect(() => {
    const el = ref.current!
    el.focus({ preventScroll: true })
    const dot = isFolder || !extOf(initial) ? -1 : initial.lastIndexOf(".")
    el.setSelectionRange(0, dot > 0 ? dot : initial.length)
    // Focus once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const finish = (ok: boolean) => {
    if (done.current) return
    done.current = true
    onDone(ok ? v : null)
  }
  return (
    <input
      ref={ref}
      className="yd-rename"
      value={v}
      aria-label="New name"
      spellCheck={false}
      autoComplete="off"
      onChange={(e) => setV(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === "Enter") {
          e.preventDefault()
          finish(true)
        } else if (e.key === "Escape") {
          e.preventDefault()
          finish(false)
        }
      }}
      onBlur={() => finish(true)}
    />
  )
}

export function Desktop() {
  const eng = useEngine()
  const { pack, ui } = eng
  const b = pack.behaviour
  const g = b.iconGrid
  const area = workArea(pack)
  const { entries } = useDir(DESKTOP_DIR)
  const trashItems = useDir("/Trash").entries
  const icons = useDesk((s) => s.icons)
  const wallRef = useDesk((s) => s.wallpaper)
  const wall = useWallpaperCss(eng, wallRef)
  const selected = useUi((s) => s.selected)
  const renaming = useUi((s) => s.renaming)
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const dbl = useDoubleClick()
  const typed = useRef({ s: "", t: 0 })

  const bare = b.desktopIcons === false
  const items: DeskItem[] = useMemo(() => {
    if (bare) return []
    const full = (trashItems?.length ?? 0) > 0
    const sp: DeskItem[] = pack.special.map((s) => ({
      key: `@${s.key}`,
      label: s.label,
      icon: s.drop === "trash" && full && pack.icons[`${s.icon}-full`] ? `${s.icon}-full` : s.icon,
      path: undefined,
      special: s,
      drop: s.drop === "trash" ? "trash" : s.drop === "folder" && s.path ? `dir:${s.path}` : undefined,
    }))
    const list = (entries ?? []).filter((e) => !e.name.startsWith("."))
    const names = list.map((e) => e.name)
    const fs: DeskItem[] = list.map((e) => ({ key: e.path, label: eng.label(e, names), icon: eng.iconOf(e), path: e.path, entry: e, drop: e.kind === "folder" ? `dir:${e.path}` : undefined }))
    return [...sp, ...fs]
  }, [entries, trashItems, pack, eng, bare])
  const byKey = useMemo(() => new Map(items.map((i) => [i.key, i])), [items])

  // Icons with no position yet take the first free slots (specials first, at their homes).
  const auto = useMemo(() => {
    const missing = items.filter((i) => !icons[i.key])
    if (!missing.length) return {} as Record<string, Point>
    const fixed: Record<string, Point> = {}
    for (const i of missing) if (i.special?.at) fixed[i.key] = i.special.at
    const taken = [...items.filter((i) => icons[i.key]).map((i) => icons[i.key]), ...Object.values(fixed)]
    return { ...fixed, ...placeNew(missing.filter((i) => !fixed[i.key]).map((i) => i.key), taken, area, g) }
  }, [items, icons, area, g])
  useEffect(() => {
    if (Object.keys(auto).length) eng.desk.getState().setIcons(auto)
  }, [auto, eng])

  // Positions of files that left the desktop are forgotten once the listing says so.
  useEffect(() => {
    if (!entries) return
    const have = new Set(entries.map((e) => e.path))
    const s = eng.desk.getState()
    for (const k of Object.keys(s.icons)) if (k.startsWith(`${DESKTOP_DIR}/`) && !have.has(k)) s.forgetIcon(k)
  }, [entries, eng])

  const pos = (k: string): Point => icons[k] ?? auto[k] ?? { x: area.x, y: area.y }
  const iconEl = (k: string) => listRef.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(k)}"]`) ?? null
  const select = (keys: string[]) => ui.getState().select(keys)

  const openItems = (list: DeskItem[]) => {
    for (const it of list) {
      const el = iconEl(it.key)
      const layer = eng.screen.el
      eng.openFrom = el && layer ? localRect(layer, eng.screen.scale, el.querySelector("[data-hit]") ?? el) : null
      if (it.special) {
        const o = it.special.open
        const dir = o.props?.dir
        eng.launch(o.app, o.props ?? {}, { title: it.special.label, reuse: (w) => (dir !== undefined ? w.props.dir === dir && !w.props.mode : true) })
      } else if (it.entry) void eng.openEntry(it.entry)
    }
  }
  const selectedItems = () => ui.getState().selected.map((k) => byKey.get(k)).filter((i): i is DeskItem => !!i)
  const trashSelected = () => {
    const paths = selectedItems()
      .map((i) => i.path)
      .filter((p): p is string => !!p)
    if (paths.length) void eng.trash(paths)
  }
  const startRename = (k?: string) => {
    const key = k ?? (ui.getState().selected.length === 1 ? ui.getState().selected[0] : null)
    const it = key ? byKey.get(key) : null
    if (!it?.path) return
    ui.getState().setRenaming(it.key)
  }
  const placeAt = (path: string, at?: Point) => {
    if (!at) return
    const others = items.filter((i) => i.key !== path).map((i) => pos(i.key))
    const s = snapToGrid({ [path]: { x: at.x - g.w / 2, y: at.y - 8 } }, area, g, others)
    eng.desk.getState().setIcon(path, s[path])
  }
  const create = async (kind: "folder" | "text", at?: Point) => {
    const e = kind === "folder" ? await eng.newFolder(DESKTOP_DIR) : await eng.newText(DESKTOP_DIR)
    if (!e) return
    placeAt(e.path, at)
    select([e.path])
    setFocusKey(e.path)
    // Windows names a new item by letting you type over its name at once.
    if (b.dialect === "win") ui.getState().setRenaming(e.path)
  }
  const arrange = (by: "name" | "type" | "size" | "date") => {
    const files = items.filter((i) => !i.special)
    const cmp: Record<typeof by, (a: DeskItem, c: DeskItem) => number> = {
      name: (a, c) => a.label.localeCompare(c.label),
      type: (a, c) => (a.entry!.kind === "folder" ? -1 : 0) - (c.entry!.kind === "folder" ? -1 : 0) || extOf(a.entry!.name).localeCompare(extOf(c.entry!.name)) || a.label.localeCompare(c.label),
      size: (a, c) => a.entry!.size - c.entry!.size || a.label.localeCompare(c.label),
      date: (a, c) => c.entry!.mtime - a.entry!.mtime,
    }
    const fixed: Record<string, Point> = {}
    for (const i of items) if (i.special?.at) fixed[i.key] = i.special.at
    const order = [...items.filter((i) => i.special && !i.special.at).map((i) => i.key), ...files.sort(cmp[by]).map((i) => i.key)]
    eng.desk.getState().setIcons(arrangeInOrder(order, area, g, fixed))
  }
  const cleanUp = () => {
    const free: Record<string, Point> = {}
    const fixed: Point[] = []
    for (const i of items) {
      if (i.special?.at) fixed.push(i.special.at)
      else free[i.key] = pos(i.key)
    }
    eng.desk.getState().setIcons(snapToGrid(free, area, g, fixed))
  }

  // The Finder's menus and the engine's desktop commands follow the selection.
  useLayoutEffect(() => {
    eng.desktop = {
      selection: () => ui.getState().selected,
      open: () => openItems(selectedItems()),
      trash: trashSelected,
      rename: () => startRename(),
      cleanUp,
      arrange,
      selectAll: () => select(items.map((i) => i.key)),
      newFolder: (at) => void create("folder", at),
      newText: (at) => void create("text", at),
    }
  })
  useEffect(() => {
    if (pack.desktopMenus) ui.getState().setDesktopMenus(pack.desktopMenus(eng, eng.desktop))
  }, [eng, pack, ui, selected, items])

  const displayLabel = `${pack.apps.display?.title ?? "Display"}…`
  useCtx("desktop", (at) => {
    select([])
    // A bare desktop has nothing of its own to offer. Under a screen-level
    // menu (NeXTSTEP), the right button brings up the desktop's menus where
    // the pointer is, as it did there; Windows 3.1's desktop had no menu.
    if (bare) return b.menus === "in-window" || !pack.desktopMenus ? null : pack.desktopMenus(eng, eng.desktop).map((m) => ({ kind: "submenu" as const, id: m.id, label: m.label, items: m.items }))
    if (b.dialect === "win")
      return [
        {
          kind: "submenu",
          id: "arrange",
          label: "Arrange &Icons",
          items: [
            { id: "by-name", label: "by &Name", onSelect: () => arrange("name") },
            { id: "by-type", label: "by &Type", onSelect: () => arrange("type") },
            { id: "by-size", label: "by Si&ze", onSelect: () => arrange("size") },
            { id: "by-date", label: "by &Date", onSelect: () => arrange("date") },
          ],
        },
        { id: "line-up", label: "Lin&e up Icons", onSelect: cleanUp },
        { kind: "separator" },
        {
          kind: "submenu",
          id: "new",
          label: "Ne&w",
          items: [
            { id: "new-folder", label: "&Folder", icon: pack.fileIcons.folder, onSelect: () => void create("folder", at) },
            { kind: "separator" },
            { id: "new-text", label: "Text Document", icon: pack.fileIcons.text, onSelect: () => void create("text", at) },
          ],
        },
        { kind: "separator" },
        { id: "properties", label: "P&roperties", onSelect: () => eng.launch("display", {}, { reuse: () => true }) },
      ] satisfies MenuEntry[]
    return [
      { id: "new-folder", label: "New Folder", onSelect: () => void create("folder", at) },
      { id: "new-text", label: `New ${pack.apps.text?.title ?? "Note"} Document`, onSelect: () => void create("text", at) },
      { id: "clean-up", label: "Clean Up", onSelect: cleanUp },
      { kind: "separator" },
      { id: "display", label: displayLabel, onSelect: () => eng.launch("display", {}, { reuse: () => true }) },
    ] satisfies MenuEntry[]
  })

  useCtx("icon", (_at, target) => {
    const k = target.closest<HTMLElement>("[data-key]")?.dataset.key
    const it = k ? byKey.get(k) : null
    if (!it) return null
    if (!ui.getState().selected.includes(it.key)) select([it.key])
    setFocusKey(it.key)
    const many = ui.getState().selected.length > 1
    const isTrash = it.special?.drop === "trash"
    const win = b.dialect === "win"
    const out: MenuEntry[] = [{ id: "open", label: win ? "&Open" : "Open", default: true, onSelect: () => openItems(selectedItems()) }]
    if (isTrash) {
      out.push({ kind: "separator" }, { id: "empty", label: win ? `E&mpty ${pack.vocab.trash}` : `Empty ${pack.vocab.trash}`, disabled: !trashItems?.length, onSelect: () => void eng.emptyTrash() })
      return out
    }
    if (it.special) return out
    out.push(
      { kind: "separator" },
      { id: "delete", label: win ? "&Delete" : `Move to ${pack.vocab.trash}`, onSelect: trashSelected },
      { id: "rename", label: win ? "Rena&me" : "Rename", disabled: many, onSelect: () => startRename(it.key) },
    )
    return out
  })

  const onBgDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    if (e.button !== 0) return
    eng.desk.getState().focus(null)
    listRef.current?.focus({ preventScroll: true })
    if (bare) return
    const base = e.ctrlKey || e.metaKey || e.shiftKey ? ui.getState().selected : []
    select(base)
    marquee(eng, e.nativeEvent, listRef.current!, base, select)
  }

  const onIconDown = (e: RPointerEvent<HTMLDivElement>, it: DeskItem) => {
    if (e.button !== 0) return
    eng.desk.getState().focus(null)
    setFocusKey(it.key)
    if (renaming === it.key) return
    if (dbl(e, it.key)) {
      if (!ui.getState().selected.includes(it.key)) select([it.key])
      openItems(selectedItems())
      return
    }
    const multi = e.ctrlKey || e.metaKey || e.shiftKey
    let sel = ui.getState().selected
    if (multi) {
      sel = sel.includes(it.key) ? sel.filter((k) => k !== it.key) : [...sel, it.key]
      select(sel)
      if (!sel.includes(it.key)) return
    } else if (!sel.includes(it.key)) {
      sel = [it.key]
      select(sel)
    }
    const drag = sel.map((k) => ({ key: k, path: byKey.get(k)?.path, el: iconEl(k) })).filter((d): d is { key: string; path: string | undefined; el: HTMLElement } => !!d.el)
    beginDrag(eng, e.nativeEvent, drag, {
      from: "desktop",
      onClick: () => {
        if (!multi && sel.length > 1) select([it.key])
      },
    })
  }

  const onKey = (e: RKeyboardEvent<HTMLDivElement>) => {
    if (ui.getState().renaming || (e.target as HTMLElement).closest(".yd-rename")) return
    const sel = ui.getState().selected
    const cur = focusKey && byKey.has(focusKey) ? focusKey : (sel[sel.length - 1] ?? null)
    const dirs = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as const
    const mod = e.ctrlKey || e.metaKey
    if (e.key in dirs) {
      e.preventDefault()
      const next = cur
        ? neighbour(
            pos(cur),
            items.filter((i) => i.key !== cur).map((i) => ({ key: i.key, p: pos(i.key) })),
            dirs[e.key as keyof typeof dirs],
          )
        : (items[0]?.key ?? null)
      if (!next) return
      setFocusKey(next)
      if (!mod) select(e.shiftKey ? [...new Set([...sel, next])] : [next])
      iconEl(next)?.focus({ preventScroll: true })
    } else if (e.key === "Enter" && !e.altKey) {
      e.preventDefault()
      openItems(selectedItems())
    } else if (e.key === "F2") {
      e.preventDefault()
      startRename()
    } else if (e.key === "Delete" || (e.key === "Backspace" && e.metaKey)) {
      e.preventDefault()
      trashSelected()
    } else if (mod && e.key.toLowerCase() === "a") {
      e.preventDefault()
      select(items.map((i) => i.key))
    } else if (e.key === " " && cur) {
      e.preventDefault()
      select(mod && sel.includes(cur) ? sel.filter((k) => k !== cur) : mod ? [...sel, cur] : [cur])
    } else if (e.key === "Escape" && sel.length) {
      e.preventDefault()
      select([])
    } else if (e.key.length === 1 && !mod && !e.altKey && /\S/.test(e.key)) {
      // Typeahead: letters jump to the next icon whose name starts with them.
      const now = e.timeStamp
      typed.current = { s: now - typed.current.t < 800 ? typed.current.s + e.key.toLowerCase() : e.key.toLowerCase(), t: now }
      const q = typed.current.s
      const start = cur ? items.findIndex((i) => i.key === cur) : -1
      const order = [...items.slice(start + (q.length === 1 ? 1 : 0)), ...items.slice(0, start + (q.length === 1 ? 1 : 0))]
      const hit = order.find((i) => i.label.toLowerCase().startsWith(q))
      if (hit) {
        e.preventDefault()
        setFocusKey(hit.key)
        select([hit.key])
        iconEl(hit.key)?.focus({ preventScroll: true })
      }
    }
  }

  const tabKey = focusKey && byKey.has(focusKey) ? focusKey : (selected.find((k) => byKey.has(k)) ?? items[0]?.key)

  return (
    <div
      ref={listRef}
      className="yd-desktop"
      role={bare ? undefined : "listbox"}
      aria-label={bare ? undefined : "Desktop"}
      aria-multiselectable={bare ? undefined : "true"}
      aria-orientation={bare ? undefined : "vertical"}
      tabIndex={-1}
      style={{ background: wall || undefined }}
      data-drop="desktop"
      data-ctx="desktop"
      onPointerDown={onBgDown}
      onKeyDown={onKey}
    >
      {items.map((it) => {
        const p = pos(it.key)
        const spec = eng.icon(it.icon)
        const url = spec ? iconUrl(spec.svg) : undefined
        const sel = selected.includes(it.key)
        return (
          <div
            key={it.key}
            className="yd-icon"
            role="option"
            aria-selected={sel}
            aria-label={it.label}
            tabIndex={it.key === tabKey ? 0 : -1}
            data-key={it.key}
            data-ctx="icon"
            data-drop={it.drop}
            data-selected={sel || undefined}
            data-kind={it.entry?.kind ?? it.special?.key}
            style={{ transform: `translate(${p.x}px, ${p.y}px)`, width: g.w, ["--ico" as string]: url ? `url("${url}")` : undefined }}
            onPointerDown={(e) => onIconDown(e, it)}
            onFocus={() => setFocusKey(it.key)}
          >
            <span className="yd-icon-img" data-hit="">
              {spec ? <img src={url} width={spec.w} height={spec.h} alt="" draggable={false} /> : null}
            </span>
            {renaming === it.key ? (
              <RenameField
                initial={it.label}
                isFolder={it.entry?.kind === "folder"}
                onDone={(name) => {
                  ui.getState().setRenaming(null)
                  if (name === null || name === it.label || !it.path) {
                    iconEl(it.key)?.focus({ preventScroll: true })
                    return
                  }
                  void eng.rename(it.path, name).then((to) => {
                    const k = to ?? it.key
                    select([k])
                    setFocusKey(k)
                    requestAnimationFrame(() => iconEl(k)?.focus({ preventScroll: true }))
                  })
                }}
              />
            ) : (
              <span className="yd-icon-label" data-hit-label="">
                {it.label}
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}
