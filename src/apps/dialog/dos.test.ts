import { describe, expect, it } from "vitest"
import { dosMatch } from "./dos"

describe("dosMatch", () => {
  it("matches by extension, ignoring case", () => {
    expect(dosMatch("*.txt", "README.TXT")).toBe(true)
    expect(dosMatch("*.txt", "picture.png")).toBe(false)
  })
  it("lets *.* match names without an extension, as DOS did", () => {
    expect(dosMatch("*.*", "readme")).toBe(true)
    expect(dosMatch("*.txt", "readme")).toBe(false)
  })
  it("takes ? as exactly one character, and ; between patterns", () => {
    expect(dosMatch("note?.txt", "note1.txt")).toBe(true)
    expect(dosMatch("note?.txt", "note12.txt")).toBe(false)
    expect(dosMatch("*.txt;*.png", "art.png")).toBe(true)
  })
  it("treats the period's other legal characters literally", () => {
    expect(dosMatch("(a)+b.txt", "(a)+b.txt")).toBe(true)
    expect(dosMatch("a$b.txt", "aXb.txt")).toBe(false)
  })
})
