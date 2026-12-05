// XP's folder window: the Standard Buttons toolbar, the Address bar, the
// task pane down the left and the Folders bar that replaces it. Opt-in
// through FilesOptions.chrome, so no other era's folder window sees it; the
// files app works out what each piece shows and hands it in.
import { useEffect, useId, useRef, useState, type KeyboardEvent as RKeyboardEvent, type ReactNode } from "react"
import { Icon, useEngine } from "../../engine/react"
import { SingleMenu } from "../../engine/Menus"
import type { MenuDef } from "../../engine/types"

/** A 16px picture: the pack's small drawing where it has one, else the drawing at its own size. */
function Small({ id }: { id: string }) {
  const eng = useEngine()
  return <Icon id={id} size={eng.icon(`${id}-sm`) ? "sm" : "lg"} />
}

type Btn = { id: string; icon: string; label: string; showLabel?: boolean; disabled?: boolean; pressed?: boolean; onClick: () => void }

/**
 * Standard Buttons: one Tab stop for the bar, arrows (and Home, End) along
 * it. Buttons that can't act stay focusable and say so, so focus never drops
 * out of the bar when Back runs out of history under it.
 */
export function Toolbar({ buttons, views }: { buttons: (Btn | "sep")[]; views: MenuDef }) {
  const [active, setActive] = useState(0)
  let n = 0
  const onKey = (e: RKeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-tb]")]
    const i = all.indexOf(document.activeElement as HTMLElement)
    if (i < 0) return
    e.preventDefault()
    const j = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + all.length) % all.length
    all[j].focus()
  }
  const stop = (k: number) => ({ "data-tb": "", tabIndex: k === active ? 0 : -1 })
  return (
    <div className="yd-toolbar" role="toolbar" aria-label="Standard Buttons" onKeyDown={onKey}>
      {buttons.map((b, i) => {
        if (b === "sep") return <span key={`sep-${i}`} className="yd-tb-sep" aria-hidden="true" />
        const k = n++
        return (
          <button
            key={b.id}
            type="button"
            className="yd-tb-btn"
            {...stop(k)}
            data-labelled={b.showLabel || undefined}
            aria-label={b.showLabel ? undefined : b.label}
            aria-disabled={b.disabled || undefined}
            aria-pressed={b.pressed}
            onFocus={() => setActive(k)}
            onClick={() => !b.disabled && b.onClick()}
          >
            <Icon id={b.icon} />
            {b.showLabel ? <span className="yd-tb-label">{b.label}</span> : null}
          </button>
        )
      })}
      {(() => {
        const k = n++
        return (
          <SingleMenu
            menu={views}
            trigger={(props) => (
              <button
                {...props}
                type="button"
                className="yd-tb-btn"
                data-menu-btn=""
                {...stop(k)}
                aria-label="Views"
                onFocus={(e) => {
                  ;(props.onFocus as ((e: unknown) => void) | undefined)?.(e)
                  setActive(k)
                }}
              >
                <Icon id="tb-views" />
                <span className="yd-tb-arrow" aria-hidden="true" />
              </button>
            )}
          />
        )
      })()}
    </div>
  )
}

/**
 * The Address bar: the folder's path, which takes a typed one. Enter or Go
 * goes there; Escape puts the folder's path back. Going anywhere replaces
 * whatever was typed, and focus stays in the box it was typed in.
 */
export function AddressBar({ path, icon, places, onGo }: { path: string; icon: string; places: MenuDef; onGo: (typed: string) => Promise<boolean> }) {
  const [text, setText] = useState(path)
  const [shown, setShown] = useState(path)
  const input = useRef<HTMLInputElement>(null)
  const field = useRef<HTMLDivElement>(null)
  if (shown !== path) {
    setShown(path)
    setText(path)
  }
  useEffect(() => {
    if (document.activeElement === input.current) input.current?.select()
  }, [path])
  const id = useId()
  const submit = (el?: HTMLInputElement | null) =>
    void onGo(text).then((ok) => {
      if (ok || !el) return
      el.focus({ preventScroll: true })
      el.select()
    })
  return (
    <div className="yd-addressbar">
      <label className="yd-address-label" htmlFor={id}>
        Address
      </label>
      <div ref={field} className="yd-address-box">
        <Small id={icon} />
        <input
          ref={input}
          id={id}
          type="text"
          className="yd-address-input"
          value={text}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              submit(e.currentTarget)
            } else if (e.key === "Escape" && text !== path) {
              e.preventDefault()
              e.stopPropagation()
              setText(path)
              const el = e.currentTarget
              requestAnimationFrame(() => el.select())
            }
          }}
        />
        <SingleMenu
          menu={places}
          anchor={field}
          className="yd-address-places"
          trigger={(props) => <button {...props} type="button" className="yd-address-drop" aria-label="Places" />}
        />
      </div>
      <button type="button" className="yd-address-go" onClick={() => submit(input.current)}>
        <Icon id="go" />
        <span>Go</span>
      </button>
    </div>
  )
}

export interface Task {
  id: string
  label: string
  icon: string
  onSelect: () => void
}
export interface TaskSection {
  id: string
  title: string
  tasks?: Task[]
  body?: ReactNode
  /** Shut until opened, as XP kept Details. */
  collapsed?: boolean
}

/** The task pane: sections that open and shut under their headers. */
export function TaskPane({ sections }: { sections: TaskSection[] }) {
  const [shut, setShut] = useState<Record<string, boolean>>({})
  const uid = useId()
  return (
    <div className="yd-taskpane yd-scroll" role="group" aria-label="Tasks">
      {sections.map((s) => {
        const closed = shut[s.id] ?? !!s.collapsed
        const body = `${uid}-${s.id}`
        return (
          <div key={s.id} className="yd-tp-section" data-section={s.id}>
            <button type="button" className="yd-tp-head" aria-expanded={!closed} aria-controls={body} onClick={() => setShut((m) => ({ ...m, [s.id]: !closed }))}>
              <span>{s.title}</span>
              <Icon id={closed ? "tp-expand" : "tp-collapse"} />
            </button>
            <div id={body} className="yd-tp-body" hidden={closed}>
              {s.tasks ? (
                <ul className="yd-tp-tasks">
                  {s.tasks.map((t) => (
                    <li key={t.id}>
                      <button type="button" className="yd-tp-link" onClick={t.onSelect}>
                        <Small id={t.icon} />
                        <span>{t.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {s.body}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** The Folders bar: the folder tree, in place of the task pane, with its own close box. */
export function FoldersPane({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="yd-folders-pane">
      <div className="yd-folders-head">
        <span>Folders</span>
        <button type="button" className="yd-folders-close" aria-label="Close Folders" onClick={onClose} />
      </div>
      {children}
    </div>
  )
}
