import { describe, expect, it } from "vitest"
import { blank, constrain, crop, flood, get, hexToU32, invert, line, pattern, rgba, roundTip, shape, solid, span, stroke, u32ToHex, type Img } from "./raster"

const W = rgba(255, 255, 255)
const K = rgba(0, 0, 0)
const R = rgba(255, 0, 0)

/** The picture as rows of characters: '#' black, '.' white, 'r' red. */
function rows(img: Img) {
  const out: string[] = []
  for (let y = 0; y < img.h; y++) {
    let s = ""
    for (let x = 0; x < img.w; x++) {
      const v = img.px[y * img.w + x]
      s += v === K ? "#" : v === W ? "." : v === R ? "r" : "?"
    }
    out.push(s)
  }
  return out
}

describe("raster", () => {
  it("packs colours and reads them back", () => {
    expect(u32ToHex(hexToU32("#008080"))).toBe("#008080")
    expect(get(blank(2, 2, R), 1, 1)).toBe(R)
    expect(get(blank(2, 2, R), 2, 0)).toBeUndefined()
  })

  it("draws a line from end to end with no gaps", () => {
    const pts: [number, number][] = []
    line(0, 0, 5, 2, (x, y) => pts.push([x, y]))
    expect(pts[0]).toEqual([0, 0])
    expect(pts[pts.length - 1]).toEqual([5, 2])
    expect(pts).toHaveLength(6)
    for (let i = 1; i < pts.length; i++) {
      expect(Math.abs(pts[i][0] - pts[i - 1][0])).toBeLessThanOrEqual(1)
      expect(Math.abs(pts[i][1] - pts[i - 1][1])).toBeLessThanOrEqual(1)
    }
  })

  it("strokes with a round tip", () => {
    const img = blank(7, 7, W)
    stroke(img, 3, 3, 3, 3, roundTip(3), solid(K))
    expect(rows(img).slice(2, 5)).toEqual(["..###..", "..###..", "..###.."])
  })

  it("outlines a rectangle inside its box, t pixels thick", () => {
    const img = blank(6, 5, W)
    shape(img, "rect", 0, 0, 5, 4, { t: 1, outline: solid(K) })
    expect(rows(img)).toEqual(["######", "#....#", "#....#", "#....#", "######"])
    const two = blank(6, 6, W)
    shape(two, "rect", 0, 0, 5, 5, { t: 2, outline: solid(K), fill: solid(R) })
    expect(rows(two)).toEqual(["######", "######", "##rr##", "##rr##", "######", "######"])
  })

  it("draws ellipses symmetric, closed and inside the box", () => {
    const img = blank(11, 7, W)
    shape(img, "ellipse", 0, 0, 10, 6, { t: 1, outline: solid(K) })
    const r = rows(img)
    for (const row of r) expect(row).toBe([...row].reverse().join(""))
    expect(r[0]).toBe(r[6])
    expect(r[3][0]).toBe("#")
    expect(r[3][10]).toBe("#")
    expect(r[3][5]).toBe(".")
    // Closed: a fill inside stays inside.
    flood(img, 5, 3, solid(R))
    expect(get(img, 0, 0)).toBe(W)
    expect(get(img, 5, 3)).toBe(R)
  })

  it("rounds the corners of a rounded rectangle", () => {
    expect(span("rrect", 0, 0, 19, 19, 0, 6)?.[0]).toBeGreaterThan(0)
    expect(span("rrect", 0, 0, 19, 19, 10, 6)).toEqual([0, 19])
  })

  it("fills only the connected region of one colour", () => {
    const img = blank(5, 3, W)
    for (let y = 0; y < 3; y++) img.px[y * 5 + 2] = K
    expect(flood(img, 0, 0, solid(R))).toBe(true)
    expect(rows(img)).toEqual(["rr#..", "rr#..", "rr#.."])
    expect(flood(img, 0, 0, solid(R))).toBe(false)
  })

  it("fills with a pattern that contains the old colour", () => {
    const img = blank(8, 2, W)
    const checker = pattern([0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55], K, W)
    expect(flood(img, 0, 0, checker)).toBe(true)
    expect(rows(img)).toEqual(["#.#.#.#.", ".#.#.#.#"])
  })

  it("inverts colours and keeps alpha", () => {
    const img = blank(1, 1, rgba(0, 128, 128, 255))
    invert(img)
    expect(u32ToHex(img.px[0])).toBe("#ff7f7f")
    expect(img.px[0] >>> 24).toBe(255)
  })

  it("crops with the outside as background", () => {
    const img = blank(2, 2, K)
    expect(rows(crop(img, 1, 1, 2, 2, W))).toEqual(["#.", ".."])
  })

  it("constrains lines to 45 degrees and boxes to squares", () => {
    expect(constrain(0, 0, 10, 1, "line")).toEqual([10, 0])
    expect(constrain(0, 0, 9, 11, "line")).toEqual([11, 11])
    expect(constrain(0, 0, 1, 12, "line")).toEqual([0, 12])
    expect(constrain(5, 5, 0, 8, "box")).toEqual([0, 10])
  })
})
