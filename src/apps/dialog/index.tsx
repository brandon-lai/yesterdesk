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
import { dosMatch, isPattern } from "./dos"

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

type FileProps = { kind: "open" | "save" } & FileDialogOptions

const FILE_LABELS: Record<LabelKey, string> = {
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
}

/**
 * What every Open and Save dialog shares, whatever its layout: the folder it
 * shows, the selection, the name typed, and what OK does with them. `onGo`
 * runs whenever the dialog changes folder.
 */
function useFileDialog(p: FileProps, opts: DialogOptions, init: { name: string; onGo?: () => void }) {
  const eng = useEngine()
  const id = useWinId()
  const answer = useAnswer()
  const b = eng.pack.behaviour
  const L: Record<LabelKey, string> = { ...FILE_LABELS, ...opts.labels }
  const [dir, setDir] = useState(p.dir ?? (p.filter === "picture" ? "/Pictures" : "/Documents"))
  const { entries } = useDir(dir)
  const [sel, setSel] = useState<string | null>(null)
  const [name, setName] = useState(init.name)
  const shown = useMemo(
    () => (entries ?? []).filter((e) => e.path !== "/Trash" && (e.kind === "folder" || p.filter === "unknown" || e.kind === p.filter)).sort(byKindThenName),
    [entries, p.filter],
  )
  const names = shown.map((e) => e.name)
  const labelOf = (e: Entry) => eng.label(e, names)
  const selected = shown.find((e) => e.path === sel) ?? null
  // Windows 3.1 heads its messages with the dialog's own title.
  const openTitle = opts.layout === "win31" ? (p.title ?? "Open") : plain(L.open)
  const saveTitle = opts.layout === "win31" ? (p.title ?? "Save As") : plain(L.save)

  const go = (path: string) => {
    setDir(path)
    setSel(null)
    init.onGo?.()
  }
  const up = () => {
    if (dir === "/") return
    go(dir.slice(0, dir.lastIndexOf("/")) || "/")
  }
  const folderName = (path: string) => (path === "/" ? eng.pack.vocab.disk : eng.label({ name: basename(path), path }))

  const confirm = async () => {
    const typed = name.trim()
    if (p.kind === "open") {
      const hit = typed ? shown.find((e) => labelOf(e).toLowerCase() === typed.toLowerCase() || e.name.toLowerCase() === typed.toLowerCase()) : selected
      if (!hit) {
        if (typed) await eng.alert({ icon: "error", title: openTitle, message: `"${typed}" can't be found. Check the name and try again.`, parent: id })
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
      await eng.alert({ icon: "error", title: saveTitle, message: nameError(check.reason, b), parent: id })
      return
    }
    const path = join(dir, check.name)
    if (await eng.vol.exists(path)) {
      const shownName = eng.label({ name: check.name, path })
      const r = await eng.alert({
        icon: "warning",
        title: saveTitle,
        message: b.dialect === "win" ? `${shownName} already exists.\nDo you want to replace it?` : `Replace existing "${shownName}"?`,
        buttons: b.dialect === "win" ? ["Yes", "No"] : ["Replace", "Cancel"],
        parent: id,
      })
      if (r !== "Yes" && r !== "Replace") return
    }
    answer(path)
  }

  return { eng, id, answer, L, b, dir, go, up, folderName, shown, labelOf, sel, setSel, selected, name, setName, confirm }
}

function FileDialog({ p, opts }: { p: FileProps; opts: DialogOptions }) {
  return opts.layout === "win31" ? <Win31FileDialog p={p} opts={opts} /> : <LookInFileDialog p={p} opts={opts} />
}

function LookInFileDialog({ p, opts }: { p: FileProps; opts: DialogOptions }) {
  const listRef = useRef<HTMLDivElement>(null)
  const fd = useFileDialog(p, opts, {
    name: p.kind === "save" ? (p.name ?? "") : "",
    onGo: () => requestAnimationFrame(() => listRef.current?.focus({ preventScroll: true })),
  })
  const { eng, id, answer, L, b, dir, go, up, folderName, shown, labelOf, sel, setSel, selected, name, setName, confirm } = fd
  const dbl = useDoubleClick()
  const showName = p.kind === "save" || opts.nameOnOpen !== false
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

/**
 * Windows 3.1's Open and Save As: File Name over the files that match its
 * pattern, Directories over the path drawn as a tree, the file type and the
 * drive below, and OK and Cancel down the right. Clicking a file copies its
 * name into File Name; typing a pattern such as *.* and pressing OK lists
 * by it instead. A directory opens on double-click, or on Enter.
 */
function Win31FileDialog({ p, opts }: { p: FileProps; opts: DialogOptions }) {
  const base = p.filter === "text" ? "*.txt" : p.filter === "picture" ? "*.png" : "*.*"
  const [pattern, setPattern] = useState(base)
  const filesRef = useRef<HTMLDivElement>(null)
  const treeRef = useRef<HTMLDivElement>(null)
  // A suggested name 3.1 couldn't store, such as "(Untitled)", gives way to the pattern.
  const suggested = p.kind === "save" && p.name && checkNewName(p.name, p.filter, "8.3", "win").ok ? p.name : base
  const fd = useFileDialog(p, opts, { name: suggested, onGo: () => fd.setName(pattern) })
  const { eng, id, answer, L, dir, go, folderName, shown, labelOf, sel, setSel, name, setName, confirm } = fd
  const dbl = useDoubleClick()
  const drive = eng.pack.vocab.disk.toLowerCase()

  const files = shown.filter((e) => e.kind !== "folder" && dosMatch(pattern, labelOf(e)))
  const chain = ["/", ...dir.split("/").filter(Boolean).map((_, i, a) => `/${a.slice(0, i + 1).join("/")}`)]
  const dirs = [
    ...chain.map((path, level) => ({ path, level, open: true, label: path === "/" ? `${drive}\\` : folderName(path) })),
    ...shown.filter((e) => e.kind === "folder").map((e) => ({ path: e.path, level: chain.length, open: false, label: labelOf(e) })),
  ]
  // The directory picked in the tree; changing directory picks the new one.
  const [treePick, setTreePick] = useState({ dir, path: dir })
  const treeSel = treePick.dir === dir ? treePick.path : dir

  const ok = () => {
    const typed = name.trim()
    if (isPattern(typed)) {
      setPattern(typed)
      setSel(null)
      return
    }
    void confirm()
  }
  const pickFile = (e: Entry) => {
    setSel(e.path)
    setName(labelOf(e))
  }
  const enterDir = () => (treeSel !== dir ? go(treeSel) : ok())

  const listKeys = (e: React.KeyboardEvent<HTMLDivElement>, items: { path: string; label: string }[], cur: string | null, select: (path: string) => void, enter: () => void, prefix: string) => {
    const i = items.findIndex((x) => x.path === cur)
    const move = (j: number) => {
      const k = Math.max(0, Math.min(items.length - 1, j))
      if (!items[k]) return
      select(items[k].path)
      document.getElementById(`${id}-${prefix}-${k}`)?.scrollIntoView({ block: "nearest" })
    }
    if (e.key === "ArrowDown") move(i + 1)
    else if (e.key === "ArrowUp") move(i < 0 ? 0 : i - 1)
    else if (e.key === "Home") move(0)
    else if (e.key === "End") move(items.length - 1)
    else if (e.key === "Escape") answer(null)
    else if (e.key === "Enter") enter()
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const k = e.key.toLowerCase()
      const hit = [...items.slice(i + 1), ...items.slice(0, i + 1)].find((x) => x.label.toLowerCase().startsWith(k))
      if (hit) move(items.indexOf(hit))
      else return
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  const kindType = p.filter === "text" ? L.textType : p.filter === "picture" ? L.pictureType : L.anyType
  const typeText = `${kindType} (${base.toUpperCase()})`
  const typeMenu: MenuDef = {
    id: "type",
    label: "Type",
    items: [
      {
        id: "type",
        label: escapeMnemonic(typeText),
        checked: true,
        radio: true,
        onSelect: () => {
          setPattern(base)
          setName(base)
          setSel(null)
        },
      },
    ],
  }
  // One drive, as on a machine with a single hard disk.
  const driveMenu: MenuDef = { id: "drive", label: "Drives", items: [{ id: "c", label: escapeMnemonic(drive), icon: "disk-sm", checked: true, radio: true, onSelect: () => {} }] }
  const activeFile = sel ? files.findIndex((x) => x.path === sel) : -1
  const activeDir = dirs.findIndex((x) => x.path === treeSel)

  return (
    <div
      className="yd-content yd-dialog yd-filedlg yd-fd31"
      data-kind={p.kind}
      onKeyDown={(e) => {
        // The lists take their own keys; Alt+letter still reaches the mnemonics.
        if ((e.target === filesRef.current || e.target === treeRef.current) && !e.altKey) return
        dialogKeys(e, { onEscape: () => answer(null), onEnter: ok })
      }}
    >
      <label className="yd-fd-namerow" data-mn="n">
        <span className="yd-fd31-label yd-fd31-nlab">
          <MnemonicLabel text="File &Name:" dialect="win" />
        </span>
        <input
          className="yd-input yd-fd31-name"
          type="text"
          value={name}
          data-autofocus
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
        />
      </label>
      <div
        ref={filesRef}
        className="yd-fd-list yd-fd31-files yd-scroll yd-sunken"
        role="listbox"
        aria-label={`Files in ${eng.pathLabel(dir).toLowerCase()}`}
        tabIndex={0}
        aria-activedescendant={activeFile >= 0 ? `${id}-f-${activeFile}` : undefined}
        onKeyDown={(e) =>
          listKeys(
            e,
            files.map((x) => ({ path: x.path, label: labelOf(x) })),
            sel,
            (path) => {
              const hit = files.find((x) => x.path === path)
              if (hit) pickFile(hit)
            },
            ok,
            "f",
          )
        }
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) setSel(null)
        }}
      >
        {files.map((e, i) => (
          <div
            key={e.path}
            id={`${id}-f-${i}`}
            role="option"
            aria-selected={e.path === sel}
            className="yd-fd-item"
            data-selected={e.path === sel || undefined}
            data-kind={e.kind}
            onPointerDown={(ev) => {
              if (ev.button !== 0) return
              pickFile(e)
              if (dbl(ev, e.path)) {
                if (p.kind === "open") answer(e.path)
                else void confirm()
              }
            }}
          >
            <span className="yd-fd-name">{labelOf(e)}</span>
          </div>
        ))}
      </div>
      <span className="yd-fd31-label yd-fd31-dlab" id={`${id}-dirs`}>
        <MnemonicLabel text="&Directories:" dialect="win" />
      </span>
      <span className="yd-fd31-path" id={`${id}-path`}>
        {eng.pathLabel(dir).toLowerCase()}
      </span>
      <div
        ref={treeRef}
        className="yd-fd-list yd-fd31-tree yd-scroll yd-sunken"
        role="listbox"
        aria-labelledby={`${id}-dirs ${id}-path`}
        tabIndex={0}
        data-mn="d"
        aria-activedescendant={activeDir >= 0 ? `${id}-d-${activeDir}` : undefined}
        onKeyDown={(e) => listKeys(e, dirs, treeSel, (path) => setTreePick({ dir, path }), enterDir, "d")}
      >
        {dirs.map((d, i) => (
          <div
            key={d.path}
            id={`${id}-d-${i}`}
            role="option"
            aria-selected={d.path === treeSel}
            className="yd-fd-item yd-fd31-dir"
            style={{ "--level": d.level } as React.CSSProperties}
            data-selected={d.path === treeSel || undefined}
            onPointerDown={(ev) => {
              if (ev.button !== 0) return
              setTreePick({ dir, path: d.path })
              if (dbl(ev, `dir:${d.path}`) && d.path !== dir) go(d.path)
            }}
          >
            <Icon id={d.open ? "folder-open" : "folder"} size="sm" />
            <span className="yd-fd-name">{d.label}</span>
          </div>
        ))}
      </div>
      <label className="yd-fd31-label yd-fd31-tlab" htmlFor={`${id}-type`} data-mn="t">
        <MnemonicLabel text={p.kind === "save" ? "Save File as &Type:" : "List Files of &Type:"} dialect="win" />
      </label>
      <SingleMenu
        menu={typeMenu}
        className="yd-fd-lookmenu"
        trigger={(props) => (
          <button {...props} type="button" id={`${id}-type`} className="yd-fd-folder yd-fd31-type">
            <span>{typeText}</span>
          </button>
        )}
      />
      <label className="yd-fd31-label yd-fd31-vlab" htmlFor={`${id}-drive`} data-mn="v">
        <MnemonicLabel text="Dri&ves:" dialect="win" />
      </label>
      <SingleMenu
        menu={driveMenu}
        className="yd-fd-lookmenu"
        trigger={(props) => (
          <button {...props} type="button" id={`${id}-drive`} className="yd-fd-folder yd-fd31-drive">
            <Icon id="disk" size="sm" />
            <span>{drive}</span>
          </button>
        )}
      />
      <div className="yd-btnrow yd-fd-buttons">
        <Button label="OK" isDefault onClick={ok} />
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

