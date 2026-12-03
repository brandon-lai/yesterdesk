import type { PackManifest } from "../../engine/types"

export default {
  id: "system1",
  route: "/system1",
  name: "Mac System 1",
  maker: "Apple",
  year: 1984,
  tier: 1,
  blurb: "One menu bar, a trash can and a pointer, in black and white: the desktop made friendly.",
  screen: { w: 512, h: 342 },
  swatch: { desktop: "#808080", chrome: "#ffffff" },
  realThing: { by: "Infinite Mac", url: "https://infinitemac.org/1984/System%201.0" },
  load: () => import("./index"),
} satisfies PackManifest
