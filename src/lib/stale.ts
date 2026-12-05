// Every deploy renames the built files. A page left open across one still asks
// for the old names, which the server no longer has, so the next part it loads
// (an era, an app, the export code) fails. The desk itself is fine: a reload
// picks up the new build, and desks save as they go. Vite reports each failed
// load as a `vite:preloadError` event.

const KEY = "yd-stale-reload"
const PATTERN = /dynamically imported module|Importing a module script failed|Unable to preload CSS/i

let stale = false
const saves = new Set<() => Promise<void>>()

/** True for the error a lazy part throws when its file can't be fetched. */
export function isStaleChunk(e: unknown): boolean {
  return e instanceof Error && PATTERN.test(e.message)
}

/** Once a load has failed, page links load the new build instead of navigating in-page. */
export function watchForUpdates() {
  window.addEventListener("vite:preloadError", () => {
    stale = true
  })
}

/** Navigate with a full page load: this page's parts may be gone from the server. Offline, a full load can only fail. */
export const loadFresh = () => stale && navigator.onLine

/** A save to finish before an update reload. */
export function saveBeforeReload(fn: () => Promise<void>): () => void {
  saves.add(fn)
  return () => void saves.delete(fn)
}

/**
 * Reload to pick up a new build, after the open desk's last save. At most once
 * a minute, so a part that can never load shows its message instead of
 * looping. False when it won't reload.
 */
export function reloadForUpdate(): boolean {
  if (!navigator.onLine) return false
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    return false
  }
  const saved = Promise.all([...saves].map((f) => f().catch(() => undefined)))
  void Promise.race([saved, new Promise((r) => setTimeout(r, 2000))]).then(() => location.reload())
  return true
}
