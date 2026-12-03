import { describe, expect, it } from "vitest"
import { gridSlots, neighbour, placeNew, snapToGrid } from "./grid"

const area = { x: 0, y: 0, w: 640, h: 452 }
const win = { w: 75, h: 75, origin: "top-left" as const, flow: "column" as const, margin: 2 }
const mac = { w: 80, h: 64, origin: "top-right" as const, flow: "column" as const, margin: 4 }

describe("icon grid", () => {
  it("fills Windows' grid down the left column first", () => {
    const s = gridSlots(area, win)
    expect(s[0]).toEqual({ x: 2, y: 2 })
    expect(s[1]).toEqual({ x: 2, y: 77 })
    expect(s[5]).toEqual({ x: 77, y: 2 })
  })

  it("fills the Mac's grid from the top right", () => {
    expect(gridSlots(area, mac)[0]).toEqual({ x: 640 - 4 - 80, y: 4 })
  })

  it("puts new icons in the first free slots, skipping taken ones", () => {
    const out = placeNew(["a", "b"], [{ x: 3, y: 1 }], area, win)
    expect(out).toEqual({ a: { x: 2, y: 77 }, b: { x: 2, y: 152 } })
  })

  it("never stacks two icons on one slot when lining up, and keeps fixed homes clear", () => {
    const out = snapToGrid({ a: { x: 10, y: 10 }, b: { x: 12, y: 8 } }, area, win, [{ x: 2, y: 2 }])
    expect(out.a).not.toEqual(out.b)
    expect([out.a, out.b]).not.toContainEqual({ x: 2, y: 2 })
  })

  it("moves the arrow-key focus to the nearest icon ahead, never behind", () => {
    const others = [
      { key: "below", p: { x: 2, y: 77 } },
      { key: "right", p: { x: 77, y: 2 } },
      { key: "far", p: { x: 2, y: 300 } },
    ]
    expect(neighbour({ x: 2, y: 2 }, others, "down")).toBe("below")
    expect(neighbour({ x: 2, y: 2 }, others, "right")).toBe("right")
    expect(neighbour({ x: 2, y: 2 }, others, "up")).toBeNull()
  })
})
