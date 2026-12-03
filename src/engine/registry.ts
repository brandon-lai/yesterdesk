// Packs and apps are discovered, not listed: adding an era is a new folder
// under src/packs, and nothing here changes. Each pack's manifest is tiny and
// eager (the timeline needs it); the pack itself loads only when its era opens.
import { lazy, type ComponentType, type LazyExoticComponent } from "react"
import type { AppId, PackManifest } from "./types"

const appModules = import.meta.glob<{ default: ComponentType }>("../apps/*/index.tsx")
const lazyApps = new Map<string, LazyExoticComponent<ComponentType>>()
const loadedApps = new Map<string, { default: ComponentType }>()

const Missing = () => null

function loadApp(id: AppId): Promise<{ default: ComponentType }> {
  const load = appModules[`../apps/${id}/index.tsx`]
  if (!load) return Promise.resolve({ default: Missing })
  return load().then((m) => {
    loadedApps.set(id, m)
    return m
  })
}

export function appComponent(id: AppId): LazyExoticComponent<ComponentType> {
  let c = lazyApps.get(id)
  if (!c) {
    c = lazy(() => {
      // Already fetched (preloaded): hand React a thenable that resolves on
      // the spot, so the window doesn't suspend. A suspended window shows its
      // fallback for at least React's 300 ms throttle, and a key pressed in
      // that time (Enter in Shut Down) lands on an empty window.
      const m = loadedApps.get(id)
      if (m) return { then: (ok: (v: typeof m) => void) => ok(m) } as unknown as Promise<typeof m>
      return loadApp(id)
    })
    lazyApps.set(id, c)
  }
  return c
}

/** Start fetching an app's code (a desk preloads the apps of its open windows). */
export function preloadApp(id: AppId) {
  if (!loadedApps.has(id)) void loadApp(id).catch(() => undefined)
}

const manifestModules = import.meta.glob<{ default: PackManifest }>("../packs/*/manifest.ts", { eager: true })

export const manifests: PackManifest[] = Object.values(manifestModules)
  .map((m) => m.default)
  .sort((a, b) => a.year - b.year || a.name.localeCompare(b.name))

export function manifestByRoute(route: string): PackManifest | undefined {
  return manifests.find((m) => m.route === route)
}
