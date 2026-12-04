// The export format: everything Yesterdesk keeps in a browser, as one .zip a
// visitor can keep somewhere else (the PRD: "so nothing is lost if the
// browser clears it"). This module only packs and reads; backup.ts does the
// storage. It has no I/O, so its rules are unit tested.
//
//   yesterdesk.json      what this is: format, version, when, and counts
//   desks/<era>.json     each era's desk
//   archive/<era>.json   the desk ?fresh set aside, where there is one
//   trash.json           where each thing in the Trash came from
//   files/…              the shared volume; folders as directory entries
//
// Reading checks the whole file before anything is written: the format and
// version, every desk's shape, every path (no "..", no empty or overlong
// names), and caps on entries and unpacked bytes.
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate"
import type { DeskState, EraId } from "../engine/data-types.js"

export const FORMAT = "yesterdesk"
export const VERSION = 1

export const LIMITS = {
  /** Entries in one zip, folders and files together. */
  entries: 10_000,
  /** Bytes once unpacked, every entry together. */
  bytes: 256 * 1024 * 1024,
}
export type Limits = typeof LIMITS

export interface BackupFile {
  path: string
  bytes: Uint8Array
  mtime?: number
}

export interface BackupContent {
  desks: DeskState[]
  archived: DeskState[]
  /** Trash path -> where it was before it was thrown away. */
  trashOrigins: Record<string, string>
  /** Volume folders, parents before their children. */
  folders: string[]
  files: BackupFile[]
}

export interface Backup extends BackupContent {
  exportedAt: string
}

/** A refusal with a sentence a visitor can act on. */
export class BackupError extends Error {
  override name = "BackupError"
}

// Already compressed: storing them again costs time and saves nothing.
const STORED = /\.(png|jpe?g|gif|webp|zip|woff2?)$/i
const DOS_EPOCH = Date.UTC(1980, 0, 2)

export function packBackup(c: BackupContent, now = new Date()): Uint8Array {
  const json = (v: unknown) => strToU8(JSON.stringify(v, null, 2))
  const z: Zippable = {
    "yesterdesk.json": json({
      format: FORMAT,
      version: VERSION,
      exportedAt: now.toISOString(),
      site: "https://yesterdesk.vercel.app",
      desks: c.desks.map((d) => d.era),
      archived: c.archived.map((d) => d.era),
      folders: c.folders.length,
      files: c.files.length,
      bytes: c.files.reduce((n, f) => n + f.bytes.length, 0),
    }),
  }
  for (const d of c.desks) z[`desks/${d.era}.json`] = json(d)
  for (const d of c.archived) z[`archive/${d.era}.json`] = json(d)
  z["trash.json"] = json(c.trashOrigins)
  for (const p of c.folders) z[`files${p}/`] = new Uint8Array(0)
  for (const f of c.files) {
    // Zip dates start in 1980; anything earlier is a clock we can't trust.
    const mtime = f.mtime && f.mtime > DOS_EPOCH ? new Date(f.mtime) : now
    z[`files${f.path}`] = [f.bytes, { level: STORED.test(f.path) ? 0 : 6, mtime }]
  }
  return zipSync(z, { mtime: now })
}

export function backupName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0")
  return `yesterdesk-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.zip`
}

/* ------------------------------ Reading ------------------------------ */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v)
const mb = (n: number) => `${Math.round(n / (1024 * 1024))} MB`

// Finder adds these when it re-zips a folder; they were never Yesterdesk's.
const junk = (name: string) => name.startsWith("__MACOSX/") || /(^|\/)(\.DS_Store|Thumbs\.db)$/.test(name)

const MAX_NAME = 255
const MAX_DEPTH = 32

/** A volume path from a zip name under files/, or null if it isn't a safe one. */
export function volumePath(rest: string): string | null {
  const segs = rest.split("/")
  if (segs.length > MAX_DEPTH) return null
  for (const s of segs) {
    if (!s || s === "." || s === ".." || s.length > MAX_NAME) return null
    for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) < 32 || s[i] === "\\") return null
  }
  return `/${segs.join("/")}`
}

function checkDesk(x: unknown, era: string, where: string): DeskState {
  const bad = (what: string) => new BackupError(`${where} isn't a desk Yesterdesk can open (${what}).`)
  if (!isObj(x)) throw bad("it isn't a desk at all")
  if (x.v !== 1) throw bad("unknown version")
  if (x.era !== era) throw bad("its era doesn't match its name")
  if (typeof x.id !== "string" || !x.id) throw bad("it has no ID")
  for (const k of ["createdAt", "savedAt", "zTop", "boots"]) if (!num(x[k])) throw bad(`no ${k}`)
  if (!Array.isArray(x.windows)) throw bad("no window list")
  for (const w of x.windows) {
    if (!isObj(w) || typeof w.id !== "string" || typeof w.app !== "string" || typeof w.title !== "string") throw bad("a window without an ID, app or title")
    for (const k of ["x", "y", "w", "h", "z"]) if (!num(w[k])) throw bad(`a window without its ${k}`)
    if (!isObj(w.props)) throw bad("a window without its state")
  }
  if (x.focusedId !== null && typeof x.focusedId !== "string") throw bad("its focus")
  if (!isObj(x.icons) || !Object.values(x.icons).every((p) => isObj(p) && num(p.x) && num(p.y))) throw bad("its icon positions")
  if (!isObj(x.wallpaper) || typeof x.wallpaper.id !== "string") throw bad("its wallpaper")
  const s = x.settings
  if (!isObj(s) || typeof s.sound !== "boolean" || typeof s.skipBoot !== "boolean" || !["auto", "on", "off"].includes(s.effects as string)) throw bad("its settings")
  if (!isObj(x.scores)) throw bad("its scores")
  if (x.recent !== undefined && !(Array.isArray(x.recent) && x.recent.every((p) => typeof p === "string"))) throw bad("its recent documents")
  return x as unknown as DeskState
}

function parseJson(bytes: Uint8Array, where: string): unknown {
  try {
    return JSON.parse(strFromU8(bytes))
  } catch {
    throw new BackupError(`${where} is damaged: it isn't readable JSON.`)
  }
}

/**
 * Read and check an export. Throws BackupError, with a sentence for the
 * visitor, on anything Yesterdesk wouldn't import whole.
 */
export function readBackup(bytes: Uint8Array, eras: readonly EraId[], limits: Limits = LIMITS): Backup {
  let count = 0
  let total = 0
  let raw: Record<string, Uint8Array>
  try {
    raw = unzipSync(bytes, {
      filter(f) {
        if (junk(f.name)) return false
        if (++count > limits.entries) throw new BackupError(`This file holds more than ${limits.entries.toLocaleString("en-US")} files and folders, more than Yesterdesk imports.`)
        total += f.originalSize
        if (total > limits.bytes) throw new BackupError(`This file unpacks to more than ${mb(limits.bytes)}, more than Yesterdesk imports.`)
        return true
      },
    })
  } catch (e) {
    if (e instanceof BackupError) throw e
    throw new BackupError("This file isn't a .zip Yesterdesk can read. It may be damaged, or not an export at all.")
  }
  // The sizes above are what the zip claims; these are what it held.
  let actual = 0
  for (const v of Object.values(raw)) actual += v.length
  if (actual > limits.bytes) throw new BackupError(`This file unpacks to more than ${mb(limits.bytes)}, more than Yesterdesk imports.`)

  // An export someone unzipped and zipped again sits one folder down.
  const top = Object.keys(raw).find((k) => k === "yesterdesk.json" || /^[^/]+\/yesterdesk\.json$/.test(k))
  if (!top) throw new BackupError("This .zip isn't a Yesterdesk export: it has no yesterdesk.json.")
  const prefix = top.slice(0, -"yesterdesk.json".length)

  const manifest = parseJson(raw[top], "yesterdesk.json")
  if (!isObj(manifest) || manifest.format !== FORMAT || !num(manifest.version)) throw new BackupError("This .zip isn't a Yesterdesk export: its yesterdesk.json says something else.")
  if (manifest.version > VERSION) throw new BackupError("This export comes from a newer Yesterdesk. Reload the page to get the newest version, then try again.")

  const known = new Set(eras)
  const desks: DeskState[] = []
  const archived: DeskState[] = []
  let trashOrigins: Record<string, string> = {}
  const folders = new Set<string>()
  const files = new Map<string, Uint8Array>()

  for (const [key, data] of Object.entries(raw)) {
    if (!key.startsWith(prefix) || key === top) continue
    const name = key.slice(prefix.length)
    const desk = /^(desks|archive)\/([^/]+)\.json$/.exec(name)
    if (desk) {
      const [, kind, era] = desk
      // A desk for an era this version doesn't have can't be opened, so it isn't imported.
      if (!known.has(era)) continue
      const d = checkDesk(parseJson(data, name), era, name)
      ;(kind === "desks" ? desks : archived).push(d)
    } else if (name === "trash.json") {
      const t = parseJson(data, name)
      if (!isObj(t) || !Object.entries(t).every(([k, v]) => k.startsWith("/") && typeof v === "string" && v.startsWith("/"))) throw new BackupError("trash.json is damaged.")
      trashOrigins = t as Record<string, string>
    } else if (name.startsWith("files/")) {
      const rest = name.slice("files/".length)
      if (!rest) continue
      const isDir = rest.endsWith("/")
      const p = volumePath(isDir ? rest.slice(0, -1) : rest)
      if (!p) throw new BackupError(`This export has a file Yesterdesk won't write: "${rest}". It names a place outside your files, or isn't a name a file can have.`)
      if (isDir) folders.add(p)
      else files.set(p, data)
    }
    // Anything else is from a later version or another tool: left alone.
  }

  // Every file's folders exist, even when the zip didn't list them.
  for (const p of [...files.keys(), ...folders]) {
    for (let i = p.indexOf("/", 1); i > 0; i = p.indexOf("/", i + 1)) folders.add(p.slice(0, i))
  }
  for (const p of files.keys()) {
    if (folders.has(p)) throw new BackupError(`This export has a file and a folder both called "${p}", so it can't be imported as it is.`)
  }

  const depth = (p: string) => p.split("/").length
  return {
    exportedAt: typeof manifest.exportedAt === "string" ? manifest.exportedAt : "",
    desks,
    archived,
    trashOrigins,
    folders: [...folders].sort((a, b) => depth(a) - depth(b) || a.localeCompare(b)),
    files: [...files].map(([path, bytes]) => ({ path, bytes })).sort((a, b) => a.path.localeCompare(b.path)),
  }
}

/** What an import is about to bring in, in words for the confirm dialog. */
export function describeBackup(b: Pick<Backup, "desks" | "files" | "exportedAt">): string {
  const n = (k: number, one: string, many: string) => `${k.toLocaleString("en-US")} ${k === 1 ? one : many}`
  const when = b.exportedAt ? new Date(b.exportedAt) : null
  const date = when && !Number.isNaN(when.getTime()) ? when.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" }) : null
  return `${n(b.desks.length, "desk", "desks")} and ${n(b.files.length, "file", "files")}${date ? `, exported on ${date}` : ""}`
}
