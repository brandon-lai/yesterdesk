import { describe, expect, it } from "vitest"
import { cascade, initialGroups, MIN_W, tile } from "./layout"

const groups = [
  { id: "main", title: "Main", items: [] },
  { id: "acc", title: "Accessories", items: [] },
  { id: "games", title: "Games", items: [] },
]

describe("Program Manager layout", () => {
  it("opens the groups the pack places, and minimizes the rest", () => {
    const g = initialGroups({ groups, initial: { main: { x: 4, y: 4, w: 300, h: 120 } } })
    expect(g.main).toMatchObject({ x: 4, y: 4, w: 300, h: 120 })
    expect(g.main.min).toBeUndefined()
    expect(g.acc.min).toBe(true)
    expect(g.games.min).toBe(true)
  })

  it("cascades each group one caption lower and to the right, all the same size", () => {
    const b = cascade(["main", "acc", "games"], { w: 540, h: 320 })
    expect(b.acc.x - b.main.x).toBe(b.acc.y - b.main.y)
    expect(b.games.y - b.acc.y).toBe(b.acc.y - b.main.y)
    expect(new Set(Object.values(b).map((x) => `${x.w}x${x.h}`)).size).toBe(1)
    expect(b.main.w).toBeGreaterThanOrEqual(MIN_W)
  })

  it("tiles without overlap, filling the width and leaving the icon row clear", () => {
    const ws = { w: 540, h: 320 }
    const b = tile(["main", "acc", "games"], ws, 64)
    const boxes = Object.values(b)
    for (const x of boxes) expect(x.y + x.h).toBeLessThanOrEqual(ws.h - 64)
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const [p, q] = [boxes[i], boxes[j]]
        const overlap = p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h
        expect(overlap).toBe(false)
      }
    // The last row's groups share its whole width.
    expect(b.games.x + b.games.w).toBe(ws.w)
    expect(tile([], ws, 0)).toEqual({})
  })
})
