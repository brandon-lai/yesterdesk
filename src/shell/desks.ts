// What the landing knows about your desks, without loading the engine.
import { useEffect, useState } from "react"
import { allDesks } from "@/fs/desks"
import { resumeImport } from "@/fs/importing"
import type { DeskState } from "@/engine/types"

/** Every desk this browser has; reads again when `version` changes (after an import). */
export function useDesks(version = 0): Record<string, DeskState> | null {
  const [desks, setDesks] = useState<Record<string, DeskState> | null>(null)
  useEffect(() => {
    let live = true
    resumeImport()
      .then(allDesks)
      .then(
        (d) => live && setDesks(d),
        () => live && setDesks({}),
      )
    return () => {
      live = false
    }
  }, [version])
  return desks
}

const rtf = typeof Intl !== "undefined" ? new Intl.RelativeTimeFormat("en", { numeric: "auto" }) : null

export function ago(t: number, now = Date.now()): string {
  const s = Math.max(0, (now - t) / 1000)
  if (s < 60 || !rtf) return "just now"
  if (s < 3600) return rtf.format(-Math.round(s / 60), "minute")
  if (s < 86400) return rtf.format(-Math.round(s / 3600), "hour")
  if (s < 86400 * 30) return rtf.format(-Math.round(s / 86400), "day")
  return new Date(t).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" })
}

export function deskStatus(desk: DeskState | undefined): string {
  return desk ? `Your desk, last used ${ago(desk.savedAt)}` : "A new desk, made the first time you open it"
}
