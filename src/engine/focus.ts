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

/** Focus the window's target, or the desktop when no window is active. */
export function focusIn(win: HTMLElement | null | undefined, screen: HTMLElement | null): HTMLElement | null {
  const t = win ? focusTarget(win) : screen?.querySelector<HTMLElement>(".yd-desktop[tabindex]")
  t?.focus({ preventScroll: true })
  return t ?? null
}
