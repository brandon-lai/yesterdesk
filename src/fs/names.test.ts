import { describe, expect, it } from "vitest"
import { checkNewName, displayName, extOf, kindFromName, shortName, sniff, uniqueName } from "./names"
import { atkinson, fitsPalette, ONE_BIT, quantize, samePixels, VGA16, type Pixels } from "./pixels"

describe("names across eras", () => {
  it("keeps the canonical extension and hides known ones where the era does", () => {
    expect(displayName("Letter to Mum.txt", "hide-known", "mac")).toBe("Letter to Mum")
    expect(displayName("Letter to Mum.txt", "hide-known", "win")).toBe("Letter to Mum")
    expect(displayName("Letter to Mum.txt", "show", "next")).toBe("Letter to Mum.txt")
    expect(displayName("notes.md", "hide-known", "win")).toBe("notes.md")
  })

  it("Windows shows characters it can't hold as underscores", () => {
    expect(displayName('What? "Really".txt', "hide-known", "win")).toBe("What_ _Really_")
    expect(displayName("Q: why.txt", "hide-known", "mac")).toBe("Q- why")
  })

  it("Windows 3.1 shows long names as stable 8.3 aliases", () => {
    const sibs = ["Letter to Mum.txt", "Letter to Dad.txt", "README.TXT", "a.txt"]
    expect(displayName("README.TXT", "8.3", "win", sibs)).toBe("readme.txt")
    expect(displayName("a.txt", "8.3", "win", sibs)).toBe("a.txt")
    // Sorted siblings decide the number: Dad sorts before Mum.
    expect(shortName("Letter to Dad.txt", sibs)).toBe("LETTER~1.TXT")
    expect(shortName("Letter to Mum.txt", sibs)).toBe("LETTER~2.TXT")
    expect(shortName("Holiday picture.jpeg", [])).toBe("HOLIDA~1.JPE")
    expect(shortName("Untitled", [])).toBe("UNTITLED")
    expect(shortName("Untitled folder", [])).toBe("UNTITL~1")
  })

  it("a Mac file with no extension is sniffed", () => {
    expect(kindFromName("Shopping list")).toBe("unknown")
    expect(sniff(new TextEncoder().encode("eggs\nmilk\n"))).toBe("text")
    expect(sniff(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))).toBe("picture")
    expect(sniff(new Uint8Array([1, 2, 3, 0, 4]))).toBe("unknown")
  })

  it("saving adds the kind's extension so the file opens in every era", () => {
    expect(checkNewName("Shopping list", "text", "hide-known", "mac")).toEqual({ ok: true, name: "Shopping list.txt" })
    expect(checkNewName("sketch", "picture", "hide-known", "win")).toEqual({ ok: true, name: "sketch.png" })
    expect(checkNewName("notes.md", "text", "hide-known", "win")).toEqual({ ok: true, name: "notes.md" })
  })

  it("each era refuses what it couldn't store", () => {
    expect(checkNewName("a:b", "text", "hide-known", "mac").reason).toBe("illegal")
    expect(checkNewName("a?b", "text", "hide-known", "win").reason).toBe("illegal")
    expect(checkNewName("a?b", "text", "show", "next").ok).toBe(true)
    expect(checkNewName("con", "text", "hide-known", "win").reason).toBe("reserved")
    expect(checkNewName("a/b", "text", "show", "next").reason).toBe("illegal")
    expect(checkNewName("   ", "text", "show", "next").reason).toBe("empty")
    expect(checkNewName("x".repeat(64), "unknown", "hide-known", "mac").reason).toBe("too-long")
  })

  it("Windows 3.1 wants 8.3 names and stores them in lower case", () => {
    expect(checkNewName("LETTER", "text", "8.3", "win")).toEqual({ ok: true, name: "letter.txt" })
    expect(checkNewName("A long name", "text", "8.3", "win").reason).toBe("too-long")
  })

  it("finds the next free name in each dialect", () => {
    expect(uniqueName("New Folder", ["New Folder"], "win")).toBe("New Folder (2)")
    expect(uniqueName("untitled folder", ["untitled folder", "untitled folder 2"], "mac")).toBe("untitled folder 3")
    expect(uniqueName("Untitled.txt", ["untitled.txt"], "win")).toBe("Untitled (2).txt")
    expect(extOf(".hidden")).toBe("")
  })
})

const px = (w: number, h: number, fill: (x: number, y: number) => [number, number, number]): Pixels => {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fill(x, y)
      data.set([r, g, b, 255], (y * w + x) * 4)
    }
  return { width: w, height: h, data }
}

describe("pictures across eras", () => {
  it("a 1-bit System 1 painting survives Windows 95's 16 colours and back, exactly", () => {
    const mac = px(32, 20, (x, y) => ((x ^ y) & 1 ? [0, 0, 0] : [255, 255, 255]))
    expect(fitsPalette(mac, ONE_BIT)).toBe(true)
    const inWin95 = quantize(mac, VGA16, "bayer")
    expect(samePixels(inWin95, mac)).toBe(true)
    const backInMac = quantize(inWin95, ONE_BIT, "atkinson")
    expect(samePixels(backInMac, mac)).toBe(true)
  })

  it("a 16-colour painting is dithered to black and white in System 1", () => {
    const win = px(16, 16, () => [128, 128, 128])
    expect(fitsPalette(win, VGA16)).toBe(true)
    expect(fitsPalette(win, ONE_BIT)).toBe(false)
    const mac = atkinson(win)
    expect(fitsPalette(mac, ONE_BIT)).toBe(true)
    let black = 0
    for (let i = 0; i < mac.data.length; i += 4) if (mac.data[i] === 0) black++
    // Mid grey dithers to a mix, not a flat fill.
    expect(black).toBeGreaterThan(64)
    expect(black).toBeLessThan(192)
  })

  it("full colour maps into the 16 VGA colours", () => {
    const aqua = px(8, 8, (x) => [x * 32, 100, 200])
    const win = quantize(aqua, VGA16, "bayer")
    expect(fitsPalette(win, VGA16)).toBe(true)
  })
})
