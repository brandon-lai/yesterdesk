import { lazy, Suspense } from "react"
import { manifestByRoute } from "./engine/registry"
import { useLocation } from "./shell/router"
import { Landing } from "./shell/Landing"
import { NotFound } from "./shell/NotFound"

// The era page carries the engine; the landing never loads it until a
// visitor reaches for an era.
const EraPage = lazy(() => import("./shell/EraPage"))
const SnapshotPage = lazy(() => import("./shell/SnapshotPage"))

export default function App() {
  const { path, params } = useLocation()
  if (path === "/") return <Landing />
  const era = manifestByRoute(path)
  if (era)
    return (
      <Suspense fallback={<div className="h-dvh bg-room" aria-busy="true" />}>
        <EraPage key={era.id} manifest={era} fresh={params.has("fresh")} />
      </Suspense>
    )
  const snap = /^\/s\/([A-Za-z0-9_-]{4,64})$/.exec(path)
  if (snap)
    return (
      <Suspense fallback={<div className="h-dvh bg-room" aria-busy="true" />}>
        <SnapshotPage id={snap[1]} />
      </Suspense>
    )
  return <NotFound />
}
