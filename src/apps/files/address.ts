// The Address bar's typed path: C:\Documents\Letters, /Documents, a name in
// the folder you're in, or a place's name (My Computer). Walked a folder at a
// time and matched as Windows did, without regard to case, by the name on
// disk or the name shown (notes for notes.txt when extensions are hidden).
import type { Entry, FileKind } from "../../engine/types"
import { dirname } from "../../fs/names"

export type Place = "computer" | "controls" | "trash"
export type Resolved = { place: Place } | { path: string; kind: FileKind } | null

export interface AddressNames {
  computer?: string
  controls?: string
  trash: string
  drive: string
}

export async function resolveAddress(
  typed: string,
  cwd: string,
  names: AddressNames,
  list: (dir: string) => Promise<Entry[]>,
  label: (e: Entry, siblings: string[]) => string,
): Promise<Resolved> {
  const t = typed.trim().replace(/^"(.*)"$/, "$1").trim()
  if (!t) return null
  const low = t.toLowerCase()
  if (names.computer && low === names.computer.toLowerCase()) return { place: "computer" }
  if (names.controls && low === names.controls.toLowerCase()) return { place: "controls" }
  if (low === names.trash.toLowerCase()) return { place: "trash" }
  if (low === names.drive.toLowerCase()) return { path: "/", kind: "folder" }

  const m = /^([a-z]):(.*)$/i.exec(t)
  // One disk: C: is the only drive there is.
  if (m && m[1].toLowerCase() !== "c") return null
  const rest = m ? m[2] : t
  let path = m || /^[\\/]/.test(rest) ? "/" : cwd
  let kind: FileKind = "folder"
  for (const seg of rest.split(/[\\/]+/).filter(Boolean)) {
    if (kind !== "folder") return null
    if (seg === ".") continue
    if (seg === "..") {
      path = path === "/" ? "/" : dirname(path)
      continue
    }
    const kids = (await list(path).catch(() => null))?.filter((e) => !e.name.startsWith("."))
    if (!kids) return null
    const shown = kids.map((e) => e.name)
    const s = seg.toLowerCase()
    const hit = kids.find((e) => e.name.toLowerCase() === s) ?? kids.find((e) => label(e, shown).toLowerCase() === s)
    if (!hit) return null
    path = hit.path
    kind = hit.kind
  }
  return { path, kind }
}
