// Windows 3.1 era desktops: the plain silver of the default colours, original
// 8x8 patterns drawn in black over it (Control Panel's Pattern list worked
// that way), and two small 16-colour tiles of our own repeated across the
// screen, as the era's wallpapers were. No Microsoft bitmap is used.
import { Px, svgUrl, tileUrl } from "../../engine/pixelart"
import type { WallpaperDef } from "../../engine/types"

export const SILVER = "#c0c0c0"

const PATTERNS: Record<string, string[]> = {
  Pebbles: ["........", ".##.....", ".##...#.", "......##", "..#.....", ".......#", "#...##..", "....##.."],
  Herringbone: ["#...#...", ".#...#..", "..#...#.", "...#...#", "..#...#.", ".#...#..", "#...#...", "........"],
  Scales: ["..###...", ".#...#..", "#.....#.", "#.....#.", "...#....", "..#.#...", ".#...#..", "#.....##"],
  Ladder: ["#......#", "#......#", "########", "#......#", "#......#", "#......#", "########", "#......#"],
  Stitch: ["##......", "..##....", "....##..", "......##", "......##", "....##..", "..##....", "##......"],
}

/** A 16x16 tile of four terracotta squares in grey grout, lit from the top left. */
function terracotta(): string {
  const p = new Px(16, 16)
  p.rect(0, 0, 16, 16, "#808080")
  for (const [x, y] of [
    [0, 0],
    [8, 0],
    [0, 8],
    [8, 8],
  ]) {
    p.rect(x, y, 7, 7, "#800000")
    p.hline(x, y, 7, "#ff0000").vline(x, y, 7, "#ff0000")
  }
  return svgUrl(p.svg())
}

/** A 16x16 tile of woven teal and navy bands. */
function weave(): string {
  const p = new Px(16, 16)
  p.rect(0, 0, 16, 16, "#000080")
  for (let i = 0; i < 2; i++) {
    p.rect(i * 8, 0, 8, 8, i ? "#008080" : "#000080")
    p.rect(i * 8, 8, 8, 8, i ? "#000080" : "#008080")
  }
  for (let y = 1; y < 8; y += 2) p.hline(0, y, 7, "#00ffff").hline(8, y + 8, 7, "#00ffff")
  for (let x = 9; x < 16; x += 2) p.vline(x, 1, 6, "#0000ff")
  for (let x = 1; x < 8; x += 2) p.vline(x, 9, 6, "#0000ff")
  return svgUrl(p.svg())
}

export const wallpapers: WallpaperDef[] = [
  { id: "none", name: "(None)", css: () => SILVER },
  ...Object.entries(PATTERNS).map(([name, rows]) => ({
    id: `pattern-${name.toLowerCase()}`,
    name,
    css: () => `${tileUrl(rows, "#000000")} 0 0 / 8px 8px repeat, ${SILVER}`,
  })),
  { id: "terracotta", name: "Terracotta", css: () => `${terracotta()} 0 0 / 16px 16px repeat, ${SILVER}` },
  { id: "weave", name: "Weave", css: () => `${weave()} 0 0 / 16px 16px repeat, ${SILVER}` },
]
