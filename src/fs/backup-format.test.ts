import { zipSync, strToU8 } from "fflate"
import { describe, expect, it } from "vitest"
import type { DeskState } from "../engine/types"
import { blankDesk } from "./desks"
import { BackupError, backupName, packBackup, readBackup, volumePath, type BackupContent } from "./backup-format"

const ERAS = ["system1", "win95", "aqua"]

const content = (): BackupContent => {
  const win95: DeskState = {
    ...blankDesk("win95", { id: "teal" }),
    windows: [{ id: "n1", app: "text", title: "Notes", x: 10, y: 20, w: 300, h: 200, z: 3, props: { path: "/Desktop/Café ☕.txt", dirty: false }, createdAt: 5 }],
    focusedId: "n1",
    zTop: 3,
    icons: { "/Desktop/Café ☕.txt": { x: 4, y: 60 }, "@trash": { x: 500, y: 400 } },
    wallpaper: { id: "file", path: "/Pictures/sky.png", mode: "tile" },
    scores: { mines: { beginner: 31 } },
    boots: 4,
    recent: ["/Desktop/Café ☕.txt"],
  }
  return {
    desks: [win95, blankDesk("system1", { id: "grey" })],
    archived: [blankDesk("win95", { id: "clouds" })],
    trashOrigins: { "/Trash/old.txt": "/Documents/old.txt" },
    folders: ["/Desktop", "/Documents", "/Documents/Empty folder", "/Pictures", "/Trash"],
    files: [
      { path: "/Desktop/Café ☕.txt", bytes: strToU8("Written in 1984.\nOpened in 1995.\n"), mtime: Date.UTC(2025, 11, 3) },
      { path: "/Pictures/sky.png", bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 1, 2, 3]) },
      { path: "/Trash/old.txt", bytes: new Uint8Array(0) },
    ],
  }
}

const zip = (entries: Record<string, string | Uint8Array>) =>
  zipSync(Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, typeof v === "string" ? strToU8(v) : v])))
const manifest = JSON.stringify({ format: "yesterdesk", version: 1, exportedAt: "2025-12-04T10:00:00.000Z" })

describe("export and import round-trip", () => {
  it("brings back every desk, set-aside desk, folder, file and Trash origin exactly", () => {
    const c = content()
    const b = readBackup(packBackup(c, new Date("2025-12-04T10:00:00Z")), ERAS)
    expect(b.exportedAt).toBe("2025-12-04T10:00:00.000Z")
    expect(b.desks.sort((x, y) => x.era.localeCompare(y.era))).toEqual(c.desks.sort((x, y) => x.era.localeCompare(y.era)))
    expect(b.archived).toEqual(c.archived)
    expect(b.trashOrigins).toEqual(c.trashOrigins)
    expect(b.folders).toEqual(["/Desktop", "/Documents", "/Pictures", "/Trash", "/Documents/Empty folder"])
    expect(b.files.map((f) => [f.path, [...f.bytes]])).toEqual(
      [...c.files].sort((x, y) => x.path.localeCompare(y.path)).map((f) => [f.path, [...f.bytes]]),
    )
  })

  it("names the file for the day it was made", () => {
    expect(backupName(new Date(2025, 11, 4, 23, 59))).toBe("yesterdesk-2025-12-04.zip")
  })

  it("reads an export someone unzipped and zipped again, skipping what Finder adds", () => {
    const b = readBackup(
      zip({
        "yesterdesk-2025-12-04/yesterdesk.json": manifest,
        "yesterdesk-2025-12-04/files/Desktop/a.txt": "hi",
        "yesterdesk-2025-12-04/files/Desktop/.DS_Store": "x",
        "__MACOSX/yesterdesk-2025-12-04/._yesterdesk.json": "x",
      }),
      ERAS,
    )
    expect(b.files.map((f) => f.path)).toEqual(["/Desktop/a.txt"])
    expect(b.folders).toEqual(["/Desktop"])
  })

  it("leaves out a desk for an era this version doesn't have", () => {
    const b = readBackup(zip({ "yesterdesk.json": manifest, "desks/beos.json": JSON.stringify({ ...blankDesk("beos", { id: "x" }) }) }), ERAS)
    expect(b.desks).toEqual([])
  })
})

describe("an import is checked whole before anything is written", () => {
  const refuses = (bytes: Uint8Array, msg: RegExp, limits?: { entries: number; bytes: number }) => {
    let err: unknown
    try {
      readBackup(bytes, ERAS, limits)
    } catch (e) {
      err = e
    }
    expect(err).toBeInstanceOf(BackupError)
    expect((err as Error).message).toMatch(msg)
  }

  it("refuses a file that isn't a zip", () => refuses(strToU8("not a zip at all"), /isn['’]t a \.zip/))
  it("refuses a zip without yesterdesk.json", () => refuses(zip({ "notes.txt": "hi" }), /no yesterdesk\.json/))
  it("refuses another format", () => refuses(zip({ "yesterdesk.json": JSON.stringify({ format: "other", version: 1 }) }), /says something else/))
  it("refuses a newer version", () => refuses(zip({ "yesterdesk.json": JSON.stringify({ format: "yesterdesk", version: 2 }) }), /newer Yesterdesk/))

  it("refuses a path that climbs out of the files folder", () => {
    refuses(zip({ "yesterdesk.json": manifest, "files/../escape.txt": "x" }), /won['’]t write/)
    refuses(zip({ "yesterdesk.json": manifest, "files/Desktop/a\\b.txt": "x" }), /won['’]t write/)
    refuses(zip({ "yesterdesk.json": manifest, "files/Desktop//b.txt": "x" }), /won['’]t write/)
  })

  it("refuses a file and a folder with the same name", () => {
    refuses(zip({ "yesterdesk.json": manifest, "files/Desktop/a": "x", "files/Desktop/a/b.txt": "y" }), /both called/)
  })

  it("refuses a damaged desk", () => {
    const d = { ...blankDesk("win95", { id: "teal" }), windows: [{ id: "w", app: "text", title: "t", x: "far", y: 0, w: 1, h: 1, z: 1, props: {} }] }
    refuses(zip({ "yesterdesk.json": manifest, "desks/win95.json": JSON.stringify(d) }), /desks\/win95\.json isn['’]t a desk.*window without its x/)
    refuses(zip({ "yesterdesk.json": manifest, "desks/win95.json": JSON.stringify(blankDesk("aqua", { id: "x" })) }), /era doesn['’]t match/)
    refuses(zip({ "yesterdesk.json": manifest, "desks/win95.json": "{" }), /isn['’]t readable JSON/)
  })

  it("caps the number of entries and the unpacked size", () => {
    const many = { "yesterdesk.json": manifest, ...Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`files/Documents/${i}.txt`, "x"])) }
    refuses(zip(many), /more than 5 files and folders/, { entries: 5, bytes: 1e6 })
    refuses(zip({ "yesterdesk.json": manifest, "files/Documents/big.txt": "x".repeat(5000) }), /unpacks to more than/, { entries: 100, bytes: 4096 })
  })

  it("accepts only safe volume paths", () => {
    expect(volumePath("Desktop/Notes.txt")).toBe("/Desktop/Notes.txt")
    expect(volumePath("Desktop/../x")).toBeNull()
    expect(volumePath("Desktop/./x")).toBeNull()
    expect(volumePath("Desktop/a\u0007b")).toBeNull()
    expect(volumePath(`Desktop/${"a".repeat(256)}`)).toBeNull()
    expect(volumePath(Array.from({ length: 33 }, () => "d").join("/"))).toBeNull()
  })
})
