// NeXTSTEP era workspaces: the flat dark grey the era shipped with, two
// other plain greys, and a small 2-bit weave of our own repeated across the
// screen. No NeXT image is used.
import { Px, svgUrl } from "../../engine/pixelart"
import type { WallpaperDef } from "../../engine/types"
import { D, K, L, W } from "./icons"

/** An 8x8 basket weave in the four greys, lit from the top left. */
function weave(): string {
  const p = new Px(8, 8)
  p.rect(0, 0, 8, 8, D)
  p.rect(0, 0, 4, 4, L)
  p.rect(4, 4, 4, 4, L)
  for (const [x, y] of [
    [0, 0],
    [4, 4],
  ]) {
    p.hline(x, y, 4, W)
    p.hline(x, y + 3, 4, D)
  }
  for (const [x, y] of [
    [4, 0],
    [0, 4],
  ]) {
    p.vline(x, y, 4, L)
    p.vline(x + 3, y, 4, K)
  }
  return svgUrl(p.svg())
}

export const wallpapers: WallpaperDef[] = [
  { id: "grey", name: "Dark Grey", css: () => D },
  { id: "light", name: "Light Grey", css: () => L },
  { id: "black", name: "Black", css: () => K },
  { id: "weave", name: "Weave", css: () => `${weave()} 0 0 / 16px 16px repeat, ${D}` },
]
