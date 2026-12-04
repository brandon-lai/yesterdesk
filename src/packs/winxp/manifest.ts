import type { PackManifest } from "../../engine/types"
import poster from "./poster.webp"

export default {
  id: "winxp",
  route: "/winxp",
  name: "Windows XP",
  maker: "Microsoft",
  year: 2001,
  tier: 1,
  blurb: "Blue title bars with rounded tops, a green Start button, beige dialogs and a hillside under a bright sky.",
  screen: { w: 1024, h: 768 },
  swatch: { desktop: "#2f6fd0", chrome: "#0054e3" },
  poster,
  // No emulator we could verify runs XP in a browser, so there's no link out for this era.
  load: () => import("./index"),
} satisfies PackManifest
