import type { PackManifest } from "../../engine/types"
import poster from "./poster.webp"

export default {
  id: "nextstep",
  route: "/nextstep",
  name: "NeXTSTEP",
  maker: "NeXT",
  year: 1989,
  tier: 1,
  blurb: "Four greys on a megapixel screen: menus in a column at the top left, a Dock down the right, and a file browser that reads like a path.",
  screen: { w: 1120, h: 832 },
  swatch: { desktop: "#555555", chrome: "#000000" },
  poster,
  realThing: { by: "Infinite Mac", url: "https://infinitemac.org/1989/NeXTStep%201.0" },
  load: () => import("./index"),
} satisfies PackManifest
