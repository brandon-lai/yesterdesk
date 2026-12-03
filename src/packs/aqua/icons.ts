// Mac OS X era icons: original vector drawings in the Aqua manner (soft
// gradients, gel highlights, translucent blue folders) at 48px, reused at
// 16px from the same drawing. None is traced from Apple's artwork: the
// Finder tile is a folder under a magnifier, the menu mark is Yesterdesk's
// own sun over a desk, and the boot computer is our smiling machine.
import type { IconSpec } from "../../engine/types"

const svg = (body: string, defs = "", vb = 48) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}">${defs ? `<defs>${defs}</defs>` : ""}${body}</svg>`

/** A vertical (or angled) linear gradient. Stops are [offset, colour, opacity?]. */
const lg = (id: string, stops: [number, string, number?][], x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`).join("")}</linearGradient>`
const rg = (id: string, stops: [number, string, number?][], cx = 0.5, cy = 0.5, r = 0.5) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`).join("")}</radialGradient>`

const shadow = (cx = 24, cy = 43, rx = 18, ry = 2.6) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#sh)"/>`
const SH = rg("sh", [
  [0, "#000", 0.32],
  [1, "#000", 0],
])

const icons: Record<string, IconSpec> = {}

/** Register a drawing at 48px and, from the same drawing, at 16px. */
function both(id: string, art: string, w = 48, h = 48) {
  icons[id] = { svg: art, w, h }
  icons[`${id}-sm`] = { svg: art, w: Math.round((w / 48) * 16), h: Math.round((h / 48) * 16) }
}

/* ------------------------------ folders ------------------------------ */

const FOLDER_DEFS =
  SH +
  lg("fb", [
    [0, "#a6c9f1"],
    [1, "#5d8fd6"],
  ]) +
  lg("ff", [
    [0, "#d7e9fc"],
    [0.45, "#acd0f6"],
    [1, "#78a9e6"],
  ])
const folderBack = `<path d="M4.5 11.5a2 2 0 0 1 2-2h11l3 3h21a2 2 0 0 1 2 2V39a2 2 0 0 1-2 2h-35a2 2 0 0 1-2-2Z" fill="url(#fb)" stroke="#3d6db0"/>`
both("folder", svg(`${shadow()}${folderBack}<path d="M4.5 17.5h39V39a2 2 0 0 1-2 2h-35a2 2 0 0 1-2-2Z" fill="url(#ff)" stroke="#4877bd"/><path d="M5.5 18.6h37" stroke="#fff" stroke-opacity=".85"/><path d="M8 37.5h32" stroke="#4877bd" stroke-opacity=".25"/>`, FOLDER_DEFS))
both("folder-open", svg(`${shadow()}${folderBack}<path d="M8.5 20.5h38l-4 18.5a2 2 0 0 1-2 1.6h-34.5a1.5 1.5 0 0 1-1.5-1.9Z" fill="url(#ff)" stroke="#4877bd"/><path d="M9.6 21.6h35.6" stroke="#fff" stroke-opacity=".85"/>`, FOLDER_DEFS))

/* ------------------------------ documents ------------------------------ */

const PAGE_DEFS =
  SH +
  lg("pg", [
    [0, "#ffffff"],
    [1, "#e9edf2"],
  ]) +
  lg("ear", [
    [0, "#f6f8fb"],
    [1, "#cfd6df"],
  ])
const page = (inner: string) =>
  svg(`${shadow(24, 44, 14, 2.2)}<path d="M10.5 4.5h18.5l8.5 8.5v30.5h-27Z" fill="url(#pg)" stroke="#8b929c"/>${inner}<path d="M29 4.5v8.5h8.5" fill="url(#ear)" stroke="#8b929c" stroke-linejoin="round"/>`, PAGE_DEFS)
const textLines = [18, 21.5, 25, 28.5, 32, 35.5, 39]
  .map((y, i) => `<path d="M14.5 ${y}h${[19, 17, 19, 12, 18, 19, 9][i]}" stroke="#97a1ae" stroke-width="1.3"/>`)
  .join("")
both("file-text", page(textLines))
both("file-unknown", page(""))
both(
  "file-picture",
  svg(
    `${shadow(24, 44, 14, 2.2)}<path d="M10.5 4.5h18.5l8.5 8.5v30.5h-27Z" fill="url(#pg)" stroke="#8b929c"/><rect x="13.5" y="17.5" width="21" height="19" fill="url(#sky)" stroke="#6e7783"/><circle cx="29" cy="22.5" r="2.6" fill="#ffd94a"/><path d="M14 36v-6.5c3-3.2 5.5-3.8 8.5-1.2s5.5 1.6 7.5-.6 3.6-1.2 4.5-.2V36Z" fill="url(#hill)"/><path d="M29 4.5v8.5h8.5" fill="url(#ear)" stroke="#8b929c" stroke-linejoin="round"/>`,
    PAGE_DEFS +
      lg("sky", [
        [0, "#3f86e0"],
        [1, "#b5d8fa"],
      ]) +
      lg("hill", [
        [0, "#79c95a"],
        [1, "#2f8a2c"],
      ]),
  ),
)

/* ------------------------------ the disk and the computer ------------------------------ */

const DRIVE = svg(
  `${shadow(24, 37.5, 20, 2.4)}<path d="M5 19 10.5 11.5h27L43 19Z" fill="url(#top)" stroke="#7b848f" stroke-linejoin="round"/><rect x="5" y="19" width="38" height="16" rx="1.6" fill="url(#front)" stroke="#68717c"/><path d="M6 20.2h36" stroke="#fff" stroke-opacity=".9"/><path d="M9 30.5h18" stroke="#6d7782" stroke-width="1.4" stroke-linecap="round"/><circle cx="37.5" cy="27" r="1.7" fill="url(#led)" stroke="#2f7d33" stroke-width=".6"/>`,
  SH +
    lg("top", [
      [0, "#fbfcfd"],
      [1, "#d1d7de"],
    ]) +
    lg("front", [
      [0, "#e6eaee"],
      [0.5, "#c2c9d1"],
      [1, "#98a1ac"],
    ]) +
    rg(
      "led",
      [
        [0, "#d7ffd2"],
        [1, "#45c43f"],
      ],
      0.35,
      0.35,
      0.7,
    ),
)
both("drive", DRIVE)
both("disk", DRIVE)

const MONITOR_DEFS =
  SH +
  lg("bz", [
    [0, "#f3f5f7"],
    [1, "#c3c9d0"],
  ]) +
  lg("st", [
    [0, "#d9dee3"],
    [1, "#9ba4ae"],
  ])
const monitor = (screen: string, screenDefs: string) =>
  svg(
    `${shadow(24, 44, 13, 2)}<path d="M19.5 34.5h9l2 7.5h-13Z" fill="url(#st)" stroke="#7b848f" stroke-linejoin="round"/><ellipse cx="24" cy="42.2" rx="9.5" ry="1.6" fill="url(#st)" stroke="#7b848f"/><rect x="4.5" y="5.5" width="39" height="29" rx="3" fill="url(#bz)" stroke="#78818c"/><rect x="8" y="9" width="32" height="22" rx="1" fill="#1c2b44"/>${screen}<path d="M8 9h32v8C30 15 18 17 8 22Z" fill="#fff" fill-opacity=".16"/>`,
    MONITOR_DEFS + screenDefs,
  )
both(
  "computer",
  monitor(`<rect x="8.5" y="9.5" width="31" height="21" fill="url(#scr)"/>`, lg("scr", [
    [0, "#2b66c4"],
    [1, "#8fc0f2"],
  ])),
)
both(
  "display",
  monitor(
    `<rect x="8.5" y="9.5" width="31" height="21" fill="url(#scr)"/><path d="M8.5 25c8-6 15-1 31-9v4c-14 7-22 2-31 8Z" fill="#cfe6ff" fill-opacity=".55"/><path d="M8.5 29c10-5 17 0 31-6v2.5c-13 5-21 0-31 5Z" fill="#cfe6ff" fill-opacity=".35"/>`,
    lg("scr", [
      [0, "#0f3a86"],
      [1, "#4d8fdc"],
    ]),
  ),
)

/* ------------------------------ the Trash ------------------------------ */

/** A wire-mesh wastebasket: a translucent tapered tub with a rolled rim. */
function basket(full: boolean) {
  const top = { cx: 24, cy: 11, rx: 15, ry: 4 }
  const bot = { cx: 24, cy: 41, rx: 10.5, ry: 2.8 }
  let mesh = ""
  for (let i = 0; i <= 12; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 12
    const x1 = top.cx + top.rx * Math.sin(a)
    const y1 = top.cy + top.ry * Math.cos(a)
    const x2 = bot.cx + bot.rx * Math.sin(a)
    const y2 = bot.cy + bot.ry * Math.cos(a)
    mesh += `<path d="M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}"/>`
  }
  for (let k = 1; k < 5; k++) {
    const t = k / 5
    const cy = top.cy + (bot.cy - top.cy) * t
    const rx = top.rx + (bot.rx - top.rx) * t
    const ry = top.ry + (bot.ry - top.ry) * t
    mesh += `<path d="M${(24 - rx).toFixed(2)} ${cy.toFixed(2)}A${rx.toFixed(2)} ${ry.toFixed(2)} 0 0 0 ${(24 + rx).toFixed(2)} ${cy.toFixed(2)}"/>`
  }
  const paper = full
    ? // Crumpled paper heaped well above the rim, so "full" reads at Dock size.
      `<path d="M12 12c-1.5-3.5 1-6.5 4.5-6 .5-3.5 4.5-5 7.5-3 2-2.5 7-2 8 1.5 3 0 5 3 3.5 6.5l-.5 1H12Z" fill="url(#pp)" stroke="#7d8794" stroke-linejoin="round"/><path d="M17 7.5c1.5 1 3.2.8 4.4-.4m3.6-1.6c1.8 1.2 4 1 5.2-.6m-6.7-2.3c.3 2 1.6 3.4 3.4 4M30 8.5c1.6-.5 3-.2 4 .8" fill="none" stroke="#98a1ac" stroke-width=".8" stroke-linecap="round"/>`
    : ""
  return svg(
    `${shadow(24, 43, 14, 2.4)}<path d="M9 11 13.5 41a10.5 2.8 0 0 0 21 0L39 11Z" fill="url(#tub)"/>${paper}<g fill="none" stroke="#6f7883" stroke-opacity=".75" stroke-width=".8">${mesh}</g><path d="M13.5 41a10.5 2.8 0 0 0 21 0" fill="none" stroke="#5f6873" stroke-width="1.4"/><ellipse cx="24" cy="11" rx="15" ry="4" fill="${full ? "none" : "url(#in)"}" stroke="url(#rim)" stroke-width="2.2"/><path d="M10.5 10.2c4-2.2 23-2.2 27 0" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width=".8"/>`,
    SH +
      lg(
        "tub",
        [
          [0, "#e8ecf0", 0.8],
          [0.5, "#c3cad2", 0.55],
          [1, "#8e98a3", 0.75],
        ],
        1,
        0,
      ) +
      lg("rim", [
        [0, "#f4f6f8"],
        [1, "#7c8590"],
      ]) +
      lg("in", [
        [0, "#5d6670", 0.5],
        [1, "#b8c0c9", 0.3],
      ]) +
      lg("pp", [
        [0, "#ffffff"],
        [1, "#d9dee4"],
      ]),
  )
}
both("trash", basket(false))
both("trash-full", basket(true))

/* ------------------------------ apps ------------------------------ */

/** A glossy rounded tile in one colour: the base of several app icons. */
const gel = (id: string, a: string, b: string) =>
  lg(id, [
    [0, a],
    [1, b],
  ])
const gloss = `<path d="M7 9a5 5 0 0 1 5-5h24a5 5 0 0 1 5 5v8c-9 3-25 3-34 0Z" fill="#fff" fill-opacity=".38"/>`

both(
  "app-finder",
  svg(
    `${shadow()}<rect x="4.5" y="4.5" width="39" height="37" rx="8" fill="url(#t)" stroke="#1f4f9c"/>${gloss}<path d="M12 18.5a1.5 1.5 0 0 1 1.5-1.5h6l2 2h11a1.5 1.5 0 0 1 1.5 1.5V33a1.5 1.5 0 0 1-1.5 1.5h-19A1.5 1.5 0 0 1 12 33Z" fill="#fff" fill-opacity=".92"/><path d="M12 23h22" stroke="#2a64be" stroke-opacity=".5"/><circle cx="31" cy="30" r="5.4" fill="#d9ecff" fill-opacity=".65" stroke="#163f80" stroke-width="2.2"/><path d="m35 34 5 5" stroke="#163f80" stroke-width="3.2" stroke-linecap="round"/>`,
    SH + gel("t", "#62a3f5", "#1f5cc0"),
  ),
)

both(
  "app-notepad",
  svg(
    `${shadow(24, 44, 15, 2.2)}<path d="M9.5 5.5h25l4 4v34h-29Z" fill="url(#pg)" stroke="#8b929c"/><path d="M15.5 5.5v38" stroke="#e07a7a" stroke-width=".9"/>${[14, 18, 22, 26, 30, 34, 38].map((y) => `<path d="M10 ${y}h28" stroke="#9ec3ea" stroke-width=".8"/>`).join("")}<g transform="rotate(-38 30 30)"><rect x="17" y="27.5" width="21" height="5" rx="1" fill="url(#pencil)" stroke="#a5781c"/><path d="M38 27.5h3l3 2.5-3 2.5h-3Z" fill="#f2d7b0" stroke="#a5781c" stroke-linejoin="round"/><path d="m42.6 29 1.4 1-1.4 1Z" fill="#333"/><rect x="14" y="27.5" width="3" height="5" fill="#e69aa6" stroke="#a5781c"/></g>`,
    SH +
      lg("pg", [
        [0, "#ffffff"],
        [1, "#eef1f5"],
      ]) +
      lg("pencil", [
        [0, "#ffe48a"],
        [1, "#e8a92a"],
      ]),
  ),
)

both(
  "app-paint",
  svg(
    `${shadow()}<path d="M24 7C12 7 4.5 14 4.5 23S11 39 19.5 39c3.5 0 4-2.2 3.5-4.2-.6-2.4.8-4.3 3.5-4.3H32c6.8 0 11.5-3.3 11.5-9C43.5 13.5 35 7 24 7Z" fill="url(#wood)" stroke="#9a6a2e"/><ellipse cx="13.5" cy="27" rx="3.2" ry="2.8" fill="#9a6a2e" fill-opacity=".35"/>${[
      [14, 18, "#e8423a"],
      [21, 13.5, "#f5c330"],
      [29.5, 13.5, "#3ba7e8"],
      [36, 19, "#5cc24e"],
    ]
      .map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="${c}" stroke="#000" stroke-opacity=".25"/><circle cx="${Number(x) - 1}" cy="${Number(y) - 1.2}" r="1.1" fill="#fff" fill-opacity=".6"/>`)
      .join("")}<g transform="rotate(40 33 33)"><rect x="22" y="31" width="18" height="3.4" rx="1.7" fill="#2a4f8f"/><rect x="40" y="30.5" width="3.5" height="4.4" fill="#c9cfd6" stroke="#7b848f" stroke-width=".6"/><path d="M43.5 30.5c3 0 5 1 5 2.2s-2 2.2-5 2.2Z" fill="#e8423a"/></g>`,
    SH +
      lg("wood", [
        [0, "#f7dcaa"],
        [1, "#d8a660"],
      ]),
  ),
)

both(
  "app-puzzle",
  svg(
    `${shadow()}<rect x="5.5" y="5.5" width="37" height="36" rx="6" fill="url(#t)" stroke="#1f4f9c"/>${[0, 1, 2]
      .flatMap((r) => [0, 1, 2].map((c) => [r, c]))
      .filter(([r, c]) => !(r === 2 && c === 2))
      .map(([r, c]) => `<rect x="${9 + c * 10.5}" y="${9 + r * 10.5}" width="9" height="9" rx="2" fill="url(#tile)" stroke="#5e7ea8" stroke-width=".7"/>`)
      .join("")}<rect x="30" y="30" width="9" height="9" rx="2" fill="#163f80" fill-opacity=".5"/>`,
    SH +
      gel("t", "#5d9bec", "#1f5cc0") +
      lg("tile", [
        [0, "#ffffff"],
        [1, "#cfdcec"],
      ]),
  ),
)

/** System Preferences: a plate of sliders. */
both(
  "control-panel",
  svg(
    `${shadow()}<rect x="4.5" y="6.5" width="39" height="34" rx="6" fill="url(#plate)" stroke="#78818c"/>${[15, 23.5, 32]
      .map((y, i) => {
        const k = [17, 30, 22][i]
        return `<path d="M10 ${y}h28" stroke="#6e7782" stroke-width="2.2" stroke-linecap="round"/><path d="M10 ${y}h${k - 10}" stroke="#3a7ad8" stroke-width="2.2" stroke-linecap="round"/><circle cx="${k}" cy="${y}" r="3.6" fill="url(#knob)" stroke="#5c6570"/>`
      })
      .join("")}`,
    SH +
      lg("plate", [
        [0, "#f6f7f9"],
        [1, "#c6ccd3"],
      ]) +
      rg(
        "knob",
        [
          [0, "#ffffff"],
          [1, "#c2c9d1"],
        ],
        0.4,
        0.35,
        0.7,
      ),
  ),
)

/* ------------------------------ round badges: help and alerts ------------------------------ */

const BADGE = (a: string, b: string, rim: string) =>
  SH +
  rg(
    "bd",
    [
      [0, a],
      [1, b],
    ],
    0.5,
    0.75,
    0.75,
  ) +
  `<linearGradient id="hl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><style>.rim{stroke:${rim}}</style>`
const badge = (glyph: string, a: string, b: string, rim: string) =>
  svg(`${shadow(24, 44, 15, 2.2)}<circle cx="24" cy="24" r="18.5" fill="url(#bd)" class="rim"/><ellipse cx="24" cy="14.5" rx="13" ry="8" fill="url(#hl)"/>${glyph}`, BADGE(a, b, rim))
const QUESTION = `<path d="M18.6 19a5.6 5.6 0 1 1 8 5.1c-1.8.9-2.6 2-2.6 3.8v1.4" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/><circle cx="24" cy="34.5" r="2.3" fill="#fff"/>`
const INFO = `<circle cx="24" cy="15.5" r="2.5" fill="#fff"/><path d="M21 21.5h4v13M20.5 34.5h8" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`
both("help", badge(QUESTION, "#7fb6ff", "#1b58c4", "#1a4b9e"))
both("dlg-question", badge(QUESTION, "#7fb6ff", "#1b58c4", "#1a4b9e"))
both("dlg-info", badge(INFO, "#7fb6ff", "#1b58c4", "#1a4b9e"))
both(
  "dlg-error",
  svg(
    `${shadow(24, 44, 15, 2.2)}<path d="M17 5.5h14L42.5 17v14L31 42.5H17L5.5 31V17Z" fill="url(#bd)" stroke="#8e1414"/><ellipse cx="24" cy="14" rx="12" ry="7" fill="url(#hl)"/><path d="m17.5 17.5 13 13m0-13-13 13" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
    BADGE("#ff8a7a", "#d01e1e", "#8e1414"),
  ),
)
both(
  "dlg-warning",
  svg(
    `${shadow(24, 44.5, 18, 2.2)}<path d="M24 4.5a3 3 0 0 1 2.6 1.5l17 30a3 3 0 0 1-2.6 4.5H7a3 3 0 0 1-2.6-4.5l17-30A3 3 0 0 1 24 4.5Z" fill="url(#y)" stroke="#a06a00" stroke-linejoin="round"/><path d="M24 15v12" stroke="#1d1d1d" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="33.5" r="2.4" fill="#1d1d1d"/>`,
    SH +
      lg("y", [
        [0, "#fff1a0"],
        [0.6, "#ffcf2e"],
        [1, "#f0a800"],
      ]),
  ),
)

both(
  "up-folder",
  svg(
    `${folderBack}<path d="M4.5 17.5h39V39a2 2 0 0 1-2 2h-35a2 2 0 0 1-2-2Z" fill="url(#ff)" stroke="#4877bd"/><path d="M24 37V23m-6.5 6.5L24 23l6.5 6.5" fill="none" stroke="#163f80" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`,
    FOLDER_DEFS,
  ),
)

/* ------------------------------ menu bar glyphs ------------------------------ */

// Yesterdesk's own mark (a low sun over a desk), here as a blue gel, in the
// slot the era kept for its maker's logo.
icons["sys-mark"] = {
  svg: svg(
    `<path d="M3.5 9a5.5 5.5 0 0 1 11 0Z" fill="url(#sun)" stroke="#1d4f9e" stroke-width=".8"/><path d="M9 1v1.6M3.2 3.6l1.1 1.1M14.8 3.6l-1.1 1.1" stroke="#1d4f9e" stroke-width="1.2" stroke-linecap="round"/><path d="M1 10.5h16" stroke="#222" stroke-width="1.6" stroke-linecap="round"/><path d="M3 11.5v4.5M15 11.5v4.5M9.5 11.5h4.5v2.5H9.5Z" fill="none" stroke="#222" stroke-width="1.4" stroke-linejoin="round"/>`,
    lg("sun", [
      [0, "#9cc8ff"],
      [1, "#2a6ad6"],
    ]),
    18,
  ),
  w: 18,
  h: 18,
}
const speaker = (on: boolean) =>
  svg(
    `<path d="M2 6h3l4-3.5v11L5 10H2Z" fill="#1d1d1d"/>${on ? `<path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.5a6.3 6.3 0 0 1 0 9" fill="none" stroke="#1d1d1d" stroke-width="1.3" stroke-linecap="round"/>` : `<path d="m11 6 4 4m0-4-4 4" stroke="#1d1d1d" stroke-width="1.3" stroke-linecap="round"/>`}`,
    "",
    16,
  )
icons.speaker = { svg: speaker(true), w: 16, h: 16 }
icons["speaker-off"] = { svg: speaker(false), w: 16, h: 16 }

/* ------------------------------ the boot computer ------------------------------ */

// Our smiling machine, the same character as the other eras' boot screens,
// drawn here in platinum: a wide case, round eyes and an open grin.
icons["boot-face"] = {
  svg: svg(
    `<ellipse cx="48" cy="109" rx="34" ry="4" fill="url(#sh)"/><rect x="14" y="6" width="68" height="84" rx="9" fill="url(#case)" stroke="#8b939d" stroke-width="1.5"/><rect x="22" y="14" width="52" height="40" rx="4" fill="url(#scr)" stroke="#7b848f"/><circle cx="38" cy="30" r="3.6" fill="#1c2735"/><circle cx="58" cy="30" r="3.6" fill="#1c2735"/><path d="M36 40c4 6 20 6 24 0" fill="none" stroke="#1c2735" stroke-width="3" stroke-linecap="round"/><rect x="50" y="66" width="22" height="3" rx="1.5" fill="#8b939d"/><path d="M26 90h44l4 14H22Z" fill="url(#case)" stroke="#8b939d" stroke-width="1.5" stroke-linejoin="round"/><path d="M15.5 12a8 8 0 0 1 7.5-4.5h50a8 8 0 0 1 7.5 4.5" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="1.5"/>`,
    SH +
      lg("case", [
        [0, "#f7f8fa"],
        [1, "#c7cdd4"],
      ]) +
      lg("scr", [
        [0, "#e6f0fb"],
        [1, "#a9c4e6"],
      ]),
    96,
  ).replace('viewBox="0 0 96 96"', 'viewBox="0 0 96 114"'),
  w: 96,
  h: 114,
}

/* ------------------------------ Paint's tools ------------------------------ */

const INK = "#262a30"
const tool = (body: string) => ({ svg: svg(body, "", 16), w: 16, h: 16 })
const TOOLS: Record<string, string> = {
  select: `<rect x="2.5" y="3.5" width="11" height="9" fill="none" stroke="${INK}" stroke-dasharray="2 1.6"/>`,
  eraser: `<path d="m2.5 10.5 6-6.5 5 4.5-5.5 6H5Z" fill="#f2a7b8" stroke="${INK}" stroke-linejoin="round"/><path d="m5.5 7.5 5 4.5" stroke="${INK}"/>`,
  fill: `<path d="m2.5 8 5.5-5 5 5-5.5 5Z" fill="#d5dbe2" stroke="${INK}" stroke-linejoin="round"/><path d="M13 8.5c1.5 2 1.8 3.5.6 4.5" fill="none" stroke="#2a6ee0" stroke-width="1.6" stroke-linecap="round"/>`,
  picker: `<path d="m3 13 7-7" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/><path d="m9 4 3-1.5L13.5 4 12 7Z" fill="${INK}"/><path d="M2.5 13.5 4 12" stroke="#2a6ee0" stroke-width="2" stroke-linecap="round"/>`,
  pencil: `<path d="m3 13 1-3.2 7.5-7.5 2.2 2.2-7.5 7.5Z" fill="#ffd45e" stroke="${INK}" stroke-linejoin="round"/><path d="m3 13 1-3.2 2.2 2.2Z" fill="${INK}"/>`,
  brush: `<path d="m8.5 7.5 5-5" stroke="#8a5a2b" stroke-width="2" stroke-linecap="round"/><path d="M8.5 7.5c-3-.5-4.8 1.6-5 4.2-.1 1.2-.8 1.8-1 1.8 2.5.8 6.2.3 7-2.4Z" fill="${INK}"/>`,
  spray: `<rect x="4" y="6" width="6" height="8.5" rx="1.5" fill="#d5dbe2" stroke="${INK}"/><rect x="5.5" y="3.5" width="3" height="2.5" fill="${INK}"/><g fill="${INK}"><circle cx="12" cy="3" r=".7"/><circle cx="14" cy="4.5" r=".7"/><circle cx="12.5" cy="6" r=".7"/><circle cx="14.5" cy="7.5" r=".7"/></g>`,
  text: `<path d="M3.5 13.5 8 2.5l4.5 11M5.2 9.5h5.6" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`,
  line: `<path d="m3 13 10-10" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>`,
  rect: `<rect x="2.5" y="3.5" width="11" height="9" fill="none" stroke="${INK}" stroke-width="1.2"/>`,
  ellipse: `<ellipse cx="8" cy="8" rx="5.5" ry="4.5" fill="none" stroke="${INK}" stroke-width="1.2"/>`,
  rrect: `<rect x="2.5" y="3.5" width="11" height="9" rx="3" fill="none" stroke="${INK}" stroke-width="1.2"/>`,
}
for (const [t, body] of Object.entries(TOOLS)) icons[`paint-${t}`] = tool(body)

export default icons
