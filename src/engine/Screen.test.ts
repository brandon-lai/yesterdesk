import { describe, expect, it } from "vitest"
import { fitScreen } from "./Screen"

describe("fitScreen", () => {
  it("scales up by whole device pixels and stays sharp", () => {
    expect(fitScreen(1440, 856, 512, 342, 1, false)).toMatchObject({ k: 2, sharp: true })
    expect(fitScreen(1440, 856, 640, 480, 2, false)).toMatchObject({ k: 1.5, sharp: true })
  })

  it("goes soft when a screen pixel covers part of a device pixel", () => {
    // A phone: 390 wide at DPR 3 puts 2.28 device pixels under each of System 1's.
    expect(fitScreen(390, 700, 512, 342, 3, false).sharp).toBe(false)
    // Fill trades whole pixels for size.
    expect(fitScreen(1440, 856, 640, 480, 1, true).sharp).toBe(false)
    // 1× forced on a 125% display.
    expect(fitScreen(800, 600, 640, 480, 1.25, false)).toMatchObject({ k: 1, sharp: false })
  })

  it("stays sharp when a scale-down lands on whole device pixels", () => {
    expect(fitScreen(512, 400, 1024, 768, 2, false)).toMatchObject({ k: 0.5, sharp: true })
  })
})
