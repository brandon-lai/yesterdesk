// Menus as data: where they render under each behaviour rule, how keyboard
// shortcuts find their item, and how '&' mnemonics parse. Pure, and tested.
import type { AppId, BehaviourRules, MenuDef, MenuEntry, MenuItemDef, Shortcut } from "./types"

export interface MenuRoute {
  /** Menus for the screen-level bar (global bar or NeXT column), or null. */
  bar: MenuDef[] | null
  /** Which window's menus the bar shows (null = the desktop's). */
  barOwner: string | null
  /** Menus rendered inside each window, by window id. */
  inWindow: Record<string, MenuDef[]>
  /** A dialog is in front: the bar shows its owner's menus, every item dimmed. */
  modal?: boolean
}

/** What routing reads of a window. */
export interface RouteWin {
  id: string
  app: AppId
  dialog?: boolean
  parent?: string
}

/**
 * Route menus under a behaviour rule.
 * - in-window: every window carries its own menu bar; there's no screen bar.
 * - global-bar / vertical-column: one set of menus on the screen, following
 *   the active window, or the desktop's when no window is active. A window
 *   with no menus of its own leaves the desktop's up, as a desk accessory
 *   did, unless its app owns the bar (Aqua's System Preferences), which then
 *   shows the app's name alone. A dialog shows the menus of the window it
 *   belongs to, every item dimmed: a modal dialog left the bar up but dead.
 */
export function routeMenus(
  rule: BehaviourRules["menus"],
  focused: RouteWin | null | undefined,
  byWindow: Record<string, MenuDef[]>,
  desktop: MenuDef[],
  opts: { windows?: readonly RouteWin[]; ownsBar?: (app: AppId) => boolean } = {},
): MenuRoute {
  if (rule === "in-window") return { bar: null, barOwner: null, inWindow: byWindow }
  const of = (w: RouteWin | undefined): MenuRoute => {
    if (w && byWindow[w.id]) return { bar: byWindow[w.id], barOwner: w.id, inWindow: {} }
    if (w && opts.ownsBar?.(w.app)) return { bar: [], barOwner: w.id, inWindow: {} }
    return { bar: desktop, barOwner: null, inWindow: {} }
  }
  if (!focused?.dialog) return of(focused ?? undefined)
  // Up past nested dialogs (an alert over a save sheet) to the window they belong to.
  let owner: RouteWin | undefined = focused
  const seen = new Set<string>()
  while (owner?.dialog && owner.parent && !seen.has(owner.id)) {
    seen.add(owner.id)
    const up: string = owner.parent
    owner = opts.windows?.find((w) => w.id === up)
  }
  const r = of(owner && !owner.dialog ? owner : undefined)
  return { ...r, bar: dimMenus(r.bar ?? []), modal: true }
}

/** The same menus with every item disabled, submenus included. */
export function dimMenus(menus: MenuDef[]): MenuDef[] {
  const dim = (items: MenuEntry[]): MenuEntry[] =>
    items.map((it) => (it.kind === "separator" ? it : it.kind === "submenu" ? { ...it, items: dim(it.items) } : { ...it, disabled: true }))
  return menus.map((m) => ({ ...m, items: dim(m.items), ...(m.onSelect ? { disabled: true } : {}) }))
}

/** 'E&xit' -> { text: 'Exit', key: 'x', index: 1 }; '&&' is a literal '&'. */
export function parseMnemonic(label: string): { text: string; key: string | null; index: number } {
  let text = ""
  let key: string | null = null
  let index = -1
  for (let i = 0; i < label.length; i++) {
    const c = label[i]
    if (c === "&" && label[i + 1] === "&") {
      text += "&"
      i++
    } else if (c === "&" && i + 1 < label.length && key === null) {
      key = label[i + 1].toLowerCase()
      index = text.length
    } else text += c
  }
  return { text, key, index }
}

export function stripMnemonic(label: string): string {
  return parseMnemonic(label).text
}

export interface KeyLike {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/**
 * Does a key event match a shortcut in this dialect? The Mac and NeXT
 * Command key accepts ⌘ or Ctrl, because browsers keep ⌘W, ⌘N and ⌘Q for
 * themselves and visitors on Windows have no ⌘ at all.
 */
export function matches(sc: Shortcut, e: KeyLike, dialect: BehaviourRules["dialect"]): boolean {
  const mod = dialect === "win" ? e.ctrlKey && !e.metaKey : e.metaKey || e.ctrlKey
  if (!!sc.mod !== mod) return false
  if (!!sc.shift !== e.shiftKey) return false
  if (!!sc.alt !== e.altKey) return false
  return normKey(e.key) === normKey(sc.key)
}

function normKey(k: string): string {
  if (k === "Del") return "delete"
  return k.length === 1 ? k.toLowerCase() : k.toLowerCase()
}

/** Find the enabled item a key event triggers, searching submenus too. */
export function findShortcut(menus: MenuDef[], e: KeyLike, dialect: BehaviourRules["dialect"]): MenuItemDef | null {
  const walk = (items: MenuEntry[]): MenuItemDef | null => {
    for (const it of items) {
      if (it.kind === "separator") continue
      if (it.kind === "submenu") {
        if (it.disabled) continue
        const f = walk(it.items)
        if (f) return f
        continue
      }
      if (!it.disabled && it.shortcut && matches(it.shortcut, e, dialect)) return it
    }
    return null
  }
  for (const m of menus) {
    const f = walk(m.items)
    if (f) return f
  }
  return null
}

/** Find the menu whose mnemonic is this letter (Alt+F opens File). */
export function findMnemonicMenu(menus: MenuDef[], letter: string): MenuDef | null {
  const l = letter.toLowerCase()
  return menus.find((m) => parseMnemonic(m.label).key === l) ?? null
}

/**
 * How a shortcut is written in each dialect: 'Ctrl+S', '⌘S', and NeXT's
 * bare key equivalent, 's', which is 'S' with Shift (Command is implied).
 */
const ARROWS: Record<string, [win: string, mac: string]> = {
  ArrowLeft: ["Left Arrow", "\u2190"],
  ArrowRight: ["Right Arrow", "\u2192"],
  ArrowUp: ["Up Arrow", "\u2191"],
  ArrowDown: ["Down Arrow", "\u2193"],
}

export function shortcutLabel(sc: Shortcut, dialect: BehaviourRules["dialect"]): string {
  if (dialect === "next" && sc.key.length === 1) return `${sc.alt ? "\u2325" : ""}${sc.shift ? sc.key.toUpperCase() : sc.key.toLowerCase()}`
  const arrow = ARROWS[sc.key]
  const key = sc.key.length === 1 ? sc.key.toUpperCase() : sc.key === "Delete" ? "Del" : arrow ? arrow[dialect === "win" ? 0 : 1] : sc.key
  if (dialect === "win") {
    return [sc.mod && "Ctrl", sc.alt && "Alt", sc.shift && "Shift", key].filter(Boolean).join("+")
  }
  return `${sc.shift ? "\u21E7" : ""}${sc.alt ? "\u2325" : ""}${sc.mod ? "\u2318" : ""}${key}`
}

/** A file name as a menu label: its '&' is literal, never a mnemonic. */
export const escapeMnemonic = (s: string) => s.replace(/&/g, "&&")
