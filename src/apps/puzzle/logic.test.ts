import { describe, expect, it } from "vitest"
import { decode, encode, isSolved, push, shuffle, slide, solvable, solved } from "./logic"

/** A seeded generator, so a failing shuffle can be replayed. */
function lcg(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

describe("puzzle", () => {
  it("knows the textbook unsolvable board: 14 and 15 swapped", () => {
    const t = solved(4)
    ;[t[13], t[14]] = [t[14], t[13]]
    expect(solvable(solved(4), 4)).toBe(true)
    expect(solvable(t, 4)).toBe(false)
  })

  it("only deals boards that can be solved, and never a solved one", () => {
    for (const n of [3, 4, 5])
      for (let s = 1; s <= 300; s++) {
        const t = shuffle(n, lcg(s))
        expect(solvable(t, n)).toBe(true)
        expect(isSolved(t)).toBe(false)
        expect([...t].sort((a, b) => a - b)).toEqual(solved(n).map((_, i) => i))
      }
  })

  it("slides a whole row or column toward the space, and nothing else", () => {
    const t = solved(4) // space at 15
    expect(slide(t, 4, 12)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 13, 14, 15])
    expect(slide(t, 4, 3)).toEqual([1, 2, 3, 0, 5, 6, 7, 4, 9, 10, 11, 8, 13, 14, 15, 12])
    expect(slide(t, 4, 0)).toBeNull()
    expect(slide(t, 4, 15)).toBeNull()
  })

  it("moves keep the board solvable, and arrows push the right tile", () => {
    let t = solved(4)
    expect(push(t, 4, "up")).toBeNull()
    t = push(t, 4, "down")!
    expect(t.indexOf(0)).toBe(11)
    expect(solvable(t, 4)).toBe(true)
    t = push(t, 4, "right")!
    expect(t.indexOf(0)).toBe(10)
    expect(solvable(t, 4)).toBe(true)
    t = push(push(t, 4, "left")!, 4, "up")!
    expect(isSolved(t)).toBe(true)
  })

  it("round-trips a saved game and rejects a damaged one", () => {
    const t = shuffle(4, lcg(7))
    expect(decode(encode(t), 4)).toEqual(t)
    expect(decode("1,2,3", 4)).toBeNull()
    expect(decode(encode(t).replace(/^\d+/, "99"), 4)).toBeNull()
  })
})
