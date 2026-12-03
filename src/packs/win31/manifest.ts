import type { PackManifest } from "../../engine/types"
import poster from "./poster.png"

export default {
  id: "win31",
  route: "/win31",
  name: "Windows 3.1",
  maker: "Microsoft",
  year: 1992,
  tier: 1,
  blurb: "Program Manager's groups and File Manager's tree: Windows as most offices first ran it.",
  screen: { w: 640, h: 480 },
  swatch: { desktop: "#c0c0c0", chrome: "#000080" },
  poster,
  realThing: { by: "v86", url: "https://copy.sh/v86/?profile=windows31" },
  load: () => import("./index"),
} satisfies PackManifest
