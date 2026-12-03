import { describe, expect, it } from "vitest"
import { colorName } from "./tools"

describe("colorName", () => {
  it("keeps the VGA names", () => {
    expect(colorName("#000080")).toBe("Navy")
    expect(colorName("#C0C0C0")).toBe("Light gray")
  })

  it("names any other swatch by hue and lightness, never as a hex code", () => {
    expect(colorName("#1f4e9c")).toBe("Dark blue")
    expect(colorName("#7fb2ff")).toBe("Light blue")
    expect(colorName("#8a5a2b")).toBe("Brown")
    expect(colorName("#ffb3c8")).toBe("Pink")
    expect(colorName("#2e7d32")).toBe("Dark green")
    expect(colorName("#f5f5f5")).toBe("White")
    expect(colorName("#3b3b3b")).toBe("Dark gray")
    expect(colorName("#ff9500")).toBe("Orange")
  })

  it("returns anything that is not a colour unchanged", () => {
    expect(colorName("transparent")).toBe("transparent")
  })
})
