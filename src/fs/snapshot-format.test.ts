import { strToU8 } from "fflate"
import { describe, expect, it } from "vitest"
import type { DeskState, WallpaperRef } from "../engine/data-types"
import { blankDesk } from "./desks"
import { BackupError, packBackup, type BackupContent, type BackupFile } from "./backup-format"
import { ALWAYS, checkSnapshot, ERA_IDS, pickSnapshot, planCopy, publishedDesk, SNAPSHOT_LIMITS, type Existing, type Snapshot, type VolumeEntry } from "./snapshot-format"
import { SYSTEM_DIRS } from "./volume"

const teal: WallpaperRef = { id: "teal" }
const bytes = (s: string) => strToU8(s)

// A volume with something private in every place a snapshot must not reach.
const volume: VolumeEntry[] = [
  ...["/Desktop", "/Documents", "/Pictures", "/Trash"].map((path) => ({ path, kind: "folder" as const })),
  { path: "/Desktop/Hello.txt", kind: "file" },
  { path: "/Desktop/Projects", kind: "folder" },
  { path: "/Desktop/Projects/plan.txt", kind: "file" },
  { path: "/Documents/Letters", kind: "folder" },
  { path: "/Documents/Letters/aunt.txt", kind: "file" },
  { path: "/Documents/Letters/Drafts", kind: "folder" },
  { path: "/Documents/Letters/Drafts/secret.txt", kind: "file" },
  { path: "/Documents/diary.txt", kind: "file" },
  { path: "/Documents/Reading", kind: "folder" },
  { path: "/Documents/Reading/list.txt", kind: "file" },
  { path: "/Pictures/sky.png", kind: "file" },
  { path: "/Pictures/me.png", kind: "file" },
  { path: "/Trash/old.txt", kind: "file" },
  { path: "/Trash/Old folder", kind: "folder" },
  { path: "/Trash/beach.png", kind: "file" },
]

const desk = (over: Partial<DeskState> = {}): DeskState => ({
  ...blankDesk("win95", teal),
  windows: [
    { id: "t", app: "text", title: "diary", x: 0, y: 0, w: 200, h: 100, z: 1, props: { path: "/Documents/diary.txt" }, createdAt: 1 },
    { id: "f", app: "files", title: "Letters", x: 0, y: 0, w: 200, h: 100, z: 2, props: { dir: "/Documents/Letters" }, createdAt: 2 },
  ],
  icons: { "/Desktop/Hello.txt": { x: 4, y: 4 }, "@trash": { x: 500, y: 400 } },
  wallpaper: { id: "file", path: "/Pictures/sky.png", mode: "tile" },
  ...over,
})

describe("what a snapshot carries", () => {
  it("takes the desktop, each open document, what each open folder lists and the wallpaper, and nothing else", () => {
    const { folders, files } = pickSnapshot(desk(), volume)
    expect(files).toEqual(["/Desktop/Hello.txt", "/Desktop/Projects/plan.txt", "/Documents/Letters/aunt.txt", "/Documents/diary.txt", "/Pictures/sky.png"])
    // The open folder's subfolder comes empty: the window shows it, not what's inside.
    expect(folders).toEqual(["/Desktop/Projects", "/Documents/Letters", "/Documents/Letters/Drafts"])
    expect(files).not.toContain("/Documents/Letters/Drafts/secret.txt")
  })

  it("never reaches into the Trash, even when a window or the wallpaper points there", () => {
    const d = desk({
      windows: [
        { id: "t", app: "text", title: "old", x: 0, y: 0, w: 1, h: 1, z: 1, props: { path: "/Trash/old.txt" }, createdAt: 1 },
        { id: "f", app: "files", title: "Trash", x: 0, y: 0, w: 1, h: 1, z: 2, props: { dir: "/Trash" }, createdAt: 2 },
      ],
      wallpaper: { id: "file", path: "/Trash/old.txt" },
    })
    const { folders, files } = pickSnapshot(d, volume)
    expect([...folders, ...files].filter((p) => p.startsWith("/Trash"))).toEqual([])
  })

  it("takes an empty open folder itself, and leaves out the folders every volume has", () => {
    const d = desk({ windows: [{ id: "f", app: "files", title: "Pictures", x: 0, y: 0, w: 1, h: 1, z: 1, props: { dir: "/Documents/Reading" }, createdAt: 1 }] })
    const vol = volume.filter((e) => e.path !== "/Documents/Reading/list.txt")
    const { folders } = pickSnapshot(d, vol)
    expect(folders).toContain("/Documents/Reading")
    expect(folders.filter((p) => ALWAYS.has(p))).toEqual([])
  })

  it("knows the folders every volume has", () => {
    expect([...ALWAYS]).toEqual(["/", ...SYSTEM_DIRS])
  })
})

describe("the desk as published", () => {
  it("lets go of what didn't go with it, by the rules for deleted files, under a new ID", () => {
    const d = desk({
      windows: [
        { id: "t", app: "text", title: "old", x: 0, y: 0, w: 1, h: 1, z: 1, props: { path: "/Trash/old.txt", text: "on screen", dirty: true }, createdAt: 1 },
        { id: "f", app: "files", title: "Old folder", x: 0, y: 0, w: 1, h: 1, z: 2, props: { dir: "/Trash/Old folder" }, createdAt: 2 },
        { id: "c", app: "files", title: "My Computer", x: 0, y: 0, w: 1, h: 1, z: 3, props: { dir: "::computer" }, createdAt: 3 },
      ],
      icons: { "/Desktop/Hello.txt": { x: 1, y: 1 }, "/Documents/diary.txt": { x: 2, y: 2 }, "@trash": { x: 3, y: 3 } },
      wallpaper: { id: "file", path: "/Trash/beach.png" },
      recent: ["/Desktop/Hello.txt", "/Documents/diary.txt"],
    })
    const { folders, files } = pickSnapshot(d, volume)
    const p = publishedDesk(d, new Set([...folders, ...files]), "fresh-id", teal)
    expect(p.id).toBe("fresh-id")
    expect(p.windows.map((w) => w.id)).toEqual(["t", "c"])
    expect(p.windows[0].props).toEqual({ text: "on screen", dirty: true, orphaned: true })
    expect(p.icons).toEqual({ "/Desktop/Hello.txt": { x: 1, y: 1 }, "@trash": { x: 3, y: 3 } })
    expect(p.wallpaper).toEqual(teal)
    expect(p.recent).toEqual(["/Desktop/Hello.txt"])
  })
})

/** A snapshot as publish.ts builds it. */
const snapshotOf = (d: DeskState): BackupContent => {
  const { folders, files } = pickSnapshot(d, volume)
  const published = publishedDesk(d, new Set([...folders, ...files]), "pub", teal)
  return { desks: [published], archived: [], trashOrigins: {}, folders, files: files.map((path) => ({ path, bytes: bytes(`contents of ${path}`) })) }
}

describe("checking a snapshot", () => {
  it("reads back one era's desk and the files it shows", () => {
    const s = checkSnapshot(packBackup(snapshotOf(desk())))
    expect(s.desk.id).toBe("pub")
    expect(s.files.map((f) => f.path)).toContain("/Documents/diary.txt")
  })

  const refuse = (c: BackupContent, message: RegExp) => {
    const run = () => checkSnapshot(packBackup(c))
    expect(run).toThrow(BackupError)
    expect(run).toThrow(message)
  }

  it("refuses more than one desk, a desk set aside, or an era this version doesn't have", () => {
    const c = snapshotOf(desk())
    refuse({ ...c, desks: [...c.desks, blankDesk("system1", teal)] }, /holds 2/)
    refuse({ ...c, archived: [blankDesk("win95", teal)] }, /set aside/)
    refuse({ ...c, desks: [{ ...c.desks[0], era: "amiga" }] }, /holds 0/)
  })

  it("refuses anything from the Trash", () => {
    const c = snapshotOf(desk())
    refuse({ ...c, trashOrigins: { "/Trash/old.txt": "/Documents/old.txt" } }, /Trash/)
    refuse({ ...c, files: [...c.files, { path: "/Trash/old.txt", bytes: bytes("x") }] }, /Trash/)
    refuse({ ...c, folders: [...c.folders, "/Trash/Old folder"] }, /Trash/)
  })

  it("refuses a desk that points at files it doesn't carry", () => {
    const c = snapshotOf(desk())
    const d = c.desks[0]
    refuse({ ...c, desks: [{ ...d, windows: [{ ...d.windows[0], props: { path: "/Documents/elsewhere.txt" } }] }] }, /doesn['’]t carry/)
    refuse({ ...c, desks: [{ ...d, icons: { "/Desktop/gone.txt": { x: 0, y: 0 } } }] }, /doesn['’]t carry/)
  })

  it("refuses a file bigger than the cap, and one that unpacks past it", () => {
    const noise = new Uint8Array(SNAPSHOT_LIMITS.zipBytes + 1)
    for (let i = 0; i < noise.length; i += 65536) crypto.getRandomValues(noise.subarray(i, i + 65536))
    expect(() => checkSnapshot(noise)).toThrow(/at most 1,024 KB/)
    const c = snapshotOf(desk())
    const big = { path: "/Desktop/zeros.txt", bytes: new Uint8Array(SNAPSHOT_LIMITS.bytes + 1) }
    refuse({ ...c, files: [...c.files, big] }, /unpacks to more than/)
  })

  it("covers every era the site opens", () => {
    const manifests = import.meta.glob<string>("../packs/*/manifest.ts", { query: "?raw", import: "default", eager: true })
    const ids = Object.values(manifests).map((src) => /^\s*id:\s*"([^"]+)"/m.exec(src)?.[1])
    expect(ids).toHaveLength(6)
    expect([...ERA_IDS].sort()).toEqual(ids.sort())
  })
})

describe("copying a snapshot into your desktop", () => {
  const snap = (files: BackupFile[], folders: string[], d: Partial<DeskState> = {}): Snapshot => ({
    desk: { ...blankDesk("win95", teal), ...d },
    folders,
    files,
    exportedAt: "",
  })
  const vol = (entries: Record<string, "folder" | string>): Existing => {
    const all = new Map<string, "folder" | Uint8Array>([...ALWAYS].map((p) => [p, "folder"]))
    for (const [p, v] of Object.entries(entries)) all.set(p, v === "folder" ? v : bytes(v))
    return (p) => all.get(p) ?? null
  }
  const notes = { path: "/Desktop/Notes.txt", bytes: bytes("from 1984") }
  const windowOn = (p: string) => ({ windows: [{ id: "t", app: "text" as const, title: "Notes", x: 0, y: 0, w: 1, h: 1, z: 1, props: { path: p }, createdAt: 1 }] })

  it("lands everything where it was when nothing is in the way", () => {
    const plan = planCopy(snap([notes], ["/Desktop"], windowOn(notes.path)), vol({}))
    expect(plan.files.map((f) => f.path)).toEqual(["/Desktop/Notes.txt"])
    expect(plan.folders).toEqual([])
    expect(plan.renamed).toEqual({})
    expect(plan.desk.windows[0].props.path).toBe("/Desktop/Notes.txt")
  })

  it("leaves a file you already have byte for byte as it is", () => {
    const plan = planCopy(snap([notes], [], windowOn(notes.path)), vol({ "/Desktop/Notes.txt": "from 1984" }))
    expect(plan).toMatchObject({ files: [], skipped: 1, renamed: {} })
  })

  it("puts a different file beside yours, and points the desk at it", () => {
    const plan = planCopy(
      snap([notes], [], { ...windowOn(notes.path), icons: { "/Desktop/Notes.txt": { x: 9, y: 9 } }, recent: ["/Desktop/Notes.txt"] }),
      vol({ "/Desktop/Notes.txt": "mine", "/Desktop/Notes (2).txt": "also mine" }),
    )
    expect(plan.files.map((f) => f.path)).toEqual(["/Desktop/Notes (3).txt"])
    expect(plan.renamed).toEqual({ "/Desktop/Notes.txt": "/Desktop/Notes (3).txt" })
    expect(plan.desk.windows[0].props.path).toBe("/Desktop/Notes (3).txt")
    expect(plan.desk.icons).toEqual({ "/Desktop/Notes (3).txt": { x: 9, y: 9 } })
    expect(plan.desk.recent).toEqual(["/Desktop/Notes (3).txt"])
  })

  it("moves a folder whose name is taken by a file, with everything in it, without splitting a dotted name", () => {
    const s = snap(
      [{ path: "/Desktop/My.Stuff/a.txt", bytes: bytes("a") }, { path: "/Desktop/My.Stuff/Inner/b.txt", bytes: bytes("b") }],
      ["/Desktop/My.Stuff", "/Desktop/My.Stuff/Inner"],
      { windows: [{ id: "f", app: "files", title: "Inner", x: 0, y: 0, w: 1, h: 1, z: 1, props: { dir: "/Desktop/My.Stuff/Inner" }, createdAt: 1 }] },
    )
    const plan = planCopy(s, vol({ "/Desktop/My.Stuff": "a file of mine" }))
    expect(plan.folders).toEqual(["/Desktop/My.Stuff (2)", "/Desktop/My.Stuff (2)/Inner"])
    expect(plan.files.map((f) => f.path)).toEqual(["/Desktop/My.Stuff (2)/a.txt", "/Desktop/My.Stuff (2)/Inner/b.txt"])
    expect(plan.desk.windows[0].props.dir).toBe("/Desktop/My.Stuff (2)/Inner")
  })

  it("merges into a folder of the same name, and renames a file whose name a folder of yours has", () => {
    const s = snap([{ path: "/Desktop/Projects/plan", bytes: bytes("p") }], ["/Desktop/Projects"])
    const plan = planCopy(s, vol({ "/Desktop/Projects": "folder", "/Desktop/Projects/plan": "folder" }))
    expect(plan.folders).toEqual([])
    expect(plan.files.map((f) => f.path)).toEqual(["/Desktop/Projects/plan (2)"])
  })
})
