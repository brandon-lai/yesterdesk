// Publishing a desk from this browser, and copying someone's into it. Loaded
// only when a visitor opens the Publish dialog or a shared desk's page.
//
// What goes is decided in snapshot-format.ts, by the same rules the server
// checks. A published desk's link and the token that takes it down are kept
// here in IndexedDB, one per era: publishing again replaces it.
import { manifests } from "../engine/registry"
import type { DeskState } from "../engine/types"
import { BackupError, packBackup } from "./backup-format"
import { archiveAndReplace, blankDesk, loadDesk, newId } from "./desks"
import * as idb from "./idb"
import { announce, importLock, resumeImport } from "./importing"
import { checkSnapshot, pickSnapshot, planCopy, publishedDesk, SNAPSHOT_LIMITS, type Snapshot } from "./snapshot-format"
import { volume } from "./volume"

export { BackupError } from "./backup-format"
export { checkSnapshot, SNAPSHOT_LIMITS, type Snapshot } from "./snapshot-format"

const API = "/api/snapshots"
const PUBLISHED = "published"
/** Snapshots replaced by a newer one whose takedown didn't get through yet. */
const LEFTOVERS = "published-leftovers"

export interface Published {
  era: string
  id: string
  /** The page that shows it: /s/<id>. */
  url: string
  token: string
  at: number
  files: number
}

export type Availability = { on: true; maxBytes: number } | { on: false; message: string }

/** Is publishing switched on for this site? The server decides. */
export async function publishingStatus(): Promise<Availability> {
  try {
    const r = await fetch(API, { headers: { accept: "application/json" }, cache: "no-store" })
    const body = (await r.json().catch(() => null)) as { enabled?: boolean; maxBytes?: number; message?: string } | null
    if (r.ok && body?.enabled === true) return { on: true, maxBytes: body.maxBytes ?? SNAPSHOT_LIMITS.zipBytes }
    if (r.status === 503 && body?.message) return { on: false, message: body.message }
    return { on: false, message: "Publishing isn’t available on this copy of the site." }
  } catch {
    return { on: false, message: "The publishing server couldn’t be reached. Check the connection and try again." }
  }
}

export interface Collected {
  era: string
  bytes: Uint8Array
  /** The files that go, so the dialog can name them. */
  paths: string[]
  files: number
  folders: number
}

/** The snapshot of this era's desk as it's saved now: what Publish would send. */
export async function collectSnapshot(era: string): Promise<Collected> {
  const m = manifests.find((x) => x.id === era)
  const desk = await loadDesk(era)
  if (!m || !desk) throw new BackupError("This desk hasn’t been saved yet, so there’s nothing to publish.")
  const vol = await volume()
  const all = await vol.walk("/")
  const picked = pickSnapshot(desk, all.map((e) => ({ path: e.path, kind: e.kind === "folder" ? "folder" : "file" })))
  const mtime = new Map(all.map((e) => [e.path, e.mtime]))
  const files = await Promise.all(picked.files.map(async (path) => ({ path, bytes: await vol.readBytes(path), mtime: mtime.get(path) })))
  const shown = new Set([...picked.folders, ...picked.files])
  const { defaultWallpaper } = (await m.load()).default
  const d = publishedDesk(desk, shown, newId(), defaultWallpaper)
  const bytes = packBackup({ desks: [d], archived: [], trashOrigins: {}, folders: picked.folders, files })
  return { era, bytes, paths: picked.files, files: files.length, folders: picked.folders.length }
}

const records = async () => (await idb.get<Record<string, Published>>("meta", PUBLISHED)) ?? {}

/** This era's desk as last published from this browser, if it's still up. */
export async function publishedFor(era: string): Promise<Published | undefined> {
  return (await records())[era]
}

async function serverMessage(r: Response, fallback: string): Promise<string> {
  const body = (await r.json().catch(() => null)) as { message?: string } | null
  return body?.message ?? fallback
}

/** Take a snapshot down. True once the server no longer has it. */
async function remove(id: string, token: string): Promise<boolean> {
  try {
    const r = await fetch(`${API}/${encodeURIComponent(id)}`, { method: "DELETE", headers: { authorization: `Bearer ${token}` } })
    return r.ok || r.status === 404
  } catch {
    return false
  }
}

/** Try again to take down snapshots a newer one replaced. Quiet: it runs whenever the dialog opens. */
export async function retryLeftovers(): Promise<void> {
  const left = (await idb.get<{ id: string; token: string }[]>("meta", LEFTOVERS)) ?? []
  if (!left.length) return
  const still = []
  for (const l of left) if (!(await remove(l.id, l.token))) still.push(l)
  await idb.put("meta", still, LEFTOVERS)
}

/**
 * Publish what collectSnapshot gathered. A desk published before from this
 * era is taken down once the new one is up, so one link per era stays live.
 */
export async function publishSnapshot(c: Collected): Promise<Published> {
  checkSnapshot(c.bytes)
  let r: Response
  try {
    r = await fetch(API, { method: "POST", headers: { "content-type": "application/zip" }, body: c.bytes as Uint8Array<ArrayBuffer> })
  } catch {
    throw new BackupError("The publishing server couldn’t be reached, so nothing was published. Check the connection and try again.")
  }
  if (r.status !== 201) throw new BackupError(await serverMessage(r, `The server didn’t publish it (it answered ${r.status}).`))
  const body = (await r.json()) as { id: string; url: string; token: string }
  const next: Published = { era: c.era, id: body.id, url: body.url, token: body.token, at: Date.now(), files: c.files }
  const all = await records()
  const old = all[c.era]
  await idb.put("meta", { ...all, [c.era]: next }, PUBLISHED)
  if (old && !(await remove(old.id, old.token))) {
    const left = (await idb.get<{ id: string; token: string }[]>("meta", LEFTOVERS)) ?? []
    await idb.put("meta", [...left, { id: old.id, token: old.token }], LEFTOVERS)
  }
  return next
}

/** Take this era's published desk down. Its link stops working at once. */
export async function takeDown(era: string): Promise<void> {
  const all = await records()
  const p = all[era]
  if (!p) return
  if (!(await remove(p.id, p.token))) throw new BackupError("The publishing server couldn’t be reached, so the desk is still up. Try again in a moment.")
  delete all[era]
  await idb.put("meta", all, PUBLISHED)
}

export type Fetched = { state: "ok"; snap: Snapshot } | { state: "off"; message: string } | { state: "missing" } | { state: "error"; message: string }

/** A shared desk, fetched and checked by the same rules the server used. */
export async function fetchShared(id: string): Promise<Fetched> {
  let r: Response
  try {
    r = await fetch(`${API}/${encodeURIComponent(id)}`, { cache: "no-store" })
  } catch {
    return { state: "error", message: "The publishing server couldn’t be reached. Check the connection and try again." }
  }
  if (r.status === 404) return { state: "missing" }
  if (r.status === 503) return { state: "off", message: await serverMessage(r, "Publishing isn’t switched on for this site yet.") }
  if (!r.ok || r.headers.get("content-type") !== "application/zip") {
    return { state: "error", message: await serverMessage(r, `The server answered ${r.status}.`) }
  }
  try {
    return { state: "ok", snap: checkSnapshot(new Uint8Array(await r.arrayBuffer())) }
  } catch (e) {
    return { state: "error", message: e instanceof Error ? e.message : String(e) }
  }
}

export interface Copied {
  era: string
  files: number
  skipped: number
  renamed: Record<string, string>
  /** You had a desk in this era, and Restore previous desk brings it back. */
  setAside: boolean
}

/**
 * Copy a shared desk into this browser. Its files land beside yours, never
 * over them; its desk takes this era's place, and yours is set aside, where
 * Restore previous desk brings it back. Your settings, high scores and boot
 * count stay yours.
 */
export async function copySnapshot(snap: Snapshot): Promise<Copied> {
  const era = snap.desk.era
  // An import a closed tab cut short would land on top of the copy later.
  await resumeImport()
  let copied: Copied | undefined
  // Other tabs stop saving while this lands, then reload onto it, even if
  // it fails partway (which leaves only new files beside yours).
  try {
    await importLock(async () => {
      announce("importing")
      const vol = await volume()
      const kinds = new Map((await vol.walk("/")).map((e) => [e.path, e.kind === "folder" ? ("folder" as const) : ("file" as const)]))
      const bytes = new Map<string, Uint8Array>()
      for (const f of snap.files) if (kinds.get(f.path) === "file") bytes.set(f.path, await vol.readBytes(f.path))
      const plan = planCopy(snap, (p) => (p === "/" ? "folder" : (bytes.get(p) ?? kinds.get(p) ?? null)))
      for (const p of plan.folders) await vol.mkdir(p)
      for (const f of plan.files) await vol.writeBytes(f.path, f.bytes)
      const mine = await loadDesk(era)
      const base = mine ?? blankDesk(era, snap.desk.wallpaper)
      const now = Date.now()
      const desk: DeskState = { ...plan.desk, id: newId(), createdAt: now, savedAt: now, settings: base.settings, scores: base.scores, boots: base.boots }
      const old = await archiveAndReplace(era, desk)
      copied = { era, files: plan.files.length, skipped: plan.skipped, renamed: plan.renamed, setAside: !!old }
    })
  } finally {
    announce("imported")
  }
  return copied!
}
