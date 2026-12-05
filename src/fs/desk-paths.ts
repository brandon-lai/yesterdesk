// Which volume paths a desk points at, and how a desk lets go of the ones
// that are gone. Pure, so the server checks a shared desk by the same rules
// the browser loads one by.
import type { DeskState, WallpaperRef } from "../engine/data-types.js"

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
 * deleted in another era keeps its unsaved changes as a draft with no file,
 * and closes when it had none, since it has nothing left to show; a folder
 * window whose folder is gone closes; a missing wallpaper falls back to the
 * default.
 */
export function sanitize(d: DeskState, exists: (path: string) => boolean, defaultWallpaper: WallpaperRef): DeskState {
  // Only volume paths can go missing; places like "::computer" always exist.
  const gone = (p: unknown) => typeof p === "string" && p.startsWith("/") && !exists(p)
  const windows = d.windows
    .filter((w) => !gone(w.props.dir))
    .filter((w) => !gone(w.props.path) || w.props.dirty === true)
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
