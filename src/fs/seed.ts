// The first visit puts one note on the shared desktop, so every era opens
// with something to read and the shared folder explains itself.
import * as idb from "./idb"
import type { Volume } from "./volume"

export const WELCOME_PATH = "/Desktop/Welcome.txt"

export const WELCOME = `Welcome to Yesterdesk.

This note is in a folder that every era shares. It's on the desktop in Windows 95, and it's on the desktop of the 1984 Macintosh too, where it opens in that era's own text editor.

Write something, close the tab, and come back: it will be where you left it. Everything stays in this browser. Nothing is uploaded.

To keep a copy somewhere else, choose Desk > Export everything as .zip in the bar above the screen.
`

let seeding: Promise<void> | null = null

/** Seeds once per page, however many desks mount at the same moment. */
export function seedVolume(vol: Volume): Promise<void> {
  seeding ??= (async () => {
    if (await idb.get("meta", "seeded")) return
    // The file first, then the flag: an interrupted first visit seeds again.
    if (!(await vol.exists(WELCOME_PATH))) await vol.writeText(WELCOME_PATH, WELCOME)
    await idb.put("meta", Date.now(), "seeded")
  })()
  seeding.catch(() => {
    seeding = null
  })
  return seeding
}
