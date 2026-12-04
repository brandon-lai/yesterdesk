// The engine: what apps and packs call. It owns the desk store, the shared
// volume, sound and dialogs, and turns intents ("open this file", "move
// these to the trash") into window and file operations in the era's rules.
import type { AppId, Entry, FileKind, IconSpec, MenuEntry, PackManifest, Point, Rect, ThemePack } from "./types"
import type { DeskStore, OpenOptions, UiStore } from "./store"
import type { SoundPlayer } from "./sound"
import type { Volume } from "../fs/volume"
import { FsError } from "../fs/volume"
import * as idb from "../fs/idb"
import { basename, checkNewName, dirname, displayName, isInside, join, shortName, uniqueName, type NameCheck } from "../fs/names"
import { flyCaption, localRect, scaleTo } from "./anim"
import type { FolderView } from "./app-options"

export type DialogKind = "alert" | "open" | "save" | "shutdown"

export interface AlertOptions {
  title?: string
  message: string
  detail?: string
  icon?: "info" | "warning" | "error" | "question"
  /** Button labels, default first. Escape picks the last one. */
  buttons?: string[]
  parent?: string
  /** A text field under the message (prompt() only). */
  input?: { value: string; label?: string; maxLength?: number }
}

export interface FileDialogOptions {
  kind: "open" | "save"
  title?: string
  /** What the dialog lists and what extension a save adds. */
  filter: FileKind
  /** Suggested name (save) */
  name?: string
  dir?: string
  parent?: string
}

/** Desktop commands, live while the desktop is mounted (the Finder's menus call them). */
export interface DesktopCommands {
  selection(): string[]
  open(): void
  trash(): void
  rename(): void
  cleanUp(): void
  arrange(by: "name" | "type" | "size" | "date"): void
  selectAll(): void
  newFolder(at?: Point): void
  newText(at?: Point): void
  /** A folder window's view mode, for the Finder's View menu (the desktop has none). */
  view?: { current: FolderView; set(v: FolderView): void }
  /** The folder a window shows; absent for the desktop. */
  dir?: string
  close?(): void
}

export interface Engine {
  pack: ThemePack
  manifest: PackManifest
  desk: DeskStore
  ui: UiStore
  vol: Volume
  sound: SoundPlayer
  fx: { effects: boolean; reduced: boolean }
  screen: { el: HTMLElement | null; scale: number }
  toLocal(clientX: number, clientY: number): Point
  /** Context menus, keyed by the data-ctx attribute of the element clicked. */
  ctx: Map<string, (at: Point, target: HTMLElement) => MenuEntry[] | null>
  /** Resolvers for open dialogs, by window id. */
  dialogs: Map<string, (result: unknown) => void>
  /** Minimize targets (taskbar buttons, dock icons), by window id. */
  targets: Map<string, HTMLElement>
  desktop: DesktopCommands
  /** Asked before a window closes (unsaved text); false keeps it open. */
  closeGuards: Map<string, () => Promise<boolean>>
  /** When this desk mounted: only windows opened after it animate open. */
  since: number
  /** Where the next window opens from (the icon double-clicked), for zoom rectangles. */
  openFrom: Rect | null
  winEl(id: string): HTMLElement | null
  closeWindow(id: string): Promise<void>
  minimizeWindow(id: string): Promise<void>
  restoreWindow(id: string): Promise<void>
  /** A taskbar or dock click: restore it, raise it, or minimize it if it's already on top. */
  activateWindow(id: string): void
  /** A path the way this era writes it: C:\Documents, Disk:Documents, /Documents. */
  pathLabel(path: string): string

  launch(app: AppId, props?: Record<string, unknown>, opts?: OpenOptions): string
  openPath(path: string, opts?: { from?: string }): Promise<void>
  openEntry(e: Entry, opts?: { from?: string }): Promise<void>
  alert(opts: AlertOptions): Promise<string>
  /** An alert with a text field: the typed text if the first button was pressed, else null. */
  prompt(opts: AlertOptions & { input: NonNullable<AlertOptions["input"]> }): Promise<string | null>
  fileDialog(opts: FileDialogOptions): Promise<string | null>
  shutDown(): void
  /** Set by the Desk: runs the era's shutdown. */
  onShutDown: (mode: "shutdown" | "restart") => void
  about(): void
  trash(paths: string[]): Promise<void>
  emptyTrash(): Promise<void>
  restoreFromTrash(paths: string[]): Promise<void>
  remove(paths: string[]): Promise<void>
  move(paths: string[], toDir: string): Promise<string[]>
  rename(path: string, typed: string): Promise<string | null>
  newFolder(dir: string): Promise<Entry | null>
  newText(dir: string): Promise<Entry | null>
  label(e: { name: string; path: string }, siblings?: string[]): string
  iconOf(e: { kind: FileKind; path: string }): string
  icon(id: string): IconSpec | undefined
  /** Report a file error in the era's own words. */
  fail(e: unknown, parent?: string): Promise<void>
}

export interface EngineInit {
  pack: ThemePack
  manifest: PackManifest
  desk: DeskStore
  ui: UiStore
  vol: Volume
  sound: SoundPlayer
  fx: { effects: boolean; reduced: boolean }
}

const TRASH = "/Trash"
/** Windows that belong to the shell, whose message boxes take the computer's name. */
const SHELL_APPS: ReadonlySet<AppId> = new Set<AppId>(["files", "programs", "about", "dialog"])

/** Why a typed name was refused, in the era's words. */
export function nameError(reason: NameCheck["reason"], b: ThemePack["behaviour"]): string {
  if (reason === "illegal")
    return b.dialect === "win" ? 'A filename cannot contain any of the following characters:\n\\ / : * ? " < > |' : `A name can't contain ${b.dialect === "mac" ? "a colon (:)" : "a slash (/)"}.`
  if (reason === "too-long") return b.extensions === "8.3" ? "Names here have up to 8 letters, a dot, and up to 3 more." : "That name is too long."
  if (reason === "reserved") return "That name is reserved for a device."
  return "You must type a name."
}

export function createEngine(init: EngineInit): Engine {
  const { pack, desk, vol } = init
  const b = pack.behaviour
  const kindApp: Partial<Record<FileKind, AppId>> = { folder: "files", text: "text", picture: "paint" }

  const eng: Engine = {
    ...init,
    screen: { el: null, scale: 1 },
    ctx: new Map(),
    dialogs: new Map(),
    targets: new Map(),
    closeGuards: new Map(),
    desktop: { selection: () => [], open() {}, trash() {}, rename() {}, cleanUp() {}, arrange() {}, selectAll() {}, newFolder() {}, newText() {} },
    since: Date.now(),
    openFrom: null,
    onShutDown: () => {},

    winEl(id) {
      return eng.screen.el?.querySelector<HTMLElement>(`[data-win="${id}"]`) ?? null
    },

    async closeWindow(id) {
      const guard = eng.closeGuards.get(id)
      if (guard && !(await guard())) return
      const w = desk.getState().windows.find((x) => x.id === id)
      if (!w) return
      // Closing a window closes the dialogs it owns, which answer "cancel".
      for (const d of desk.getState().windows.filter((x) => x.parent === id && x.dialog)) {
        eng.dialogs.get(d.id)?.(null)
        eng.dialogs.delete(d.id)
        desk.getState().close(d.id)
      }
      const resolve = eng.dialogs.get(id)
      eng.dialogs.delete(id)
      eng.closeGuards.delete(id)
      desk.getState().close(id)
      resolve?.(null)
      if (!w.dialog) init.sound.play("close")
    },

    async minimizeWindow(id) {
      const w = desk.getState().windows.find((x) => x.id === id)
      if (!w || w.minimized || w.dialog) return
      if (b.minimize === "none") return
      if (b.minimize === "shade") {
        desk.getState().toggleShade(id)
        return
      }
      const el = eng.winEl(id)
      const layer = eng.screen.el
      const tgt = eng.targets.get(id)
      const to = tgt && layer ? localRect(layer, eng.screen.scale, tgt) : null
      const from: Rect = { x: w.x, y: w.y, w: w.w, h: w.h }
      init.sound.play("minimize")
      if (el && layer && !eng.fx.reduced) {
        if (pack.animations?.minimize) await pack.animations.minimize(el, to, { effects: eng.fx.effects, reduced: eng.fx.reduced })
        else if (b.minimizeAnimation === "caption" && to) await flyCaption(layer, { ...from, h: pack.metrics.titleBar }, to, "yd-fly", w.title)
        else if (b.minimizeAnimation !== "none") await scaleTo(el, from, to)
      }
      desk.getState().minimize(id)
    },

    async restoreWindow(id) {
      const w = desk.getState().windows.find((x) => x.id === id)
      if (!w) return
      if (!w.minimized) {
        desk.getState().focus(id)
        return
      }
      const layer = eng.screen.el
      const tgt = eng.targets.get(id)
      const from = tgt && layer ? localRect(layer, eng.screen.scale, tgt) : null
      desk.getState().restore(id)
      init.sound.play("restore")
      if (eng.fx.reduced || !layer) return
      await new Promise((r) => requestAnimationFrame(r))
      const el = eng.winEl(id)
      if (!el) return
      const to: Rect = { x: w.x, y: w.y, w: w.w, h: w.h }
      if (pack.animations?.restore) await pack.animations.restore(el, from, { effects: eng.fx.effects, reduced: eng.fx.reduced })
      else if (b.minimizeAnimation === "caption" && from) await flyCaption(layer, from, { ...to, h: pack.metrics.titleBar }, "yd-fly", w.title)
      else if (b.minimizeAnimation !== "none") await scaleTo(el, to, from, { reverse: true })
    },

    activateWindow(id) {
      const s = desk.getState()
      const w = s.windows.find((x) => x.id === id)
      if (!w) return
      if (w.minimized) void eng.restoreWindow(id)
      else if (s.focusedId === id && b.minimize === "taskbar") void eng.minimizeWindow(id)
      else s.focus(id)
    },

    pathLabel(path) {
      const segs = path.split("/").filter(Boolean)
      if (b.dialect === "win") return `C:\\${(b.extensions === "8.3" ? segs.map((g) => shortName(g)) : segs).join("\\")}`
      if (b.dialect === "mac") return [pack.vocab.disk, ...segs].join(":")
      // NeXT: the disk is the visitor's home directory, so the root reads /me.
      return `/${[pack.vocab.disk, ...segs].join("/")}`
    },

    toLocal(cx, cy) {
      const el = eng.screen.el
      if (!el) return { x: cx, y: cy }
      const r = el.getBoundingClientRect()
      return { x: (cx - r.left) / eng.screen.scale, y: (cy - r.top) / eng.screen.scale }
    },

    launch(app, props = {}, opts = {}) {
      init.sound.play("open")
      return desk.getState().open(app, props, opts)
    },

    async openEntry(e, opts = {}) {
      const app = kindApp[e.kind]
      if (!app) {
        await eng.alert({
          icon: "info",
          title: e.name,
          message: b.dialect === "win" ? `Yesterdesk doesn't know which program opens "${eng.label(e)}".` : `There's no application here that can open "${eng.label(e)}".`,
        })
        return
      }
      if (app === "files") {
        // Spatial eras (the Macs) give each folder one window; browse eras
        // open in place when asked to.
        const from = opts.from
        if (from && b.folders === "browse") {
          desk.getState().setProps(from, { dir: e.path })
          return
        }
        eng.launch("files", { dir: e.path }, { title: eng.label(e), reuse: (w) => w.props.dir === e.path && !w.props.mode })
        return
      }
      desk.getState().addRecent(e.path)
      eng.launch(app, { path: e.path }, { title: eng.label(e), reuse: (w) => w.props.path === e.path })
    },

    async openPath(path, opts) {
      const e = await vol.stat(path)
      if (!e) {
        await eng.alert({ icon: "error", message: `"${basename(path)}" can't be found. It may have been moved or deleted.` })
        return
      }
      await eng.openEntry(e, opts)
    },

    alert(opts) {
      return new Promise((resolve) => {
        const buttons = opts.buttons ?? ["OK"]
        const parent = opts.parent ?? desk.getState().focusedId ?? undefined
        // A Windows message box carries the name of the program that raised it:
        // Notepad's failed save says "Notepad". The shell's own windows keep the
        // computer's name.
        const owner = parent ? desk.getState().windows.find((w) => w.id === parent) : undefined
        const ownerTitle = owner && !SHELL_APPS.has(owner.app) ? pack.apps[owner.app]?.title : undefined
        const id = desk.getState().open(
          "dialog",
          { kind: "alert", ...opts, buttons },
          { title: opts.title ?? (b.dialect === "win" ? ownerTitle || pack.vocab.computer : ""), parent, dialog: true, size: { w: 300, h: 120 } },
        )
        init.sound.play(opts.icon === "error" ? "error" : "alert")
        eng.dialogs.set(id, (r) => resolve(typeof r === "string" ? r : buttons[buttons.length - 1]))
      })
    },


    prompt(opts) {
      return new Promise((resolve) => {
        const buttons = opts.buttons ?? ["OK"]
        const id = desk.getState().open(
          "dialog",
          { kind: "alert", ...opts, buttons },
          { title: opts.title ?? (b.dialect === "win" ? pack.vocab.computer : ""), parent: opts.parent ?? desk.getState().focusedId ?? undefined, dialog: true, size: { w: 300, h: 140 } },
        )
        init.sound.play("alert")
        eng.dialogs.set(id, (r) => {
          const a = r as { button?: string; value?: string } | null
          resolve(a && typeof a === "object" && a.button === buttons[0] ? (a.value ?? "") : null)
        })
      })
    },

    fileDialog(opts) {
      return new Promise((resolve) => {
        const id = desk.getState().open(
          "dialog",
          { ...opts },
          { title: opts.title ?? (opts.kind === "open" ? "Open" : "Save As"), parent: opts.parent, dialog: true, size: pack.apps.dialog?.size ?? { w: 360, h: 240 } },
        )
        eng.dialogs.set(id, (r) => resolve(typeof r === "string" ? r : null))
      })
    },

    shutDown() {
      if (!b.confirmShutdown) {
        eng.onShutDown("shutdown")
        return
      }
      // Asking twice brings the open question forward rather than stacking a second.
      const asking = desk.getState().windows.find((w) => w.app === "dialog" && w.props.kind === "shutdown")
      if (asking) {
        desk.getState().focus(asking.id)
        return
      }
      const id = desk.getState().open("dialog", { kind: "shutdown" }, { title: pack.vocab.shutDown, dialog: true, size: pack.apps.dialog?.options?.shutdownSize as { w: number; h: number } | undefined })
      eng.dialogs.set(id, (r) => {
        if (r === "shutdown" || r === "restart") eng.onShutDown(r)
      })
    },

    about() {
      eng.launch("about", {}, { reuse: () => true })
    },

    async trash(paths) {
      if (!paths.length) return
      const inTrash = paths.filter((p) => isInside(p, TRASH))
      if (inTrash.length) return eng.remove(inTrash)
      if (b.dialect === "win") {
        const what = paths.length === 1 ? `"${eng.label({ name: basename(paths[0]), path: paths[0] })}"` : `these ${paths.length} items`
        const ok = await eng.alert({ icon: "question", title: `Confirm ${paths.length === 1 ? "File" : "Multiple File"} Delete`, message: `Are you sure you want to send ${what} to the ${pack.vocab.trash}?`, buttons: ["Yes", "No"] })
        if (ok !== "Yes") return
      }
      const moved = await eng.move(paths, TRASH)
      if (!moved.length) return
      const origins = (await idb.get<Record<string, string>>("meta", "trash-origins")) ?? {}
      moved.forEach((to, i) => (origins[to] = paths[i]))
      await idb.put("meta", origins, "trash-origins")
      init.sound.play("trash")
    },

    async restoreFromTrash(paths) {
      const origins = (await idb.get<Record<string, string>>("meta", "trash-origins")) ?? {}
      for (const p of paths) {
        const back = origins[p] ?? join("/Desktop", basename(p))
        const dir = (await vol.exists(dirname(back))) ? dirname(back) : "/Desktop"
        const [to] = await eng.move([p], dir)
        if (to) delete origins[p]
      }
      await idb.put("meta", origins, "trash-origins")
    },

    async remove(paths) {
      const what = paths.length === 1 ? `"${eng.label({ name: basename(paths[0]), path: paths[0] })}"` : `these ${paths.length} items`
      const ok = await eng.alert({ icon: "warning", message: `Are you sure you want to delete ${what} for good?`, buttons: b.dialect === "win" ? ["Yes", "No"] : ["OK", "Cancel"] })
      if (ok !== "Yes" && ok !== "OK") return
      for (const p of paths) {
        try {
          await vol.remove(p)
          desk.getState().forgetIcon(p)
        } catch (e) {
          await eng.fail(e)
        }
      }
    },

    async emptyTrash() {
      const items = await vol.list(TRASH)
      if (!items.length) return
      const ok = await eng.alert({
        icon: "warning",
        title: b.dialect === "win" ? `Confirm Multiple File Delete` : undefined,
        message: b.dialect === "win" ? `Are you sure you want to delete all of the items in the ${pack.vocab.trash}?` : `The ${pack.vocab.trash} contains ${items.length} item${items.length === 1 ? "" : "s"}. Are you sure you want to remove ${items.length === 1 ? "it" : "them"} permanently?`,
        buttons: b.dialect === "win" ? ["Yes", "No"] : ["OK", "Cancel"],
      })
      if (ok !== "Yes" && ok !== "OK") return
      for (const e of items) await vol.remove(e.path).catch(() => {})
      await idb.put("meta", {}, "trash-origins")
      init.sound.play("empty-trash")
    },

    async move(paths, toDir) {
      const out: string[] = []
      const siblings = (await vol.list(toDir)).map((e) => e.name)
      for (const p of paths) {
        if (dirname(p) === toDir) continue
        if (isInside(toDir, p)) {
          await eng.alert({ icon: "error", message: `"${basename(p)}" can't be moved into itself.` })
          continue
        }
        const name = uniqueName(basename(p), siblings, b.dialect)
        siblings.push(name)
        const to = join(toDir, name)
        try {
          await vol.move(p, to)
          desk.getState().pathMoved(p, to)
          out.push(to)
        } catch (e) {
          await eng.fail(e)
        }
      }
      return out
    },

    async rename(path, typed) {
      const e = await vol.stat(path)
      if (!e) return null
      const check = checkNewName(typed, e.kind === "folder" ? "unknown" : e.kind, b.extensions, b.dialect)
      if (!check.ok) {
        await eng.alert({ icon: "error", title: "Rename", message: nameError(check.reason, b) })
        return null
      }
      // Renaming keeps an extension the visitor didn't type where the era hides it.
      let name = check.name
      const oldExt = e.name.includes(".") ? e.name.slice(e.name.lastIndexOf(".")) : ""
      if (e.kind !== "folder" && b.extensions === "hide-known" && oldExt && !typed.includes(".")) name = typed.trim() + oldExt
      if (name === e.name) return path
      const to = join(dirname(path), name)
      try {
        await vol.move(path, to)
        desk.getState().pathMoved(path, to)
        return to
      } catch (err) {
        await eng.fail(err)
        return null
      }
    },

    async newFolder(dir) {
      const siblings = (await vol.list(dir)).map((e) => e.name)
      const name = uniqueName(pack.vocab.newFolder, siblings, b.dialect)
      try {
        return await vol.mkdir(join(dir, name))
      } catch (e) {
        await eng.fail(e)
        return null
      }
    },

    async newText(dir) {
      const siblings = (await vol.list(dir)).map((e) => e.name)
      const base = pack.vocab.newText
      const name = uniqueName(base.includes(".") ? base : `${base}.txt`, siblings, b.dialect)
      try {
        return await vol.writeText(join(dir, name), "")
      } catch (e) {
        await eng.fail(e)
        return null
      }
    },

    label(e, siblings) {
      if (e.path === TRASH) return pack.vocab.trash
      return displayName(e.name, b.extensions, b.dialect, siblings)
    },

    iconOf(e) {
      if (e.path === TRASH) return "trash"
      return pack.fileIcons[e.kind] ?? pack.fileIcons.unknown
    },

    icon(id) {
      return pack.icons[id]
    },

    async fail(e, parent) {
      const fe = e instanceof FsError ? e : null
      const message =
        fe?.code === "exists"
          ? "There's already an item with that name here."
          : fe?.code === "not-found"
            ? "That item can't be found. It may have been moved or deleted."
            : fe?.code === "protected"
              ? "That folder belongs to the system and can't be changed."
              : fe?.code === "invalid" || fe?.code === "readonly"
                ? fe.message
                : `Something went wrong while saving. ${(e as Error)?.message ?? ""}`.trim()
      await eng.alert({ icon: "error", message, parent })
    },
  }
  return eng
}
