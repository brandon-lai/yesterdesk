// Mac System 1 era components: the one menu bar, the window frame with its
// close box and grow box, and the boot and shutdown screens. Drawn in DOM
// and CSS (system1.css) in 1-bit; the smiling computer is our own drawing.
import { useEffect, useRef, useState } from "react"
import { dimMenus } from "../../engine/menu-model"
import { Icon } from "../../engine/react"
import type { BootProps, FrameProps, ShutdownProps, TopBarProps } from "../../engine/types"

/** Chrome never takes focus from the window's content. */
const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault()

/**
 * The menu bar across the top of the screen: the system mark, then the
 * active app's menus. The speaker at the right is ours (System 1 had no
 * volume control in its bar); every era carries a mute control. Under a
 * modal dialog the whole bar goes dead, the system menu included.
 */
export function TopBar(p: TopBarProps) {
  const system = p.modal ? dimMenus([p.systemMenu]) : [p.systemMenu]
  return (
    <div className="yd-topbar s1-bar">
      {p.renderMenubar([...system, ...p.menus], { className: "s1-menus" })}
      <button type="button" className="s1-speaker" aria-label={p.sound ? "Sound on. Mute" : "Sound off. Turn on"} aria-pressed={!p.sound} title={p.sound ? "Sound on" : "Muted"} onMouseDown={keepFocus} onClick={p.onToggleSound}>
        <Icon id={p.sound ? "speaker" : "speaker-off"} />
      </button>
      {/* The screen's rounded corners, as the era's tube showed them. */}
      <span className="s1-corner" data-c="tl" aria-hidden="true" />
      <span className="s1-corner" data-c="tr" aria-hidden="true" />
      <span className="s1-corner" data-c="bl" aria-hidden="true" />
      <span className="s1-corner" data-c="br" aria-hidden="true" />
    </div>
  )
}

export function Frame(p: FrameProps) {
  const { win } = p
  // Alerts and dialogs have no title bar: a double border, and they stay put.
  if (win.dialog)
    return (
      <div className="s1-frame s1-dbox" data-active={p.active || undefined}>
        <div className="s1-client">{p.children}</div>
      </div>
    )
  return (
    <div className="s1-frame" data-active={p.active || undefined}>
      <div className="s1-title" {...p.dragHandle}>
        {p.active ? <button type="button" className="s1-close" tabIndex={-1} aria-label="Close" onMouseDown={keepFocus} onPointerDown={(e) => e.stopPropagation()} onClick={p.onClose} /> : null}
        <span className="s1-title-text">{p.title}</span>
      </div>
      {p.menubar}
      <div className="s1-client">{p.children}</div>
      {p.canResize ? <div className="s1-grow" {...p.resizeHandle("se")} /> : null}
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

/**
 * The era's start: the chime at power-on, a gray screen, a smiling computer
 * while the disk loads, then a welcome box. The quick boot is the smile
 * alone, and a click or any key skips it.
 */
export function Boot({ mode, onDone, playSound }: BootProps) {
  const [stage, setStage] = useState<"blank" | "face" | "welcome">(mode === "full" ? "blank" : "face")
  const finish = useOnce(onDone)
  useEffect(() => {
    playSound("startup")
    const t: number[] = []
    if (mode === "full") {
      t.push(window.setTimeout(() => setStage("face"), 700))
      t.push(window.setTimeout(() => setStage("welcome"), 2300))
      t.push(window.setTimeout(finish, 4100))
    } else t.push(window.setTimeout(finish, 1200))
    return () => t.forEach(clearTimeout)
    // One boot per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useSkip(mode === "quick", finish)
  return (
    <div className="s1-boot" role="status" aria-label={mode === "full" ? "Starting up" : "Starting up. Click or press any key to skip."}>
      {stage === "face" ? <Icon id="boot-face" className="s1-boot-face" /> : null}
      {stage === "welcome" ? (
        <div className="s1-welcome">
          <p>Welcome to Yesterdesk.</p>
        </div>
      ) : null}
    </div>
  )
}

export function Shutdown({ onDone, playSound }: ShutdownProps) {
  const [stage, setStage] = useState<"wait" | "safe">("wait")
  const finish = useOnce(onDone)
  useEffect(() => {
    playSound("shutdown")
    const t = window.setTimeout(() => setStage("safe"), 1400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (stage !== "safe") return
    const t = window.setTimeout(finish, 3600)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage])
  useSkip(stage === "safe", finish)
  return (
    <div className="s1-shutdown" role="status" aria-live="polite">
      {stage === "safe" ? (
        <div className="s1-welcome s1-safe">
          <p>You may now switch off your computer safely.</p>
        </div>
      ) : null}
    </div>
  )
}
