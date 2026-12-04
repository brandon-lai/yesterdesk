// Windows XP era components: the window frame with its rounded blue title
// bar, the taskbar with its green Start button, and the boot, welcome and
// shutdown screens. Drawn in DOM and CSS (xp.css). The marks are our own:
// no flag, no wordmark, no photograph.
import { useEffect, useRef, useState } from "react"
import { Icon, useEngine } from "../../engine/react"
import type { BootProps, FrameProps, ShelfProps, ShutdownProps } from "../../engine/types"

/** Caption buttons and the system icon never take focus from the window's content. */
const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault()

/**
 * The icon at the left of the title bar opens the window menu (the engine's,
 * through a context-menu event on the title bar) and closes the window on a
 * double-click, as the era's did.
 */
function SystemIcon({ icon, onClose }: { icon: string; onClose: () => void }) {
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
      className="xp-sys"
      tabIndex={-1}
      aria-label="System menu"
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
        // menu's backdrop rather than this button, so watch for it there.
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
        // A mouse opens it once this press's events are through, or its own
        // mousedown would dismiss it; touch and pen open on click.
        if (e.pointerType === "mouse") setTimeout(open, 0)
      }}
      onClick={(e) => {
        if ((e.nativeEvent as PointerEvent).pointerType !== "mouse") open()
      }}
    >
      <Icon id={icon} size="sm" />
    </button>
  )
}

export function Frame(p: FrameProps) {
  const { win } = p
  return (
    <div className="xp-frame" data-active={p.active || undefined} data-dialog={win.dialog || undefined}>
      <div className="xp-title" {...p.dragHandle}>
        {p.icon && !win.dialog ? <SystemIcon icon={p.icon} onClose={p.onClose} /> : null}
        <span className="xp-title-text">{p.title}</span>
        <span className="xp-caps">
          {p.canMinimize ? (
            <button type="button" className="xp-cap" tabIndex={-1} aria-label="Minimize" onMouseDown={keepFocus} onClick={p.onMinimize}>
              <Icon id="cap-min" />
            </button>
          ) : null}
          {p.canMinimize || p.canMaximize ? (
            <button type="button" className="xp-cap" tabIndex={-1} aria-label={win.maximized ? "Restore" : "Maximize"} disabled={!p.canMaximize} onMouseDown={keepFocus} onClick={p.onMaximize}>
              <Icon id={win.maximized ? "cap-restore" : "cap-max"} />
            </button>
          ) : null}
          <button type="button" className="xp-cap xp-cap-close" tabIndex={-1} aria-label="Close" onMouseDown={keepFocus} onClick={p.onClose}>
            <Icon id="cap-close" />
          </button>
        </span>
      </div>
      {p.menubar}
      <div className="xp-client">{p.children}</div>
    </div>
  )
}

export function Taskbar(p: ShelfProps) {
  return (
    <div className="xp-taskbar" role="group" aria-label="Taskbar">
      {p.renderMenu(
        p.systemMenu,
        (props) => (
          <button {...props} type="button" className="xp-start" data-start="" aria-label="Start">
            <img src={p.icon("start-mark")} width={20} height={20} alt="" draggable={false} />
            <span>start</span>
          </button>
        ),
        { side: "top" },
      )}
      <div className="xp-tasks">
        {p.items.map((it) => {
          const sm = p.icon(`${it.icon}-sm`)
          return (
            <button
              key={it.id}
              ref={(el) => p.registerTarget(it.id, el)}
              type="button"
              className="xp-task"
              aria-pressed={it.active}
              data-minimized={it.minimized || undefined}
              title={it.title}
              onMouseDown={keepFocus}
              onClick={() => p.onActivate(it.id)}
            >
              {sm || it.icon ? <img src={sm || p.icon(it.icon)} width={16} height={16} alt="" draggable={false} /> : null}
              <span>{it.title}</span>
            </button>
          )
        })}
      </div>
      <div className="xp-tray">
        <button type="button" className="xp-tray-btn" aria-label={p.sound ? "Sound on. Mute" : "Sound off. Turn on"} aria-pressed={!p.sound} title={p.sound ? "Volume" : "Muted"} onMouseDown={keepFocus} onClick={p.onToggleSound}>
          <img src={p.icon(p.sound ? "speaker" : "speaker-off")} width={16} height={16} alt="" draggable={false} />
        </button>
        <span className="xp-clock">{p.clock}</span>
      </div>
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

/** The blue welcome screen between the boot and the desktop, and again on the way out. */
function Welcome({ title, status }: { title: string; status: string }) {
  return (
    <div className="xp-welcome">
      <div className="xp-welcome-band" />
      <div className="xp-welcome-mid">
        <p className="xp-welcome-title">{title}</p>
        <p className="xp-welcome-status">{status}</p>
      </div>
      <div className="xp-welcome-band xp-welcome-foot" />
    </div>
  )
}

/**
 * The era's start: our mark and name on black over a track of marching
 * blocks, then the blue welcome screen, and the startup sound as the desktop
 * arrives. The quick boot is the welcome screen alone, and a click or any
 * key skips it.
 */
export function Boot({ mode, onDone, playSound, reducedMotion }: BootProps) {
  const [stage, setStage] = useState<"black" | "welcome">(mode === "full" ? "black" : "welcome")
  const finish = useOnce(() => {
    playSound("startup")
    onDone()
  })
  useEffect(() => {
    const t: number[] = []
    if (mode === "full") {
      t.push(window.setTimeout(() => setStage("welcome"), 2800))
      t.push(window.setTimeout(finish, 4600))
    } else t.push(window.setTimeout(finish, 1300))
    return () => t.forEach(clearTimeout)
    // One boot per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useSkip(mode === "quick", finish)
  return (
    <div className="xp-boot" data-stage={stage} data-reduced={reducedMotion || undefined} role="status" aria-label={mode === "full" ? "Starting Yesterdesk" : "Starting Yesterdesk. Click or press any key to skip."}>
      {stage === "black" ? (
        <div className="xp-boot-black">
          <div className="xp-boot-mark">
            <Icon id="boot-mark" />
            <p className="xp-boot-word">
              Yesterdesk<sup>2001</sup>
            </p>
          </div>
          <span className="xp-boot-track" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </div>
      ) : (
        <Welcome title="welcome" status="Loading your personal settings…" />
      )}
    </div>
  )
}

/** Turning off: the settings are saved on the welcome screen, then the screen goes dark. */
export function Shutdown({ onDone, playSound, reducedMotion }: ShutdownProps) {
  const [stage, setStage] = useState<"saving" | "off">("saving")
  const finish = useOnce(onDone)
  useEffect(() => {
    playSound("shutdown")
    const t = [window.setTimeout(() => setStage("off"), 2400), window.setTimeout(finish, 3300)]
    return () => t.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useSkip(true, finish)
  return (
    <div className="xp-shutdown" data-stage={stage} data-reduced={reducedMotion || undefined} role="status" aria-live="polite" aria-label={stage === "saving" ? "Saving your settings" : "Off"}>
      {stage === "saving" ? <Welcome title="Yesterdesk is shutting down" status="Saving your settings…" /> : null}
    </div>
  )
}
