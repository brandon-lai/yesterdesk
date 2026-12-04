// Desk state: one instance per era per browser, kept in IndexedDB. Each save
// is a single put, so a desk is never half-written. On load, references to
// files that no longer exist are dropped, so the desk never points at a
// missing file.
import type { DeskSettings, DeskState, EraId, WallpaperRef } from "../engine/types"
import * as idb from "./idb"
import { writesFrozen } from "./importing"

export function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(9))
  return Array.from(b, (x) => x.toString(36).padStart(2, "0")).join("").slice(0, 12)
}

export function blankDesk(era: EraId, wallpaper: WallpaperRef, settings?: Partial<DeskSettings>): DeskState {
  const now = Date.now()
  return {
    v: 1,
    id: newId(),
    era,
    createdAt: now,
    savedAt: now,
    windows: [],
    focusedId: null,
    zTop: 0,
    icons: {},
    wallpaper,
    settings: { sound: true, effects: "auto", skipBoot: false, ...settings },
    scores: {},
    boots: 0,
  }
}

export const loadDesk = (era: EraId) => idb.get<DeskState>("desks", era)
export const loadArchived = (era: EraId) => idb.get<DeskState>("archive", era)

export async function saveDesk(state: DeskState): Promise<void> {
  // Another tab is importing: this desk is about to be replaced, and its
  // older state mustn't land on top of the import.
  if (writesFrozen()) return
  await idb.put("desks", { ...state, savedAt: Date.now() }, state.era)
}

/**
 * ?fresh: the current desk moves to the era's archive slot (replacing any
 * older one) and a blank desk takes its place, in one transaction. Shared
 * files are left alone: they belong to every era.
 */
export async function archiveAndReplace(era: EraId, next: DeskState): Promise<DeskState | undefined> {
  const old = await loadDesk(era)
  await idb.atomic(["desks", "archive"], (t) => {
    if (old) t.objectStore("archive").put(old, era)
    t.objectStore("desks").put(next, era)
  })
  return old
}

/** Swap the archived desk back in; the current one takes the archive slot. */
export async function swapArchived(era: EraId): Promise<DeskState | undefined> {
  const [cur, arch] = await Promise.all([loadDesk(era), loadArchived(era)])
  if (!arch) return undefined
  await idb.atomic(["desks", "archive"], (t) => {
    t.objectStore("desks").put(arch, era)
    if (cur) t.objectStore("archive").put(cur, era)
    else t.objectStore("archive").delete(era)
  })
  return arch
}

export async function allDesks(): Promise<Record<string, DeskState>> {
  const keys = await idb.getAllKeys("desks")
  const vals = await idb.getAll<DeskState>("desks")
  return Object.fromEntries(keys.map((k, i) => [String(k), vals[i]]))
}

/** Paths a desk refers to: open documents, icon positions, the wallpaper. */
export function referencedPaths(d: DeskState): string[] {
  const out = new Set<string>()
  for (const w of d.windows) {
    for (const key of ["path", "dir"]) {
      const p = w.props[key]
      if (typeof p === "string" && p.startsWith("/")) out.add(p)
    }
  }
  for (const k of Object.keys(d.icons)) if (k.startsWith("/")) out.add(k)
  if (d.wallpaper.path) out.add(d.wallpaper.path)
  for (const p of d.recent ?? []) out.add(p)
  return [...out]
}

/**
 * Drop references to files that are gone. A document window whose file was
 * deleted in another era keeps its text as an unsaved draft; a folder window
 * whose folder is gone closes; a missing wallpaper falls back to the default.
 */
export function sanitize(d: DeskState, exists: (path: string) => boolean, defaultWallpaper: WallpaperRef): DeskState {
  // Only volume paths can go missing; places like "::computer" always exist.
  const gone = (p: unknown) => typeof p === "string" && p.startsWith("/") && !exists(p)
  const windows = d.windows
    .filter((w) => !gone(w.props.dir))
    .map((w) => {
      const p = w.props.path
      if (gone(p)) {
        const { path: _gone, ...rest } = w.props
        return { ...w, props: { ...rest, dirty: true, orphaned: true } }
      }
      return w
    })
  const ids = new Set(windows.map((w) => w.id))
  const icons = Object.fromEntries(Object.entries(d.icons).filter(([k]) => !k.startsWith("/") || exists(k)))
  const wallpaper = d.wallpaper.path && !exists(d.wallpaper.path) ? defaultWallpaper : d.wallpaper
  return {
    ...d,
    windows: windows.filter((w) => !w.parent || ids.has(w.parent)),
    focusedId: d.focusedId && ids.has(d.focusedId) ? d.focusedId : null,
    icons,
    wallpaper,
    recent: (d.recent ?? []).filter((p) => exists(p)),
  }
}
