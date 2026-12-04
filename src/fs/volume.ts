// The shared volume: one file system for every era.
//
// Backends, chosen once per browser and remembered:
//  - OPFS, when it has getDirectory, createWritable and move. Overwrites go
//    through createWritable, which commits atomically on close; new files are
//    written to a temp folder first and moved into place, so an interrupted
//    save never leaves a half-written file under a real name.
//  - IndexedDB otherwise (some private windows, older Safari). Every write is
//    one transaction, so it lands whole or not at all.
//  - Memory, read-only, for a shared desk: its files live only in the page
//    that opened it, and nothing in it can be changed.
import type { Entry, FileKind } from "../engine/types"
import * as idb from "./idb"
import { writesFrozen } from "./importing"
import { basename, dirname, extOf, isInside, join, kindFromName, sniff } from "./names"

interface Raw {
  name: string
  path: string
  dir: boolean
  size: number
  mtime: number
}

interface Backend {
  kind: "opfs" | "idb" | "memory"
  list(dir: string): Promise<Raw[]>
  stat(path: string): Promise<Raw | null>
  read(path: string, limit?: number): Promise<Uint8Array>
  write(path: string, bytes: Uint8Array): Promise<void>
  mkdir(path: string): Promise<void>
  move(from: string, to: string): Promise<void>
  remove(path: string): Promise<void>
  cleanup(): Promise<void>
}

export class FsError extends Error {
  code: "not-found" | "exists" | "not-empty" | "invalid" | "protected" | "readonly" | "io"
  constructor(code: FsError["code"], message: string) {
    super(message)
    this.code = code
  }
}

const IGNORED = (name: string) => name.endsWith(".crswap") || name.startsWith(".yd-")
const segs = (path: string) => path.split("/").filter(Boolean)

/* ------------------------------ OPFS ------------------------------ */

const TMP_PREFIX = ".yd-tmp-"

function opfsBackend(root: FileSystemDirectoryHandle, tmp: FileSystemDirectoryHandle): Backend {
  async function dir(path: string): Promise<FileSystemDirectoryHandle> {
    let h = root
    for (const s of segs(path)) {
      try {
        h = await h.getDirectoryHandle(s)
      } catch (e) {
        throw wrap(e, path)
      }
    }
    return h
  }
  async function handle(path: string): Promise<FileSystemHandle> {
    if (path === "/") return root
    const parent = await dir(dirname(path))
    const name = basename(path)
    try {
      return await parent.getFileHandle(name)
    } catch (e) {
      if ((e as DOMException).name === "TypeMismatchError") return parent.getDirectoryHandle(name)
      throw wrap(e, path)
    }
  }
  async function raw(path: string, h: FileSystemHandle): Promise<Raw> {
    if (h.kind === "directory") return { name: basename(path), path, dir: true, size: 0, mtime: 0 }
    const f = await (h as FileSystemFileHandle).getFile()
    return { name: basename(path), path, dir: false, size: f.size, mtime: f.lastModified }
  }
  return {
    kind: "opfs",
    async list(path) {
      const d = await dir(path)
      const out: Raw[] = []
      for await (const [name, h] of d.entries()) {
        if (IGNORED(name)) continue
        out.push(await raw(join(path, name), h))
      }
      return out
    },
    async stat(path) {
      try {
        return await raw(path, await handle(path))
      } catch (e) {
        if (e instanceof FsError && e.code === "not-found") return null
        throw e
      }
    },
    async read(path, limit) {
      const h = (await handle(path)) as FileSystemFileHandle
      if (h.kind !== "file") throw new FsError("invalid", `${path} is a folder`)
      const f = await h.getFile()
      return new Uint8Array(await (limit ? f.slice(0, limit) : f).arrayBuffer())
    },
    async write(path, bytes) {
      const parent = await dir(dirname(path))
      const name = basename(path)
      let existing: FileSystemFileHandle | null = null
      try {
        existing = await parent.getFileHandle(name)
      } catch (e) {
        if ((e as DOMException).name === "TypeMismatchError") throw new FsError("exists", `${path} is a folder`)
      }
      if (existing) {
        // createWritable writes to a swap file and swaps it in on close().
        const w = await existing.createWritable()
        await w.write(bytes as Uint8Array<ArrayBuffer>)
        await w.close()
        return
      }
      const tname = `${TMP_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2)}`
      const th = await tmp.getFileHandle(tname, { create: true })
      const w = await th.createWritable()
      await w.write(bytes as Uint8Array<ArrayBuffer>)
      await w.close()
      const mover = th as FileSystemFileHandle & { move(d: FileSystemDirectoryHandle, n: string): Promise<void> }
      for (let attempt = 0; ; attempt++) {
        try {
          await mover.move(parent, name)
          return
        } catch (e) {
          // Another tab is writing the same name: it exists now, so finish
          // like an overwrite once its writer lets go.
          if ((e as DOMException).name !== "NoModificationAllowedError" || attempt >= 4) {
            await tmp.removeEntry(tname).catch(() => {})
            throw wrap(e, path)
          }
          await new Promise((r) => setTimeout(r, 40 * (attempt + 1)))
        }
      }
    },
    async mkdir(path) {
      const parent = await dir(dirname(path))
      try {
        await parent.getFileHandle(basename(path))
        throw new FsError("exists", `${path} is a file`)
      } catch (e) {
        if (e instanceof FsError) throw e
      }
      await parent.getDirectoryHandle(basename(path), { create: true })
    },
    async move(from, to) {
      const h = await handle(from)
      const dest = await dir(dirname(to))
      const name = basename(to)
      const movable = h as FileSystemHandle & { move?: (d: FileSystemDirectoryHandle, n: string) => Promise<void> }
      if (h.kind === "file" || movable.move) {
        try {
          await movable.move!(dest, name)
          return
        } catch (e) {
          if (h.kind === "file") throw wrap(e, from)
        }
      }
      // Folders where move() isn't supported: copy, then remove. An
      // interruption leaves two copies, never none.
      await copyDir(h as FileSystemDirectoryHandle, await dest.getDirectoryHandle(name, { create: true }))
      await (await dir(dirname(from))).removeEntry(basename(from), { recursive: true })
    },
    async remove(path) {
      if (path === "/") throw new FsError("protected", "can't remove the volume")
      const parent = await dir(dirname(path))
      try {
        await parent.removeEntry(basename(path), { recursive: true })
      } catch (e) {
        throw wrap(e, path)
      }
    },
    async cleanup() {
      // Temp files older than a minute are saves that never finished.
      const cutoff = Date.now() - 60_000
      for await (const [name] of tmp.entries()) {
        const t = Number(name.slice(TMP_PREFIX.length).split("-")[0])
        if (!Number.isFinite(t) || t < cutoff) await tmp.removeEntry(name).catch(() => {})
      }
    },
  }
}

async function copyDir(from: FileSystemDirectoryHandle, to: FileSystemDirectoryHandle): Promise<void> {
  for await (const [name, h] of from.entries()) {
    if (h.kind === "directory") await copyDir(h as FileSystemDirectoryHandle, await to.getDirectoryHandle(name, { create: true }))
    else {
      const f = await (h as FileSystemFileHandle).getFile()
      const w = await (await to.getFileHandle(name, { create: true })).createWritable()
      await w.write(f)
      await w.close()
    }
  }
}

function wrap(e: unknown, path: string): Error {
  const name = (e as DOMException)?.name
  if (name === "NotFoundError") return new FsError("not-found", `${path} doesn't exist`)
  if (name === "InvalidModificationError") return new FsError("not-empty", `${path} isn't empty`)
  if (e instanceof FsError) return e
  return new FsError("io", `${path}: ${(e as Error)?.message ?? e}`)
}

/* ---------------------------- IndexedDB --------------------------- */

interface FileRecord extends Raw {
  parent: string
  data?: ArrayBuffer
}

function idbBackend(): Backend {
  const rec = (r: FileRecord): Raw => ({ name: r.name, path: r.path, dir: r.dir, size: r.size, mtime: r.mtime })
  async function mustDir(path: string) {
    if (path === "/") return
    const r = await idb.get<FileRecord>("files", path)
    if (!r) throw new FsError("not-found", `${path} doesn't exist`)
    if (!r.dir) throw new FsError("invalid", `${path} is a file`)
  }
  return {
    kind: "idb",
    async list(dir) {
      await mustDir(dir)
      return (await idb.getAll<FileRecord>("files", "parent", dir)).map(rec)
    },
    async stat(path) {
      if (path === "/") return { name: "", path: "/", dir: true, size: 0, mtime: 0 }
      const r = await idb.get<FileRecord>("files", path)
      return r ? rec(r) : null
    },
    async read(path, limit) {
      const r = await idb.get<FileRecord>("files", path)
      if (!r) throw new FsError("not-found", `${path} doesn't exist`)
      if (r.dir) throw new FsError("invalid", `${path} is a folder`)
      const bytes = new Uint8Array(r.data ?? new ArrayBuffer(0))
      return limit ? bytes.slice(0, limit) : bytes
    },
    async write(path, bytes) {
      await mustDir(dirname(path))
      const prev = await idb.get<FileRecord>("files", path)
      if (prev?.dir) throw new FsError("exists", `${path} is a folder`)
      const data = bytes.slice().buffer as ArrayBuffer
      await idb.put("files", { path, parent: dirname(path), name: basename(path), dir: false, size: bytes.length, mtime: Date.now(), data } satisfies FileRecord)
    },
    async mkdir(path) {
      await mustDir(dirname(path))
      const prev = await idb.get<FileRecord>("files", path)
      if (prev && !prev.dir) throw new FsError("exists", `${path} is a file`)
      if (prev) return
      await idb.put("files", { path, parent: dirname(path), name: basename(path), dir: true, size: 0, mtime: Date.now() } satisfies FileRecord)
    },
    async move(from, to) {
      await mustDir(dirname(to))
      const db = await idb.openDb()
      // One transaction: the item and everything under it move together.
      await new Promise<void>((resolve, reject) => {
        const t = db.transaction("files", "readwrite")
        const s = t.objectStore("files")
        t.oncomplete = () => resolve()
        t.onerror = () => reject(t.error)
        t.onabort = () => reject(t.error ?? new FsError("io", "move aborted"))
        const top = s.get(from)
        top.onsuccess = () => {
          const r = top.result as FileRecord | undefined
          if (!r) {
            t.abort()
            return
          }
          s.delete(from)
          s.put({ ...r, path: to, parent: dirname(to), name: basename(to), mtime: Date.now() })
          if (!r.dir) return
          const under = s.getAll(IDBKeyRange.bound(`${from}/`, `${from}/\uffff`))
          under.onsuccess = () => {
            for (const c of under.result as FileRecord[]) {
              const np = to + c.path.slice(from.length)
              s.delete(c.path)
              s.put({ ...c, path: np, parent: dirname(np) })
            }
          }
        }
      })
    },
    async remove(path) {
      if (path === "/") throw new FsError("protected", "can't remove the volume")
      await idb.atomic(["files"], (t) => {
        const s = t.objectStore("files")
        s.delete(path)
        s.delete(IDBKeyRange.bound(`${path}/`, `${path}/\uffff`))
      })
    },
    async cleanup() {},
  }
}

/* ----------------------------- Volume ----------------------------- */

// Writes to one path never overlap: two writers racing to create the same
// file would otherwise both move a temp file onto it, and OPFS refuses a move
// onto a file another writer holds open. Web Locks cover other tabs too.
const chains = new Map<string, Promise<unknown>>()
function exclusive<T>(path: string, fn: () => Promise<T>): Promise<T> {
  const key = `yesterdesk-fs:${path.toLowerCase()}`
  const locks = (globalThis.navigator as Navigator | undefined)?.locks
  if (locks?.request) return locks.request(key, fn) as Promise<T>
  const prev = chains.get(key) ?? Promise.resolve()
  const next = prev.catch(() => {}).then(fn)
  chains.set(key, next)
  next.finally(() => chains.get(key) === next && chains.delete(key)).catch(() => {})
  return next
}

export type ChangeListener = (dirs: string[]) => void

export interface Volume {
  backend: "opfs" | "idb" | "memory"
  list(dir: string): Promise<Entry[]>
  stat(path: string): Promise<Entry | null>
  exists(path: string): Promise<boolean>
  readBytes(path: string): Promise<Uint8Array>
  readText(path: string): Promise<string>
  writeBytes(path: string, bytes: Uint8Array): Promise<Entry>
  writeText(path: string, text: string): Promise<Entry>
  mkdir(path: string): Promise<Entry>
  move(from: string, to: string): Promise<Entry>
  remove(path: string): Promise<void>
  /** Every entry under a folder, folders before their contents. */
  walk(dir?: string): Promise<Entry[]>
  onChange(fn: ChangeListener): () => void
}

/** Folders the engine keeps: they can't be renamed, moved or deleted. */
export const SYSTEM_DIRS = ["/Desktop", "/Documents", "/Pictures", "/Trash"]

function makeVolume(b: Backend, opts: { readOnly?: string } = {}): Volume {
  const listeners = new Set<ChangeListener>()
  // Other tabs hear about changes to the shared volume; a shared desk's
  // volume is its own and changes nothing.
  const bc = typeof BroadcastChannel !== "undefined" && !opts.readOnly ? new BroadcastChannel("yesterdesk-volume") : null
  bc?.addEventListener("message", (e) => listeners.forEach((l) => l(e.data as string[])))
  const changed = (...paths: string[]) => {
    const dirs = [...new Set(paths)]
    listeners.forEach((l) => l(dirs))
    bc?.postMessage(dirs)
  }

  async function entry(r: Raw): Promise<Entry> {
    let kind: FileKind = r.dir ? "folder" : kindFromName(r.name)
    if (kind === "unknown" && !extOf(r.name)) kind = sniff(await b.read(r.path, 512))
    return { name: r.name, path: r.path, kind, size: r.size, mtime: r.mtime }
  }
  const norm = (p: string) => {
    const s = segs(p)
    if (s.some((x) => x === "." || x === "..")) throw new FsError("invalid", `bad path ${p}`)
    return `/${s.join("/")}`
  }
  const guard = (p: string) => {
    if (p === "/" || SYSTEM_DIRS.includes(p)) throw new FsError("protected", `${p} belongs to the system`)
  }
  const writable = () => {
    if (opts.readOnly) throw new FsError("readonly", opts.readOnly)
    if (writesFrozen()) throw new FsError("io", "Another tab is importing a backup. This page reloads when it's done.")
  }

  const v: Volume = {
    backend: b.kind,
    async list(dir) {
      const raws = await b.list(norm(dir))
      return Promise.all(raws.map(entry))
    },
    async stat(path) {
      const r = await b.stat(norm(path))
      return r ? entry(r) : null
    },
    async exists(path) {
      return (await b.stat(norm(path))) !== null
    },
    async readBytes(path) {
      return b.read(norm(path))
    },
    async readText(path) {
      return new TextDecoder().decode(await b.read(norm(path)))
    },
    async writeBytes(path, bytes) {
      const p = norm(path)
      writable()
      await exclusive(p, () => b.write(p, bytes))
      changed(dirname(p))
      return (await v.stat(p))!
    },
    async writeText(path, text) {
      // Canonical text is UTF-8 with LF line ends.
      return v.writeBytes(path, new TextEncoder().encode(text.replace(/\r\n?/g, "\n")))
    },
    async mkdir(path) {
      const p = norm(path)
      writable()
      await b.mkdir(p)
      changed(dirname(p))
      return (await v.stat(p))!
    },
    async move(from, to) {
      const f = norm(from)
      const t = norm(to)
      guard(f)
      writable()
      if (f === t) return (await v.stat(f))!
      if (isInside(t, f)) throw new FsError("invalid", "can't move a folder into itself")
      const clash = await b.stat(t)
      // A case-only rename is fine; anything else at the destination is a clash.
      if (clash && clash.path.toLowerCase() !== f.toLowerCase()) throw new FsError("exists", `${t} already exists`)
      await b.move(f, t)
      changed(dirname(f), dirname(t))
      return (await v.stat(t))!
    },
    async remove(path) {
      const p = norm(path)
      guard(p)
      writable()
      await b.remove(p)
      changed(dirname(p))
    },
    async walk(dir = "/") {
      const out: Entry[] = []
      const go = async (d: string) => {
        const items = (await v.list(d)).sort((a, c) => a.name.localeCompare(c.name))
        for (const e of items) {
          out.push(e)
          if (e.kind === "folder") await go(e.path)
        }
      }
      await go(norm(dir))
      return out
    },
    onChange(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
  return v
}

/* ------------------------------ Memory ----------------------------- */

interface MemEntry extends Raw {
  data?: Uint8Array
}

/**
 * A shared desk's files, held in the page and never written anywhere. Every
 * change is refused with `readOnly`, which the era shows in its own alert.
 */
export function memoryVolume(folders: string[], files: { path: string; bytes: Uint8Array; mtime?: number }[], readOnly: string): Volume {
  const at = new Map<string, MemEntry>()
  const now = Date.now()
  const add = (path: string, dir: boolean, data?: Uint8Array, mtime = now) => {
    if (path === "/" || at.has(path)) return
    add(dirname(path), true)
    at.set(path, { name: basename(path), path, dir, size: data?.length ?? 0, mtime, data })
  }
  for (const d of SYSTEM_DIRS) add(d, true)
  for (const d of folders) add(d, true)
  for (const f of files) add(f.path, false, f.bytes, f.mtime)
  const raw = ({ data: _data, ...r }: MemEntry): Raw => r
  const b: Backend = {
    kind: "memory",
    async list(dir) {
      if (dir !== "/" && !at.get(dir)?.dir) throw new FsError("not-found", `${dir} doesn't exist`)
      return [...at.values()].filter((e) => dirname(e.path) === dir).map(raw)
    },
    async stat(path) {
      if (path === "/") return { name: "", path: "/", dir: true, size: 0, mtime: 0 }
      const e = at.get(path)
      return e ? raw(e) : null
    },
    async read(path, limit) {
      const e = at.get(path)
      if (!e) throw new FsError("not-found", `${path} doesn't exist`)
      if (e.dir) throw new FsError("invalid", `${path} is a folder`)
      const bytes = e.data ?? new Uint8Array(0)
      return limit ? bytes.slice(0, limit) : bytes.slice()
    },
    // makeVolume refuses every change before it reaches these.
    write: async () => {},
    mkdir: async () => {},
    move: async () => {},
    remove: async () => {},
    cleanup: async () => {},
  }
  return makeVolume(b, { readOnly })
}

/* --------------------------- Choosing one -------------------------- */

export async function opfsUsable(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.getDirectory) return false
    const FH = (globalThis as { FileSystemFileHandle?: { prototype: object } }).FileSystemFileHandle
    if (!FH || !("createWritable" in FH.prototype) || !("move" in FH.prototype)) return false
    await navigator.storage.getDirectory()
    return true
  } catch {
    return false
  }
}

let current: Promise<Volume> | null = null

/**
 * The volume, opened once per page. The backend is chosen on first use and
 * remembered, so files never seem to vanish because a browser gained OPFS.
 * localStorage 'yesterdesk.storage' = 'idb' forces the fallback (tests).
 */
export function volume(): Promise<Volume> {
  if (current) return current
  current = (async () => {
    let choice = await idb.get<"opfs" | "idb">("meta", "backend")
    if (!choice) {
      const forced = globalThis.localStorage?.getItem("yesterdesk.storage") === "idb"
      choice = !forced && (await opfsUsable()) ? "opfs" : "idb"
      await idb.put("meta", choice, "backend")
    }
    let b: Backend
    if (choice === "opfs" && (await opfsUsable())) {
      const top = await navigator.storage.getDirectory()
      const root = await top.getDirectoryHandle("volume", { create: true })
      const tmp = await top.getDirectoryHandle("tmp", { create: true })
      b = opfsBackend(root, tmp)
    } else b = idbBackend()
    await b.cleanup().catch(() => {})
    const v = makeVolume(b)
    for (const d of SYSTEM_DIRS) await b.mkdir(d).catch(() => {})
    return v
  })()
  current.catch(() => {
    current = null
  })
  return current
}

/** For tests and imports: forget the open volume. */
export function resetVolume() {
  current = null
}
