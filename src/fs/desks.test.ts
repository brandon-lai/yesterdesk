import { describe, expect, it } from "vitest"
import type { DeskState } from "../engine/types"
import { blankDesk, referencedPaths, sanitize } from "./desks"

const wp = { id: "teal" }

describe("an interrupted save never leaves the desk pointing at a missing file", () => {
  const desk = (): DeskState => ({
    ...blankDesk("win95", wp),
    windows: [
      { id: "n1", app: "text", title: "a", x: 0, y: 0, w: 100, h: 100, z: 1, props: { path: "/Desktop/gone.txt", text: "draft", dirty: true }, createdAt: 1 },
      { id: "n3", app: "text", title: "clean", x: 0, y: 0, w: 100, h: 100, z: 5, props: { path: "/Desktop/gone too.txt" }, createdAt: 5 },
      { id: "n2", app: "text", title: "b", x: 0, y: 0, w: 100, h: 100, z: 2, props: { path: "/Desktop/here.txt" }, createdAt: 2 },
      { id: "f1", app: "files", title: "c", x: 0, y: 0, w: 100, h: 100, z: 3, props: { dir: "/Gone folder" }, createdAt: 3 },
      { id: "d1", app: "text", title: "dlg", x: 0, y: 0, w: 100, h: 100, z: 4, props: {}, parent: "f1", dialog: true, createdAt: 4 },
    ],
    focusedId: "f1",
    icons: { "/Desktop/gone.txt": { x: 1, y: 1 }, "/Desktop/here.txt": { x: 2, y: 2 }, "@trash": { x: 3, y: 3 } },
    wallpaper: { id: "file", path: "/Pictures/gone.png" },
  })
  const exists = (p: string) => p === "/Desktop/here.txt"

  it("lists every path the desk refers to", () => {
    expect(referencedPaths(desk()).sort()).toEqual(["/Desktop/gone too.txt", "/Desktop/gone.txt", "/Desktop/here.txt", "/Gone folder", "/Pictures/gone.png"])
  })

  it("keeps a document's text as a draft when its file is gone", () => {
    const d = sanitize(desk(), exists, wp)
    const n1 = d.windows.find((w) => w.id === "n1")!
    expect(n1.props.path).toBeUndefined()
    expect(n1.props).toMatchObject({ text: "draft", dirty: true, orphaned: true })
    expect(d.windows.find((w) => w.id === "n2")!.props.path).toBe("/Desktop/here.txt")
  })

  it("closes a document window with no unsaved changes when its file is gone", () => {
    const d = sanitize(desk(), exists, wp)
    expect(d.windows.find((w) => w.id === "n3")).toBeUndefined()
  })

  it("closes folder windows (and their dialogs) whose folder is gone", () => {
    const d = sanitize(desk(), exists, wp)
    expect(d.windows.map((w) => w.id)).toEqual(["n1", "n2"])
    expect(d.focusedId).toBeNull()
  })

  it("keeps windows on places that aren't files, such as My Computer", () => {
    const mine = desk()
    mine.windows = [{ id: "c1", app: "files", title: "My Computer", x: 0, y: 0, w: 100, h: 100, z: 1, props: { dir: "::computer" }, createdAt: 1 }]
    expect(sanitize(mine, exists, wp).windows.map((w) => w.id)).toEqual(["c1"])
  })

  it("drops icon spots for missing files and falls back to the default wallpaper", () => {
    const d = sanitize(desk(), exists, wp)
    expect(Object.keys(d.icons).sort()).toEqual(["/Desktop/here.txt", "@trash"])
    expect(d.wallpaper).toEqual(wp)
  })
})
