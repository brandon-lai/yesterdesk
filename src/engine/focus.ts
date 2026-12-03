// Where keyboard focus belongs in a window. A window remembers the control
// you last used, so coming back to it (or picking a menu command) returns
// you there, as on the real systems; a fresh window starts at its own first
// control.
const last = new WeakMap<HTMLElement, HTMLElement>()

export function noteFocus(win: HTMLElement, target: EventTarget | null) {
  if (target instanceof HTMLElement && target.closest(".yd-content") && win.contains(target)) last.set(win, target)
}

const usable = (el: HTMLElement) => el.isConnected && !el.closest("[inert], [hidden]") && !(el as HTMLButtonElement).disabled

export function focusTarget(win: HTMLElement): HTMLElement {
  const l = last.get(win)
  if (l && win.contains(l) && usable(l)) return l
  return (
    win.querySelector<HTMLElement>("[data-autofocus]:not(:disabled)") ??
    win.querySelector<HTMLElement>(".yd-content :is(textarea, input, select, button, [tabindex='0']):not(:disabled)") ??
    win.querySelector<HTMLElement>(".yd-content [tabindex='-1']") ??
    win
  )
}

/**
 * A control that appears late (Notepad's text, once the file has loaded)
 * takes focus if its window is active and was holding focus on itself.
 */
export function claimFocus(el: HTMLElement | null) {
  const win = el?.closest<HTMLElement>(".yd-win")
  if (!el || !win?.hasAttribute("data-active")) return
  const a = document.activeElement
  if (a === win || a === document.body || a === null) el.focus({ preventScroll: true })
}

/** Focus the window's target, or the desktop when no window is active. */
export function focusIn(win: HTMLElement | null | undefined, screen: HTMLElement | null): HTMLElement | null {
  const t = win ? focusTarget(win) : screen?.querySelector<HTMLElement>(".yd-desktop[tabindex]")
  t?.focus({ preventScroll: true })
  return t ?? null
}

// A window that opens on a press (an icon's second click) takes focus, and
// then the browser's mousedown default would hand it straight back to the
// icon. Swallow that one mousedown. Every press starts by clearing the flag,
// so it can never eat a later click.
let swallowPress = false
export function keepFocusThroughPress() {
  swallowPress = true
}
if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", () => void (swallowPress = false), true)
  document.addEventListener(
    "mousedown",
    (e) => {
      if (!swallowPress) return
      swallowPress = false
      e.preventDefault()
    },
    true,
  )
}
