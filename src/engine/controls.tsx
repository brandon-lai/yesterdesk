// Shared controls for apps. They emit the yd-* vocabulary each pack skins;
// behaviour (mnemonics, the default button, Escape) lives here once.
import type { ButtonHTMLAttributes, KeyboardEvent } from "react"
import { MnemonicLabel } from "./Menus"
import { parseMnemonic, stripMnemonic } from "./menu-model"
import { useEngine } from "./react"

export function Button({
  label,
  isDefault,
  autoFocus,
  className,
  ...rest
}: { label: string; isDefault?: boolean; autoFocus?: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  const eng = useEngine()
  return (
    <button
      type="button"
      className={`yd-btn${className ? ` ${className}` : ""}`}
      data-default={isDefault || undefined}
      data-autofocus={autoFocus || undefined}
      data-mn={parseMnemonic(label).key?.toLowerCase()}
      {...rest}
    >
      <span className="yd-btn-label">
        <MnemonicLabel text={label} dialect={eng.pack.behaviour.dialect} />
      </span>
    </button>
  )
}

export const plain = stripMnemonic

const isTextField = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && !["radio", "checkbox", "button"].includes((t as HTMLInputElement).type)))

/**
 * Keyboard for a dialog: Escape cancels, Enter takes the default button
 * (unless a button has focus, which Enter presses itself), and Alt+letter,
 * or the letter alone outside a text field, presses the control with that
 * mnemonic. Returns true when it handled the key.
 */
export function dialogKeys(e: KeyboardEvent<HTMLElement>, opts: { onEscape?: () => void; onEnter?: () => void }): boolean {
  if (e.key === "Escape" && opts.onEscape) {
    e.preventDefault()
    e.stopPropagation()
    opts.onEscape()
    return true
  }
  if ((e.metaKey || e.ctrlKey) && e.key === "." && opts.onEscape) {
    e.preventDefault()
    opts.onEscape()
    return true
  }
  if (e.key === "Enter" && opts.onEnter && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLTextAreaElement)) {
    e.preventDefault()
    e.stopPropagation()
    opts.onEnter()
    return true
  }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && (e.altKey || !isTextField(e.target))) {
    const k = (e.altKey && e.code.startsWith("Key") ? e.code.slice(3) : e.key).toLowerCase()
    const hit = e.currentTarget.querySelector<HTMLElement>(`[data-mn="${CSS.escape(k)}"]:not(:disabled)`)
    if (hit) {
      e.preventDefault()
      e.stopPropagation()
      if (hit instanceof HTMLInputElement && (hit.type === "radio" || hit.type === "checkbox")) {
        hit.focus()
        hit.click()
      } else if (hit instanceof HTMLLabelElement) {
        const c = hit.control
        c?.focus()
        if (c instanceof HTMLInputElement && (c.type === "radio" || c.type === "checkbox")) c.click()
      } else hit.click()
      return true
    }
  }
  return false
}
