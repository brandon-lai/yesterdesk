// Packs and apps are discovered, not listed: adding an era is a new folder
// under src/packs, and nothing here changes. Each pack's manifest is tiny and
// eager (the timeline needs it); the pack itself loads only when its era opens.
import { lazy, type ComponentType, type LazyExoticComponent } from "react"
import type { AppId, PackManifest } from "./types"

const appModules = import.meta.glob<{ default: ComponentType }>("../apps/*/index.tsx")
const lazyApps = new Map<string, LazyExoticComponent<ComponentType>>()

const Missing = () => null

export function appComponent(id: AppId): LazyExoticComponent<ComponentType> {
  let c = lazyApps.get(id)
  if (!c) {
    const load = appModules[`../apps/${id}/index.tsx`]
    c = lazy(load ?? (async () => ({ default: Missing })))
    lazyApps.set(id, c)
  }
  return c
}

/** Start fetching an app's code (a desk preloads the apps of its open windows). */
export function preloadApp(id: AppId) {
  void appModules[`../apps/${id}/index.tsx`]?.()
}

const manifestModules = import.meta.glob<{ default: PackManifest }>("../packs/*/manifest.ts", { eager: true })

export const manifests: PackManifest[] = Object.values(manifestModules)
  .map((m) => m.default)
  .sort((a, b) => a.year - b.year || a.name.localeCompare(b.name))

export function manifestByRoute(route: string): PackManifest | undefined {
  return manifests.find((m) => m.route === route)
}
