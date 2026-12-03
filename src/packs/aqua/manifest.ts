import type { PackManifest } from "../../engine/types"

export default {
  id: "macosx",
  route: "/macosx",
  name: "Mac OS X",
  maker: "Apple",
  year: 2001,
  tier: 1,
  blurb: "Gel buttons, pinstripes and a Dock that swells under the pointer: Unix underneath, candy on top.",
  screen: { w: 1024, h: 768 },
  swatch: { desktop: "#3a6fb5", chrome: "#e8e8e8" },
  load: () => import("./index"),
} satisfies PackManifest
