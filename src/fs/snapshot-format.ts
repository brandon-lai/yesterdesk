// A published desk: what goes in one, how one is checked, and how a copy of
// one lands beside your own files. Shared by the browser and the server, so
// both read a snapshot by the same rules. No I/O here: publish.ts and the API
// do that, and these rules are unit tested.
//
// A snapshot is an export (backup-format.ts) with exactly one era's desk and
// only the files that desk shows: everything on its desktop, the document in
// each open window, what each open folder window lists, and the wallpaper
// picture. Everything else in the browser stays private, the Trash included.
import type { DeskState, WallpaperRef } from "../engine/data-types.js"
import { BackupError, readBackup, type BackupFile } from "./backup-format.js"
import { referencedPaths, sanitize } from "./desk-paths.js"
import { basename, dirname, isInside, join } from "./names.js"

/** Every era this version opens. A unit test keeps it in step with the packs. */
export const ERA_IDS: readonly string[] = ["system1", "win31", "win95", "nextstep", "macosx", "winxp"]

export const SNAPSHOT_LIMITS = {
  /** The .zip as uploaded. */
  zipBytes: 1024 * 1024,
  /** Unpacked, every entry together. */
  bytes: 4 * 1024 * 1024,
  /** Folders and files together. */
  entries: 500,
}

export interface Snapshot {
  desk: DeskState
  /** Parents before their children. */
  folders: string[]
  files: BackupFile[]
  exportedAt: string
}

export interface VolumeEntry {
  path: string
  kind: "file" | "folder"
}

/** The root and the folders every volume has (SYSTEM_DIRS in volume.ts). */
export const ALWAYS: ReadonlySet<string> = new Set(["/", "/Desktop", "/Documents", "/Pictures", "/Trash"])

const inTrash = (p: string) => isInside(p, "/Trash")
const depth = (p: string) => p.split("/").length
const byDepth = (a: string, b: string) => depth(a) - depth(b) || a.localeCompare(b)

/**
 * What a snapshot of `desk` carries, from a listing of the whole volume.
 * An open folder's subfolders come as empty folders: the window shows them,
 * not what's inside them. Folders every volume has are left out.
 */
export function pickSnapshot(desk: DeskState, all: readonly VolumeEntry[]): { folders: string[]; files: string[] } {
  const kind = new Map(all.map((e) => [e.path, e.kind]))
  const files = new Set<string>()
  const folders = new Set<string>()
  const take = (e: VolumeEntry) => {
    if (!inTrash(e.path)) (e.kind === "file" ? files : folders).add(e.path)
  }
  for (const e of all) if (isInside(e.path, "/Desktop")) take(e)
  const file = (p: unknown) => {
    if (typeof p === "string" && kind.get(p) === "file") take({ path: p, kind: "file" })
  }
  for (const w of desk.windows) {
    file(w.props.path)
    const dir = w.props.dir
    if (typeof dir === "string" && (dir === "/" || kind.get(dir) === "folder") && !inTrash(dir)) {
      if (dir !== "/") take({ path: dir, kind: "folder" })
      for (const e of all) if (e.path !== dir && dirname(e.path) === dir) take(e)
    }
  }
  file(desk.wallpaper.path)
  for (const p of [...files, ...folders]) {
    for (let d = dirname(p); d !== "/"; d = dirname(d)) folders.add(d)
  }
  for (const p of ALWAYS) folders.delete(p)
  return { folders: [...folders].sort(byDepth), files: [...files].sort() }
}

/**
 * The desk as published, under a new ID so two snapshots can't be tied to
 * one browser. It lets go of everything that didn't go with it, by the rules
 * a desk uses for deleted files: a window on a file left behind (in the
 * Trash, say) keeps its unsaved changes as a draft, or closes if it had
 * none, and a folder window on a folder left behind closes.
 */
export function publishedDesk(desk: DeskState, shown: ReadonlySet<string>, id: string, defaultWallpaper: WallpaperRef): DeskState {
  return sanitize({ ...desk, id }, (p) => ALWAYS.has(p) || shown.has(p), defaultWallpaper)
}

/**
 * Read and check a snapshot. Throws BackupError, with a sentence for the
 * visitor, on anything that isn't one era's desk and the files it shows.
 */
export function checkSnapshot(bytes: Uint8Array): Snapshot {
  const kb = Math.round(SNAPSHOT_LIMITS.zipBytes / 1024)
  if (bytes.length > SNAPSHOT_LIMITS.zipBytes) throw new BackupError(`A shared desk can be at most ${kb.toLocaleString("en-US")} KB, and this one is bigger.`)
  const b = readBackup(bytes, ERA_IDS, { entries: SNAPSHOT_LIMITS.entries, bytes: SNAPSHOT_LIMITS.bytes })
  if (b.desks.length !== 1) throw new BackupError(`A shared desk holds one era’s desk, and this file holds ${b.desks.length}.`)
  if (b.archived.length) throw new BackupError("A shared desk can’t carry a desk set aside.")
  if (Object.keys(b.trashOrigins).length || b.files.some((f) => inTrash(f.path)) || b.folders.some((p) => p !== "/Trash" && inTrash(p))) {
    throw new BackupError("A shared desk can’t carry anything from the Trash.")
  }
  const carried = new Set([...ALWAYS, ...b.folders, ...b.files.map((f) => f.path)])
  if (referencedPaths(b.desks[0]).some((p) => !carried.has(p))) {
    throw new BackupError("This shared desk points at files it doesn’t carry.")
  }
  return { desk: b.desks[0], folders: b.folders, files: b.files, exportedAt: b.exportedAt }
}

/** Every path a desk points at, moved by `to`. Mirrors referencedPaths in desks.ts. */
export function rewriteDesk(d: DeskState, to: (p: string) => string): DeskState {
  const map = (p: unknown) => (typeof p === "string" && p.startsWith("/") ? to(p) : p)
  return {
    ...d,
    windows: d.windows.map((w) => {
      const props = { ...w.props }
      if ("path" in props) props.path = map(props.path)
      if ("dir" in props) props.dir = map(props.dir)
      return { ...w, props }
    }),
    icons: Object.fromEntries(Object.entries(d.icons).map(([k, v]) => [k.startsWith("/") ? to(k) : k, v])),
    wallpaper: d.wallpaper.path ? { ...d.wallpaper, path: to(d.wallpaper.path) } : d.wallpaper,
    ...(d.recent ? { recent: d.recent.map(to) } : {}),
  }
}

/**
 * What's at a path in your volume: a folder, a file (with its bytes where
 * they were read, to tell an identical copy from a different file), or nothing.
 */
export type Existing = (path: string) => "folder" | "file" | Uint8Array | null

export interface CopyPlan {
  /** Folders to make, parents first. */
  folders: string[]
  files: BackupFile[]
  /** Files you already have, byte for byte, at the same path. */
  skipped: number
  /** Snapshot path -> where it lands instead, for each name already taken. */
  renamed: Record<string, string>
  /** The snapshot's desk, pointing at where everything landed. */
  desk: DeskState
}

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i])

/**
 * Copy a snapshot into your volume without touching anything of yours. A
 * file you already have, byte for byte, is left as it is. A name taken by
 * something else lands beside it as "Name (2).ext", and the desk is
 * rewritten to point at it.
 */
export function planCopy(snap: Snapshot, existing: Existing): CopyPlan {
  const made = new Map<string, "folder" | Uint8Array>()
  const at = (p: string) => made.get(p) ?? existing(p)
  const renamed = new Map<string, string>()
  const moved = (p: string) => {
    let from = ""
    for (const k of renamed.keys()) if (k.length > from.length && isInside(p, k)) from = k
    return from ? renamed.get(from)! + p.slice(from.length) : p
  }
  const free = (p: string, folder: boolean) => {
    const name = basename(p)
    const dot = folder ? -1 : name.lastIndexOf(".")
    const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""]
    for (let n = 2; ; n++) {
      const q = join(dirname(p), `${stem} (${n})${ext}`)
      if (at(q) === null) return q
    }
  }
  const folders: string[] = []
  const files: BackupFile[] = []
  let skipped = 0
  for (const f of snap.folders) {
    let p = moved(f)
    const here = at(p)
    if (here === "folder") continue
    if (here !== null) {
      p = free(p, true)
      renamed.set(f, p)
    }
    made.set(p, "folder")
    folders.push(p)
  }
  for (const f of snap.files) {
    let p = moved(f.path)
    const here = at(p)
    if (here instanceof Uint8Array && same(here, f.bytes)) {
      skipped++
      continue
    }
    if (here !== null) {
      p = free(p, false)
      renamed.set(f.path, p)
    }
    made.set(p, f.bytes)
    files.push({ path: p, bytes: f.bytes })
  }
  return { folders, files, skipped, renamed: Object.fromEntries(renamed), desk: rewriteDesk(snap.desk, moved) }
}
