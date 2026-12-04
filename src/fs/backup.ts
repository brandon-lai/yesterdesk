// Export and import against this browser's storage. Loaded only when a
// visitor exports or imports, or a page finds an unfinished import, so the
// zip library never weighs on opening an era.
import { manifests } from "../engine/registry"
import type { DeskState } from "../engine/types"
import { BackupError, LIMITS, backupName, packBackup, readBackup, type Backup, type BackupContent, type BackupFile } from "./backup-format"
import * as idb from "./idb"
import { IMPORTING, announce, importLock } from "./importing"
import { SYSTEM_DIRS, volume } from "./volume"

export { BackupError, describeBackup } from "./backup-format"

const TRASH_ORIGINS = "trash-origins"
const eraIds = () => manifests.map((m) => m.id)

/** Everything this browser holds: every desk, the set-aside ones, and the volume. */
export async function collectBackup(): Promise<BackupContent> {
  const vol = await volume()
  const [desks, archived, trash] = await Promise.all([
    idb.entries<DeskState>("desks"),
    idb.entries<DeskState>("archive"),
    idb.get<Record<string, string>>("meta", TRASH_ORIGINS),
  ])
  const folders: string[] = []
  const files: BackupFile[] = []
  for (const e of await vol.walk("/")) {
    if (e.kind === "folder") folders.push(e.path)
    else files.push({ path: e.path, bytes: await vol.readBytes(e.path), mtime: e.mtime })
  }
  return {
    desks: desks.map(([era, d]) => ({ ...d, era })),
    archived: archived.map(([era, d]) => ({ ...d, era })),
    trashOrigins: trash ?? {},
    folders,
    files,
  }
}

export async function exportBackup(now = new Date()) {
  const c = await collectBackup()
  const bytes = packBackup(c, now)
  return {
    name: backupName(now),
    blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/zip" }),
    desks: c.desks.length,
    files: c.files.length,
  }
}

/** Read and check a picked file. Nothing is touched yet. */
export function checkBackup(bytes: Uint8Array): Backup {
  if (bytes.length > LIMITS.bytes) throw new BackupError(`This file is bigger than ${LIMITS.bytes / (1024 * 1024)} MB, more than Yesterdesk imports.`)
  return readBackup(bytes, eraIds())
}

/**
 * Replace everything in this browser with an export. The caller puts its own
 * desk away first; other tabs stop writing and reload when it's done.
 *
 * Nothing changes until the journal is down, so a refusal (a BackupError)
 * always means nothing changed. After that, a failure leaves the journal for
 * the next page load to finish.
 */
export async function importBackup(bytes: Uint8Array): Promise<Backup> {
  const b = checkBackup(bytes)
  await importLock(async () => {
    try {
      await idb.put("meta", bytes, IMPORTING)
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e)
      throw new BackupError(`This browser hasn't room to hold the file while it imports, so nothing was changed. (${why})`)
    }
    announce("importing")
    await apply(b)
  })
  announce("imported")
  return b
}

/** Finish the import the journal holds: a tab was closed partway through. */
export async function finishImport(): Promise<void> {
  let finished = false
  await importLock(async () => {
    const bytes = await idb.get<Uint8Array>("meta", IMPORTING)
    if (!bytes) return // another tab finished it while this one waited
    let b: Backup
    try {
      b = readBackup(bytes, eraIds())
    } catch (e) {
      // It was checked before it was journaled, so only a later version's
      // stricter rules could refuse it now. It mustn't block every load.
      console.warn("Yesterdesk: dropped an unfinished import it can no longer read.", e)
      await idb.del("meta", IMPORTING)
      return
    }
    announce("importing")
    await apply(b)
    finished = true
  })
  if (finished) announce("imported")
}

// Starts from an empty volume every time, so running it twice is safe: a
// resumed import does the whole thing again rather than guessing where the
// last one stopped.
async function apply(b: Backup): Promise<void> {
  const vol = await volume()
  for (const e of await vol.list("/")) {
    if (SYSTEM_DIRS.includes(e.path)) {
      for (const c of await vol.list(e.path)) await vol.remove(c.path)
    } else await vol.remove(e.path)
  }
  for (const p of b.folders) if (!(await vol.exists(p))) await vol.mkdir(p)
  for (const f of b.files) await vol.writeBytes(f.path, f.bytes)
  // Desk state last, in one transaction with the end of the journal: it lands
  // whole, and only once every file it can point at is in place.
  await idb.atomic(["desks", "archive", "meta"], (t) => {
    const desks = t.objectStore("desks")
    const archive = t.objectStore("archive")
    const meta = t.objectStore("meta")
    desks.clear()
    archive.clear()
    for (const d of b.desks) desks.put(d, d.era)
    for (const d of b.archived) archive.put(d, d.era)
    meta.put(b.trashOrigins, TRASH_ORIGINS)
    // The export is the whole volume, Welcome note or not: don't seed again.
    meta.put(Date.now(), "seeded")
    meta.delete(IMPORTING)
  })
}
