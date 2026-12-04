// NeXTSTEP era icons: original drawings in the era's manner, on its four
// greys (black, dark grey, light grey, white) with crisp black outlines and
// light from the top left. Vector, at 48px, reused at 16px from the same
// drawing. None is traced from NeXT's artwork: there is no cube anywhere, the
// Dock's top tile is Yesterdesk's own sun over a desk, and the boot
// computer is our smiling machine.
import type { IconSpec } from "../../engine/types"

export const K = "#000000"
export const D = "#555555"
export const L = "#aaaaaa"
export const W = "#ffffff"

const svg = (body: string, vb = 48, vh = vb) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vh}" shape-rendering="crispEdges">${body}</svg>`
/** Curves and diagonals look better smoothed; boxes stay crisp. */
const smooth = (body: string) => `<g shape-rendering="geometricPrecision">${body}</g>`

const icons: Record<string, IconSpec> = {}

/** Register a drawing at 48px and, from the same drawing, at 16px. */
function both(id: string, art: string, w = 48, h = 48) {
  icons[id] = { svg: art, w, h }
  icons[`${id}-sm`] = { svg: art, w: Math.round((w / 48) * 16), h: Math.round((h / 48) * 16) }
}

/* ------------------------------ folders ------------------------------ */

// A grey folder, tab at the left: the back in dark grey, the front in light
// grey with a white top edge and a dark lower one.
const folderBack = `<path d="M4.5 11.5h14l3 3h22.5v27h-39.5Z" fill="${D}" stroke="${K}"/>`
const folderFront = (inner = "") => `<path d="M4.5 17.5h39.5v24h-39.5Z" fill="${L}" stroke="${K}"/><path d="M5 18.5h38.5M5 18.5v22.5" stroke="${W}"/><path d="M5.5 40.5h38M43.5 19v22" stroke="${D}"/>${inner}`
const FOLDER = svg(`${folderBack}${folderFront()}`)
both("folder", FOLDER)
both(
  "folder-open",
  svg(`${folderBack}<path d="M9.5 21.5h37l-5 20h-37Z" fill="${L}" stroke="${K}" shape-rendering="geometricPrecision"/><path d="M10.2 22.5h35" stroke="${W}"/>`),
)
// The visitor's home, the root of everything here: a folder with a house on it.
const HOME = svg(`${folderBack}${folderFront(`<path d="M17.5 37.5v-7.5l6.5-5.5 6.5 5.5v7.5Z" fill="${W}" stroke="${K}" shape-rendering="geometricPrecision"/><path d="M22.5 37.5v-4.5h3v4.5Z" fill="${D}" stroke="${K}"/>`)}`)
both("drive", HOME)
both("disk", HOME)
both("up-folder", svg(`${folderBack}${folderFront(smooth(`<path d="M24 37V25m-5.5 5.5L24 25l5.5 5.5" fill="none" stroke="${K}" stroke-width="3" stroke-linecap="square"/>`))}`))

/* ------------------------------ documents ------------------------------ */

const page = (inner: string) =>
  svg(`<path d="M10.5 4.5h19l8 8v31h-27Z" fill="${W}" stroke="${K}"/><path d="M38.5 13.5v31h-27" fill="none" stroke="${D}"/>${inner}<path d="M29.5 4.5v8h8" fill="${L}" stroke="${K}"/>`)
const lines = [17, 20, 23, 26, 29, 32, 35, 38].map((y, i) => `<path d="M14 ${y}.5h${[18, 20, 15, 20, 19, 12, 20, 9][i]}" stroke="${D}"/>`).join("")
both("file-text", page(lines))
both("file-unknown", page(""))
both(
  "file-picture",
  page(`<path d="M14.5 18.5h20v18h-20Z" fill="${L}" stroke="${K}"/>${smooth(`<circle cx="29" cy="23.5" r="2.6" fill="${W}" stroke="${K}" stroke-width=".8"/><path d="M15 36v-6c3-3 5.5-3.5 8.5-1s5.5 1.5 7.5-.5 3-1 3.5-.5V36Z" fill="${D}"/>`)}`),
)

/* ------------------------------ the machine ------------------------------ */

both(
  "computer",
  svg(`<path d="M6.5 5.5h35v28h-35Z" fill="${D}" stroke="${K}"/><path d="M7 6h34M7 6v27" stroke="${L}"/><path d="M10.5 9.5h27v20h-27Z" fill="${K}"/><path d="M12 11h11" stroke="${D}"/><path d="M19.5 33.5h9l2 6h-13Z" fill="${D}" stroke="${K}"/><path d="M11.5 39.5h25v3h-25Z" fill="${L}" stroke="${K}"/>`),
)

/* ------------------------------ the Recycler ------------------------------ */

// A black bin with three chasing arrows: the recycling loop is a public
// symbol, drawn here as three plain arrows round a triangle.
const ARROWS = smooth(
  `<g fill="none" stroke="${W}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 22.5l3-5 3 5"/><path d="M30 26.5l2.4 4.5h-5.4"/><path d="M21.6 32h-4.3l2.6-4.6"/><path d="M26.5 19.5l3.5 6"/><path d="M25.5 32h-5"/><path d="M18 30l3-5.5"/></g>`,
)
function bin(full: boolean) {
  const paper = full ? smooth(`<path d="M13 12c1-5 6-7 9-4 2-4 8-4 10 0 3-2 6 0 5 4Z" fill="${W}" stroke="${K}"/><path d="M19 10.5l3 1.5M27 8.5l1 3" stroke="${L}"/>`) : ""
  return svg(
    `${paper}${smooth(`<path d="M10.5 12.5h27l-3 31h-21Z" fill="${D}" stroke="${K}"/><path d="M11.5 13.5h3l2.6 29h-3Z" fill="${L}"/><ellipse cx="24" cy="12.5" rx="13.5" ry="3" fill="${L}" stroke="${K}"/><ellipse cx="24" cy="12.8" rx="11" ry="1.8" fill="${K}"/>`)}${ARROWS}`,
  )
}
both("trash", bin(false))
both("trash-full", bin(true))

/* ------------------------------ applications ------------------------------ */

// Workspace: a filing cabinet, two drawers, a card in each pull.
both(
  "app-workspace",
  svg(`<path d="M10.5 4.5h27v39h-27Z" fill="${L}" stroke="${K}"/><path d="M11 5h26M11 5v38" stroke="${W}"/><path d="M37 5.5v38M11.5 43h26" stroke="${D}"/>${[8, 25]
    .map(
      (y) =>
        `<path d="M13.5 ${y}.5h21v14h-21Z" fill="${L}" stroke="${K}"/><path d="M14 ${y + 1}h20M14 ${y + 1}v13" stroke="${W}"/><path d="M19.5 ${y + 5}.5h9v4h-9Z" fill="${D}" stroke="${K}"/><path d="M21.5 ${y + 6}.5h5v1h-5Z" fill="${W}"/>`,
    )
    .join("")}`),
)
// Edit: a written page and a pen.
both(
  "app-notepad",
  svg(
    `<path d="M8.5 6.5h24v36h-24Z" fill="${W}" stroke="${K}"/><path d="M33.5 7.5v36h-24" fill="none" stroke="${D}"/>${[12, 16, 20, 24, 28, 32]
      .map((y, i) => `<path d="M12 ${y}.5h${[16, 17, 12, 17, 15, 8][i]}" stroke="${D}"/>`)
      .join("")}${smooth(`<path d="M41 9.5 44.5 13 26 31.5l-5 1.5 1.5-5Z" fill="${K}" stroke="${K}" stroke-linejoin="round"/><path d="M40 11 42.8 13.8" stroke="${L}" stroke-width="1.4"/><path d="M22.5 28l3.5 3.5" stroke="${W}"/>`)}`,
  ),
)
// Paint: a palette with its wells, and a brush across it.
both(
  "app-paint",
  svg(
    smooth(
      `<path d="M24 7c11 0 19.5 6.6 19.5 15.2 0 6.8-5.3 7.6-9.5 6.3-3.3-1-5.2 1.2-4.2 4.3 1.3 4-.6 7.7-6.8 7.7C12.2 40.5 4.5 33 4.5 23.8 4.5 14 13 7 24 7Z" fill="${L}" stroke="${K}"/><path d="M9 21c1.5-6 7.5-10.5 15-10.5" fill="none" stroke="${W}" stroke-width="1.4"/><circle cx="14" cy="20" r="3.2" fill="${K}"/><circle cx="21.5" cy="14.5" r="3.2" fill="${W}" stroke="${K}"/><circle cx="30.5" cy="14.5" r="3.2" fill="${D}" stroke="${K}"/><circle cx="13.5" cy="29.5" r="3.2" fill="${D}" stroke="${K}"/><ellipse cx="24" cy="31" rx="3.4" ry="2.6" fill="${W}" stroke="${K}"/><path d="M45 40.5 33.5 26.5" stroke="${K}" stroke-width="3.2" stroke-linecap="round"/><path d="M33 26c-2.6-3.2-5.8-3-6.6-.8-.6 1.7 1.2 2.4 1.4 4.3 2.6.6 4.6-.7 5.2-3.5Z" fill="${K}"/>`,
    ),
  ),
)
// The puzzle: eight raised tiles on a dark tray, one place empty.
both(
  "app-puzzle",
  svg(
    `<path d="M5.5 5.5h37v37h-37Z" fill="${D}" stroke="${K}"/>${Array.from({ length: 8 }, (_, i) => {
      const x = 8 + (i % 3) * 11
      const y = 8 + Math.floor(i / 3) * 11
      return `<path d="M${x}.5 ${y}.5h9v9h-9Z" fill="${L}" stroke="${K}"/><path d="M${x + 1} ${y + 1}h8M${x + 1} ${y + 1}v8" stroke="${W}"/>`
    }).join("")}`,
  ),
)
// Preferences: a panel of three sliders and a dial.
const PREFS = svg(
  `<path d="M5.5 8.5h37v31h-37Z" fill="${L}" stroke="${K}"/><path d="M6 9h36M6 9v30" stroke="${W}"/><path d="M42 9.5v30M6.5 39h35.5" stroke="${D}"/>${[12, 19, 26]
    .map((x, i) => `<path d="M${x}.5 13.5h2v22h-2Z" fill="${K}"/><path d="M${x - 2}.5 ${[18, 27, 22][i]}.5h7v4h-7Z" fill="${W}" stroke="${K}"/>`)
    .join("")}${smooth(`<circle cx="35" cy="24" r="5.5" fill="${W}" stroke="${K}"/><path d="M35 24l3-3.2" stroke="${K}" stroke-width="1.6" stroke-linecap="round"/>`)}`,
)
both("control-panel", PREFS)
both("display", PREFS)

/* ------------------------------ help and alerts ------------------------------ */

const disc = (glyph: string) => svg(smooth(`<circle cx="24" cy="24" r="18.5" fill="${L}" stroke="${K}"/><path d="M11 17a15 15 0 0 1 13-8.5" fill="none" stroke="${W}" stroke-width="1.6"/>${glyph}`))
const QUESTION = `<path d="M18.6 19a5.6 5.6 0 1 1 8 5.1c-1.8.9-2.6 2-2.6 3.8v1.4" fill="none" stroke="${K}" stroke-width="3.6" stroke-linecap="square"/><path d="M22 32.5h4v4h-4Z" fill="${K}"/>`
const INFO = `<path d="M22 12.5h4v4h-4Z" fill="${K}"/><path d="M20.5 21.5h4.5v13M20 34.5h9" fill="none" stroke="${K}" stroke-width="3.4" stroke-linejoin="miter"/>`
both("help", disc(QUESTION))
both("dlg-question", disc(QUESTION))
both("dlg-info", disc(INFO))
both(
  "dlg-warning",
  svg(smooth(`<path d="M24 5 43.5 41.5h-39Z" fill="${W}" stroke="${K}" stroke-width="1.2" stroke-linejoin="round"/><path d="M24 9.5 39.6 39H8.4Z" fill="${L}"/><path d="M24 17v12" stroke="${K}" stroke-width="4"/><path d="M22 32.5h4v4h-4Z" fill="${K}"/>`)),
)
both(
  "dlg-error",
  svg(smooth(`<path d="M17 5.5h14L42.5 17v14L31 42.5H17L5.5 31V17Z" fill="${K}"/><path d="M17.8 7.5h12.4l10.3 10.3v12.4L30.2 40.5H17.8L7.5 30.2V17.8Z" fill="${D}" stroke="${W}"/><path d="m17.5 17.5 13 13m0-13-13 13" stroke="${W}" stroke-width="4"/>`)),
)

/* ------------------------------ marks and glyphs ------------------------------ */

// Yesterdesk's own mark, a low sun over a desk, on the black tile at the
// top of the Dock: the place the era kept for its maker's mark.
icons["sys-mark"] = {
  svg: svg(
    smooth(
      `<path d="M13 27a11 11 0 0 1 22 0Z" fill="${L}" stroke="${W}" stroke-width="1.2"/><path d="M24 9.5v4M12.3 14.3l2.8 2.8M35.7 14.3l-2.8 2.8M7.5 25.5h3.5M37 25.5h3.5" stroke="${L}" stroke-width="2" stroke-linecap="round"/><path d="M5 30h38" stroke="${W}" stroke-width="2.6" stroke-linecap="round"/><path d="M9 32v9M39 32v9M25 32h10v5H25Z" fill="none" stroke="${W}" stroke-width="2" stroke-linejoin="round"/>`,
    ),
  ),
  w: 48,
  h: 48,
}
const speaker = (on: boolean) =>
  svg(
    `<path d="M2 6h3l4-3.5v11L5 10H2Z" fill="${K}"/>${smooth(on ? `<path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.5a6.3 6.3 0 0 1 0 9" fill="none" stroke="${K}" stroke-width="1.3" stroke-linecap="round"/>` : `<path d="m11 6 4 4m0-4-4 4" stroke="${K}" stroke-width="1.3" stroke-linecap="round"/>`)}`,
    16,
  )
icons.speaker = { svg: speaker(true), w: 16, h: 16 }
icons["speaker-off"] = { svg: speaker(false), w: 16, h: 16 }

/* ------------------------------ the boot computer ------------------------------ */

// Our smiling machine, the same character as the other eras' boot screens,
// here in the era's greys: a dark case, round eyes and an open grin.
icons["boot-face"] = {
  svg: svg(
    `<path d="M14.5 6.5h67v84h-67Z" fill="${D}" stroke="${K}"/><path d="M15 7h66M15 7v83" stroke="${L}"/><path d="M22.5 14.5h51v40h-51Z" fill="${L}" stroke="${K}"/><path d="M23 15h50M23 15v39" stroke="${W}"/>${smooth(`<circle cx="38" cy="30" r="3.6" fill="${K}"/><circle cx="58" cy="30" r="3.6" fill="${K}"/><path d="M36 40c4 6 20 6 24 0" fill="none" stroke="${K}" stroke-width="3" stroke-linecap="round"/>`)}<path d="M50.5 66.5h22v3h-22Z" fill="${K}"/><path d="M26.5 90.5h43l4 14h-51Z" fill="${D}" stroke="${K}"/>`,
    96,
    114,
  ),
  w: 96,
  h: 114,
}

/* ------------------------------ Paint's tools ------------------------------ */

const tool = (body: string) => ({ svg: svg(body, 16), w: 16, h: 16 })
const TOOLS: Record<string, string> = {
  select: `<path d="M2.5 3.5h11v9h-11Z" fill="none" stroke="${K}" stroke-dasharray="2 1"/>`,
  eraser: smooth(`<path d="m2.5 10.5 6-6.5 5 4.5-5.5 6H5Z" fill="${W}" stroke="${K}" stroke-linejoin="round"/><path d="m5.5 7.5 5 4.5" stroke="${K}"/>`),
  fill: smooth(`<path d="m2.5 8 5.5-5 5 5-5.5 5Z" fill="${L}" stroke="${K}" stroke-linejoin="round"/><path d="M13 8.5c1.5 2 1.8 3.5.6 4.5" fill="none" stroke="${K}" stroke-width="1.6" stroke-linecap="round"/>`),
  picker: smooth(`<path d="m3 13 7-7" stroke="${K}" stroke-width="1.6" stroke-linecap="round"/><path d="m9 4 3-1.5L13.5 4 12 7Z" fill="${K}"/><path d="M2.5 13.5 4 12" stroke="${D}" stroke-width="2" stroke-linecap="round"/>`),
  pencil: smooth(`<path d="m3 13 1-3.2 7.5-7.5 2.2 2.2-7.5 7.5Z" fill="${L}" stroke="${K}" stroke-linejoin="round"/><path d="m3 13 1-3.2 2.2 2.2Z" fill="${K}"/>`),
  brush: smooth(`<path d="m8.5 7.5 5-5" stroke="${D}" stroke-width="2" stroke-linecap="round"/><path d="M8.5 7.5c-3-.5-4.8 1.6-5 4.2-.1 1.2-.8 1.8-1 1.8 2.5.8 6.2.3 7-2.4Z" fill="${K}"/>`),
  spray: smooth(`<rect x="4" y="6" width="6" height="8.5" rx="1.5" fill="${L}" stroke="${K}"/><rect x="5.5" y="3.5" width="3" height="2.5" fill="${K}"/><g fill="${K}"><circle cx="12" cy="3" r=".7"/><circle cx="14" cy="4.5" r=".7"/><circle cx="12.5" cy="6" r=".7"/><circle cx="14.5" cy="7.5" r=".7"/></g>`),
  text: smooth(`<path d="M3.5 13.5 8 2.5l4.5 11M5.2 9.5h5.6" fill="none" stroke="${K}" stroke-width="1.6" stroke-linejoin="round"/>`),
  line: smooth(`<path d="m3 13 10-10" stroke="${K}" stroke-width="1.4" stroke-linecap="round"/>`),
  rect: `<path d="M2.5 3.5h11v9h-11Z" fill="none" stroke="${K}"/>`,
  frect: `<path d="M2.5 3.5h11v9h-11Z" fill="${D}" stroke="${K}"/>`,
  ellipse: smooth(`<ellipse cx="8" cy="8" rx="5.5" ry="4.5" fill="none" stroke="${K}" stroke-width="1.2"/>`),
  fellipse: smooth(`<ellipse cx="8" cy="8" rx="5.5" ry="4.5" fill="${D}" stroke="${K}" stroke-width="1.2"/>`),
  rrect: smooth(`<rect x="2.5" y="3.5" width="11" height="9" rx="3" fill="none" stroke="${K}" stroke-width="1.2"/>`),
}
for (const [t, body] of Object.entries(TOOLS)) icons[`paint-${t}`] = tool(body)

export default icons
