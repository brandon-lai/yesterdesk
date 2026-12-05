import { describe, expect, it } from "vitest"
import { resolveAddress } from "./address"
import { displayName } from "../../fs/names"
import type { Entry } from "../../engine/types"

const f = (path: string, kind: Entry["kind"] = "folder"): Entry => ({ name: path.slice(path.lastIndexOf("/") + 1), path, kind, size: 0, mtime: 0 })
const TREE: Record<string, Entry[]> = {
  "/": [f("/Documents"), f("/Trash")],
  "/Documents": [f("/Documents/Letters"), f("/Documents/notes.txt", "text")],
  "/Documents/Letters": [],
}
const list = async (dir: string) => {
  const kids = TREE[dir]
  if (!kids) throw new Error("not found")
  return kids
}
const label = (e: Entry, siblings: string[]) => (e.path === "/Trash" ? "Recycle Bin" : displayName(e.name, "hide-known", "win", siblings))
const NAMES = { computer: "My Computer", controls: "Control Panel", trash: "Recycle Bin", drive: "Local Disk (C:)" }
const go = (typed: string, cwd = "/Documents") => resolveAddress(typed, cwd, NAMES, list, label)

describe("resolveAddress", () => {
  it("walks a Windows path from C:, whatever the case or the slashes", async () => {
    expect(await go("c:\\documents\\LETTERS")).toEqual({ path: "/Documents/Letters", kind: "folder" })
    expect(await go("/Documents/Letters/")).toEqual({ path: "/Documents/Letters", kind: "folder" })
    expect(await go("C:")).toEqual({ path: "/", kind: "folder" })
  })
  it("matches a file by the name shown, with its extension hidden", async () => {
    expect(await go("C:\\Documents\\notes")).toEqual({ path: "/Documents/notes.txt", kind: "text" })
  })
  it("takes a bare name, or .., from the folder you're in", async () => {
    expect(await go("letters")).toEqual({ path: "/Documents/Letters", kind: "folder" })
    expect(await go("..")).toEqual({ path: "/", kind: "folder" })
  })
  it("knows the places by name", async () => {
    expect(await go("my computer")).toEqual({ place: "computer" })
    expect(await go("Recycle Bin")).toEqual({ place: "trash" })
    expect(await go("Local Disk (C:)")).toEqual({ path: "/", kind: "folder" })
  })
  it("finds nothing on another drive, past a file, or under a wrong name", async () => {
    expect(await go("D:\\")).toBeNull()
    expect(await go("C:\\Documents\\notes.txt\\more")).toBeNull()
    expect(await go("C:\\Nope")).toBeNull()
    expect(await go("   ")).toBeNull()
  })
})
