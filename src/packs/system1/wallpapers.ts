// Mac System 1 era desktops: an 8x8 1-bit pattern, which was all the era's
// desktop could be. The 50% gray checker is the default; the rest are our
// own geometric patterns, drawn for Yesterdesk.
import { tileUrl } from "../../engine/pixelart"
import type { WallpaperDef } from "../../engine/types"

const PATTERNS: Record<string, string[]> = {
  Gray: ["#.#.#.#.", ".#.#.#.#", "#.#.#.#.", ".#.#.#.#", "#.#.#.#.", ".#.#.#.#", "#.#.#.#.", ".#.#.#.#"],
  "Light Gray": ["#...#...", "........", "..#...#.", "........", "#...#...", "........", "..#...#.", "........"],
  "Dark Gray": ["###.###.", "#.#.#.#.", ".###.###", "#.#.#.#.", "###.###.", "#.#.#.#.", ".###.###", "#.#.#.#."],
  Weave: ["####....", "...#....", "...#....", "...#....", "....####", "#.......", "#.......", "#......."],
  Scales: ["........", "...##...", "..#..#..", ".#....#.", "#......#", "........", "##....##", "..####.."],
  Ripples: ["#.......", ".#.....#", "..#...#.", "...###..", "........", "...#....", "..#.#...", ".#...#.."],
  Tiles: ["########", "#...#...", "#...#...", "#...#...", "########", "#...#...", "#...#...", "#...#..."],
  Stars: ["........", "...#....", "..###...", "...#....", "........", ".......#", "........", "....#..."],
  White: ["........", "........", "........", "........", "........", "........", "........", "........"],
}

export const wallpapers: WallpaperDef[] = Object.entries(PATTERNS).map(([name, rows]) => ({
  id: `pattern-${name.toLowerCase().replace(/\s+/g, "-")}`,
  name,
  css: () => `${tileUrl(rows, "#000000", "#ffffff")} 0 0 / 8px 8px repeat`,
}))
