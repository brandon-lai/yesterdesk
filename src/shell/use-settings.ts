// A desk's settings, read and written from the bar above its screen.
import { useStore } from "zustand"
import type { DeskHandle } from "@/engine/Desk"
import type { DeskSettings } from "@/engine/types"

export function useSettings(handle: DeskHandle): [DeskSettings, <K extends keyof DeskSettings>(k: K, v: DeskSettings[K]) => void] {
  const settings = useStore(handle.eng.desk, (s) => s.settings)
  return [settings, (k, v) => handle.eng.desk.getState().setSetting(k, v)]
}
