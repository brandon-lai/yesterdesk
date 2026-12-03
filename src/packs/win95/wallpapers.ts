// Windows 95 era wallpapers: the plain teal desktop, original 8x8 patterns
// drawn in black over it (the way the era's patterns worked), and two
// generated pictures in the 256-colour look. No Microsoft bitmap is used.
import { tileUrl } from "../../engine/pixelart"
import { clouds, hills, pictureUrl } from "../../engine/procedural"
import type { WallpaperDef } from "../../engine/types"

export const TEAL = "#008080"

const PATTERNS: Record<string, string[]> = {
  Lattice: ["#.......", ".#.....#", "..#...#.", "...#.#..", "....#...", "...#.#..", "..#...#.", ".#.....#"],
  Bricks: ["########", "#.......", "#.......", "#.......", "########", "....#...", "....#...", "....#..."],
  Seeds: ["........", "..#.....", "........", "......#.", "........", "....#...", ".#......", "........"],
  Diamonds: ["...#....", "..#.#...", ".#...#..", "#.....#.", ".#...#..", "..#.#...", "...#....", "........"],
  Weft: ["###.....", "...#....", "...#....", "...#....", "....###.", ".......#", ".......#", ".......#"],
  Steps: ["####....", "...#....", "...#....", "...####.", "......#.", "......#.", "#.....##", "#......."],
}

export const wallpapers: WallpaperDef[] = [
  { id: "none", name: "(None)", css: () => TEAL },
  ...Object.entries(PATTERNS).map(([name, rows]) => ({
    id: `pattern-${name.toLowerCase()}`,
    name,
    css: () => `${tileUrl(rows, "#000000")} 0 0 / 8px 8px repeat, ${TEAL}`,
  })),
  {
    id: "cumulus",
    name: "Cumulus",
    heavy: true,
    css: async ({ w, h }) => `url("${await pictureUrl(`w95-cumulus-${w}x${h}`, () => clouds(w, h, { seed: 9, cover: 0.6, levels: 6 }))}") center / cover no-repeat, ${TEAL}`,
  },
  {
    id: "meadow",
    name: "Meadow",
    heavy: true,
    css: async ({ w, h }) => `url("${await pictureUrl(`w95-meadow-${w}x${h}`, () => hills(w, h, { seed: 4, levels: 6 }))}") center / cover no-repeat, ${TEAL}`,
  },
]

/** The boot and shutdown splash sky: low resolution, stretched, as the era's splash was. */
export const splashSky = () => pictureUrl("w95-splash-320x240", () => clouds(320, 240, { seed: 21, cover: 0.62, levels: 6, top: [8, 40, 168], bottom: [96, 150, 232] }))
