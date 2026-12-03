// The keyboard: menu shortcuts routed to the active window's menus (or the
// desktop's), and the era's system keys. Windows: Alt or F10 to the menu
// bar, Alt+letter to a menu, Alt+F4 to close, Alt+Space for the window menu,
// Ctrl+Esc for Start. Macs and NeXT: Command shortcuts, and F10 or Ctrl+F2
// to the menu bar. Shift+F10 opens the right-click menu anywhere. Combos the
// browser keeps for itself (Ctrl/Cmd+W, N, T, Q, Tab) are never used.
import type { Engine } from "./engine"
import { findMnemonicMenu, findShortcut, routeMenus } from "./menu-model"
import * as wm from "./wm"
import { focusIn } from "./focus"

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

function openContextAt(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + Math.min(16, r.width / 2), clientY: r.top + Math.min(12, r.height / 2), button: 2 }))
}

function pressOpen(trigger: HTMLElement) {
  trigger.focus({ preventScroll: true })
  trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", code: "ArrowDown", bubbles: true, cancelable: true }))
}

export function menuBarFor(eng: Engine): HTMLElement | null {
  const screen = eng.screen.el
  if (!screen) return null
  const s = eng.desk.getState()
  if (eng.pack.behaviour.menus === "in-window") {
    const id = s.focusedId
    return id ? (eng.winEl(id)?.querySelector<HTMLElement>(".ydm-bar") ?? null) : null
  }
  return screen.querySelector<HTMLElement>(".yd-topbar .ydm-bar")
}

/** Install the era's keys on the document; returns the uninstaller. */
export function installKeys(eng: Engine): () => void {
  const { pack } = eng
  const b = pack.behaviour
  const d = b.dialect
  let altAlone = false

  const inScope = (t: EventTarget | null) => {
    const screen = eng.screen.el
    if (!screen || eng.ui.getState().phase !== "desk") return false
    return t === document.body || t === document.documentElement || (t instanceof Node && screen.contains(t))
  }

  const focusBar = () => {
    const bar = menuBarFor(eng)
    const first = bar?.querySelector<HTMLElement>(".ydm-trigger")
    if (!first) return false
    first.focus({ preventScroll: true })
    return true
  }

  const down = (e: KeyboardEvent) => {
    altAlone = e.key === "Alt" && !e.ctrlKey && !e.metaKey && !e.shiftKey
    if (e.defaultPrevented || !inScope(e.target)) return
    const t = e.target as HTMLElement
    if (t.closest?.(".ydm-popup")) return
    const s = eng.desk.getState()
    const focused = s.focusedId ? s.windows.find((w) => w.id === s.focusedId) : undefined
    const blocked = focused ? !!wm.modalFor(s, focused.id) : false

    // Escape on a menu bar with no menu open hands focus back to the window.
    if (e.key === "Escape" && t.closest?.(".ydm-bar")) {
      e.preventDefault()
      focusIn(focused ? eng.winEl(focused.id) : null, eng.screen.el)
      return
    }

    // Shift+F10: the right-click menu of whatever has focus.
    if (e.key === "F10" && e.shiftKey) {
      e.preventDefault()
      const host = t.closest<HTMLElement>("[data-ctx]") ?? (focused ? eng.winEl(focused.id)?.querySelector<HTMLElement>("[data-ctx]") : null)
      if (host) openContextAt(t.closest("[data-ctx]") ? t : host)
      return
    }
    if (e.key === "F10" || (d !== "win" && e.key === "F2" && e.ctrlKey)) {
      if (focusBar()) e.preventDefault()
      return
    }

    if (d === "win") {
      if (e.altKey && e.key === "F4") {
        e.preventDefault()
        if (focused && !blocked) void eng.closeWindow(focused.id)
        else if (!focused) eng.shutDown()
        return
      }
      if (e.altKey && (e.key === " " || e.code === "Space")) {
        e.preventDefault()
        if (!focused) return
        const tb = eng.winEl(focused.id)?.querySelector<HTMLElement>(`[data-ctx="win:${focused.id}"]`)
        if (tb) openContextAt(tb)
        return
      }
      // Alt+letter opens the active window's menu with that mnemonic.
      if (e.altKey && !e.ctrlKey && !e.metaKey && /^Key[A-Z]$/.test(e.code) && focused && !blocked) {
        const menus = eng.ui.getState().menus[focused.id] ?? []
        const m = findMnemonicMenu(menus, e.code.slice(3).toLowerCase())
        const trigger = m ? eng.winEl(focused.id)?.querySelector<HTMLElement>(`.ydm-bar [data-menu="${m.id}"]`) : null
        if (trigger) {
          e.preventDefault()
          pressOpen(trigger)
        }
        return
      }
    }

    // Menu shortcuts. In a text field only modified keys and function keys
    // count, so typing never fires a command.
    if (blocked) return
    const fkey = /^F\d+$/.test(e.key)
    if (isTyping(t) && !(e.ctrlKey || e.metaKey || e.altKey || fkey)) return
    // In a text field the clipboard and undo keys stay the browser's own:
    // a script can't paste, so a menu item could never do it as well.
    if (isTyping(t) && (e.ctrlKey || e.metaKey) && !e.altKey && /^[acvxyz]$/i.test(e.key)) return
    const ui = eng.ui.getState()
    const route = routeMenus(b.menus, focused, ui.menus, ui.desktopMenus, { windows: s.windows, ownsBar: (app) => !!pack.apps[app]?.ownsBar })
    const menus = b.menus === "in-window" ? (focused ? (ui.menus[focused.id] ?? []) : []) : (route.bar ?? [])
    const item = findShortcut(menus, e, d)
    if (item && !item.disabled) {
      e.preventDefault()
      e.stopPropagation()
      item.onSelect()
    }
  }

  // Ctrl+Esc belongs to the system (the Start menu, the Task List), so it is
  // caught before any app's own Escape handling can swallow it.
  const system = (e: KeyboardEvent) => {
    if (d !== "win" || !e.ctrlKey || e.key !== "Escape" || !inScope(e.target)) return
    if ((e.target as HTMLElement).closest?.(".ydm-popup")) return
    const start = eng.screen.el?.querySelector<HTMLElement>("[data-start]")
    if (!start) return
    e.preventDefault()
    e.stopPropagation()
    pressOpen(start)
  }

  const up = (e: KeyboardEvent) => {
    if (e.key !== "Alt" || !altAlone) return
    altAlone = false
    if (d !== "win" || !inScope(e.target)) return
    if ((e.target as HTMLElement).closest?.(".ydm-popup")) return
    // A lone Alt toggles the menu bar, as on Windows.
    const bar = menuBarFor(eng)
    if (bar && bar.contains(document.activeElement)) {
      const s = eng.desk.getState()
      focusIn(s.focusedId ? eng.winEl(s.focusedId) : null, eng.screen.el)
    } else if (focusBar()) e.preventDefault()
  }
  const pointer = () => (altAlone = false)

  document.addEventListener("keydown", system, true)
  document.addEventListener("keydown", down)
  document.addEventListener("keyup", up)
  document.addEventListener("pointerdown", pointer, true)
  return () => {
    document.removeEventListener("keydown", system, true)
    document.removeEventListener("keydown", down)
    document.removeEventListener("keyup", up)
    document.removeEventListener("pointerdown", pointer, true)
  }
}
