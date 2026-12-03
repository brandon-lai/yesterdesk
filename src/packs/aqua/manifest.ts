import type { PackManifest } from "../../engine/types"
import poster from "./poster.webp"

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
  poster,
  realThing: { by: "Infinite Mac", url: "https://infinitemac.org/2001/Mac%20OS%20X%2010.0" },
  load: () => import("./index"),
} satisfies PackManifest
