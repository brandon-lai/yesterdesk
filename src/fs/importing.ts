// The import journal, and the word between tabs about an import. Kept apart
// from backup.ts so every page load can check for an unfinished import
// without loading the zip library.
//
// An import keeps the whole .zip in IndexedDB (meta "importing") until its
// last write lands. A tab closed partway leaves the journal behind, and the
// next desk or landing to load finishes the import before reading anything.
import * as idb from "./idb"

export const IMPORTING = "importing"

const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("yesterdesk-import") : null
let frozen = false

// Another tab is replacing everything: stop this tab's desk saves and file
// writes, so nothing older lands on top of the import, then reload onto it.
bc?.addEventListener("message", (e) => {
  const type = (e.data as { type?: string } | null)?.type
  if (type === "importing") frozen = true
  else if (type === "imported") location.reload()
})

/** True once another tab has started an import: this tab stops writing. */
export const writesFrozen = () => frozen

export function announce(type: "importing" | "imported") {
  bc?.postMessage({ type })
}

/**
 * One import at a time across every tab of this site. Whoever holds the lock
 * is the importer, so a tab frozen by an import that died partway (its tab
 * closed) thaws here and can finish or replace it.
 */
export function importLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = (globalThis.navigator as Navigator | undefined)?.locks
  const run = () => {
    frozen = false
    return fn()
  }
  return locks?.request ? (locks.request("yesterdesk-import", run) as Promise<T>) : run()
}

let running: Promise<void> | null = null

/** Finish an import a closed tab cut short. Cheap when there's none. */
export function resumeImport(): Promise<void> {
  running ??= (async () => {
    const pending = await idb.get<Uint8Array>("meta", IMPORTING)
    if (!pending) return
    const { finishImport } = await import("./backup")
    await finishImport()
  })().finally(() => {
    running = null
  })
  return running
}
