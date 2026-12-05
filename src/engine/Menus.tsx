// Menus render through Base UI (focus, typeahead, Escape, arrow keys), unstyled;
// the engine adds press-drag-release (useReleasePick). Each pack skins the ydm-* classes and the
// data attributes Base UI sets (data-highlighted, data-disabled, data-popup-open).
import { Menu } from "@base-ui/react/menu"
import { Menubar } from "@base-ui/react/menubar"
import { ContextMenu } from "@base-ui/react/context-menu"
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactElement, type ReactNode, type RefObject } from "react"
import { useEngine } from "./react"
import { parseMnemonic, shortcutLabel, stripMnemonic } from "./menu-model"
import type { BehaviourRules, MenuDef, MenuEntry, MenuItemDef } from "./types"
import { iconUrl } from "./react"
import { focusIn, focusTarget } from "./focus"
import type { Engine } from "./engine"

// Base UI hands focus back to a menu's trigger when it closes. That's right
// for Escape, but a command belongs to the window: after a pick, focus goes
// back to where it was in the active window, as on the real systems (unless
// the command moved focus itself, say into a dialog or a rename field).
let picked = false
let pickedAt = -Infinity
const pick = (fn: () => void) => {
  // One gesture runs one command, even if two handlers report it.
  const now = performance.now()
  if (now - pickedAt < 50) return
  pickedAt = now
  picked = true
  fn()
}

/**
 * Press on a menu's title, drag to an item, let go: the item runs. Base UI has
 * this gesture, but reads the right-click layer's context straight from React,
 * so under ContextLayer (which wraps every menu bar) it takes all menus for
 * context menus and only honours a right-button release. The engine owns it
 * instead. A left press on a closed menu's trigger arms it; a left release on
 * an enabled item at least 200 ms later clicks that item. The delay is Base
 * UI's: a quick click on a title mustn't pick whatever opens under the pointer.
 */
function useReleasePick() {
  useEffect(() => {
    let armedAt = 0
    const down = (e: MouseEvent) => {
      armedAt = 0
      if (e.button !== 0 || !(e.target instanceof Element)) return
      const t = e.target.closest('.yd-screen [aria-haspopup="menu"]')
      if (!t || t.closest(".ydm-popup") || t.hasAttribute("data-popup-open")) return
      armedAt = performance.now()
    }
    const up = (e: MouseEvent) => {
      const at = armedAt
      armedAt = 0
      if (!at || e.button !== 0 || performance.now() - at < 200 || !(e.target instanceof Element)) return
      const item = e.target.closest<HTMLElement>(".ydm-popup .ydm-item")
      if (!item || item.hasAttribute("data-disabled") || item.hasAttribute("data-submenu")) return
      item.click()
    }
    document.addEventListener("mousedown", down, true)
    document.addEventListener("mouseup", up, true)
    return () => {
      document.removeEventListener("mousedown", down, true)
      document.removeEventListener("mouseup", up, true)
    }
  }, [])
}
/**
 * A command that sits in the bar itself (NeXT's Hide and Quit): no menu
 * opens; a press runs it, and focus goes back to the active window as after
 * any pick.
 */
const runCommand = (eng: Engine, fn: () => void) => {
  const now = performance.now()
  if (now - pickedAt < 50) return
  pickedAt = now
  fn()
  requestAnimationFrame(() => void afterPick(eng))
}
function afterPick(eng: Engine): HTMLElement | false | null {
  picked = false
  const a = document.activeElement as HTMLElement | null
  if (a && a !== document.body && !a.closest(".ydm-popup, .ydm-bar") && !a.classList.contains("yd-ctx-root")) return false
  const s = eng.desk.getState()
  return focusIn(s.focusedId ? eng.winEl(s.focusedId) : null, eng.screen.el) ?? false
}
const finalFocus = (eng: Engine, fallback?: () => HTMLElement | null | undefined) => () => {
  if (picked) return afterPick(eng) ?? false
  const f = fallback?.()
  if (!f || !f.isConnected) return true
  // Inside a window, go back through the window's focus memory (and to the
  // window that is active now: a right-click on another one activated it).
  // Handing Base UI the window element itself would send focus to its first
  // tabbable control, the menu bar.
  const win = f.closest<HTMLElement>(".yd-win")
  if (!win) return f
  const s = eng.desk.getState()
  return focusTarget((s.focusedId ? eng.winEl(s.focusedId) : null) ?? win)
}

export function MnemonicLabel({ text, dialect }: { text: string; dialect: BehaviourRules["dialect"] }) {
  const { text: t, index } = parseMnemonic(text)
  if (dialect !== "win" || index < 0) return <>{t}</>
  return (
    <>
      {t.slice(0, index)}
      <span className="ydm-mn">{t[index]}</span>
      {t.slice(index + 1)}
    </>
  )
}

/** Menus show an icon's small variant where it has one. */
function MenuIcon({ id }: { id: string }) {
  const eng = useEngine()
  const spec = (id.endsWith("-sm") ? undefined : eng.icon(`${id}-sm`)) ?? eng.icon(id)
  if (!spec) return null
  return <img className="ydm-icon" src={iconUrl(spec.svg)} width={spec.w} height={spec.h} alt="" draggable={false} />
}

/** Windows menus: a letter key picks the item with that mnemonic. */
function onMnemonicKey(e: KeyboardEvent<HTMLElement>, dialect: BehaviourRules["dialect"]) {
  if (dialect !== "win" || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return
  const k = e.key.toLowerCase()
  const popup = e.currentTarget
  const hits = [...popup.querySelectorAll<HTMLElement>(":scope > [data-mn]")].filter((el) => el.dataset.mn === k && !el.hasAttribute("data-disabled"))
  if (!hits.length) return
  e.preventDefault()
  e.stopPropagation()
  const el = hits[0]
  if (el.hasAttribute("data-submenu")) {
    el.focus()
    el.dispatchEvent(new globalThis.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }))
  } else if (hits.length === 1) el.click()
  else el.focus()
}

function ItemBody({ it, dialect, arrow }: { it: MenuItemDef | { label: string; icon?: string; shortcut?: undefined }; dialect: BehaviourRules["dialect"]; arrow?: boolean }) {
  return (
    <>
      <span className="ydm-check" aria-hidden="true" />
      {it.icon ? <MenuIcon id={it.icon} /> : null}
      <span className="ydm-label">
        <MnemonicLabel text={it.label} dialect={dialect} />
      </span>
      {it.shortcut ? <span className="ydm-sc">{shortcutLabel(it.shortcut, dialect)}</span> : null}
      {arrow ? <span className="ydm-arrow" aria-hidden="true" /> : null}
    </>
  )
}

export function MenuItems({ items }: { items: MenuEntry[] }) {
  const eng = useEngine()
  const d = eng.pack.behaviour.dialect
  const m = eng.pack.metrics.menu ?? {}
  const layer = eng.screen.el
  return (
    <>
      {items.map((it, i) => {
        if (it.kind === "separator") return <Menu.Separator key={`sep${i}`} className="ydm-sep" />
        const mn = parseMnemonic(it.label).key?.toLowerCase()
        if (it.kind === "submenu")
          return (
            <Menu.SubmenuRoot key={it.id} disabled={it.disabled}>
              <Menu.SubmenuTrigger className="ydm-item" label={stripMnemonic(it.label)} data-mn={mn} data-submenu="" data-id={it.id}>
                <ItemBody it={it} dialect={d} arrow />
              </Menu.SubmenuTrigger>
              <Menu.Portal container={layer}>
                <Menu.Positioner className="ydm-pos" side="right" align="start" sideOffset={m.subSideOffset ?? 0} alignOffset={m.subAlignOffset ?? 0} collisionPadding={0}>
                  <Menu.Popup className="ydm-popup ydm-sub" data-title={stripMnemonic(it.label)} onKeyDownCapture={(e) => onMnemonicKey(e, d)}>
                    <MenuItems items={it.items} />
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.SubmenuRoot>
          )
        const indent = it.indent ? ({ "--ydm-indent": it.indent } as CSSProperties) : undefined
        if (it.checked !== undefined)
          return (
            <Menu.CheckboxItem
              key={it.id}
              className="ydm-item"
              style={indent}
              checked={it.checked}
              closeOnClick
              disabled={it.disabled}
              label={stripMnemonic(it.label)}
              onCheckedChange={() => pick(it.onSelect)}
              data-mn={mn}
              data-id={it.id}
              data-radio={it.radio ? "" : undefined}
            >
              <ItemBody it={it} dialect={d} />
            </Menu.CheckboxItem>
          )
        return (
          <Menu.Item key={it.id} className="ydm-item" style={indent} disabled={it.disabled} label={stripMnemonic(it.label)} onClick={() => pick(it.onSelect)} data-mn={mn} data-id={it.id} data-default={it.default ? "" : undefined}>
            <ItemBody it={it} dialect={d} />
          </Menu.Item>
        )
      })}
    </>
  )
}

function Popup({ menu, className }: { menu: MenuDef; className?: string }) {
  const eng = useEngine()
  return (
    <Menu.Popup
      className={`ydm-popup${className ? ` ${className}` : ""}`}
      data-menu={menu.id}
      data-title={stripMnemonic(menu.label)}
      finalFocus={finalFocus(eng)}
      onKeyDownCapture={(e) => onMnemonicKey(e, eng.pack.behaviour.dialect)}
    >
      <MenuItems items={menu.items} />
    </Menu.Popup>
  )
}

/** A bar of menus: in a window (Windows), at the top of the screen (Mac), or a column (NeXT). */
export function MenuBar({ menus, orientation = "horizontal", className, label }: { menus: MenuDef[]; orientation?: "horizontal" | "vertical"; className?: string; label?: string }) {
  const eng = useEngine()
  const d = eng.pack.behaviour.dialect
  const m = eng.pack.metrics.menu ?? {}
  const layer = eng.screen.el
  return (
    <Menubar modal={false} orientation={orientation} loopFocus className={`ydm-bar${className ? ` ${className}` : ""}`} aria-label={label ?? "Menu bar"} data-orientation={orientation}>
      {menus.map((menu) =>
        menu.onSelect ? (
          <CommandTrigger key={menu.id} menu={menu} />
        ) : (
        <Menu.Root key={menu.id}>
          <Menu.Trigger className="ydm-trigger" data-menu={menu.id} data-mn={parseMnemonic(menu.label).key?.toLowerCase()} aria-label={menu.icon ? stripMnemonic(menu.label) : undefined}>
            {menu.icon ? <MenuIcon id={menu.icon} /> : <MnemonicLabel text={menu.label} dialect={d} />}
          </Menu.Trigger>
          <Menu.Portal container={layer}>
            <Menu.Positioner
              className="ydm-pos"
              side={orientation === "vertical" ? "right" : "bottom"}
              align="start"
              sideOffset={m.sideOffset ?? 0}
              alignOffset={m.alignOffset ?? 0}
              collisionPadding={0}
            >
              <Popup menu={menu} />
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        ),
      )}
    </Menubar>
  )
}

/**
 * A command in the bar. It's still a Base UI menu root, so it takes part in
 * the bar's arrow keys and typeahead; every request to open is cancelled, and
 * a press (click, Enter or Space) runs the command instead. It drops the
 * popup's ARIA, so it reads as a plain menu item.
 */
function CommandTrigger({ menu }: { menu: MenuDef }) {
  const eng = useEngine()
  return (
    <Menu.Root
      onOpenChange={(open, details) => {
        if (!open) return
        details.cancel()
        if (details.reason === "trigger-press" && !menu.disabled && menu.onSelect) runCommand(eng, menu.onSelect)
      }}
    >
      <Menu.Trigger
        className="ydm-trigger"
        data-menu={menu.id}
        data-command=""
        data-disabled={menu.disabled ? "" : undefined}
        aria-disabled={menu.disabled || undefined}
        render={(props) => <button {...(props as Record<string, unknown>)} aria-haspopup={undefined} aria-expanded={undefined} aria-controls={undefined} />}
      >
        <MnemonicLabel text={menu.label} dialect={eng.pack.behaviour.dialect} />
      </Menu.Trigger>
    </Menu.Root>
  )
}

/** One menu on its own trigger: the Start menu, a pop-up button. */
export function SingleMenu({
  menu,
  trigger,
  side = "bottom",
  className,
  align = "start",
  anchor,
}: {
  menu: MenuDef
  trigger: (props: Record<string, unknown>) => ReactNode
  side?: "top" | "bottom" | "right" | "left"
  className?: string
  align?: "start" | "center" | "end"
  /** Hang the menu from this instead of the trigger (a combo box's whole field). */
  anchor?: RefObject<Element | null>
}) {
  const eng = useEngine()
  const m = eng.pack.metrics.menu ?? {}
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger render={(props) => trigger(props as Record<string, unknown>) as ReactElement} />
      <Menu.Portal container={eng.screen.el}>
        <Menu.Positioner className="ydm-pos" side={side} align={align} anchor={anchor} sideOffset={m.sideOffset ?? 0} collisionPadding={0}>
          <Popup menu={menu} className={className} />
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}

/**
 * The right-click layer: one context menu over the whole screen. Elements
 * opt in with data-ctx="<key>"; the engine asks the handler registered for
 * the nearest key what to show. Opens on right-click, long-press, and
 * Shift+F10 or the context-menu key (which dispatch a contextmenu event).
 */
export function ContextLayer({ children }: { children: ReactNode }) {
  const eng = useEngine()
  const [items, setItems] = useState<MenuEntry[]>([])
  const before = useRef<HTMLElement | null>(null)
  useReleasePick()
  return (
    <ContextMenu.Root
      onOpenChange={(open, details) => {
        if (!open) return
        before.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
        const ev = details.event as MouseEvent | TouchEvent
        const target = ev.target instanceof Element ? ev.target : null
        const host = target?.closest<HTMLElement>("[data-ctx]")
        // 'win:<id>' falls back to the handler for 'win', and so on.
        const key = host?.dataset.ctx ?? ""
        const fn = host ? (eng.ctx.get(key) ?? eng.ctx.get(key.split(":")[0])) : undefined
        const pt = "clientX" in ev ? { x: ev.clientX, y: ev.clientY } : { x: ev.touches[0]?.clientX ?? 0, y: ev.touches[0]?.clientY ?? 0 }
        const next = fn && host ? fn(eng.toLocal(pt.x, pt.y), target as HTMLElement) : null
        if (!next || !next.length) {
          details.cancel()
          return
        }
        setItems(next)
        eng.sound.play("menu")
      }}
    >
      <ContextMenu.Trigger className="yd-ctx-root">{children}</ContextMenu.Trigger>
      <ContextMenu.Portal container={eng.screen.el}>
        <ContextMenu.Positioner className="ydm-pos" sideOffset={0} alignOffset={0} collisionPadding={0}>
          <ContextMenu.Popup className="ydm-popup ydm-context" finalFocus={finalFocus(eng, () => before.current)} onKeyDownCapture={(e) => onMnemonicKey(e, eng.pack.behaviour.dialect)}>
            <MenuItems items={items} />
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  )
}
