// The system dialogs every era shares: alerts, Open and Save, and Shut Down.
// One component each; the era's pack decides the words and the layout.
import { useMemo, useRef, useState } from "react"
import { Icon, useDir, useDoubleClick, useEngine, useFitWindow, useWinId, useWinProps } from "../../engine/react"
import { Button, dialogKeys, plain } from "../../engine/controls"
import { MnemonicLabel, SingleMenu } from "../../engine/Menus"
import { escapeMnemonic, parseMnemonic } from "../../engine/menu-model"
import { nameError, type AlertOptions, type FileDialogOptions } from "../../engine/engine"
import { basename, checkNewName, join } from "../../fs/names"
import type { Entry, MenuDef } from "../../engine/types"
import type { DialogOptions } from "../../engine/app-options"

type Props = ({ kind: "alert" } & AlertOptions) | ({ kind: "open" | "save" } & FileDialogOptions) | { kind: "shutdown" }

type LabelKey = keyof NonNullable<DialogOptions["labels"]>

const WIN_MNEMONICS: Record<string, string> = { Yes: "&Yes", No: "&No", Retry: "&Retry", Abort: "&Abort", Ignore: "&Ignore" }

function useAnswer() {
  const eng = useEngine()
  const id = useWinId()
  return (value: unknown) => {
    const r = eng.dialogs.get(id)
    eng.dialogs.delete(id)
    eng.desk.getState().close(id)
    r?.(value)
  }
}

export default function DialogApp() {
  const [p] = useWinProps<Props & Record<string, unknown>>()
  const eng = useEngine()
  const opts = (eng.pack.apps.dialog?.options ?? {}) as DialogOptions
  if (p.kind === "alert") return <Alert p={p} opts={opts} />
  if (p.kind === "open" || p.kind === "save") return <FileDialog p={p} opts={opts} />
  if (p.kind === "shutdown") return <ShutDown opts={opts} />
  return null
}

function Alert({ p, opts }: { p: AlertOptions; opts: DialogOptions }) {
  const answer = useAnswer()
  const id = useWinId()
  const ref = useRef<HTMLDivElement>(null)
  useFitWindow(ref, { center: opts.place ?? "screen" })
  const buttons = p.buttons ?? ["OK"]
  const dialect = useEngine().pack.behaviour.dialect
  const shown = (l: string) => (opts.mnemonics ? (WIN_MNEMONICS[l] ?? l) : l)
  const [value, setValue] = useState(p.input?.value ?? "")
  // A prompt answers with the button and the text; a plain alert with the button.
  const reply = (label: string) => answer(p.input ? { button: plain(label), value } : plain(label))
  return (
    <div
      className="yd-content yd-dialog yd-alert"
      data-icon={p.icon}
      onKeyDown={(e) => dialogKeys(e, { onEscape: () => reply(buttons[buttons.length - 1]), onEnter: p.input ? () => reply(buttons[0]) : undefined })}
    >
      <div className="yd-dlg" ref={ref}>
        <div className="yd-alert-body">
          {p.icon ? <Icon id={`dlg-${p.icon}`} className="yd-alert-icon" /> : null}
          <div className="yd-alert-text yd-selectable">
            <p id={`${id}-msg`}>{p.message}</p>
            {p.detail ? <p className="yd-alert-detail">{p.detail}</p> : null}
            {p.input ? (
              <input
                className="yd-input yd-alert-input"
                type="text"
                value={value}
                maxLength={p.input.maxLength}
                aria-labelledby={p.input.label ? undefined : `${id}-msg`}
                aria-label={p.input.label}
                data-autofocus
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => setValue(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
              />
            ) : null}
          </div>
        </div>
        <div className="yd-btnrow">
          {/* The first button is the default: leftmost on Windows, rightmost on the Macs and NeXT. */}
          {(dialect === "win" ? buttons : [...buttons].reverse()).map((label) => (
            <Button key={label} label={shown(label)} isDefault={label === buttons[0]} autoFocus={label === buttons[0] && !p.input} onClick={() => reply(label)} />
          ))}
        </div>
      </div>
    </div>
  )
}

const byKindThenName = (a: Entry, b: Entry) =>
  (a.kind === "folder" ? 0 : 1) - (b.kind === "folder" ? 0 : 1) || a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true })

function FileDialog({ p, opts }: { p: { kind: "open" | "save" } & FileDialogOptions; opts: DialogOptions }) {
  const eng = useEngine()
  const id = useWinId()
  const answer = useAnswer()
  const { vocab, behaviour: b } = eng.pack
  const L: Record<LabelKey, string> = {
    lookIn: "Look in:",
    fileName: "File name:",
    saveAs: "Save as:",
    fileType: "Files of type:",
    open: "Open",
    save: "Save",
    cancel: "Cancel",
    up: "Up one level",
    textType: "Text Documents",
    pictureType: "Pictures",
    anyType: "All Files",
    ...opts.labels,
  }
  const [dir, setDir] = useState(p.dir ?? (p.filter === "picture" ? "/Pictures" : "/Documents"))
  const { entries } = useDir(dir)
  const [sel, setSel] = useState<string | null>(null)
  const [name, setName] = useState(p.kind === "save" ? (p.name ?? "") : "")
  const listRef = useRef<HTMLDivElement>(null)
  const dbl = useDoubleClick()
  const shown = useMemo(
    () => (entries ?? []).filter((e) => e.path !== "/Trash" && (e.kind === "folder" || p.filter === "unknown" || e.kind === p.filter)).sort(byKindThenName),
    [entries, p.filter],
  )
  const names = shown.map((e) => e.name)
  const labelOf = (e: Entry) => eng.label(e, names)
  const selected = shown.find((e) => e.path === sel) ?? null
  const showName = p.kind === "save" || opts.nameOnOpen !== false

  const go = (path: string) => {
    setDir(path)
    setSel(null)
    requestAnimationFrame(() => listRef.current?.focus({ preventScroll: true }))
  }
  const up = () => {
    if (dir === "/") return
    go(dir.slice(0, dir.lastIndexOf("/")) || "/")
  }
  const folderName = (path: string) => (path === "/" ? vocab.disk : eng.label({ name: basename(path), path }))
  const chain = ["/", ...dir.split("/").filter(Boolean).map((_, i, a) => `/${a.slice(0, i + 1).join("/")}`)]
  const lookMenu: MenuDef = {
    id: "lookin",
    label: L.lookIn,
    items: chain.map((path) => ({ id: path, label: escapeMnemonic(folderName(path)), icon: path === "/" ? "disk-sm" : "folder-sm", checked: path === dir, radio: true, onSelect: () => go(path) })),
  }

  const pick = (e: Entry) => {
    setSel(e.path)
    if (p.kind === "save" && e.kind !== "folder") setName(labelOf(e))
  }

  const confirm = async () => {
    const typed = name.trim()
    if (p.kind === "open") {
      const hit = typed ? shown.find((e) => labelOf(e).toLowerCase() === typed.toLowerCase() || e.name.toLowerCase() === typed.toLowerCase()) : selected
      if (!hit) {
        if (typed) await eng.alert({ icon: "error", title: L.open.replace("&", ""), message: `"${typed}" can't be found. Check the name and try again.`, parent: id })
        return
      }
      if (hit.kind === "folder") {
        setName("")
        go(hit.path)
        return
      }
      answer(hit.path)
      return
    }
    if (!typed && selected?.kind === "folder") {
      go(selected.path)
      return
    }
    const folder = shown.find((e) => e.kind === "folder" && labelOf(e).toLowerCase() === typed.toLowerCase())
    if (folder) {
      setName("")
      go(folder.path)
      return
    }
    // A name typed with the extension the era hides keeps it; one without gets the kind's own.
    const existing = shown.find((e) => e.kind !== "folder" && labelOf(e).toLowerCase() === typed.toLowerCase())
    const want = existing ? existing.name : typed
    const check = checkNewName(want, p.filter, b.extensions, b.dialect)
    if (!check.ok) {
      await eng.alert({ icon: "error", title: plain(L.save), message: nameError(check.reason, b), parent: id })
      return
    }
    const path = join(dir, check.name)
    if (await eng.vol.exists(path)) {
      const shownName = eng.label({ name: check.name, path })
      const r = await eng.alert({
        icon: "warning",
        title: plain(L.save),
        message: b.dialect === "win" ? `${shownName} already exists.\nDo you want to replace it?` : `Replace existing "${shownName}"?`,
        buttons: b.dialect === "win" ? ["Yes", "No"] : ["Replace", "Cancel"],
        parent: id,
      })
      if (r !== "Yes" && r !== "Replace") return
    }
    answer(path)
  }

  const onListKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = shown.findIndex((x) => x.path === sel)
    const move = (j: number) => {
      const t = shown[Math.max(0, Math.min(shown.length - 1, j))]
      if (t) {
        pick(t)
        document.getElementById(`${id}-o-${shown.indexOf(t)}`)?.scrollIntoView({ block: "nearest" })
      }
    }
    if (e.key === "ArrowDown") move(i + 1)
    else if (e.key === "ArrowUp") move(i < 0 ? 0 : i - 1)
    else if (e.key === "Home") move(0)
    else if (e.key === "End") move(shown.length - 1)
    else if (e.key === "Backspace") up()
    else if (e.key === "Escape" || ((e.metaKey || e.ctrlKey) && e.key === ".")) answer(null)
    else if (e.key === "Enter") {
      if (selected?.kind === "folder") go(selected.path)
      else void confirm()
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const k = e.key.toLowerCase()
      const from = i + 1
      const hit = [...shown.slice(from), ...shown.slice(0, from)].find((x) => labelOf(x).toLowerCase().startsWith(k))
      if (hit) move(shown.indexOf(hit))
      else return
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  const typeLabel = p.filter === "text" ? L.textType : p.filter === "picture" ? L.pictureType : L.anyType
  const ext = p.filter === "text" ? "txt" : p.filter === "picture" ? "png" : ""
  const primary = p.kind === "open" ? L.open : L.save
  const active = sel ? shown.findIndex((x) => x.path === sel) : -1

  return (
    <div
      className="yd-content yd-dialog yd-filedlg"
      data-kind={p.kind}
      onKeyDown={(e) => {
        if (e.target === listRef.current) return
        dialogKeys(e, { onEscape: () => answer(null), onEnter: () => void confirm() })
      }}
    >
      <div className="yd-fd-look">
        <span className="yd-fd-label" id={`${id}-look`}>
          {p.kind === "save" && b.dialect !== "win" ? "" : L.lookIn}
        </span>
        <SingleMenu
          menu={lookMenu}
          className="yd-fd-lookmenu"
          trigger={(props) => (
            <button {...props} type="button" className="yd-fd-folder" aria-labelledby={`${id}-look ${id}-lookv`}>
              <Icon id={dir === "/" ? "disk" : "folder"} size="sm" />
              <span id={`${id}-lookv`}>{folderName(dir)}</span>
            </button>
          )}
        />
        <button type="button" className="yd-fd-up yd-btn" onClick={up} disabled={dir === "/"} aria-label={L.up} title={L.up}>
          <Icon id="up-folder" size="sm" />
        </button>
      </div>
      <div
        ref={listRef}
        className="yd-fd-list yd-scroll yd-sunken"
        role="listbox"
        aria-label={folderName(dir)}
        tabIndex={0}
        data-autofocus={p.kind === "open" || undefined}
        aria-activedescendant={active >= 0 ? `${id}-o-${active}` : undefined}
        onKeyDown={onListKey}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) setSel(null)
        }}
      >
        {shown.map((e, i) => (
          <div
            key={e.path}
            id={`${id}-o-${i}`}
            role="option"
            aria-selected={e.path === sel}
            className="yd-fd-item"
            data-selected={e.path === sel || undefined}
            data-kind={e.kind}
            onPointerDown={(ev) => {
              if (ev.button !== 0) return
              pick(e)
              if (dbl(ev, e.path)) {
                if (e.kind === "folder") go(e.path)
                else if (p.kind === "open") answer(e.path)
                else void confirm()
              }
            }}
          >
            <Icon id={eng.iconOf(e)} size="sm" />
            <span className="yd-fd-name">{labelOf(e)}</span>
          </div>
        ))}
      </div>
      {showName ? (
        <label className="yd-fd-namerow">
          <span className="yd-fd-label">{p.kind === "save" && b.dialect !== "win" ? L.saveAs : L.fileName}</span>
          <input
            className="yd-input"
            type="text"
            value={name}
            data-autofocus={p.kind === "save" || undefined}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      ) : null}
      {b.dialect === "win" ? (
        <div className="yd-fd-typerow">
          <span className="yd-fd-label">{L.fileType}</span>
          <span className="yd-fd-type yd-input" aria-readonly="true">
            {typeLabel}
            {ext ? ` (*.${ext})` : " (*.*)"}
          </span>
        </div>
      ) : null}
      <div className="yd-btnrow yd-fd-buttons">
        <Button label={primary} isDefault onClick={() => void confirm()} disabled={p.kind === "open" && !selected && !name.trim()} />
        <Button label={L.cancel} onClick={() => answer(null)} />
      </div>
    </div>
  )
}

function ShutDown({ opts }: { opts: DialogOptions }) {
  const answer = useAnswer()
  const id = useWinId()
  const ref = useRef<HTMLDivElement>(null)
  useFitWindow(ref, { center: "screen" })
  const sd = opts.shutdown ?? { prompt: "Are you sure you want to shut down?", style: "confirm" as const, choices: [{ id: "shutdown" as const, label: "Shut Down" }] }
  const [choice, setChoice] = useState(sd.choices[0].id)
  const eng = useEngine()
  const d = eng.pack.behaviour.dialect
  const ok = () => answer(sd.style === "confirm" ? sd.choices[0].id : choice)
  return (
    <div
      className="yd-content yd-dialog yd-shutdown"
      data-style={sd.style}
      // Enter takes the default button (Yes) from the radios, as Windows does.
      onKeyDown={(e) => dialogKeys(e, { onEscape: () => answer(null), onEnter: sd.style === "buttons" ? undefined : ok })}
    >
      <div className="yd-dlg" ref={ref}>
        <div className="yd-alert-body">
          {sd.icon ? <Icon id={sd.icon} className="yd-alert-icon" /> : null}
          <div className="yd-alert-text">
            <p id={`${id}-prompt`}>{sd.prompt}</p>
            {sd.style === "radios" ? (
              <div className="yd-radios" role="radiogroup" aria-labelledby={`${id}-prompt`}>
                {sd.choices.map((c, i) => (
                  <label key={c.id} className="yd-radio" data-mn={parseMnemonic(c.label).key?.toLowerCase()}>
                    <input type="radio" name={`${id}-sd`} checked={choice === c.id} onChange={() => setChoice(c.id)} data-autofocus={i === 0 || undefined} />
                    <span className="yd-radio-label">
                      <MnemonicLabel text={c.label} dialect={d} />
                    </span>
                  </label>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        {sd.style === "buttons" ? (
          <div className="yd-bigchoices">
            {sd.choices.map((c, i) => (
              <button key={c.id} type="button" className="yd-bigchoice" data-choice={c.id} data-autofocus={i === 0 || undefined} onClick={() => answer(c.id)}>
                {c.icon ? <Icon id={c.icon} /> : null}
                <span>{plain(c.label)}</span>
              </button>
            ))}
          </div>
        ) : null}
        <div className="yd-btnrow">
          {sd.style === "buttons" ? (
            <Button label={sd.cancel ?? "Cancel"} onClick={() => answer(null)} />
          ) : (
            <>
              <Button label={sd.ok ?? "&Yes"} isDefault autoFocus={sd.style === "confirm"} onClick={ok} />
              <Button label={sd.cancel ?? "&No"} onClick={() => answer(null)} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}

