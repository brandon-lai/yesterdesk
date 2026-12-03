import { describe, expect, it } from "vitest"
import { chord, cycleMark, decode, encode, FLAG, flagsLeft, newBoard, OPEN, QUERY, reveal, type Board } from "./logic"

/** A board with mines exactly where given (no random laying). */
function fixed(w: number, h: number, mines: number[]): Board {
  const b = newBoard(w, h, mines.length)
  const mine = b.mine.map((_, i) => mines.includes(i))
  const count = mine.map((_, i) => {
    const x = i % w
    const y = (i - x) / w
    let c = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && mine[(y + dy) * w + x + dx]) c++
    return c
  })
  return { ...b, laid: true, mine, count }
}

describe("minesweeper", () => {
  it("never puts a mine under the first click", () => {
    for (let seed = 0; seed < 200; seed++) {
      let s = seed + 1
      const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
      // Every cell but one is a mine: the first click must still be safe.
      const b = reveal(newBoard(4, 4, 15), seed % 16, rand)
      expect(b.mine[seed % 16]).toBe(false)
      expect(b.mine.filter(Boolean).length).toBe(15)
      expect(b.status).toBe("won")
    }
  })

  it("opens empty regions outwards and stops at numbers", () => {
    // Mine in the far corner of a 4x4: one click in the opposite corner opens all but it.
    const b = reveal(fixed(4, 4, [15]), 0)
    expect(b.state.filter((s) => s === OPEN).length).toBe(15)
    expect(b.status).toBe("won")
    expect(b.state[15]).toBe(FLAG)
  })

  it("loses on a mine and remembers which one", () => {
    const b = reveal(fixed(3, 3, [4]), 4)
    expect(b.status).toBe("lost")
    expect(b.blast).toBe(4)
    expect(reveal(b, 0)).toBe(b)
  })

  it("cycles flag and question mark, and flags count down", () => {
    let b: Board = { ...fixed(3, 3, [0, 8]), status: "playing" }
    b = cycleMark(b, 0, true)
    expect(b.state[0]).toBe(FLAG)
    expect(flagsLeft(b)).toBe(1)
    b = cycleMark(b, 0, true)
    expect(b.state[0]).toBe(QUERY)
    b = cycleMark(b, 0, true)
    expect(b.state[0]).toBe(0)
    expect(cycleMark(cycleMark(b, 0, false), 0, false).state[0]).toBe(0)
    // A flagged cell can't be opened by a click.
    expect(reveal(cycleMark(b, 0, true), 0).state[0]).toBe(FLAG)
  })

  it("chords only when the flags around a number match it", () => {
    // Row of 3: mine at 0. Cell 1 shows 1.
    let b = reveal(fixed(3, 1, [0]), 1)
    expect(b.count[1]).toBe(1)
    expect(chord(b, 1)).toBe(b)
    b = cycleMark(b, 0, false)
    b = chord(b, 1)
    expect(b.state[2]).toBe(OPEN)
    expect(b.status).toBe("won")
    // A wrong flag makes the chord set off the real mine.
    let c = reveal(fixed(3, 2, [0]), 1)
    c = cycleMark(c, 3, false)
    c = chord(c, 1)
    expect(c.status).toBe("lost")
    expect(c.blast).toBe(0)
  })

  it("round-trips through the saved props", () => {
    let b = reveal(fixed(5, 4, [3, 7, 12]), 15)
    b = cycleMark(b, 3, true)
    const back = decode(encode(b))!
    expect(back).toEqual(b)
    expect(decode("garbage")).toBeNull()
    expect(decode("2|2|1|1|playing|-1|012")).toBeNull()
  })
})
