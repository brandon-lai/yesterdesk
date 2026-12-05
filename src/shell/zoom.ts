// The one authored moment (DESIGN.md, Motion): clicking an era on the wall
// grows its screen to fill the view while the wall dims to the room, and
// leaving shrinks it back onto the wall. Same-document View Transitions do the
// work; a browser without them just changes page. Under reduced motion nothing
// moves: the two pages cross-fade for 200ms.
import { loadFresh } from "@/lib/stale"
import { navigate } from "./router"

/** The era last zoomed into or out of, so the timeline can bring it back into view. */
export const zoomMemory: { era: string | null } = { era: null }

const NAME = "yd-zoom"

interface Transition {
  finished: Promise<void>
}
type Start = (update: () => Promise<void>) => Transition

const startTransition = (): Start | null => {
  const d = document as Document & { startViewTransition?: Start }
  return d.startViewTransition ? d.startViewTransition.bind(d) : null
}

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches

// The browser stops rendering while a transition waits for its update, so
// frames and resize observers stall; wait on timers instead.
function until(test: () => boolean, ms: number): Promise<void> {
  const end = performance.now() + ms
  return new Promise((resolve) => {
    const tick = () => (test() || performance.now() >= end ? resolve() : void setTimeout(tick, 16))
    tick()
  })
}

function eraScreenShowing(): boolean {
  const s = document.querySelector<HTMLElement>(".yd-era-main .yd-screen")
  if (!s || s.style.visibility === "hidden") return false
  const phase = s.querySelector<HTMLElement>(".yd-phase")
  return !!phase && phase.dataset.phase !== "off" && phase.childElementCount > 0
}

// A second click while one transition runs just changes page.
let running = false
let back = false

/** True while the view shrinks back onto the wall. */
export const returning = () => back

function run(start: Start, mode: "zoom" | "fade", update: () => Promise<void>, done?: () => void) {
  const root = document.documentElement
  running = true
  root.dataset.vt = mode
  start(update).finished.finally(() => {
    running = false
    delete root.dataset.vt
    root.classList.remove("yd-zooming")
    done?.()
  })
}

/** Walk up to an era: its screen on the wall grows into the era's screen. */
export function zoomInto(route: string, era: string, screen: HTMLElement | null) {
  zoomMemory.era = era
  const start = startTransition()
  if (!start || running || loadFresh()) return navigate(route)
  const move = !!screen && !reduced()
  if (move) {
    screen.style.viewTransitionName = NAME
    document.documentElement.classList.add("yd-zooming")
  }
  run(start, move ? "zoom" : "fade", async () => {
    navigate(route)
    await until(eraScreenShowing, 900)
  })
}

/** Step back from an era: its screen shrinks back onto the wall. */
export function zoomOut(era: string) {
  zoomMemory.era = era
  const start = startTransition()
  if (!start || running || loadFresh()) return navigate("/")
  const move = !reduced()
  // The era's screen takes the name through CSS (.yd-zooming .yd-era-main .yd-screen).
  if (move) document.documentElement.classList.add("yd-zooming")
  let target: HTMLElement | null = null
  back = true
  run(
    start,
    move ? "zoom" : "fade",
    async () => {
      navigate("/")
      await until(() => !!(target = document.querySelector<HTMLElement>(`[data-exhibit="${era}"] [data-ex-screen]`)), 600)
      if (!target || !move) return
      target.style.viewTransitionName = NAME
      const t = target
      const img = t.querySelector("img")
      // Land on your desk as you left it, not on the poster: wait (briefly)
      // for the exhibit's live preview, which .yd-zooming shows at once.
      await Promise.all([
        Promise.race([img?.decode().catch(() => undefined), new Promise((r) => setTimeout(r, 300))]),
        until(() => !!t.querySelector('.yd-live .yd-phase[data-phase="desk"] > *'), 700),
      ])
    },
    () => {
      back = false
      if (target) target.style.viewTransitionName = ""
    },
  )
}
