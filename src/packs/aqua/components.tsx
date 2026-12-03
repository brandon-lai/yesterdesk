// Mac OS X (Aqua) era components: the menu bar with the active app's own
// menu, the window frame with its three gel lights, sheets that slide out
// from under a window's title bar, the Dock with its magnification, and
// the boot and shutdown screens. Drawn in DOM and CSS (aqua.css); the
// smiling computer and the menu mark are our own drawings.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react"
import { focusIn } from "../../engine/focus"
import { dimMenus } from "../../engine/menu-model"
import { Icon, useCtx, useDesk, useDir, useEngine } from "../../engine/react"
import type { AppId, BootProps, FrameProps, MenuDef, MenuEntry, ShelfProps, ShutdownProps, TopBarProps, WinState } from "../../engine/types"
import { BASE, BOX, dockLayout, LIFT, MAX, PAD, PLATE_H, SCREEN_H } from "./dock-layout"
import { snapshot } from "./genie"

/** Chrome never takes focus from the window's content. */
const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault()

type Eng = ReturnType<typeof useEngine>

/* ------------------------- Hide, Show All, Quit ------------------------- */

// Hiding an app takes its windows off the screen without putting them in
// the Dock. Ours marks them hidden and minimizes them, with no animation,
// as Hide had none.
const isHidden = (w: WinState) => !!w.props.hidden

function hideWhere(eng: Eng, which: (w: WinState) => boolean) {
  for (const w of eng.desk.getState().windows) {
    if (w.dialog || w.minimized || !which(w)) continue
    eng.desk.getState().setProps(w.id, { hidden: true })
    eng.desk.getState().minimize(w.id)
  }
}

function showWhere(eng: Eng, which: (w: WinState) => boolean = () => true) {
  const hidden = eng.desk
    .getState()
    .windows.filter((w) => isHidden(w) && which(w))
    .sort((a, b) => a.z - b.z)
  for (const w of hidden) {
    eng.desk.getState().restore(w.id)
    eng.desk.getState().setProps(w.id, { hidden: undefined })
  }
}

/** Close an app's windows, front first; a window that stays open (Cancel in its save sheet) stops the quit. */
async function quitApp(eng: Eng, app: AppId) {
  const ids = eng.desk
    .getState()
    .windows.filter((w) => w.app === app && !w.dialog)
    .sort((a, b) => b.z - a.z)
    .map((w) => w.id)
  for (const id of ids) {
    const w = eng.desk.getState().windows.find((x) => x.id === id)
    if (!w) continue
    if (w.minimized) {
      eng.desk.getState().restore(id)
      eng.desk.getState().setProps(id, { hidden: undefined })
    }
    await eng.closeWindow(id)
    if (eng.desk.getState().windows.some((x) => x.id === id)) return
  }
}

/** The app a menu-bar name belongs to: the Finder is the file browser. */
function appNamed(eng: Eng, name: string): AppId {
  for (const [id, skin] of Object.entries(eng.pack.apps)) if (id !== "dialog" && skin?.title === name) return id as AppId
  return "files"
}

/** The application menu: the bold name after the system menu. */
function appMenu(eng: Eng, name: string, windows: WinState[]): MenuDef {
  const app = appNamed(eng, name)
  const finder = app === "files"
  const mine = (w: WinState) => w.app === app
  const shown = (w: WinState) => !w.dialog && !w.minimized
  const items: MenuEntry[] = []
  if (finder) items.push({ id: "empty-trash", label: "Empty Trash…", onSelect: () => void eng.emptyTrash() }, { kind: "separator" })
  items.push(
    // No ⌘H or ⌘Q: the browser keeps those keys, so the menu doesn't promise them.
    { id: "hide", label: `Hide ${name}`, disabled: !windows.some((w) => shown(w) && mine(w)), onSelect: () => hideWhere(eng, mine) },
    { id: "hide-others", label: "Hide Others", disabled: !windows.some((w) => shown(w) && !mine(w)), onSelect: () => hideWhere(eng, (w) => !mine(w)) },
    { id: "show-all", label: "Show All", disabled: !windows.some(isHidden), onSelect: () => showWhere(eng) },
  )
  if (!finder) items.push({ kind: "separator" }, { id: "quit", label: `Quit ${name}`, onSelect: () => void quitApp(eng, app) })
  return { id: "app", label: name, items }
}

/* ------------------------------ Menu bar ------------------------------ */

/**
 * Under a dialog the app's menus go dim, its application menu included. The
 * system menu stays live: it belonged to the system, not to the app.
 */
export function TopBar(p: TopBarProps) {
  const eng = useEngine()
  const windows = useDesk((s) => s.windows)
  const app = useMemo(() => appMenu(eng, p.appName, windows), [eng, p.appName, windows])
  return (
    <div className="yd-topbar aq-bar">
      {p.renderMenubar([p.systemMenu, ...(p.modal ? dimMenus([app]) : [app]), ...p.menus], { className: "aq-menus" })}
      <div className="aq-extras">
        <button type="button" className="aq-speaker" aria-label={p.sound ? "Sound on. Mute" : "Sound off. Turn on"} aria-pressed={!p.sound} title={p.sound ? "Sound on" : "Muted"} onMouseDown={keepFocus} onClick={p.onToggleSound}>
          <Icon id={p.sound ? "speaker" : "speaker-off"} />
        </button>
        <span className="aq-clock">{p.clock}</span>
      </div>
    </div>
  )
}

/* ------------------------------ Windows ------------------------------ */

export function Frame(p: FrameProps) {
  const { win } = p
  const eng = useEngine()
  const ref = useRef<HTMLDivElement>(null)
  const sheet = !!(win.dialog && win.parent)
  // A window keeps its active look while its own sheet has focus.
  const sheetUp = useDesk((s) => {
    const f = s.focusedId ? s.windows.find((w) => w.id === s.focusedId) : undefined
    return !!(f?.dialog && f.parent === win.id)
  })
  const active = p.active || sheetUp

  // A sheet hangs from its window's title bar and slides out from under it.
  // Alerts are placed there already; Open and Save arrive centred, so the
  // frame moves them. A sheet restored with the desk just appears.
  useLayoutEffect(() => {
    const el = ref.current
    if (!sheet || !el) return
    const s = eng.desk.getState()
    const me = s.windows.find((w) => w.id === win.id)
    const parent = me?.parent ? s.windows.find((w) => w.id === me.parent) : undefined
    if (!me || !parent || me.createdAt < eng.since) return
    const x = Math.round(parent.x + (parent.w - me.w) / 2)
    const y = parent.y + eng.pack.metrics.titleBar
    if (x !== me.x || y !== me.y) s.setRect(win.id, { x, y })
    queueMicrotask(() => {
      // The window's own open animation would fight the slide.
      el.closest<HTMLElement>(".yd-win")
        ?.getAnimations()
        .forEach((a) => a.cancel())
      if (eng.fx.reduced) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: "ease-out" })
      else el.animate([{ transform: "translateY(-100%)", clipPath: "inset(100% 0 0 0)" }, { transform: "none", clipPath: "inset(0 0 0 0)" }], { duration: 250, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" })
    })
    // Once, as the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (win.dialog)
    return (
      <div ref={ref} className={`aq-frame ${sheet ? "aq-sheet" : "aq-panel"}`} data-active={p.active || undefined}>
        {/* A panel has no title bar; its top edge moves it. */}
        {sheet ? null : <div className="aq-panel-grip" {...p.dragHandle} />}
        <div className="aq-client">{p.children}</div>
      </div>
    )
  return (
    <div className="aq-frame" data-active={active || undefined}>
      <div className="aq-title" {...p.dragHandle}>
        <div className="aq-lights" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" className="aq-light" data-k="close" tabIndex={-1} aria-label="Close" title="Close" onMouseDown={keepFocus} onClick={p.onClose} />
          <button type="button" className="aq-light" data-k="min" tabIndex={-1} aria-label="Minimize" title="Minimize" disabled={!p.canMinimize} onMouseDown={keepFocus} onClick={p.onMinimize} />
          <button type="button" className="aq-light" data-k="zoom" tabIndex={-1} aria-label="Zoom" title="Zoom" disabled={!p.canMaximize} onMouseDown={keepFocus} onClick={p.onMaximize} />
        </div>
        <span className="aq-title-text">
          {win.app === "files" && p.icon ? <Icon id={p.icon} size="sm" className="aq-proxy" /> : null}
          {p.title}
        </span>
      </div>
      {p.menubar}
      <div className="aq-client">{p.children}</div>
      {p.canResize ? <div className="aq-grow" {...p.resizeHandle("se")} /> : null}
    </div>
  )
}

/* ------------------------------ The Dock ------------------------------ */

const DOCK_APPS: AppId[] = ["files", "text", "paint", "puzzle", "display"]
type DockItem =
  | { kind: "app"; key: string; app: AppId; label: string; icon: string; running: boolean }
  | { kind: "sep"; key: string }
  | { kind: "win"; key: string; id: string; label: string; app: AppId }
  | { kind: "trash"; key: string; label: string; full: boolean }

/** A minimized window's tile: a still copy of the window, shrunk, with its app's badge. */
function Thumb({ id, w, h }: { id: string; w: number; h: number }) {
  const eng = useEngine()
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const host = ref.current
    if (!host) return
    const take = () => {
      const el = eng.winEl(id)
      if (!el) return
      const copy = snapshot(el)
      const k = (BOX - 8) / Math.max(w, h)
      Object.assign(copy.style, { width: `${w}px`, height: `${h}px`, transformOrigin: "0 0", transform: `translate(${(BOX - w * k) / 2}px, ${(BOX - h * k) / 2}px) scale(${k})` })
      host.replaceChildren(copy)
    }
    take()
    // A window restored with the desk may still be loading its document.
    const t = [window.setTimeout(take, 600), window.setTimeout(take, 2000)]
    return () => t.forEach(clearTimeout)
  }, [eng, id, w, h])
  return <span ref={ref} className="aq-thumb" aria-hidden="true" />
}

export function Dock(p: ShelfProps) {
  const eng = useEngine()
  const { pack } = eng
  const windows = useDesk((s) => s.windows)
  const trash = useDir("/Trash")
  const trashFull = !!trash.entries?.length
  const reduced = eng.fx.reduced

  // Minimized windows join the Dock in the order they went down.
  const order = useRef<string[]>([])
  const mini = windows.filter((w) => w.minimized && !w.dialog && !isHidden(w))
  {
    const ids = new Set(mini.map((w) => w.id))
    const kept = order.current.filter((id) => ids.has(id))
    const added = mini.filter((w) => !kept.includes(w.id)).sort((a, b) => a.createdAt - b.createdAt)
    order.current = [...kept, ...added.map((w) => w.id)]
  }
  const miniOrdered = order.current.map((id) => mini.find((w) => w.id === id)!).filter(Boolean)

  const items: DockItem[] = useMemo(() => {
    const running = new Set(windows.filter((w) => !w.dialog).map((w) => w.app))
    return [
      ...DOCK_APPS.filter((a) => pack.apps[a]).map((a): DockItem => ({ kind: "app", key: `app:${a}`, app: a, label: pack.apps[a]!.title, icon: pack.apps[a]!.icon, running: a === "files" || running.has(a) })),
      { kind: "sep", key: "sep" },
      ...miniOrdered.map((w): DockItem => ({ kind: "win", key: `win:${w.id}`, id: w.id, label: w.title, app: w.app })),
      { kind: "trash", key: "trash", label: pack.vocab.trash, full: trashFull },
    ]
    // miniOrdered follows windows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windows, pack, trashFull])
  const kinds = items.map((it) => (it.kind === "sep" ? "sep" : "item") as "sep" | "item")

  /* -- magnification: follows a mouse or pen over the Dock -- */
  const [px, setPx] = useState<number | null>(null)
  const [mag, setMag] = useState<"" | "enter" | "track">("")
  const pending = useRef<number | null | undefined>(undefined)
  const raf = useRef(0)
  const layout = useMemo(() => dockLayout(kinds, px), [kinds.join(","), px]) // eslint-disable-line react-hooks/exhaustive-deps
  const layoutRef = useRef(layout)
  layoutRef.current = layout

  useEffect(() => {
    const screen = eng.screen.el
    if (!screen || reduced) return
    const flush = () => {
      raf.current = 0
      const v = pending.current
      if (v === undefined) return
      pending.current = undefined
      setPx(v)
    }
    const want = (v: number | null) => {
      pending.current = v
      if (!raf.current) raf.current = requestAnimationFrame(flush)
    }
    const move = (e: PointerEvent) => {
      // Not while a button is down: a drag over the Dock leaves it as it is.
      if (e.pointerType === "touch" || e.buttons) return
      const at = eng.toLocal(e.clientX, e.clientY)
      const l = layoutRef.current
      // Enter over the plate; once magnified, the grown icons' height counts too.
      const magnified = l.slots.some((s) => s.size > BASE + 0.5)
      const zoneTop = SCREEN_H - (magnified ? MAX + LIFT + 14 : PLATE_H)
      const inside = at.y >= zoneTop && at.y <= SCREEN_H && at.x >= l.left - PAD && at.x <= l.left + l.width + PAD
      want(inside ? at.x : null)
    }
    const leave = () => want(null)
    screen.addEventListener("pointermove", move, { passive: true })
    screen.addEventListener("pointerleave", leave)
    return () => {
      screen.removeEventListener("pointermove", move)
      screen.removeEventListener("pointerleave", leave)
      cancelAnimationFrame(raf.current)
      raf.current = 0
    }
    // px is read through the layout ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eng, reduced])

  // Growing in eases for a moment; after that the icons track the pointer exactly.
  useEffect(() => {
    if (px === null) {
      setMag("")
      return
    }
    if (mag) return
    setMag("enter")
    const t = window.setTimeout(() => setMag("track"), 120)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [px === null])

  /* -- minimize targets -- */
  const tiles = useRef(new Map<string, HTMLElement>())
  const ghost = useRef<HTMLSpanElement>(null)
  const registered = useRef(new Set<string>())
  useLayoutEffect(() => {
    const seen = new Set<string>()
    for (const w of windows) {
      if (w.dialog) continue
      const el = isHidden(w) ? tiles.current.get(`app:${w.app}`) : w.minimized ? tiles.current.get(`win:${w.id}`) : ghost.current
      p.registerTarget(w.id, el ?? null)
      seen.add(w.id)
    }
    for (const id of registered.current) if (!seen.has(id)) p.registerTarget(id, null)
    registered.current = seen
  })
  useEffect(
    () => () => {
      for (const id of registered.current) p.registerTarget(id, null)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  // A window brought back some other way (Window menu, a reload) is no longer hidden.
  useEffect(() => {
    for (const w of windows) if (isHidden(w) && !w.minimized) eng.desk.getState().setProps(w.id, { hidden: undefined })
  }, [eng, windows])

  // The next tile's place, where a window being minimized pours into.
  const ghostSlot = useMemo(() => {
    const k = [...kinds]
    k.splice(k.length - 1, 0, "item")
    return dockLayout(k, null).slots[k.length - 2]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kinds.join(",")])

  /* -- actions -- */
  const bounce = (el: HTMLElement | null) => {
    if (!el || reduced) return
    el.animate(
      [{ transform: "translateY(0)" }, { transform: "translateY(-22px)", offset: 0.25 }, { transform: "translateY(0)", offset: 0.5 }, { transform: "translateY(-12px)", offset: 0.72 }, { transform: "translateY(0)" }],
      { duration: 900, easing: "ease-out" },
    )
  }
  const recentMini = (app: AppId) => {
    const s = eng.desk.getState()
    return [...order.current].reverse().find((id) => s.windows.some((w) => w.id === id && w.app === app && w.minimized))
  }
  const openApp = (app: AppId, el: HTMLElement | null) => {
    const s = eng.desk.getState()
    const mine = s.windows.filter((w) => w.app === app && !w.dialog)
    if (mine.some(isHidden)) return showWhere(eng, (w) => w.app === app)
    const shown = mine.filter((w) => !w.minimized).sort((a, b) => a.z - b.z)
    if (shown.length) {
      for (const w of shown) eng.desk.getState().focus(w.id)
      return
    }
    const last = recentMini(app)
    if (last) return void eng.restoreWindow(last)
    bounce(el)
    if (app === "files") eng.launch("files", { dir: "/" }, { reuse: (w) => w.props.dir === "/" && !w.props.mode })
    else if (app === "display" || app === "puzzle") eng.launch(app, {}, { reuse: () => true })
    else eng.launch(app, {})
  }
  const openTrash = () => eng.launch("files", { dir: "/Trash" }, { title: pack.vocab.trash, reuse: (w) => w.props.dir === "/Trash" })
  const activate = (it: DockItem, el: HTMLElement | null) => {
    if (it.kind === "app") openApp(it.app, el)
    else if (it.kind === "win") p.onActivate(it.id)
    else if (it.kind === "trash") openTrash()
  }

  useCtx("dock", (_at, target) => {
    const key = target.closest<HTMLElement>("[data-dock]")?.dataset.dock
    const it = items.find((x) => x.key === key)
    if (!it || it.kind === "sep") return null
    if (it.kind === "trash")
      return [
        { id: "open", label: "Open", onSelect: openTrash },
        { id: "empty", label: "Empty Trash", disabled: !trashFull, onSelect: () => void eng.emptyTrash() },
      ]
    if (it.kind === "win")
      return [
        { id: "open", label: "Open", onSelect: () => p.onActivate(it.id) },
        { id: "close", label: "Close", onSelect: () => void eng.closeWindow(it.id) },
      ]
    const s = eng.desk.getState()
    const mine = s.windows.filter((w) => w.app === it.app && !w.dialog).sort((a, b) => a.createdAt - b.createdAt)
    const out: MenuEntry[] = mine.map((w) => ({ id: `w:${w.id}`, label: w.title, checked: w.id === s.focusedId, onSelect: () => (isHidden(w) ? showWhere(eng, (x) => x.id === w.id) : eng.activateWindow(w.id)) }))
    if (out.length) out.push({ kind: "separator" })
    if (!mine.length) out.push({ id: "open", label: "Open", onSelect: () => openApp(it.app, tiles.current.get(it.key) ?? null) })
    else {
      out.push({ id: "hide", label: "Hide", disabled: !mine.some((w) => !w.minimized), onSelect: () => hideWhere(eng, (w) => w.app === it.app) })
      if (it.app !== "files") out.push({ id: "quit", label: "Quit", onSelect: () => void quitApp(eng, it.app) })
    }
    return out
  })

  /* -- keyboard: a toolbar with one Tab stop; Ctrl+F3 comes here, Escape goes back -- */
  const [roving, setRoving] = useState(0)
  const focusables = items.map((it, i) => (it.kind === "sep" ? -1 : i)).filter((i) => i >= 0)
  const current = focusables.includes(roving) ? roving : (focusables[0] ?? 0)
  const focusItem = (i: number) => {
    setRoving(i)
    tiles.current.get(items[i].key)?.focus({ preventScroll: true })
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!(e.ctrlKey && e.key === "F3")) return
      const screen = eng.screen.el
      const a = document.activeElement
      if (!screen || (a && a !== document.body && !screen.contains(a))) return
      e.preventDefault()
      tiles.current.get(items[current]?.key)?.focus({ preventScroll: true })
    }
    document.addEventListener("keydown", down)
    return () => document.removeEventListener("keydown", down)
  })
  const onKeyDown = (e: ReactKeyboardEvent) => {
    const at = focusables.indexOf(current)
    let next: number | null = null
    if (e.key === "ArrowRight") next = focusables[Math.min(focusables.length - 1, at + 1)]
    else if (e.key === "ArrowLeft") next = focusables[Math.max(0, at - 1)]
    else if (e.key === "Home") next = focusables[0]
    else if (e.key === "End") next = focusables[focusables.length - 1]
    else if (e.key === "Escape") {
      e.preventDefault()
      const f = eng.desk.getState().focusedId
      focusIn(f ? eng.winEl(f) : null, eng.screen.el)
      return
    }
    if (next === null || next === undefined) return
    e.preventDefault()
    focusItem(next)
  }

  const [hot, setHot] = useState<string | null>(null)
  const [focusKey, setFocusKey] = useState<string | null>(null)
  // A tile removed under the pointer (a restored window) never gets its
  // pointerleave, so forget keys that left the Dock; otherwise the label
  // comes back with the tile the next time that window goes down.
  if (hot && !items.some((it) => it.key === hot)) setHot(null)
  if (focusKey && !items.some((it) => it.key === focusKey)) setFocusKey(null)
  const labelKey = hot ?? focusKey

  return (
    <div className="aq-dock" data-mag={mag || undefined} data-ctx="dock">
      <div className="aq-dock-plate" style={{ transform: `translateX(${layout.left - PAD}px)`, width: layout.width + 2 * PAD }} aria-hidden="true" />
      <span ref={ghost} className="aq-dock-ghost" aria-hidden="true" style={{ left: ghostSlot.cx - BASE / 2, width: BASE, height: BASE }} />
      <div role="toolbar" aria-label="Dock" aria-orientation="horizontal" className="aq-dock-row" onKeyDown={onKeyDown}>
        {items.map((it, i) => {
          const slot = layout.slots[i]
          if (it.kind === "sep") return <span key={it.key} className="aq-dock-sep" aria-hidden="true" style={{ transform: `translateX(${slot.cx}px)` }} />
          const win = it.kind === "win" ? windows.find((w) => w.id === it.id) : undefined
          const label = it.kind === "app" ? `${it.label}${it.running && it.app !== "files" ? ", running" : ""}` : it.kind === "win" ? `${it.label}, minimized` : `${it.label}${it.full ? ", contains items" : ""}`
          const style: CSSProperties = { transform: `translateX(${slot.cx - BOX / 2}px) scale(${slot.size / BOX})` }
          return (
            <button
              key={it.key}
              ref={(el) => {
                if (el) tiles.current.set(it.key, el)
                else tiles.current.delete(it.key)
              }}
              type="button"
              className="aq-dock-item"
              data-kind={it.kind}
              data-dock={it.key}
              data-drop={it.kind === "trash" ? "trash" : undefined}
              tabIndex={i === current ? 0 : -1}
              aria-label={label}
              style={style}
              onMouseDown={keepFocus}
              onPointerEnter={(e) => e.pointerType !== "touch" && setHot(it.key)}
              onPointerLeave={() => setHot((h) => (h === it.key ? null : h))}
              onFocus={() => {
                setRoving(i)
                setFocusKey(it.key)
              }}
              onBlur={() => setFocusKey((k) => (k === it.key ? null : k))}
              onClick={(e) => activate(it, e.currentTarget.querySelector<HTMLElement>(".aq-dock-art"))}
            >
              <span className="aq-dock-art">
                {it.kind === "app" ? <img src={p.icon(it.icon)} width={BOX} height={BOX} alt="" draggable={false} /> : null}
                {it.kind === "trash" ? <img src={p.icon(it.full ? "trash-full" : "trash")} width={BOX} height={BOX} alt="" draggable={false} /> : null}
                {it.kind === "win" && win ? (
                  <>
                    <Thumb id={it.id} w={win.w} h={win.h} />
                    <img className="aq-dock-badge" src={p.icon(pack.apps[it.app]?.icon ?? "")} width={28} height={28} alt="" draggable={false} />
                  </>
                ) : null}
              </span>
            </button>
          )
        })}
      </div>
      {items.map((it, i) =>
        it.kind === "app" && it.running ? <span key={`run:${it.key}`} className="aq-dock-run" aria-hidden="true" style={{ transform: `translateX(${layout.slots[i].cx}px)` }} /> : null,
      )}
      {items.map((it, i) =>
        it.kind !== "sep" && it.key === labelKey ? (
          <span key={`label:${it.key}`} className="aq-dock-label" aria-hidden="true" style={{ transform: `translate(${layout.slots[i].cx}px, ${-(LIFT + layout.slots[i].size + 6)}px)` }}>
            {it.label}
          </span>
        ) : null,
      )}
    </div>
  )
}

/* ------------------------------ Boot and shut down ------------------------------ */

/** Run once, however the caller gets there (a timer, a click, a key). */
function useOnce(fn: () => void): () => void {
  const done = useRef(false)
  const ref = useRef(fn)
  ref.current = fn
  return () => {
    if (done.current) return
    done.current = true
    ref.current()
  }
}

/** Leave on a key or a press, as well as on the timer. */
function useSkip(on: boolean, go: () => void) {
  useEffect(() => {
    if (!on) return
    const skip = () => go()
    window.addEventListener("keydown", skip, true)
    window.addEventListener("pointerdown", skip, true)
    return () => {
      window.removeEventListener("keydown", skip, true)
      window.removeEventListener("pointerdown", skip, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on])
}

function Spinner() {
  return (
    <span className="aq-spinner" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} style={{ ["--i" as string]: i }} />
      ))}
    </span>
  )
}

/**
 * The era's start: the chime on a gray screen, our smiling computer over a
 * spinner while the system loads, then the welcome panel on blue with a
 * striped progress bar. The quick boot is the panel alone, and a click or
 * any key skips it.
 */
export function Boot({ mode, onDone, playSound, reducedMotion }: BootProps) {
  const [stage, setStage] = useState<"gray" | "face" | "welcome">(mode === "full" ? "gray" : "welcome")
  const finish = useOnce(onDone)
  useEffect(() => {
    playSound("startup")
    const t: number[] = []
    if (mode === "full") {
      t.push(window.setTimeout(() => setStage("face"), 600))
      t.push(window.setTimeout(() => setStage("welcome"), 2000))
      t.push(window.setTimeout(finish, 4000))
    } else t.push(window.setTimeout(finish, 1200))
    return () => t.forEach(clearTimeout)
    // One boot per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useSkip(mode === "quick", finish)
  return (
    <div className="aq-boot" data-stage={stage} data-reduced={reducedMotion || undefined} role="status" aria-label={mode === "full" ? "Starting up" : "Starting up. Click or press any key to skip."}>
      {stage === "face" ? (
        <div className="aq-boot-face">
          <Icon id="boot-face" />
          <Spinner />
        </div>
      ) : null}
      {stage === "welcome" ? (
        <div className="aq-welcome">
          <p className="aq-welcome-title">Welcome to Yesterdesk</p>
          <p className="aq-welcome-status">Starting up…</p>
          <span className="aq-progress" aria-hidden="true" />
        </div>
      ) : null}
    </div>
  )
}

/** Shutting down: the desktop fades behind a spinner, then the screen goes dark. */
export function Shutdown({ onDone, playSound, reducedMotion }: ShutdownProps) {
  const [stage, setStage] = useState<"wait" | "off">("wait")
  const finish = useOnce(onDone)
  useEffect(() => {
    playSound("shutdown")
    const t = [window.setTimeout(() => setStage("off"), 1400), window.setTimeout(finish, 2400)]
    return () => t.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useSkip(true, finish)
  return (
    <div className="aq-shutdown" data-stage={stage} data-reduced={reducedMotion || undefined} role="status" aria-live="polite" aria-label={stage === "wait" ? "Shutting down" : "Off"}>
      {stage === "wait" ? <Spinner /> : null}
    </div>
  )
}
