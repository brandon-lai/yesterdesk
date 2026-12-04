// Cross-era file rules. Files live once, under canonical names that keep
// their extension; each era decides how a name looks and what a new name
// may be. Pure functions, unit-tested.
import type { BehaviourRules, FileKind } from "../engine/data-types.js"

const TEXT_EXT = new Set(["txt", "text", "md", "log", "ini", "csv"])
const PICTURE_EXT = new Set(["png", "bmp", "gif", "jpg", "jpeg"])
/** Extensions an era hides when it hides "known" ones. */
const KNOWN_EXT = new Set(["txt", "png"])

export function extOf(name: string): string {
  const i = name.lastIndexOf(".")
  if (i <= 0 || i === name.length - 1) return ""
  return name.slice(i + 1).toLowerCase()
}

export function baseOf(name: string): string {
  const e = extOf(name)
  return e ? name.slice(0, name.length - e.length - 1) : name
}

/** A file's kind from its name; files with no extension are sniffed. */
export function kindFromName(name: string): FileKind {
  const e = extOf(name)
  if (TEXT_EXT.has(e)) return "text"
  if (PICTURE_EXT.has(e)) return "picture"
  return "unknown"
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Sniff the first bytes of a file with no telling extension. */
export function sniff(bytes: Uint8Array): FileKind {
  if (PNG_SIG.every((b, i) => bytes[i] === b)) return "picture"
  if (bytes.length === 0) return "text"
  // Text: valid UTF-8 with no NULs and few control characters.
  if (bytes.includes(0)) return "unknown"
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, 4096))
  } catch {
    // A cut multi-byte sequence at the 4 KB boundary is still text.
    if (bytes.length <= 4096) return "unknown"
  }
  let ctl = 0
  for (const b of bytes.subarray(0, 4096)) if (b < 9 || (b > 13 && b < 32)) ctl++
  return ctl > 4 ? "unknown" : "text"
}

const WIN_ILLEGAL = /[\\/:*?"<>|]/g

/**
 * How a canonical name reads in an era.
 * - hide-known: '.txt' and '.png' hidden (the Macs, Windows 95, XP)
 * - show: every extension shown (NeXTSTEP)
 * - 8.3: Windows 3.1's short names, in File Manager's lower case
 * Windows shows characters it can't hold as '_'; System 1 shows ':' as '-'.
 */
export function displayName(
  name: string,
  rule: BehaviourRules["extensions"],
  dialect: BehaviourRules["dialect"],
  siblings: string[] = [],
): string {
  if (rule === "8.3") return shortName(name, siblings).toLowerCase()
  let shown = rule === "hide-known" && KNOWN_EXT.has(extOf(name)) ? baseOf(name) : name
  if (dialect === "win") shown = shown.replace(WIN_ILLEGAL, "_")
  else if (dialect === "mac") shown = shown.replace(/:/g, "-")
  return shown
}

function squeeze(s: string): string {
  // Windows 3.1 short names: upper case, no spaces or dots, legal characters only.
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9_$~!#%&'(){}@^`-]/g, "")
}

/**
 * The 8.3 alias of a long name. Names that already fit keep their own; the
 * rest get 'LONGFI~1.TXT', numbered by the sorted order of the siblings that
 * share the same alias stem, so the numbers are stable across reloads.
 */
export function shortName(name: string, siblings: string[] = []): string {
  const fits = (n: string) => /^[^.]{1,8}(\.[^.]{1,3})?$/.test(n) && squeeze(n.replace(".", "")) === n.replace(".", "").toUpperCase()
  if (fits(name)) return name.toUpperCase()
  const stemOf = (n: string) => {
    const e = squeeze(extOf(n)).slice(0, 3)
    const b = squeeze(baseOf(n).replace(/\./g, "")) || "FILE"
    return { b, e }
  }
  const me = stemOf(name)
  const group = [...new Set([...siblings, name])]
    .filter((n) => !fits(n))
    .filter((n) => {
      const s = stemOf(n)
      return s.b.slice(0, 6) === me.b.slice(0, 6) && s.e === me.e
    })
    .sort()
  const nth = group.indexOf(name) + 1
  const tail = `~${nth}`
  const stem = me.b.slice(0, 8 - tail.length) + tail
  return me.e ? `${stem}.${me.e}` : stem
}

export interface NameCheck {
  ok: boolean
  /** The name to store, with the extension the era adds. */
  name: string
  reason?: "empty" | "illegal" | "too-long" | "reserved"
}

/**
 * Check a name typed in an era, and return what to store. Every era refuses
 * '/', since it separates paths. Windows refuses its own reserved
 * characters, the Macs refuse ':', Windows 3.1 wants 8.3. When the visitor
 * gives no extension, the era adds the kind's own (Notepad adds .txt; the
 * Macs add it silently and hide it again), so the file opens anywhere.
 */
export function checkNewName(
  typed: string,
  kind: FileKind,
  rule: BehaviourRules["extensions"],
  dialect: BehaviourRules["dialect"],
): NameCheck {
  let n = typed.trim()
  if (dialect === "win") n = n.replace(/[. ]+$/, "")
  if (!n || n === "." || n === "..") return { ok: false, name: n, reason: "empty" }
  if (n.includes("/")) return { ok: false, name: n, reason: "illegal" }
  if (dialect === "win" && /[\\:*?"<>|]/.test(n)) return { ok: false, name: n, reason: "illegal" }
  if (dialect === "mac" && n.includes(":")) return { ok: false, name: n, reason: "illegal" }
  if (dialect === "win" && /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n)) return { ok: false, name: n, reason: "reserved" }
  const add = kind === "text" ? "txt" : kind === "picture" ? "png" : ""
  if (add && !extOf(n)) n = `${n}.${add}`
  if (rule === "8.3") {
    if (!/^[^.]{1,8}(\.[^.]{0,3})?$/.test(n)) return { ok: false, name: n, reason: "too-long" }
    n = n.toLowerCase()
  }
  const max = dialect === "mac" ? 63 : 255
  if (n.length > max) return { ok: false, name: n, reason: "too-long" }
  return { ok: true, name: n }
}

/** The next free name: 'New Folder', 'New Folder (2)'; 'untitled folder 2' on a Mac. */
export function uniqueName(want: string, siblings: string[], dialect: BehaviourRules["dialect"]): string {
  const taken = new Set(siblings.map((s) => s.toLowerCase()))
  if (!taken.has(want.toLowerCase())) return want
  const e = extOf(want)
  const b = e ? baseOf(want) : want
  for (let i = 2; i < 10000; i++) {
    const candidate = dialect === "win" ? `${b} (${i})` : `${b} ${i}`
    const full = e ? `${candidate}.${e}` : candidate
    if (!taken.has(full.toLowerCase())) return full
  }
  return `${b} ${Date.now()}`
}

/** Path helpers. Paths are absolute, '/'-separated, with no trailing slash. */
export function join(dir: string, name: string): string {
  return dir === "/" ? `/${name}` : `${dir}/${name}`
}
export function dirname(path: string): string {
  const i = path.lastIndexOf("/")
  return i <= 0 ? "/" : path.slice(0, i)
}
export function basename(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1)
}
export function isInside(path: string, dir: string): boolean {
  return path === dir || path.startsWith(dir === "/" ? "/" : `${dir}/`)
}
