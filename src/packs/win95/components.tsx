// Windows 95 era components: the window frame, the taskbar with its Start
// button, and the boot and shutdown screens. Drawn in DOM and CSS (win95.css);
// the pictures behind the boot are generated, and the wordmark is our own.
import { useEffect, useRef, useState } from "react"
import { Icon, useEngine } from "../../engine/react"
import type { BootProps, FrameProps, ShelfProps, ShutdownProps } from "../../engine/types"
import { splashSky } from "./wallpapers"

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
      className="w95-sys"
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
        // Opening inside this press would let its own mousedown dismiss the
        // menu, so a mouse opens it once the press's events are through;
        // touch and pen (whose mousedown comes after the tap) open on click.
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
    <div className="w95-frame" data-active={p.active || undefined}>
      <div className="w95-title" {...p.dragHandle}>
        {p.icon && !win.dialog ? <SystemIcon icon={p.icon} onClose={p.onClose} /> : null}
        <span className="w95-title-text">{p.title}</span>
        <span className="w95-caps">
          {p.canMinimize ? (
            <button type="button" className="w95-cap" tabIndex={-1} aria-label="Minimize" onMouseDown={keepFocus} onClick={p.onMinimize}>
              <Icon id="cap-min" />
            </button>
          ) : null}
          {p.canMinimize || p.canMaximize ? (
            <button type="button" className="w95-cap" tabIndex={-1} aria-label={win.maximized ? "Restore" : "Maximize"} disabled={!p.canMaximize} onMouseDown={keepFocus} onClick={p.onMaximize}>
              <Icon id={`cap-${win.maximized ? "restore" : "max"}${p.canMaximize ? "" : "-off"}`} />
            </button>
          ) : null}
          <button type="button" className="w95-cap w95-cap-close" tabIndex={-1} aria-label="Close" onMouseDown={keepFocus} onClick={p.onClose}>
            <Icon id="cap-close" />
          </button>
        </span>
      </div>
      {p.menubar}
      <div className="w95-client">{p.children}</div>
    </div>
  )
}

export function Taskbar(p: ShelfProps) {
  return (
    <div className="w95-taskbar" role="group" aria-label="Taskbar">
      {p.renderMenu(
        p.systemMenu,
        (props) => (
          <button {...props} type="button" className="w95-start" data-start="" aria-label="Start">
            <img src={p.icon("start-mark")} width={18} height={15} alt="" draggable={false} />
            <span>Start</span>
          </button>
        ),
        { side: "top" },
      )}
      <div className="w95-tasks">
        {p.items.map((it) => {
          const sm = p.icon(`${it.icon}-sm`)
          return (
            <button
              key={it.id}
              ref={(el) => p.registerTarget(it.id, el)}
              type="button"
              className="w95-task"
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
      <div className="w95-tray">
        <button type="button" className="w95-tray-btn" aria-label={p.sound ? "Sound on. Mute" : "Sound off. Turn on"} aria-pressed={!p.sound} title={p.sound ? "Volume" : "Muted"} onMouseDown={keepFocus} onClick={p.onToggleSound}>
          <img src={p.icon(p.sound ? "speaker" : "speaker-off")} width={16} height={16} alt="" draggable={false} />
        </button>
        <span className="w95-clock">{p.clock}</span>
      </div>
    </div>
  )
}

function useSky(): string | null {
  const [sky, setSky] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void splashSky().then((u) => live && setSky(u))
    return () => {
      live = false
    }
  }, [])
  return sky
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

function Splash({ sky, caption }: { sky: string | null; caption?: string }) {
  return (
    <div className="w95-splash" style={sky ? { backgroundImage: `url("${sky}")` } : undefined}>
      <div className="w95-splash-mark">
        <Icon id="start-mark" />
        <p className="w95-splash-word">
          Yesterdesk<span>95</span>
        </p>
      </div>
      {caption ? <p className="w95-splash-caption">{caption}</p> : <div className="w95-splash-bar" aria-hidden="true" />}
    </div>
  )
}

export function Boot({ mode, onDone, playSound }: BootProps) {
  const [stage, setStage] = useState<"post" | "splash">(mode === "full" ? "post" : "splash")
  const sky = useSky()
  const finish = useOnce(() => {
    playSound("startup")
    onDone()
  })
  useEffect(() => {
    const t: number[] = []
    if (mode === "full") {
      t.push(window.setTimeout(() => setStage("splash"), 900))
      t.push(window.setTimeout(finish, 4300))
    } else {
      t.push(window.setTimeout(finish, 1300))
      // The quick boot is skippable: a click or any key.
      const skip = () => finish()
      window.addEventListener("keydown", skip, true)
      window.addEventListener("pointerdown", skip, true)
      return () => {
        t.forEach(clearTimeout)
        window.removeEventListener("keydown", skip, true)
        window.removeEventListener("pointerdown", skip, true)
      }
    }
    return () => t.forEach(clearTimeout)
    // One boot per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="w95-boot" role="status" aria-label={mode === "full" ? "Starting Yesterdesk 95" : "Starting Yesterdesk 95. Click or press any key to skip."}>
      {stage === "post" ? <p className="w95-post">Starting Yesterdesk 95...</p> : <Splash sky={sky} />}
    </div>
  )
}

export function Shutdown({ onDone, playSound }: ShutdownProps) {
  const [stage, setStage] = useState<"wait" | "safe">("wait")
  const sky = useSky()
  const finish = useOnce(onDone)
  useEffect(() => {
    playSound("shutdown")
    const t = window.setTimeout(() => setStage("safe"), 2400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (stage !== "safe") return
    const t = window.setTimeout(finish, 3600)
    const go = () => finish()
    window.addEventListener("keydown", go, true)
    window.addEventListener("pointerdown", go, true)
    return () => {
      clearTimeout(t)
      window.removeEventListener("keydown", go, true)
      window.removeEventListener("pointerdown", go, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage])
  return (
    <div className="w95-shutdown" role="status" aria-live="polite">
      {stage === "wait" ? <Splash sky={sky} caption="Please wait while your computer shuts down." /> : <p className="w95-safe">It&rsquo;s now safe to turn off your computer.</p>}
    </div>
  )
}
