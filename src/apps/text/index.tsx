// The text editor every era shares: Notepad, Note Pad, TextEdit, Edit. Plain
// UTF-8 text with LF line ends. An unsaved draft lives in the window's props,
// so it survives a closed tab exactly as the window does.
import { useEffect, useMemo, useRef, useState } from "react"
import { claimFocus, useEngine, useWinId, useWinProps, useWindowMenus } from "../../engine/react"
import type { TextOptions } from "../../engine/app-options"
import type { MenuDef, MenuEntry } from "../../engine/types"
import { basename, dirname } from "../../fs/names"

type Props = { path?: string; text?: string; dirty?: boolean; wrap?: boolean }

const DEFAULT_PROMPT: Required<TextOptions>["savePrompt"] = {
  message: "The text in the {doc} file has changed.\n\nDo you want to save the changes?",
  buttons: ["Yes", "No", "Cancel"],
  icon: "warning",
}

/** Notepad's F5: "3:51 AM 12/3/1995". */
function timeDate(d = new Date()) {
  const h = d.getHours() % 12 || 12
  const m = String(d.getMinutes()).padStart(2, "0")
  return `${h}:${m} ${d.getHours() < 12 ? "AM" : "PM"} ${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`
}

export default function TextApp() {
  const eng = useEngine()
  const id = useWinId()
  const [p, set] = useWinProps<Props>()
  const skin = eng.pack.apps.text
  const o = (skin?.options ?? {}) as TextOptions
  const d = eng.pack.behaviour.dialect
  const appName = skin?.title ?? "Notepad"
  const untitled = o.untitled ?? "Untitled"
  const ta = useRef<HTMLTextAreaElement>(null)
  // The document on screen: `key` remounts the uncontrolled textarea when it's replaced.
  const [doc, setDoc] = useState<{ key: number; text: string } | null>(() => (p.text !== undefined || !p.path ? { key: 0, text: p.text ?? "" } : null))

  useEffect(() => {
    if (doc || !p.path) return
    let live = true
    eng.vol.readText(p.path).then(
      (text) => live && setDoc({ key: 1, text }),
      (err) => {
        if (!live) return
        setDoc({ key: 1, text: "" })
        set({ path: undefined })
        void eng.fail(err, id)
      },
    )
    return () => {
      live = false
    }
    // Load once, for the path the window opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The textarea arrives after the file is read; it takes focus then.
  useEffect(() => claimFocus(ta.current), [doc?.key])

  const docName = p.path ? eng.label({ name: basename(p.path), path: p.path }) : untitled
  const title = (o.titleFormat ?? "{doc} - {app}").replace("{doc}", docName).replace("{app}", appName)
  useEffect(() => {
    eng.desk.getState().setTitle(id, title)
  }, [eng, id, title])

  const wrapMode = o.wrap ?? (d === "win" ? "off" : "always")
  const wrap = wrapMode === "always" || (p.wrap ?? wrapMode === "on")

  // The latest state, for handlers that outlive a render (the close guard).
  const live = useRef({ p, docName })
  live.current = { p, docName }

  const save = async (as: boolean): Promise<boolean> => {
    const text = ta.current?.value ?? ""
    let path = live.current.p.path
    if (!path || as) {
      path =
        (await eng.fileDialog({
          kind: "save",
          filter: "text",
          name: path ? eng.label({ name: basename(path), path }) : d === "win" ? "" : untitled,
          dir: path ? dirname(path) : "/Documents",
          parent: id,
        })) ?? undefined
      if (!path) return false
    }
    try {
      await eng.vol.writeText(path, text)
    } catch (err) {
      await eng.fail(err, id)
      return false
    }
    set({ path, text: undefined, dirty: false })
    eng.desk.getState().addRecent(path)
    return true
  }

  /** Unsaved work: save it, throw it away, or stop. True means go ahead. */
  const settle = async (): Promise<boolean> => {
    if (!live.current.p.dirty) return true
    const sp = o.savePrompt ?? DEFAULT_PROMPT
    const fill = (s: string) => s.replace("{doc}", live.current.docName)
    const r = await eng.alert({ icon: sp.icon ?? "warning", title: appName, message: fill(sp.message), detail: sp.detail && fill(sp.detail), buttons: [...sp.buttons], parent: id })
    if (r === sp.buttons[0]) return save(false)
    return r === sp.buttons[1]
  }
  const settleRef = useRef(settle)
  settleRef.current = settle

  useEffect(() => {
    eng.closeGuards.set(id, () => settleRef.current())
    return () => {
      eng.closeGuards.delete(id)
    }
  }, [eng, id])

  const replace = (text: string, props: Partial<Props>) => {
    setDoc((cur) => ({ key: (cur?.key ?? 0) + 1, text }))
    set({ text: undefined, dirty: false, ...props })
  }

  const fileNew = async () => {
    if (!(await settle())) return
    replace("", { path: undefined })
  }
  const fileOpen = async () => {
    if (!(await settle())) return
    const path = await eng.fileDialog({ kind: "open", filter: "text", dir: p.path ? dirname(p.path) : "/Documents", parent: id })
    if (!path) return
    try {
      const text = await eng.vol.readText(path)
      replace(text, { path })
      eng.desk.getState().addRecent(path)
    } catch (err) {
      await eng.fail(err, id)
    }
  }

  const run = (cmd: string, arg?: string) => () => {
    const el = ta.current
    if (!el) return
    el.focus({ preventScroll: true })
    document.execCommand(cmd, false, arg)
  }
  const paste = () => {
    const el = ta.current
    if (!el) return
    navigator.clipboard?.readText?.().then(
      (t) => {
        el.focus({ preventScroll: true })
        document.execCommand("insertText", false, t)
      },
      () => {
        el.focus({ preventScroll: true })
        void eng.alert({ icon: "info", title: appName, message: `The browser keeps the clipboard to itself here. Press ${d === "win" ? "Ctrl+V" : "⌘V"} to paste.`, parent: id })
      },
    )
  }
  const selectAll = () => {
    ta.current?.focus({ preventScroll: true })
    ta.current?.select()
  }

  const menus = useMemo((): MenuDef[] => {
    const win = d === "win"
    const edit: MenuEntry[] = [
      { id: "undo", label: win ? "&Undo" : "Undo", shortcut: { key: "Z", mod: true }, onSelect: run("undo") },
      { kind: "separator" },
      { id: "cut", label: win ? "Cu&t" : "Cut", shortcut: { key: "X", mod: true }, onSelect: run("cut") },
      { id: "copy", label: win ? "&Copy" : "Copy", shortcut: { key: "C", mod: true }, onSelect: run("copy") },
      { id: "paste", label: win ? "&Paste" : "Paste", shortcut: { key: "V", mod: true }, onSelect: paste },
      { id: "delete", label: win ? "De&lete" : "Clear", shortcut: win ? { key: "Delete" } : undefined, onSelect: run("forwardDelete") },
      { kind: "separator" },
      { id: "select-all", label: win ? "Select &All" : "Select All", shortcut: { key: "A", mod: true }, onSelect: selectAll },
    ]
    if (win) {
      if (o.timeDate !== false) edit.push({ id: "time-date", label: "Time/&Date", shortcut: { key: "F5" }, onSelect: run("insertText", timeDate()) })
      if (wrapMode !== "always") edit.push({ kind: "separator" }, { id: "wrap", label: "&Word Wrap", checked: wrap, onSelect: () => set({ wrap: !wrap }) })
      return [
        {
          id: "file",
          label: "&File",
          items: [
            { id: "new", label: "&New", onSelect: () => void fileNew() },
            { id: "open", label: "&Open...", shortcut: { key: "O", mod: true }, onSelect: () => void fileOpen() },
            { id: "save", label: "&Save", shortcut: { key: "S", mod: true }, onSelect: () => void save(false) },
            { id: "save-as", label: "Save &As...", onSelect: () => void save(true) },
            { kind: "separator" },
            { id: "exit", label: "E&xit", onSelect: () => void eng.closeWindow(id) },
          ],
        },
        { id: "edit", label: "&Edit", items: edit },
        { id: "help", label: "&Help", items: [{ id: "about", label: `&About ${appName}`, onSelect: () => eng.about() }] },
      ]
    }
    if (wrapMode !== "always") edit.push({ kind: "separator" }, { id: "wrap", label: "Wrap to Window", checked: wrap, onSelect: () => set({ wrap: !wrap }) })
    const file: MenuEntry[] = [
      { id: "new", label: "New", onSelect: () => void fileNew() },
      { id: "open", label: d === "next" ? "Open..." : "Open…", shortcut: { key: "O", mod: true }, onSelect: () => void fileOpen() },
      { kind: "separator" },
      { id: "close", label: "Close", onSelect: () => void eng.closeWindow(id) },
      { id: "save", label: "Save", shortcut: { key: "S", mod: true }, onSelect: () => void save(false) },
      { id: "save-as", label: d === "next" ? "Save As..." : "Save As…", onSelect: () => void save(true) },
    ]
    if (o.menus === "next") return [{ id: "document", label: "Document", items: file }, { id: "edit", label: "Edit", items: edit }]
    return [
      { id: "file", label: "File", items: file },
      { id: "edit", label: "Edit", items: edit },
    ]
    // Menus change with the document's state; the handlers read live refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, wrap, wrapMode, appName, p.path, p.dirty])
  useWindowMenus(menus)

  return (
    <div className="yd-content yd-text" data-wrap={wrap || undefined}>
      {doc ? (
        <textarea
          key={doc.key}
          ref={ta}
          className="yd-text-area yd-scroll"
          defaultValue={doc.text}
          wrap={wrap ? "soft" : "off"}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          data-ctx="text"
          data-autofocus=""
          aria-label={docName}
          onInput={(e) => set({ text: e.currentTarget.value, dirty: true })}
        />
      ) : (
        <div className="yd-loading" aria-busy="true" />
      )}
    </div>
  )
}
