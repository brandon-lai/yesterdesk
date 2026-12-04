// Windows XP era wallpapers, generated here: a green hillside under a vivid
// sky (the era's look, not its photograph), the same hills at golden hour,
// an open sky, and the plain blue desktop. No Microsoft image is used, and
// none is named after one.
import { clouds, hills, pictureUrl } from "../../engine/procedural"
import type { WallpaperDef } from "../../engine/types"

export const XP_BLUE = "#004e98"

export const wallpapers: WallpaperDef[] = [
  {
    id: "hillside",
    name: "Hillside",
    heavy: true,
    css: async ({ w, h }) =>
      `url("${await pictureUrl(`xp-hillside-${w}x${h}`, () =>
        hills(w, h, {
          seed: 7,
          sky: [
            [18, 92, 214],
            [150, 200, 248],
          ],
          cloudCover: 0.5,
          layers: [
            [
              [132, 196, 70],
              [84, 156, 44],
            ],
            [
              [104, 184, 40],
              [46, 128, 22],
            ],
          ],
        }),
      )}") center / cover no-repeat, ${XP_BLUE}`,
  },
  {
    id: "prairie",
    name: "Prairie",
    heavy: true,
    css: async ({ w, h }) =>
      `url("${await pictureUrl(`xp-prairie-${w}x${h}`, () =>
        hills(w, h, {
          seed: 12,
          sky: [
            [46, 84, 168],
            [246, 186, 120],
          ],
          cloudCover: 0.3,
          layers: [
            [
              [214, 176, 96],
              [168, 126, 56],
            ],
            [
              [196, 150, 66],
              [128, 88, 30],
            ],
          ],
        }),
      )}") center / cover no-repeat, ${XP_BLUE}`,
  },
  {
    id: "open-sky",
    name: "Open Sky",
    heavy: true,
    css: async ({ w, h }) => `url("${await pictureUrl(`xp-sky-${w}x${h}`, () => clouds(w, h, { seed: 31, cover: 0.5, top: [10, 70, 196], bottom: [128, 186, 246] }))}") center / cover no-repeat, ${XP_BLUE}`,
  },
  { id: "none", name: "(None)", css: () => XP_BLUE },
]
