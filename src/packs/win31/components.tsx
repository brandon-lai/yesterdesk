// Windows 3.1 era components: the window frame (control-menu box, centred
// caption, arrow buttons), minimized windows waiting as icons on the desktop,
// and the boot and exit screens. Drawn in DOM and CSS (win31.css); the
// splash's mark and wordmark are our own.
import { useEffect, useRef, useState } from "react"
import { Icon, useEngine } from "../../engine/react"
import { escapeMnemonic } from "../../engine/menu-model"
import type { BootProps, FrameProps, MenuDef, MenuEntry, ShelfProps, ShutdownProps } from "../../engine/types"

/** Caption buttons and the control-menu box never take focus from the window's content. */
const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault()

/**
 * The control-menu box at the left of the caption opens the window's menu
 * (the engine's, through a context-menu event on the title bar) and closes the
 * window on a double-click, as the era's did.
 */
function ControlBox({ onClose }: { onClose: () => void }) {
  const eng = useEngine()
  const ref = useRef<HTMLButtonElement>(null)
  const last = useRef(0)
  const ms = eng.pack.behaviour.doubleClickMs
  const open = () => {
    const el = ref.current
    if (!el?.isConnected || document.querySelector(".ydm-context")) return
    const r = el.getBoundingClientRect()
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left, clientY: r.bottom, button: 2 }))
  }
  const inside = (x: number, y: number) => {
    const r = ref.current?.getBoundingClientRect()
    return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
  }
  return (
    <button
      ref={ref}
      type="button"
      className="w31-sys"
      tabIndex={-1}
      aria-label="Control menu"
      aria-haspopup="menu"
      onMouseDown={keepFocus}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        const now = performance.now()
        if (now - last.current < ms) {
          last.current = 0
          onClose()
          return
        }
        last.current = now
        // With the menu open, the second press of a double-click lands on the
        // menu's backdrop rather than this box, so watch for it there.
        const watch = (ev: PointerEvent) => {
          window.removeEventListener("pointerdown", watch, true)
          if (performance.now() - now < ms && inside(ev.clientX, ev.clientY)) {
            last.current = 0
            onClose()
          }
        }
        setTimeout(() => {
          window.addEventListener("pointerdown", watch, true)
          setTimeout(() => window.removeEventListener("pointerdown", watch, true), ms)
        }, 0)
        if (e.pointerType === "mouse") setTimeout(open, 0)
      }}
      onClick={(e) => {
        if ((e.nativeEvent as PointerEvent).pointerType !== "mouse") open()
      }}
    />
  )
}

export function Frame(p: FrameProps) {
  const { win } = p
  return (
    <div className="w31-frame" data-active={p.active || undefined} data-sizable={(p.canResize && !win.maximized) || undefined}>
      <div className="w31-title" {...p.dragHandle}>
        <ControlBox onClose={p.onClose} />
        <span className="w31-title-text">{p.title}</span>
        {!win.dialog && (p.canMinimize || p.canMaximize) ? (
          <span className="w31-caps">
            {p.canMinimize ? (
              <button type="button" className="w31-cap" tabIndex={-1} aria-label="Minimize" onMouseDown={keepFocus} onClick={p.onMinimize}>
                <Icon id="cap-min" />
              </button>
            ) : null}
            {p.canMaximize ? (
              <button type="button" className="w31-cap" tabIndex={-1} aria-label={win.maximized ? "Restore" : "Maximize"} onMouseDown={keepFocus} onClick={p.onMaximize}>
                <Icon id={win.maximized ? "cap-restore" : "cap-max"} />
              </button>
            ) : null}
          </span>
        ) : null}
      </div>
      {p.menubar}
      <div className="w31-client">{p.children}</div>
    </div>
  )
}

/**
 * With no taskbar, a minimized window waits as an icon at the bottom of the
 * desktop. A click selects it; a double-click or Enter restores it.
 */
export function Icons(p: ShelfProps) {
  const eng = useEngine()
  const [sel, setSel] = useState<string | null>(null)
  const last = useRef<{ id: string; at: number } | null>(null)
  const ms = eng.pack.behaviour.doubleClickMs
  const minimized = p.items.filter((it) => it.minimized)
  // Ctrl+Esc opens the Task List: switch to any window, or exit Windows.
  const tasks: MenuDef = {
    ...p.systemMenu,
    items: [...p.items.map((it): MenuEntry => ({ id: `task:${it.id}`, label: escapeMnemonic(it.title), onSelect: () => p.onActivate(it.id) })), ...(p.items.length ? [{ kind: "separator" as const }] : []), ...p.systemMenu.items],
  }
  return (
    <div className="w31-icons" role="group" aria-label="Minimized windows">
      {p.renderMenu(
        tasks,
        (props) => <button {...props} type="button" className="w31-tasklist" data-start="" tabIndex={-1} aria-label="Task List" />,
        { side: "bottom" },
      )}
      {minimized.map((it) => (
        <button
          key={it.id}
          ref={(el) => p.registerTarget(it.id, el)}
          type="button"
          className="w31-mini"
          data-selected={sel === it.id || undefined}
          aria-label={`${it.title}. Press Enter to restore`}
          onFocus={() => setSel(it.id)}
          onBlur={() => setSel((s) => (s === it.id ? null : s))}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            const now = performance.now()
            const prev = last.current
            last.current = { id: it.id, at: now }
            if (prev?.id === it.id && now - prev.at < ms) {
              last.current = null
              p.onActivate(it.id)
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              p.onActivate(it.id)
            }
          }}
        >
          <img src={p.icon(it.icon)} width={32} height={32} alt="" draggable={false} />
          <span>{it.title}</span>
        </button>
      ))}
    </div>
  )
}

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

function Splash() {
  return (
    <div className="w31-splash">
      <Icon id="mark" className="w31-splash-mark" />
      <p className="w31-splash-word">Yesterdesk</p>
      <p className="w31-splash-version">Version 3.1</p>
      <p className="w31-splash-small">An unofficial recreation. Not affiliated with Microsoft.</p>
    </div>
  )
}

/** The DOS prompt the era started from and fell back to. */
function Prompt({ typed, lines = [] }: { typed: string; lines?: string[] }) {
  return (
    <pre className="w31-dos" aria-hidden="true">
      {lines.map((l) => `${l}\n`).join("")}
      C:\&gt;{typed}
      <span className="w31-dos-caret">_</span>
    </pre>
  )
}

export function Boot({ mode, onDone, playSound, reducedMotion }: BootProps) {
  const [stage, setStage] = useState<"dos" | "splash">(mode === "full" ? "dos" : "splash")
  const [typed, setTyped] = useState("")
  const finish = useOnce(() => {
    playSound("startup")
    onDone()
  })
  const [skip] = useState(() => () => finish())
  useSkip(skip, mode === "quick")
  useEffect(() => {
    const t: number[] = []
    if (mode === "full") {
      const word = "win"
      const start = reducedMotion ? 200 : 500
      if (reducedMotion) t.push(window.setTimeout(() => setTyped(word), start))
      else for (let i = 1; i <= word.length; i++) t.push(window.setTimeout(() => setTyped(word.slice(0, i)), start + i * 140))
      t.push(window.setTimeout(() => setStage("splash"), 1400))
      t.push(window.setTimeout(finish, 3900))
    } else t.push(window.setTimeout(finish, 1200))
    return () => t.forEach(clearTimeout)
    // One boot per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="w31-boot" data-stage={stage} role="status" aria-label={mode === "full" ? "Starting Yesterdesk 3.1" : "Starting Yesterdesk 3.1. Click or press any key to skip."}>
      {stage === "dos" ? <Prompt typed={typed} lines={["Yesterdesk DOS 5.0", ""]} /> : <Splash />}
    </div>
  )
}

export function Shutdown({ onDone, playSound }: ShutdownProps) {
  const finish = useOnce(onDone)
  const [go] = useState(() => () => finish())
  const [ready, setReady] = useState(false)
  useSkip(go, ready)
  useEffect(() => {
    playSound("shutdown")
    const a = window.setTimeout(() => setReady(true), 400)
    const b = window.setTimeout(finish, 3200)
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="w31-shutdown" role="status" aria-live="polite" aria-label="Windows session ended. Back at the DOS prompt.">
      <Prompt typed="" />
    </div>
  )
}
