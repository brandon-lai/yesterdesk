// NeXTSTEP era components: the application's menu column at the top left,
// the window frame (black title bar for the key window, miniaturize and
// close buttons, the resize bar along the bottom), the Dock down the right
// edge with miniwindows along the bottom, and the boot and log-out screens.
// Drawn in DOM and CSS (nextstep.css); the Dock's top tile and the boot
// computer are our own drawings.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react"
import { focusIn } from "../../engine/focus"
import { dimMenus, escapeMnemonic } from "../../engine/menu-model"
import { Icon, useCtx, useDesk, useDir, useDoubleClick, useEngine } from "../../engine/react"
import type { AppId, BootProps, FrameProps, MenuDef, MenuEntry, ShelfProps, ShutdownProps, TopBarProps, WinState } from "../../engine/types"

/** Chrome never takes focus from the window's content. */
const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault()

type Eng = ReturnType<typeof useEngine>

/* ------------------------------ Hide and Quit ------------------------------ */

// Hiding an app takes its windows off the screen without making
// miniwindows of them. Ours marks them hidden and minimizes them, with no
// animation; a double-click on the app's Dock tile brings them back.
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

/** Close an app's windows, front first; a window that stays open (Cancel when asked to save) stops the quit. */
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

/** The app a menu title belongs to: the Workspace is the file browser. */
function appNamed(eng: Eng, name: string): AppId {
  for (const [id, skin] of Object.entries(eng.pack.apps)) if (id !== "dialog" && skin?.title === name) return id as AppId
  return "files"
}

/** Bring all of an app's windows forward, keeping their order. */
function arrangeInFront(eng: Eng, app: AppId) {
  const s = eng.desk.getState()
  const mine = s.windows.filter((w) => w.app === app && !w.dialog && !w.minimized).sort((a, b) => a.z - b.z)
  for (const w of mine) s.focus(w.id)
}

/* ------------------------------ The menu column ------------------------------ */

function windowsMenu(eng: Eng, app: AppId, windows: WinState[], focusedId: string | null | undefined): MenuDef {
  const front = windows.find((w) => w.id === focusedId && !w.dialog && !w.minimized)
  const mine = windows.filter((w) => w.app === app && !w.dialog).sort((a, b) => a.createdAt - b.createdAt)
  const list: MenuEntry[] = mine.map((w) => ({
    id: `win:${w.id}`,
    label: escapeMnemonic(w.title || eng.pack.apps[w.app]?.title || ""),
    checked: w.id === focusedId,
    onSelect: () => (isHidden(w) ? showWhere(eng, (x) => x.id === w.id) : eng.activateWindow(w.id)),
  }))
  return {
    id: "windows",
    label: "Windows",
    items: [
      { id: "arrange", label: "Arrange in Front", disabled: !mine.some((w) => !w.minimized), onSelect: () => arrangeInFront(eng, app) },
      { id: "miniaturize", label: "Miniaturize Window", disabled: !front || !eng.pack.apps[front.app], onSelect: () => front && void eng.minimizeWindow(front.id) },
      { id: "close", label: "Close Window", disabled: !front, onSelect: () => front && void eng.closeWindow(front.id) },
      ...(list.length ? [{ kind: "separator" as const }, ...list] : []),
    ],
  }
}

/**
 * The active application's main menu, a column at the top left: its name in
 * a black title, then Info, the app's own menus, Windows, and the commands
 * Hide and Quit (Log Out, for the Workspace) that run on a click. Under a
 * panel the app's menus go dim; Info stays live.
 */
export function TopBar(p: TopBarProps) {
  const eng = useEngine()
  const windows = useDesk((s) => s.windows)
  const focusedId = useDesk((s) => s.focusedId)
  const app = appNamed(eng, p.appName)
  const info: MenuDef = { ...p.systemMenu, items: [...p.systemMenu.items, { kind: "separator" }, { id: "sound", label: "Sound", checked: p.sound, onSelect: p.onToggleSound }] }
  // The applications called their File menu Document; the Workspace kept File.
  const own = p.menus.map((m) => (m.id === "file" && app !== "files" ? { ...m, label: "Document" } : m))
  const shown = windows.some((w) => w.app === app && !w.dialog && !w.minimized)
  const tail: MenuDef[] = [
    windowsMenu(eng, app, windows, focusedId),
    // No key equivalents: the browser keeps Command-H and Command-Q.
    { id: "hide", label: "Hide", items: [], disabled: !shown, onSelect: () => hideWhere(eng, (w) => w.app === app) },
    app === "files" ? { id: "log-out", label: "Log Out", items: [], onSelect: () => eng.shutDown() } : { id: "quit", label: "Quit", items: [], onSelect: () => void quitApp(eng, app) },
  ]
  return (
    <div className="yd-topbar nx-menu">
      <div className="nx-menu-title" aria-hidden="true">
        {p.appName}
      </div>
      {p.renderMenubar([info, ...own, ...(p.modal ? dimMenus(tail) : tail)], { orientation: "vertical", className: "nx-menu-cells" })}
    </div>
  )
}

/* ------------------------------ Windows ------------------------------ */

const stop = (e: ReactPointerEvent) => e.stopPropagation()

export function Frame(p: FrameProps) {
  const { win } = p
  // A window whose panel is in front stays the main window, in dark grey.
  const main = useDesk((s) => {
    const f = s.focusedId ? s.windows.find((w) => w.id === s.focusedId) : undefined
    return !!(f?.dialog && f.parent === win.id)
  })
  const state = p.active ? "key" : main ? "main" : undefined
  return (
    <div className="nx-frame" data-state={state} data-panel={win.dialog ? "" : undefined}>
      <div className="nx-title" {...p.dragHandle}>
        {p.canMinimize ? <button type="button" className="nx-tbtn" data-k="mini" tabIndex={-1} aria-label="Miniaturize" onMouseDown={keepFocus} onPointerDown={stop} onClick={p.onMinimize} /> : null}
        <span className="nx-title-text">{p.title}</span>
        {!win.dialog ? <button type="button" className="nx-tbtn" data-k="close" tabIndex={-1} aria-label="Close" onMouseDown={keepFocus} onPointerDown={stop} onClick={p.onClose} /> : null}
      </div>
      {p.menubar}
      <div className="nx-client">{p.children}</div>
      {/* The resize bar: its corner segments size both ways, the middle one only the height. */}
      {p.canResize ? (
        <div className="nx-resize">
          <span className="nx-rz" {...p.resizeHandle("sw")} />
          <span className="nx-rz" {...p.resizeHandle("s")} />
          <span className="nx-rz" {...p.resizeHandle("se")} />
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------ The Dock and miniwindows ------------------------------ */

const DOCK_APPS: AppId[] = ["files", "text", "paint", "puzzle", "display"]
type Tile = { kind: "app"; key: string; app: AppId; label: string; icon: string; running: boolean } | { kind: "trash"; key: string; label: string; full: boolean }

/** A toolbar's arrow keys: the next tile, or null for keys it doesn't use. */
function roving(e: ReactKeyboardEvent, at: number, count: number, axis: "x" | "y"): number | null {
  const prev = axis === "y" ? "ArrowUp" : "ArrowLeft"
  const next = axis === "y" ? "ArrowDown" : "ArrowRight"
  if (e.key === next) return Math.min(count - 1, at + 1)
  if (e.key === prev) return Math.max(0, at - 1)
  if (e.key === "Home") return 0
  if (e.key === "End") return count - 1
  return null
}

/**
 * The Dock: the Workspace's tile at the top (Yesterdesk's own mark), the
 * applications under it, the Recycler last. A double-click (or Enter) opens
 * an app or brings its windows forward; three dots mark an app that isn't
 * running. Miniaturized windows wait along the bottom of the screen.
 */
export function Dock(p: ShelfProps) {
  const eng = useEngine()
  const { pack } = eng
  const windows = useDesk((s) => s.windows)
  const trash = useDir("/Trash")
  const trashFull = !!trash.entries?.length
  const dbl = useDoubleClick()

  // Miniwindows line up in the order their windows went down.
  const order = useRef<string[]>([])
  const mini = windows.filter((w) => w.minimized && !w.dialog && !isHidden(w))
  {
    const ids = new Set(mini.map((w) => w.id))
    const kept = order.current.filter((id) => ids.has(id))
    const added = mini.filter((w) => !kept.includes(w.id)).sort((a, b) => a.createdAt - b.createdAt)
    order.current = [...kept, ...added.map((w) => w.id)]
  }
  const minis = order.current.map((id) => mini.find((w) => w.id === id)!).filter(Boolean)

  const running = new Set(windows.filter((w) => !w.dialog).map((w) => w.app))
  const tiles: Tile[] = [
    ...DOCK_APPS.filter((a) => pack.apps[a]).map(
      (a): Tile => ({ kind: "app", key: `app:${a}`, app: a, label: pack.apps[a]!.title, icon: a === "files" ? "sys-mark" : pack.apps[a]!.icon, running: a === "files" || running.has(a) }),
    ),
    { kind: "trash", key: "trash", label: pack.vocab.trash, full: trashFull },
  ]

  /* -- minimize targets: a miniwindow's own tile, the next free place for a window going down, an app's tile while it's hidden -- */
  const els = useRef(new Map<string, HTMLElement>())
  const ghost = useRef<HTMLSpanElement>(null)
  const registered = useRef(new Set<string>())
  useLayoutEffect(() => {
    const seen = new Set<string>()
    for (const w of windows) {
      if (w.dialog) continue
      const el = isHidden(w) ? els.current.get(`app:${w.app}`) : w.minimized ? els.current.get(`mini:${w.id}`) : ghost.current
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
  // A window brought back some other way (the Windows menu, a reload) is no longer hidden.
  useEffect(() => {
    for (const w of windows) if (isHidden(w) && !w.minimized) eng.desk.getState().setProps(w.id, { hidden: undefined })
  }, [eng, windows])

  /* -- actions -- */
  const openApp = (app: AppId) => {
    const s = eng.desk.getState()
    const mine = s.windows.filter((w) => w.app === app && !w.dialog)
    if (mine.some(isHidden)) return showWhere(eng, (w) => w.app === app)
    const shown = mine.filter((w) => !w.minimized).sort((a, b) => a.z - b.z)
    if (shown.length) {
      for (const w of shown) eng.desk.getState().focus(w.id)
      return
    }
    const last = [...order.current].reverse().find((id) => s.windows.some((w) => w.id === id && w.app === app && w.minimized))
    if (last) return void eng.restoreWindow(last)
    if (app === "files") eng.launch("files", { dir: "/" }, { title: eng.pathLabel("/"), reuse: (w) => w.props.dir === "/" && !w.props.mode })
    else if (app === "display" || app === "puzzle") eng.launch(app, {}, { reuse: () => true })
    else eng.launch(app, {})
  }
  const openTrash = () => eng.launch("files", { dir: "/Trash" }, { title: eng.pathLabel("/Trash"), reuse: (w) => w.props.dir === "/Trash" })
  const activate = (t: Tile) => (t.kind === "app" ? openApp(t.app) : openTrash())

  useCtx("dock", (_at, target) => {
    const key = target.closest<HTMLElement>("[data-dock]")?.dataset.dock
    if (key?.startsWith("mini:")) {
      const id = key.slice(5)
      return [
        { id: "open", label: "Open", onSelect: () => p.onActivate(id) },
        { id: "close", label: "Close", onSelect: () => void eng.closeWindow(id) },
      ]
    }
    const t = tiles.find((x) => x.key === key)
    if (!t) return null
    if (t.kind === "trash")
      return [
        { id: "open", label: "Open", onSelect: openTrash },
        { id: "empty", label: "Empty Recycler", disabled: !trashFull, onSelect: () => void eng.emptyTrash() },
      ]
    const s = eng.desk.getState()
    const mine = s.windows.filter((w) => w.app === t.app && !w.dialog)
    const out: MenuEntry[] = [{ id: "open", label: "Open", onSelect: () => openApp(t.app) }]
    if (mine.length) {
      out.push({ id: "hide", label: "Hide", disabled: !mine.some((w) => !w.minimized), onSelect: () => hideWhere(eng, (w) => w.app === t.app) })
      if (t.app !== "files") out.push({ id: "quit", label: "Quit", onSelect: () => void quitApp(eng, t.app) })
    }
    return out
  })

  /* -- keyboard: each row is a toolbar with one Tab stop; Ctrl+F3 comes to the Dock, Escape goes back -- */
  const [dockAt, setDockAt] = useState(0)
  const [miniAt, setMiniAt] = useState(0)
  const dockCur = Math.min(dockAt, tiles.length - 1)
  const miniCur = Math.min(miniAt, Math.max(0, minis.length - 1))
  const back = () => {
    const f = eng.desk.getState().focusedId
    focusIn(f ? eng.winEl(f) : null, eng.screen.el)
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!(e.ctrlKey && e.key === "F3")) return
      const screen = eng.screen.el
      const a = document.activeElement
      if (!screen || (a && a !== document.body && !screen.contains(a))) return
      e.preventDefault()
      els.current.get(tiles[dockCur]?.key)?.focus({ preventScroll: true })
    }
    document.addEventListener("keydown", down)
    return () => document.removeEventListener("keydown", down)
  })
  const onKey = (e: ReactKeyboardEvent, keys: string[], at: number, axis: "x" | "y", set: (i: number) => void) => {
    if (e.key === "Escape") {
      e.preventDefault()
      return back()
    }
    const next = roving(e, at, keys.length, axis)
    if (next === null) return
    e.preventDefault()
    set(next)
    els.current.get(keys[next])?.focus({ preventScroll: true })
  }
  const keep = (key: string) => (el: HTMLElement | null) => {
    if (el) els.current.set(key, el)
    else els.current.delete(key)
  }
  // A double-click opens; a click from the keyboard or a screen reader (no pointer, detail 0) opens too.
  const press = (key: string, run: () => void) => ({
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.button === 0 && dbl(e, key)) run()
    },
    onClick: (e: ReactMouseEvent) => {
      if (e.detail === 0) run()
    },
  })

  return (
    <>
      <div className="nx-dock" data-ctx="dock">
        <div role="toolbar" aria-label="Dock" aria-orientation="vertical" className="nx-dock-col" onKeyDown={(e) => onKey(e, tiles.map((t) => t.key), dockCur, "y", setDockAt)}>
          {tiles.map((t, i) => (
            <button
              key={t.key}
              ref={keep(t.key)}
              type="button"
              className="nx-tile"
              data-kind={t.kind}
              data-dock={t.key}
              data-drop={t.kind === "trash" ? "trash" : undefined}
              tabIndex={i === dockCur ? 0 : -1}
              aria-label={t.kind === "app" ? `${t.label}${t.running ? "" : ", not running"}` : `${t.label}${t.full ? ", contains items" : ""}`}
              onFocus={() => setDockAt(i)}
              {...press(t.key, () => activate(t))}
            >
              <img src={p.icon(t.kind === "trash" ? (t.full ? "trash-full" : "trash") : t.icon)} width={48} height={48} alt="" draggable={false} />
              {t.kind === "app" && !t.running ? <span className="nx-tile-dots" aria-hidden="true" /> : null}
            </button>
          ))}
        </div>
        <button type="button" className="nx-speaker" aria-label={p.sound ? "Sound on. Mute" : "Sound off. Turn on"} aria-pressed={!p.sound} onMouseDown={keepFocus} onClick={p.onToggleSound}>
          <Icon id={p.sound ? "speaker" : "speaker-off"} />
        </button>
      </div>
      <div className="nx-minis" data-ctx="dock">
        <div role="toolbar" aria-label="Miniwindows" className="nx-minis-row" onKeyDown={(e) => onKey(e, minis.map((w) => `mini:${w.id}`), miniCur, "x", setMiniAt)}>
          {minis.map((w, i) => {
            const key = `mini:${w.id}`
            return (
              <button
                key={key}
                ref={keep(key)}
                type="button"
                className="nx-mini"
                data-dock={key}
                tabIndex={i === miniCur ? 0 : -1}
                aria-label={`${w.title}, miniaturized`}
                onFocus={() => setMiniAt(i)}
                {...press(key, () => p.onActivate(w.id))}
              >
                <span className="nx-mini-title">{w.title}</span>
                <img src={p.icon((w.props.icon as string | undefined) ?? pack.apps[w.app]?.icon ?? "")} width={40} height={40} alt="" draggable={false} />
              </button>
            )
          })}
        </div>
        {/* Where the next window to go down lands. */}
        <span ref={ghost} className="nx-mini-ghost" aria-hidden="true" />
      </div>
    </>
  )
}

/* ------------------------------ Boot and log out ------------------------------ */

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

/** Skip on any click or key. */
function useSkip(go: () => void, on: boolean) {
  useEffect(() => {
    if (!on) return
    window.addEventListener("keydown", go, true)
    window.addEventListener("pointerdown", go, true)
    return () => {
      window.removeEventListener("keydown", go, true)
      window.removeEventListener("pointerdown", go, true)
    }
  }, [go, on])
}

// Our own start-up text, in the manner of the era's Unix underneath.
const CONSOLE = ["Yesterdesk loader 1.0", "Memory: 16 MB", "Probing disks: sd0 found", "Checking /me ... clean", "Mounting file systems", "Starting the window server"]
const STEPS = ["Starting the window server", "Loading the Workspace", "Reading your desk"]

function Panel({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="nx-boot-panel">
      {label ? <div className="nx-boot-panel-title">{label}</div> : null}
      <div className="nx-boot-panel-body">{children}</div>
    </div>
  )
}

export function Boot({ mode, onDone, playSound }: BootProps) {
  const full = mode === "full"
  const [stage, setStage] = useState<"console" | "panel" | "login">(full ? "console" : "login")
  const [lines, setLines] = useState(0)
  const [step, setStep] = useState(0)
  const [name, setName] = useState(full ? "" : "me")
  const [dots, setDots] = useState(full ? 0 : 6)
  const finish = useOnce(() => {
    playSound("startup")
    onDone()
  })
  const [skip] = useState(() => () => finish())
  useSkip(skip, !full)
  useEffect(() => {
    const t: number[] = []
    const at = (ms: number, fn: () => void) => t.push(window.setTimeout(fn, ms))
    if (full) {
      CONSOLE.forEach((_, i) => at(200 + i * 190, () => setLines(i + 1)))
      at(1500, () => setStage("panel"))
      STEPS.forEach((_, i) => at(1500 + i * 500, () => setStep(i)))
      at(3100, () => setStage("login"))
      at(3400, () => setName("m"))
      at(3550, () => setName("me"))
      for (let i = 1; i <= 6; i++) at(3750 + i * 70, () => setDots(i))
      at(4500, finish)
    } else at(1200, finish)
    return () => t.forEach(clearTimeout)
    // One boot per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="nx-boot" data-stage={stage} role="status" aria-label={full ? "Starting Yesterdesk" : "Logging in. Click or press any key to skip."}>
      {stage === "console" ? (
        <pre className="nx-console" aria-hidden="true">
          {CONSOLE.slice(0, lines).join("\n")}
          <span className="nx-console-caret">_</span>
        </pre>
      ) : stage === "panel" ? (
        <Panel>
          <Icon id="boot-face" className="nx-boot-face" />
          <div className="nx-boot-text">
            <p className="nx-boot-word">Yesterdesk</p>
            <p className="nx-boot-step">{STEPS[step]}...</p>
          </div>
        </Panel>
      ) : (
        <Panel label="Log In">
          <Icon id="boot-face" className="nx-boot-face" />
          <div className="nx-boot-text">
            <p className="nx-boot-word">Yesterdesk</p>
            <p className="nx-login-row">
              <span className="nx-login-label">Name:</span>
              <span className="nx-login-field">{name}</span>
            </p>
            <p className="nx-login-row">
              <span className="nx-login-label">Password:</span>
              <span className="nx-login-field">{"•".repeat(dots)}</span>
            </p>
          </div>
        </Panel>
      )}
    </div>
  )
}

const BYE = ["Logging out me", "Saving the workspace ... done", "Syncing disks ... done", "", "You can switch off now."]

export function Shutdown({ onDone, playSound }: ShutdownProps) {
  const finish = useOnce(onDone)
  const [go] = useState(() => () => finish())
  const [ready, setReady] = useState(false)
  const [lines, setLines] = useState(0)
  useSkip(go, ready)
  useEffect(() => {
    playSound("shutdown")
    const t: number[] = []
    BYE.forEach((_, i) => t.push(window.setTimeout(() => setLines(i + 1), 300 + i * 320)))
    t.push(window.setTimeout(() => setReady(true), 400))
    t.push(window.setTimeout(finish, 3400))
    return () => t.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="nx-shutdown" role="status" aria-live="polite" aria-label="Logged out. You can switch off now.">
      <pre className="nx-console" aria-hidden="true">
        {BYE.slice(0, lines).join("\n")}
      </pre>
    </div>
  )
}
