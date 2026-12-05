// Windows XP era icons: original vector drawings in the manner of 2001
// (saturated colour, a darker edge of the same hue, light from the top left,
// a soft shadow down and right), at 32px and, from the same drawing, 16px.
// None is traced from Microsoft's artwork: the folders, the bin, the
// computer and the tool pictures are drawn here, the Start button carries
// Yesterdesk's own sun over a desk, and no flag or wordmark appears.
import type { IconSpec } from "../../engine/types"

type Stop = [number, string, number?]
const stops = (s: Stop[]) => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`).join("")
const svg = (body: string, defs = "", vb = 32) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}">${defs ? `<defs>${defs}</defs>` : ""}${body}</svg>`
/** A linear gradient, top to bottom unless told otherwise. */
const lg = (id: string, s: Stop[], x1 = 0, y1 = 0, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(s)}</linearGradient>`
const rg = (id: string, s: Stop[], cx = 0.5, cy = 0.5, r = 0.5, fx = cx, fy = cy) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" fx="${fx}" fy="${fy}">${stops(s)}</radialGradient>`
/** The era's soft drop shadow, down and to the right. */
const DS = `<filter id="ds" x="-25%" y="-25%" width="160%" height="160%"><feDropShadow dx=".8" dy="1.1" stdDeviation=".75" flood-color="#000" flood-opacity=".38"/></filter>`
const shade = (body: string) => `<g filter="url(#ds)">${body}</g>`

const icons: Record<string, IconSpec> = {}

/** Register a drawing at 32px and, from the same drawing, at 16px. */
function both(id: string, art: string) {
  icons[id] = { svg: art, w: 32, h: 32 }
  icons[`${id}-sm`] = { svg: art, w: 16, h: 16 }
}
function one(id: string, art: string, size: number) {
  icons[id] = { svg: art, w: size, h: size }
}

/* ------------------------------ folders ------------------------------ */

const FOLDER_DEFS =
  DS +
  lg("fbk", [
    [0, "#f6d679"],
    [1, "#d9a63c"],
  ]) +
  lg("ffr", [
    [0, "#fff0b8"],
    [0.35, "#f8d672"],
    [1, "#e4ad3d"],
  ])
const folderBack = `<path d="M2.5 7a1 1 0 0 1 1-1h8l2.2 2.4h14.8a1 1 0 0 1 1 1V26a1 1 0 0 1-1 1h-25a1 1 0 0 1-1-1Z" fill="url(#fbk)" stroke="#a77a22"/>`
const folderFront = `<path d="M2.5 12.5a.8.8 0 0 1 .8-.8h26.2a.8.8 0 0 1 .8.9l-1.3 13.7a.8.8 0 0 1-.8.7H3.3a.8.8 0 0 1-.8-.8Z" fill="url(#ffr)" stroke="#a77a22"/><path d="M3.6 12.9h25.6" stroke="#fffbe6" stroke-opacity=".9"/>`
const folderOpenFront = `<path d="M6.4 13.5a1 1 0 0 1 .9-.7h23.4a.8.8 0 0 1 .8 1l-2.7 12.5a1 1 0 0 1-1 .7H3.3a.8.8 0 0 1-.8-1Z" fill="url(#ffr)" stroke="#a77a22"/><path d="M7.4 13.9h22.6" stroke="#fffbe6" stroke-opacity=".9"/>`
const paperIn = `<path d="M5.5 9.5h20v4h-20Z" fill="#fff" stroke="#b9b2a0" stroke-width=".6"/>`
const folder = (extra = "", open = false, defs = "") => svg(shade(`${folderBack}${paperIn}${open ? folderOpenFront : folderFront}`) + extra, FOLDER_DEFS + defs)

both("folder", folder())
both("folder-open", folder("", true))
// A program group: a folder holding a small window.
both("group", folder(`<rect x="10.5" y="15.5" width="11" height="8.5" rx=".7" fill="#fff" stroke="#1d52c4"/><path d="M10.6 17.6h10.8" stroke="#2c6ae6" stroke-width="2.4"/>`))
both(
  "up-folder",
  folder(
    `<path d="M22.5 2.2 29.4 9h-4v6.5h-5.8V9h-4Z" fill="url(#gr)" stroke="#1b6a1b" stroke-linejoin="round"/>`,
    false,
    lg("gr", [
      [0, "#8ce07a"],
      [1, "#2d9a2a"],
    ]),
  ),
)

/* ------------------------------ documents ------------------------------ */

const PAGE_DEFS =
  DS +
  lg(
    "pg",
    [
      [0, "#ffffff"],
      [1, "#e3e8ef"],
    ],
    0,
    0,
    1,
    1,
  ) +
  lg("ear", [
    [0, "#f7f9fc"],
    [1, "#c9d2dd"],
  ])
const page = (inner: string, defs = "") =>
  svg(shade(`<path d="M6.5 2.5h13.2l5.8 5.8v21.2h-19Z" fill="url(#pg)" stroke="#78869a"/>${inner}<path d="M19.7 2.5v5.8h5.8" fill="url(#ear)" stroke="#78869a" stroke-linejoin="round"/>`), PAGE_DEFS + defs)
const textLines = [12, 15, 18, 21, 24]
  .map((y, i) => `<path d="M9.5 ${y + 0.5}h${[12, 13, 10, 13, 8][i]}" stroke="#5e86c4" stroke-width="1.1"/>`)
  .join("")
both("file-text", page(textLines))
both("file-unknown", page(`<rect x="11" y="13" width="10" height="8" rx="1" fill="#eef2f7" stroke="#a9b4c3" stroke-width=".8"/><path d="M11.4 15.2h9.2" stroke="#a9b4c3" stroke-width="1.2"/>`))
const SKY = lg("sky", [
  [0, "#2f7fe6"],
  [1, "#a9d3ff"],
])
both(
  "file-picture",
  page(
    `<rect x="9.5" y="11.5" width="13" height="12" fill="url(#sky)" stroke="#4d6687" stroke-width=".9"/><circle cx="18.6" cy="14.9" r="1.7" fill="#ffd23f"/><path d="M9.9 21.2c2.4-2.6 4.5-3 6.6-1.3 1.8 1.4 3.6 1.2 5.6-.7v3.9H9.9Z" fill="#3a9b35"/>`,
    SKY,
  ),
)

/* ------------------------------ places ------------------------------ */

const PLASTIC = lg("bz", [
  [0, "#f7f7f2"],
  [1, "#c4c6bf"],
])
const SCREEN = lg("scr", [
  [0, "#2a74e0"],
  [1, "#9dcbff"],
])
const monitor = (x: number, w: number, screenArt: string) =>
  `<rect x="${x + 0.5}" y="3.5" width="${w}" height="18" rx="1.6" fill="url(#bz)" stroke="#6b7079"/><rect x="${x + 2.5}" y="5.5" width="${w - 4}" height="13" rx=".5" fill="url(#scr)" stroke="#3f4b5c" stroke-width=".8"/>${screenArt}<path d="M${x + w / 2 - 2.2} 21.5h5l1 3h-7Z" fill="#b9bbb3" stroke="#6b7079" stroke-width=".8"/><rect x="${x + w / 2 - 6.6}" y="24.3" width="14" height="3.2" rx="1.2" fill="url(#bz)" stroke="#6b7079" stroke-width=".8"/>`
const hillsOn = (x: number, w: number) => `<path d="M${x + 2.9} 16c2.6-2 5-2.2 7.4-.8 2.3 1.3 4.6 1 ${w - 13} -1.4v4.1H${x + 2.9}Z" fill="#3b9e36"/>`
both(
  "computer",
  svg(
    shade(
      `<rect x="23.5" y="7.5" width="7" height="20" rx=".9" fill="url(#bz)" stroke="#6b7079"/><path d="M25 10.5h4M25 12.5h4" stroke="#8c9099" stroke-width=".9"/><circle cx="27" cy="23.5" r=".9" fill="#3ad13f"/>${monitor(1, 22, hillsOn(1, 22))}`,
    ),
    DS + PLASTIC + SCREEN,
  ),
)
const DRIVE_DEFS =
  DS +
  lg("dtop", [
    [0, "#fbfbfd"],
    [1, "#d5d8de"],
  ]) +
  lg("dfr", [
    [0, "#cfd2d8"],
    [1, "#9a9ea7"],
  ]) +
  lg(
    "dside",
    [
      [0, "#b8bcc4"],
      [1, "#8a8e97"],
    ],
    0,
    0,
    1,
    0,
  )
const drive = svg(
  shade(
    `<path d="M3.5 14.5 8 9.5h21l-4.5 5Z" fill="url(#dtop)" stroke="#5e636d" stroke-linejoin="round"/><path d="M24.5 14.5l4.5-5v8.2l-4.5 5Z" fill="url(#dside)" stroke="#5e636d" stroke-linejoin="round"/><rect x="3.5" y="14.5" width="21" height="8.2" fill="url(#dfr)" stroke="#5e636d"/><path d="M6 18.6h10" stroke="#6c717b" stroke-width="1.2"/><rect x="19" y="17.8" width="3" height="1.7" fill="#38d13d" stroke="#1f7a22" stroke-width=".5"/>`,
  ),
  DRIVE_DEFS,
)
both("drive", drive)
both("disk", drive)
both(
  "control-panel",
  svg(
    shade(
      `<rect x="3.5" y="4.5" width="25" height="23" rx="1.4" fill="url(#pnl)" stroke="#3f5f93"/><path d="M4 5.2h24v3.6H4Z" fill="url(#cap)"/>` +
        [
          [11.5, 10, "#e8452f"],
          [16.5, 18, "#34a93a"],
          [21.5, 13, "#f2a516"],
        ]
          .map(([y, x, c]) => `<path d="M7 ${y}h18" stroke="#7c8aa1" stroke-width="1.6" stroke-linecap="round"/><rect x="${Number(x) - 1.8}" y="${Number(y) - 2.6}" width="3.6" height="5.2" rx="1" fill="${c}" stroke="#3a3f47" stroke-width=".7"/>`)
          .join(""),
    ),
    DS +
      lg("pnl", [
        [0, "#ffffff"],
        [1, "#d9e3f2"],
      ]) +
      lg("cap", [
        [0, "#4d8ef2"],
        [1, "#1d55c9"],
      ]),
  ),
)
both(
  "display",
  svg(
    shade(
      `${monitor(3, 26, `<path d="M5.9 16c3-2.4 6-2.6 9-1 3 1.6 6 1.2 10.2-1.4v4.9H5.9Z" fill="#3b9e36"/><circle cx="21" cy="9.5" r="1.8" fill="#ffd23f"/>`)}<circle cx="25.5" cy="24" r="4.2" fill="url(#wheel)" stroke="#5a4a2a" stroke-width=".7"/>`,
    ),
    DS +
      PLASTIC +
      SCREEN +
      lg(
        "wheel",
        [
          [0, "#ff4d3d"],
          [0.33, "#ffd23f"],
          [0.66, "#3ab54a"],
          [1, "#2f6fe0"],
        ],
        0,
        0,
        1,
        1,
      ),
  ),
)

/* ------------------------------ the bin ------------------------------ */

const BIN_DEFS =
  DS +
  lg(
    "bin",
    [
      [0, "#e9f3f6", 0.95],
      [0.5, "#bcd6df", 0.95],
      [1, "#8fb4c2", 0.95],
    ],
    0,
    0,
    1,
    0,
  ) +
  lg("binin", [
    [0, "#6f93a3"],
    [1, "#a8c6d1"],
  ]) +
  rg("ball", [
    [0, "#ffffff"],
    [1, "#d7dbe0"],
  ])
const binBody = `<path d="M6.8 9.8h18.4l-2.1 18a1.6 1.6 0 0 1-1.6 1.4H10.5a1.6 1.6 0 0 1-1.6-1.4Z" fill="url(#bin)" stroke="#47697a"/>${[11, 14, 18, 21]
  .map((x) => `<path d="M${x} 12.6l${((x - 16) / 16) * -1.4 + 0.3} 14.6" stroke="#6f93a3" stroke-opacity=".55" stroke-width=".9"/>`)
  .join("")}`
const binRim = `<ellipse cx="16" cy="9.8" rx="9.3" ry="2.7" fill="#eef6f9" stroke="#47697a"/><ellipse cx="16" cy="10.1" rx="7.6" ry="1.7" fill="url(#binin)"/>`
both("trash", svg(shade(binBody + binRim), BIN_DEFS))
const papers = `<path d="M9.5 9.6c-.6-2.6 1.2-4.6 3.6-4.2 1.3-1.6 4-1.2 4.6.8 2.2-.8 4.4.8 4 3.4Z" fill="url(#ball)" stroke="#8a929c" stroke-width=".8"/><path d="M12.6 6.6l1.4 1.6M16.6 6l-.6 2.2M19.6 7.4l-1.4 1.4" stroke="#9aa2ac" stroke-width=".7"/><path d="M17.5 9.5 22 3.8l3.4 2.4-3.2 3.3Z" fill="#fffdf2" stroke="#9a9070" stroke-width=".7"/>`
both("trash-full", svg(shade(binBody + binRim + papers), BIN_DEFS))

/* ------------------------------ messages ------------------------------ */

const gloss = `<ellipse cx="16" cy="9.6" rx="8.6" ry="5.6" fill="url(#gl)"/>`
const GLOSS = lg("gl", [
  [0, "#ffffff", 0.75],
  [1, "#ffffff", 0],
])
const blueBall = (glyph: string) =>
  svg(
    shade(`<circle cx="16" cy="16" r="13" fill="url(#bb)" stroke="#0f3f96"/>${gloss}${glyph}`),
    DS +
      GLOSS +
      rg(
        "bb",
        [
          [0, "#8fc4ff"],
          [0.6, "#2f78e6"],
          [1, "#1747b4"],
        ],
        0.42,
        0.32,
        0.75,
      ),
  )
both("dlg-info", blueBall(`<circle cx="16" cy="9.6" r="2" fill="#fff"/><path d="M13.6 13.6h3.8v9.4h1.8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M13.4 23h6" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`))
const QUESTION = `<path d="M12.2 12.4a3.9 3.9 0 1 1 5.8 3.4c-1.3.8-2 1.6-2 3.1v.9" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="23.6" r="1.8" fill="#fff"/>`
both("dlg-question", blueBall(QUESTION))
both(
  "dlg-warning",
  svg(
    shade(`<path d="M14.3 4.2a2 2 0 0 1 3.4 0l11.6 20.6a2 2 0 0 1-1.7 3H4.4a2 2 0 0 1-1.7-3Z" fill="url(#yw)" stroke="#9a6a00"/><path d="M16 10.5v8.2" stroke="#1d1d1d" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="23.2" r="1.9" fill="#1d1d1d"/>`),
    DS +
      lg("yw", [
        [0, "#fff3a1"],
        [0.5, "#ffd52e"],
        [1, "#f0a800"],
      ]),
  ),
)
both(
  "dlg-error",
  svg(
    shade(`<circle cx="16" cy="16" r="13" fill="url(#rb)" stroke="#8a0d05"/>${gloss}<path d="M11 11l10 10M21 11 11 21" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>`),
    DS +
      GLOSS +
      rg(
        "rb",
        [
          [0, "#ff9b8a"],
          [0.6, "#e8321e"],
          [1, "#b0170a"],
        ],
        0.42,
        0.32,
        0.75,
      ),
  ),
)

/* ------------------------------ applications ------------------------------ */

const rings = [10, 13.5, 17, 20.5, 24].map((x) => `<path d="M${x} 2.6v4.2" stroke="#59606b" stroke-width="1.4" stroke-linecap="round"/>`).join("")
both(
  "app-notepad",
  svg(
    shade(
      `<rect x="6.5" y="5.5" width="20" height="23.5" rx="1" fill="url(#pg)" stroke="#6b7790"/><rect x="6.5" y="4.5" width="20" height="4.5" rx="1" fill="url(#nb)" stroke="#173f8a"/>${rings}${[13, 16, 19, 22, 25].map((y) => `<path d="M9 ${y + 0.5}h15" stroke="#8fb2e6" stroke-width=".9"/>`).join("")}<path d="M11.5 10v19" stroke="#e88a8a" stroke-width=".7"/>`,
    ),
    PAGE_DEFS +
      lg("nb", [
        [0, "#5c9bf6"],
        [1, "#1f59c8"],
      ]),
  ),
)
both(
  "app-paint",
  svg(
    shade(
      `<path d="M16.2 4.5C8.8 4.5 3.5 9.3 3.5 15.3c0 6.4 5 11 10.9 11 2.6 0 3-1.9 2-3.4-.9-1.4-.1-2.9 1.8-2.9h3.4c4.6 0 7.9-2.4 7.9-6.6 0-5.1-5.3-8.9-13.3-8.9Z" fill="url(#wood)" stroke="#86541c"/><circle cx="9.5" cy="16" r="2.3" fill="#e8331f" stroke="#7a1a10" stroke-width=".6"/><circle cx="11" cy="10.4" r="2.2" fill="#ffd21c" stroke="#8a6a00" stroke-width=".6"/><circle cx="16.8" cy="8.8" r="2.2" fill="#38b03c" stroke="#1d5f1f" stroke-width=".6"/><circle cx="22.4" cy="10.8" r="2.2" fill="#2e6ee6" stroke="#173f8a" stroke-width=".6"/><path d="M29.6 2.8 19.2 17.6" stroke="#b5481f" stroke-width="2.4" stroke-linecap="round"/><path d="M19.6 16.9 16.6 21c-.8 1.2-.1 2.4 1.2 1.6l3.2-4.4Z" fill="#2b2b2b"/>`,
    ),
    DS +
      lg(
        "wood",
        [
          [0, "#f6d49c"],
          [1, "#d39a52"],
        ],
        0,
        0,
        1,
        1,
      ),
  ),
)
both(
  "app-mines",
  svg(
    shade(
      `${[0, 45, 90, 135].map((a) => `<path d="M16 3.5v25" transform="rotate(${a} 16 16)" stroke="#1b1b1b" stroke-width="2.4" stroke-linecap="round"/>`).join("")}<circle cx="16" cy="16" r="8.6" fill="url(#mine)" stroke="#0a0a0a"/><circle cx="13.2" cy="13" r="2.4" fill="#fff" fill-opacity=".9"/>`,
    ),
    DS +
      rg(
        "mine",
        [
          [0, "#6d7380"],
          [1, "#121212"],
        ],
        0.4,
        0.35,
        0.7,
      ),
  ),
)
both(
  "app-explorer",
  folder(
    `<circle cx="20.5" cy="18.5" r="5.6" fill="url(#lens)" stroke="#2a3340" stroke-width="1.6"/><path d="M24.5 22.6l4.8 4.8" stroke="#2a3340" stroke-width="3" stroke-linecap="round"/><path d="M17.6 16.4a3.6 3.6 0 0 1 3.2-1.6" stroke="#fff" stroke-width="1.1" stroke-linecap="round" fill="none"/>`,
    false,
    rg("lens", [
      [0, "#e6f3ff", 0.95],
      [1, "#8cc0f2", 0.95],
    ]),
  ),
)
both(
  "help",
  svg(
    shade(
      `<path d="M7.5 4.5h17a1.5 1.5 0 0 1 1.5 1.5v19.5H9a2.5 2.5 0 0 0 0 5h17" fill="url(#bk)" stroke="#123d8c" stroke-linejoin="round"/><path d="M9 25.5h17v5H9a2.5 2.5 0 0 1 0-5Z" fill="#fff" stroke="#123d8c"/><path d="M7.5 4.5v23.2" stroke="#123d8c"/><path d="M14 10.9a3.3 3.3 0 1 1 4.9 2.9c-1.1.7-1.7 1.4-1.7 2.6v.7" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="17.2" cy="20.6" r="1.5" fill="#fff"/>`,
    ),
    DS +
      lg(
        "bk",
        [
          [0, "#5f9cf5"],
          [1, "#1b4fbf"],
        ],
        0,
        0,
        1,
        1,
      ),
  ),
)

/* ------------------------------ the Start menu ------------------------------ */

both(
  "start-docs",
  folder(
    `<path d="M11.5 12.5h8.2l2.8 2.8v10.2h-11Z" fill="#fff" stroke="#78869a" stroke-width=".9"/><path d="M13.2 18h7M13.2 20.5h7M13.2 23h5" stroke="#5e86c4" stroke-width=".9"/>`,
  ),
)
both(
  "start-pics",
  folder(
    `<rect x="10.5" y="14.5" width="12" height="10" fill="url(#sky)" stroke="#fff" stroke-width="1.4"/><rect x="10.5" y="14.5" width="12" height="10" fill="none" stroke="#7a6a3a" stroke-width=".6"/><circle cx="19.2" cy="17.4" r="1.4" fill="#ffd23f"/><path d="M11 23c2-2.2 3.8-2.4 5.6-1 1.5 1.1 3 .9 5.4-.9v2.9H11Z" fill="#3a9b35"/>`,
    false,
    SKY,
  ),
)
both(
  "start-recent",
  folder(
    `<circle cx="17" cy="19.5" r="5.6" fill="#fff" stroke="#2f5fb4" stroke-width="1.3"/><path d="M17 16.4v3.4l2.4 1.4" stroke="#1d2b44" stroke-width="1.2" stroke-linecap="round" fill="none"/>`,
  ),
)
const tile = (top: string, bottom: string, edge: string, glyph: string) =>
  svg(
    shade(`<rect x="3.5" y="3.5" width="25" height="25" rx="4" fill="url(#t)" stroke="${edge}"/><path d="M5 7.5a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v4.5H5Z" fill="#fff" fill-opacity=".28"/>${glyph}`),
    DS +
      lg("t", [
        [0, top],
        [1, bottom],
      ]),
  )
// The IEC power symbol is a public standard, not anyone's mark.
const POWER = `<path d="M11.2 11.6a7.4 7.4 0 1 0 9.6 0" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M16 7.6v8.4" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`
both("start-turnoff", tile("#ff8a5c", "#d9370f", "#8a1f05", POWER))
both("start-restart", tile("#7fd86f", "#2f9a2a", "#1b5e18", `<path d="M22.4 14.6a6.8 6.8 0 1 1-2.6-5.2" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M17.6 6.2l4.8 2.6-3.3 4.2Z" fill="#fff"/>`))
both("start-all", tile("#7fd86f", "#2f9a2a", "#1b5e18", `<path d="M10.5 16h9" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/><path d="M17.6 10.6 23.4 16l-5.8 5.4Z" fill="#fff" stroke="#fff" stroke-linejoin="round"/>`))

/** Yesterdesk's own mark: a low sun over a desk. */
const MARK = (sunTop: string, sunBottom: string, desk: string, deskEdge: string) =>
  svg(
    `<path d="M5.5 15.5a8.5 8.5 0 0 1 17 0Z" fill="url(#sun)" stroke="${deskEdge}" stroke-width=".8"/><path d="M14 2.5v2.4M6.2 5.4l1.6 1.6M21.8 5.4l-1.6 1.6" stroke="${sunBottom}" stroke-width="1.7" stroke-linecap="round"/><path d="M2 17.6h24" stroke="${desk}" stroke-width="2.4" stroke-linecap="round"/><path d="M4.6 19v6.4M23.4 19v6.4M15 19.2h7v3.6h-7Z" fill="none" stroke="${desk}" stroke-width="2" stroke-linejoin="round"/>`,
    lg("sun", [
      [0, sunTop],
      [1, sunBottom],
    ]),
    28,
  )
// On the Start button: a white desk under a warm sun, at the size of the era's flag slot.
icons["start-mark"] = { svg: MARK("#fff3a6", "#ffb21c", "#ffffff", "#c86a00"), w: 20, h: 20 }
// The account picture at the head of the Start menu: the mark against a sky.
both(
  "start-user",
  svg(
    `<rect x="1" y="1" width="30" height="30" rx="3" fill="url(#usky)"/><g transform="translate(3 4.5) scale(.93)"><path d="M5.5 15.5a8.5 8.5 0 0 1 17 0Z" fill="url(#sun)"/><path d="M2 17.6h24" stroke="#5a3412" stroke-width="2.4" stroke-linecap="round"/><path d="M4.6 19v6.4M23.4 19v6.4M15 19.2h7v3.6h-7Z" fill="none" stroke="#5a3412" stroke-width="2" stroke-linejoin="round"/></g><rect x="1" y="1" width="30" height="30" rx="3" fill="none" stroke="#fff" stroke-width="2"/>`,
    lg("usky", [
      [0, "#3d86ea"],
      [1, "#b7dcff"],
    ]) +
      lg("sun", [
        [0, "#fff3a6"],
        [1, "#ff9a1c"],
      ]),
  ),
)
// The boot screen's mark, large and in colour.
icons["boot-mark"] = { svg: MARK("#fff3a6", "#ff8a1c", "#ffffff", "#b85a00"), w: 84, h: 84 }

/* ------------------------------ the tray ------------------------------ */

const SPEAKER = `<path d="M2.5 6h3l4-3.5v11L5.5 10h-3Z" fill="url(#spk)" stroke="#3a4252" stroke-width=".9" stroke-linejoin="round"/>`
const SPK = lg("spk", [
  [0, "#f2f4f8"],
  [1, "#a9b0bd"],
])
one("speaker", svg(`${SPEAKER}<path d="M11.2 5.6a3.2 3.2 0 0 1 0 4.8M12.8 3.6a6 6 0 0 1 0 8.8" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>`, SPK, 16), 16)
one("speaker-off", svg(`${SPEAKER}<circle cx="12" cy="11" r="3.4" fill="#e8331f" stroke="#fff" stroke-width=".9"/><path d="M10.4 9.4l3.2 3.2" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>`, SPK, 16), 16)

/* ------------------------------ caption glyphs ------------------------------ */

// White glyphs that sit on the CSS-drawn caption buttons.
const cap = (d: string, extra = "") => svg(`<path d="${d}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="square"/>${extra}`, "", 13)
one("cap-min", cap("M3 10.5h5"), 13)
one("cap-max", cap("M2.5 2.5h8v8h-8Z", `<path d="M2.5 3.4h8" stroke="#fff" stroke-width="2.2"/>`), 13)
one("cap-restore", svg(`<path d="M4.5 4V1.5h7v7H9" fill="none" stroke="#fff" stroke-width="1.4"/><path d="M4.5 2.2h7" stroke="#fff" stroke-width="1.6"/><path d="M1.5 4.5h7v7h-7Z" fill="none" stroke="#fff" stroke-width="1.4"/><path d="M1.5 5.2h7" stroke="#fff" stroke-width="1.6"/>`, "", 13), 13)
one("cap-close", svg(`<path d="M2.6 2.6l7.8 7.8M10.4 2.6l-7.8 7.8" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/>`, "", 13), 13)
one("cap-help", svg(`<path d="M4.2 4.4a2.4 2.4 0 1 1 3.4 2.1c-.8.4-1.1.9-1.1 1.8" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="6.5" cy="11" r="1.1" fill="#fff"/>`, "", 13), 13)

/* ------------------------------ Paint's tools ------------------------------ */

const tool = (body: string, defs = "") => svg(body, defs, 16)
const TOOLS: Record<string, string> = {
  select: tool(`<rect x="2.5" y="3.5" width="11" height="9" fill="none" stroke="#1d1d1d" stroke-dasharray="2 1.4"/>`),
  eraser: tool(
    `<path d="M2.5 10.5 8.5 4.5l5 5-4 4h-4Z" fill="#ffd1e0" stroke="#7a3a52" stroke-linejoin="round"/><path d="M2.5 10.5l3 3" stroke="#7a3a52"/><path d="M5.5 7.5l5 5" stroke="#7a3a52" stroke-opacity=".6"/>`,
  ),
  fill: tool(
    `<path d="M3 8.2 8.2 3l5 5-5.2 5.2a1.5 1.5 0 0 1-2.1 0L3 10.3a1.5 1.5 0 0 1 0-2.1Z" fill="#d7e3f4" stroke="#2c3b55" stroke-linejoin="round"/><path d="M13.2 8c.8 1.4 1.6 2.6 1.6 3.6a1.6 1.6 0 0 1-3.2 0c0-1 .8-2.2 1.6-3.6Z" fill="#2e6ee6"/><path d="M5.5 5.6 3 3" stroke="#2c3b55" stroke-linecap="round"/>`,
  ),
  picker: tool(`<path d="M10 3.5l2.5 2.5-6.8 6.8-2.4.4.4-2.4Z" fill="#e8f0fb" stroke="#2c3b55" stroke-linejoin="round"/><path d="M10.6 2.2a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3l-1.3 1.3-3.2-3.2Z" fill="#3a3f47"/><path d="M3.4 12.6 2 14" stroke="#2c3b55"/>`),
  pencil: tool(
    `<path d="M11.2 2.2l2.6 2.6-8.3 8.3-3.4.8.8-3.4Z" fill="#ffd23f" stroke="#7a5a00" stroke-linejoin="round"/><path d="M11.2 2.2l2.6 2.6 1-1a1 1 0 0 0 0-1.4l-1.2-1.2a1 1 0 0 0-1.4 0Z" fill="#f08aa0" stroke="#7a3a52" stroke-linejoin="round"/><path d="M2.9 10.5l2.6 2.6" stroke="#7a5a00"/><path d="M2.4 13.6l.4-1.6 1.2 1.2Z" fill="#1d1d1d"/>`,
  ),
  brush: tool(`<path d="M14 1.8 8.4 8.6 7.4 7.6Z" fill="#b5481f" stroke="#6a2a10" stroke-width=".8" stroke-linejoin="round"/><path d="M7.2 7.8l1 1-.6.7c.2 2.5-2.6 4.6-5.6 4.1 1.6-1 1.1-2.3 1.9-3.6.9-1.4 2.2-1.8 3.3-2.2Z" fill="#2b2b2b"/>`),
  spray: tool(
    `<rect x="4.5" y="6.5" width="6" height="8" rx="1" fill="url(#can)" stroke="#2c3b55"/><path d="M6 6.5V4.5h3v2" fill="#9aa4b4" stroke="#2c3b55"/><path d="M9 4.5h2" stroke="#2c3b55"/><circle cx="13" cy="3" r=".7" fill="#2e6ee6"/><circle cx="14.5" cy="4.6" r=".7" fill="#2e6ee6"/><circle cx="13.2" cy="6" r=".7" fill="#2e6ee6"/><circle cx="14.8" cy="1.8" r=".6" fill="#2e6ee6"/>`,
    lg(
      "can",
      [
        [0, "#ff7a5c"],
        [1, "#c42a0c"],
      ],
      0,
      0,
      1,
      0,
    ),
  ),
  text: tool(`<path d="M3 13.5 7.2 2.8h1.6L13 13.5M4.8 9.4h6.4" fill="none" stroke="#1d1d1d" stroke-width="1.6" stroke-linejoin="round"/>`),
  line: tool(`<path d="M2.5 13.5l11-11" stroke="#1d1d1d" stroke-width="1.4" stroke-linecap="round"/>`),
  rect: tool(`<rect x="2.5" y="3.5" width="11" height="9" fill="none" stroke="#1d1d1d" stroke-width="1.2"/>`),
  ellipse: tool(`<ellipse cx="8" cy="8" rx="5.6" ry="4.4" fill="none" stroke="#1d1d1d" stroke-width="1.2"/>`),
  rrect: tool(`<rect x="2.5" y="3.5" width="11" height="9" rx="3" fill="none" stroke="#1d1d1d" stroke-width="1.2"/>`),
}
for (const [t, art] of Object.entries(TOOLS)) one(`paint-${t}`, art, 16)

/* --------------------------- Folder windows --------------------------- */

// The toolbar's round green arrows, the Address bar's Go, the task pane's
// chevrons and its small task pictures: all drawn here, light from the top left.
const GREEN = lg("gn", [
  [0, "#b4ec9c"],
  [0.45, "#53c43f"],
  [1, "#258a1d"],
])
const roundArrow = (d: string) =>
  svg(shade(`<circle cx="12" cy="12" r="9.5" fill="url(#gn)" stroke="#1d6b17"/><path d="${d}" fill="#fff" stroke="#1d6b17" stroke-width=".6" stroke-linejoin="round"/>`), DS + GREEN, 24)
one("tb-back", roundArrow("M5.6 12 11.6 6.4v3.6h6.6v4h-6.6v3.6Z"), 24)
one("tb-forward", roundArrow("M18.4 12 12.4 6.4v3.6H5.8v4h6.6v3.6Z"), 24)
one("tb-up", icons["up-folder"].svg, 24)
one("tb-folders", folder(`<path d="M9.5 14.5v9M9.5 17h5M9.5 21.5h5" stroke="#8a6414" stroke-width="1.3"/><rect x="15" y="15.5" width="5" height="3" fill="#fff" stroke="#8a6414" stroke-width=".8"/><rect x="15" y="20" width="5" height="3" fill="#fff" stroke="#8a6414" stroke-width=".8"/>`), 24)
one(
  "tb-views",
  svg(
    shade(`<rect x="4.5" y="5.5" width="23" height="21" rx="1.2" fill="#fff" stroke="#3c63b0"/><path d="M5 6h22v3H5Z" fill="#5b8be0"/><rect x="8" y="12" width="6" height="5" fill="#f3c44a" stroke="#a77a22" stroke-width=".7"/><rect x="18" y="12" width="6" height="5" fill="#7fb4ef" stroke="#2e62b8" stroke-width=".7"/><rect x="8" y="19.5" width="6" height="5" fill="#8fd27a" stroke="#2f8a25" stroke-width=".7"/><rect x="18" y="19.5" width="6" height="5" fill="#f3c44a" stroke="#a77a22" stroke-width=".7"/>`),
    DS,
  ),
  24,
)
one("go", svg(`<rect x="1.5" y="1.5" width="15" height="15" rx="2.5" fill="url(#gn)" stroke="#1d6b17"/><path d="M4.5 9h6.4M8.6 5.4 12.2 9l-3.6 3.6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`, GREEN, 18), 18)
const chevrons = (up: boolean) =>
  svg(
    `<circle cx="9" cy="9" r="8" fill="url(#cv)" stroke="#b6c3e9"/><path d="${up ? "M5.8 8.6 9 5.6l3.2 3M5.8 12.4 9 9.4l3.2 3" : "M5.8 5.6 9 8.6l3.2-3M5.8 9.4 9 12.4l3.2-3"}" fill="none" stroke="#2a52b4" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    lg("cv", [
      [0, "#ffffff"],
      [1, "#dfe6f8"],
    ]),
    18,
  )
one("tp-collapse", chevrons(true), 18)
one("tp-expand", chevrons(false), 18)
one("task-new-folder", folder(`<path d="M25 1.5l1.4 3.6 3.6 1.4-3.6 1.4L25 11.5l-1.4-3.6-3.6-1.4 3.6-1.4Z" fill="#fff36b" stroke="#b58a00" stroke-width=".8" stroke-linejoin="round"/>`), 16)
one(
  "task-rename",
  svg(`<rect x="1.5" y="4.5" width="13" height="7" fill="#fff" stroke="#5a6a85"/><path d="M3 6h6.5v4H3Z" fill="#316ac5"/><path d="M11.5 3v10M10 3h3M10 13h3" stroke="#1d1d1d" stroke-width="1.1"/>`, "", 16),
  16,
)
one(
  "task-delete",
  svg(`<path d="M3.2 4.6 4.6 3.2 8 6.6l3.4-3.4 1.4 1.4L9.4 8l3.4 3.4-1.4 1.4L8 9.4l-3.4 3.4-1.4-1.4L6.6 8Z" fill="#e5341b" stroke="#8a1605" stroke-width=".7" stroke-linejoin="round"/>`, "", 16),
  16,
)
one(
  "task-restore",
  svg(
    `<path d="M5.5 1.5h6l3 3v10h-9Z" fill="#fff" stroke="#6b7a96"/><path d="M11.5 1.5v3h3" fill="#e3e9f5" stroke="#6b7a96"/><path d="M1.6 9.6 5 6.4v2.1h2.6a2.6 2.6 0 0 1 0 5.2H6.4v-2h1.2a.6.6 0 0 0 0-1.2H5v2.1Z" fill="url(#gn)" stroke="#1d6b17" stroke-width=".7" stroke-linejoin="round"/>`,
    GREEN,
    16,
  ),
  16,
)

export default icons
