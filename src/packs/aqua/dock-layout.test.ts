import { describe, expect, it } from "vitest"
import { BASE, dockLayout, MAX, SCREEN_W } from "./dock-layout"

const dock = (n: number, sepAt = 5) => Array.from({ length: n }, (_, i) => (i === sepAt ? "sep" : "item") as "sep" | "item")
const edges = (s: { cx: number; w: number }) => [s.cx - s.w / 2, s.cx + s.w / 2]

describe("dockLayout", () => {
  it("rests centred with every icon at the base size", () => {
    const { slots, left, width } = dockLayout(dock(8), null)
    expect(slots.filter((s) => s.size).every((s) => s.size === BASE)).toBe(true)
    expect(left).toBeCloseTo(SCREEN_W - (left + width))
  })

  it("magnifies the icon under the pointer most, and keeps it under the pointer", () => {
    const rest = dockLayout(dock(8), null)
    const target = rest.slots[2]
    const px = target.cx + 7
    const { slots } = dockLayout(dock(8), px)
    const sizes = slots.map((s) => s.size)
    expect(Math.max(...sizes)).toBe(sizes[2])
    expect(sizes[2]).toBeGreaterThan(MAX - 2)
    const [a, b] = edges(slots[2])
    expect(px).toBeGreaterThanOrEqual(a)
    expect(px).toBeLessThanOrEqual(b)
    // Size falls away with distance on both sides.
    expect(sizes[1]).toBeLessThan(sizes[2])
    expect(sizes[0]).toBeLessThanOrEqual(sizes[1])
    expect(sizes[3]).toBeLessThan(sizes[2])
    expect(sizes[4]).toBeLessThanOrEqual(sizes[3])
  })

  it("leaves icons beyond its reach at the base size", () => {
    const rest = dockLayout(dock(10), null)
    const { slots } = dockLayout(dock(10), rest.slots[0].cx)
    expect(slots[9].size).toBe(BASE)
  })

  it("stays on the screen when magnified at either end", () => {
    for (const n of [8, 16]) {
      const rest = dockLayout(dock(n), null)
      for (const px of [rest.left + 1, rest.left + rest.width - 1]) {
        const { left, width } = dockLayout(dock(n), px)
        expect(left).toBeGreaterThanOrEqual(0)
        expect(left + width).toBeLessThanOrEqual(SCREEN_W + 1e-6)
      }
    }
  })

  it("shrinks a long Dock to fit the screen", () => {
    const { left, width, slots } = dockLayout(dock(30), null)
    expect(slots[0].size).toBeLessThan(BASE)
    expect(left).toBeGreaterThan(0)
    expect(left + width).toBeLessThan(SCREEN_W)
  })
})
