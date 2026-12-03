// Your desk, awake on the wall: the era's real engine rendering your saved
// desk, read-only (no boot, no sound, no saving, no input). Its own chunk, so
// the landing's first paint never loads the engine.
import { useState } from "react"
import { Desk } from "@/engine/Desk"
import type { PackManifest } from "@/engine/types"

export default function Preview({ manifest }: { manifest: PackManifest }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="yd-preview" data-shown={shown || undefined} aria-hidden="true" inert>
      <Desk manifest={manifest} preview onReady={(h) => h && setShown(true)} onError={() => undefined} />
    </div>
  )
}
