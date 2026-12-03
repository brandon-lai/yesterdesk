import type { PackManifest } from "../../engine/types"
import poster from "./poster.png"

export default {
  id: "win95",
  route: "/win95",
  name: "Windows 95",
  maker: "Microsoft",
  year: 1995,
  tier: 1,
  blurb: "The Start button and the taskbar: the desktop most people learned on.",
  screen: { w: 640, h: 480 },
  swatch: { desktop: "#008080", chrome: "#c0c0c0" },
  poster,
  realThing: { by: "v86", url: "https://copy.sh/v86/?profile=windows95" },
  load: () => import("./index"),
} satisfies PackManifest
