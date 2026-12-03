// Windows 3.1 era icons: original drawings on the 16-colour VGA palette, at
// 32px with hand-drawn 16px versions. Nothing here is traced from the real
// system's icons; they share the era's palette and its heavy black outlines.
import { Px, pixelIcon } from "../../engine/pixelart"
import type { IconSpec } from "../../engine/types"

export const K = "#000000"
export const W = "#ffffff"
export const S = "#c0c0c0"
export const G = "#808080"
export const N = "#000080"
export const T = "#008080"
export const Y = "#ffff00"
export const O = "#808000"
export const R = "#ff0000"
export const M = "#800000"
export const B = "#0000ff"
export const L = "#00ff00"
export const A = "#00ffff"
export const D = "#008000"
export const P = "#800080"

/* ------------------------------ parts ------------------------------ */

function folder32(p: Px, fill = Y, shade = O) {
  p.box(2, 5, 12, 4, fill, K)
  p.box(2, 8, 28, 20, fill, K)
  p.hline(3, 8, 10, fill)
  p.hline(3, 6, 10, W).hline(3, 9, 26, W).vline(3, 9, 18, W)
  p.hline(3, 26, 26, shade).vline(28, 10, 16, shade)
}
function folder16(p: Px, fill = Y, shade = O) {
  p.box(1, 2, 6, 3, fill, K)
  p.box(1, 4, 14, 10, fill, K)
  p.hline(2, 4, 4, fill)
  p.hline(2, 5, 12, W).vline(2, 5, 8, W)
  p.hline(2, 12, 12, shade).vline(13, 6, 6, shade)
}
function page(p: Px, x: number, y: number, w: number, h: number, ear: number) {
  const r = x + w - 1
  const b = y + h - 1
  p.poly(
    [
      [x, y],
      [r - ear, y],
      [r, y + ear],
      [r, b],
      [x, b],
    ],
    W,
    K,
  )
  p.poly(
    [
      [r - ear, y],
      [r - ear, y + ear],
      [r, y + ear],
    ],
    S,
    K,
  )
}
function monitor32(p: Px, screen: string) {
  p.box(5, 2, 22, 18, S, K)
  p.bevel(6, 3, 20, 16, W, G)
  p.box(8, 5, 16, 11, screen, K)
  p.rect(13, 20, 6, 2, G).hline(13, 20, 6, K)
  p.hline(9, 22, 14, K)
}
function monitor16(p: Px, screen: string) {
  p.box(2, 1, 12, 10, S, K)
  p.box(4, 3, 8, 6, screen, K)
  p.rect(6, 11, 4, 1, G)
  p.hline(4, 12, 8, K)
}
function arrowUp(p: Px, x: number, y: number, col = K) {
  p.set(x, y, col).hline(x - 1, y + 1, 3, col).hline(x - 2, y + 2, 5, col)
  p.vline(x, y + 3, 4, col)
}

/* ------------------------------ icons ------------------------------ */

const icons: Record<string, IconSpec> = {
  folder: pixelIcon(32, 32, (p) => folder32(p)),
  "folder-sm": pixelIcon(16, 16, (p) => folder16(p)),
  "folder-open": pixelIcon(32, 32, (p) => {
    p.box(2, 5, 11, 4, O, K)
    p.box(2, 8, 25, 20, O, K)
    p.hline(3, 8, 9, O)
    p.poly(
      [
        [8, 14],
        [31, 14],
        [26, 27],
        [2, 27],
      ],
      Y,
      K,
    )
    p.hline(9, 15, 21, W)
  }),
  "folder-open-sm": pixelIcon(16, 16, (p) => {
    p.box(1, 2, 5, 3, O, K)
    p.box(1, 4, 12, 10, O, K)
    p.poly(
      [
        [4, 7],
        [15, 7],
        [12, 13],
        [1, 13],
      ],
      Y,
      K,
    )
    p.hline(5, 8, 9, W)
  }),
  "up-folder": pixelIcon(16, 16, (p) => {
    folder16(p)
    arrowUp(p, 8, 5)
  }),
  "file-text": pixelIcon(32, 32, (p) => {
    page(p, 6, 1, 21, 30, 6)
    for (let i = 0; i < 7; i++) p.hline(9, 9 + i * 3, i % 3 === 2 ? 9 : 14, G)
  }),
  "file-text-sm": pixelIcon(16, 16, (p) => {
    page(p, 3, 0, 10, 16, 3)
    for (let i = 0; i < 4; i++) p.hline(5, 5 + i * 2, i === 3 ? 3 : 6, G)
  }),
  "file-picture": pixelIcon(32, 32, (p) => {
    page(p, 6, 1, 21, 30, 6)
    p.box(9, 10, 15, 14, A, K)
    p.ellipse(19, 14, 2.5, 2.5, Y)
    p.poly(
      [
        [10, 22],
        [14, 16],
        [18, 20],
        [20, 18],
        [23, 22],
      ],
      D,
    )
    p.rect(10, 22, 13, 1, D)
  }),
  "file-picture-sm": pixelIcon(16, 16, (p) => {
    page(p, 3, 0, 10, 16, 3)
    p.box(5, 5, 7, 7, A, K)
    p.set(9, 7, Y)
    p.rect(6, 9, 5, 2, D).set(7, 8, D)
  }),
  "file-unknown": pixelIcon(32, 32, (p) => {
    page(p, 6, 1, 21, 30, 6)
    p.box(10, 12, 13, 10, S, K)
    p.rect(11, 13, 11, 2, N)
  }),
  "file-unknown-sm": pixelIcon(16, 16, (p) => {
    page(p, 3, 0, 10, 16, 3)
    p.box(5, 6, 6, 5, S, K)
    p.hline(6, 7, 4, N)
  }),
  computer: pixelIcon(32, 32, (p) => {
    monitor32(p, T)
    p.hline(9, 6, 6, A).vline(9, 6, 4, A)
    p.box(3, 23, 26, 7, S, K)
    p.bevel(4, 24, 24, 5, W, G)
    p.hline(16, 26, 9, K)
    p.rect(7, 26, 2, 1, L)
  }),
  "computer-sm": pixelIcon(16, 16, (p) => {
    monitor16(p, T)
    p.box(1, 12, 14, 4, S, K)
    p.hline(8, 13, 5, K)
    p.set(3, 13, L)
  }),
  drive: pixelIcon(32, 32, (p) => {
    p.box(2, 11, 28, 11, S, K)
    p.bevel(3, 12, 26, 9, W, G)
    p.hline(5, 18, 10, G).hline(5, 19, 10, W)
    p.rect(24, 17, 2, 2, L)
    p.hline(3, 22, 27, G)
  }),
  "drive-sm": pixelIcon(16, 16, (p) => {
    p.box(1, 5, 14, 7, S, K)
    p.hline(2, 6, 12, W)
    p.hline(3, 9, 5, G)
    p.set(12, 9, L)
    p.hline(2, 12, 13, G)
  }),
  "control-panel": pixelIcon(32, 32, (p) => {
    folder32(p)
    p.box(12, 13, 17, 13, S, K)
    p.bevel(13, 14, 15, 11, W, G)
    for (const x of [16, 20, 24]) p.vline(x, 16, 7, K)
    p.rect(15, 20, 3, 2, B).rect(19, 17, 3, 2, R).rect(23, 19, 3, 2, D)
  }),
  "control-panel-sm": pixelIcon(16, 16, (p) => {
    folder16(p)
    p.box(7, 7, 8, 8, S, K)
    p.vline(9, 9, 4, K).vline(12, 9, 4, K)
    p.set(9, 11, R).set(12, 10, B)
  }),
  display: pixelIcon(32, 32, (p) => {
    monitor32(p, T)
    p.rect(11, 7, 9, 6, S).hline(11, 7, 9, N)
    p.box(7, 24, 18, 4, S, K)
    p.hline(8, 25, 16, W)
  }),
  "display-sm": pixelIcon(16, 16, (p) => {
    monitor16(p, T)
    p.rect(5, 4, 5, 3, S).hline(5, 4, 5, N)
    p.box(3, 13, 10, 3, S, K)
  }),
  trash: pixelIcon(32, 32, (p) => {
    p.poly(
      [
        [7, 8],
        [25, 8],
        [23, 30],
        [9, 30],
      ],
      S,
      K,
    )
    for (let x = 10; x <= 22; x += 3) p.line(x, 10, x + (x < 16 ? 1 : x > 16 ? -1 : 0), 28, G)
    p.hline(9, 18, 15, G)
    p.box(5, 6, 22, 3, W, K)
    p.hline(6, 8, 20, G)
  }),
  "trash-full": pixelIcon(32, 32, (p) => {
    p.poly(
      [
        [7, 8],
        [25, 8],
        [23, 30],
        [9, 30],
      ],
      S,
      K,
    )
    for (let x = 10; x <= 22; x += 3) p.line(x, 10, x + (x < 16 ? 1 : x > 16 ? -1 : 0), 28, G)
    p.hline(9, 18, 15, G)
    p.poly(
      [
        [8, 7],
        [12, 1],
        [16, 5],
        [21, 0],
        [25, 7],
      ],
      W,
      K,
    )
    p.line(12, 3, 14, 6, G).line(20, 2, 19, 6, G)
    p.box(5, 6, 22, 3, W, K)
    p.hline(6, 8, 20, G)
  }),
  "trash-sm": pixelIcon(16, 16, (p) => {
    p.poly(
      [
        [3, 4],
        [12, 4],
        [11, 15],
        [4, 15],
      ],
      S,
      K,
    )
    for (const x of [6, 8, 10]) p.vline(x, 6, 8, G)
    p.box(2, 3, 12, 2, W, K)
  }),
  "trash-full-sm": pixelIcon(16, 16, (p) => {
    p.poly(
      [
        [3, 4],
        [12, 4],
        [11, 15],
        [4, 15],
      ],
      S,
      K,
    )
    for (const x of [6, 8, 10]) p.vline(x, 6, 8, G)
    p.poly(
      [
        [4, 3],
        [6, 0],
        [9, 2],
        [11, 3],
      ],
      W,
      K,
    )
    p.box(2, 3, 12, 2, W, K)
  }),
  "dlg-info": pixelIcon(32, 32, (p) => {
    p.ellipse(16, 16, 14, 14, W, K)
    p.rect(14, 7, 4, 4, B)
    p.rect(14, 13, 4, 11, B).hline(12, 13, 2, B).rect(12, 23, 8, 2, B)
  }),
  "dlg-question": pixelIcon(32, 32, (p) => {
    p.ellipse(16, 16, 14, 14, W, K)
    p.stamp(12, 7, [".######.", "##....##", "##....##", "......##", ".....##.", "....##..", "...##...", "...##...", "........", "...##...", "...##..."], { "#": B })
  }),
  "dlg-warning": pixelIcon(32, 32, (p) => {
    p.ellipse(16, 16, 14, 14, Y, K)
    p.rect(14, 6, 4, 13, K).rect(14, 22, 4, 4, K)
  }),
  "dlg-error": pixelIcon(32, 32, (p) => {
    p.poly(
      [
        [10, 2],
        [22, 2],
        [30, 10],
        [30, 22],
        [22, 30],
        [10, 30],
        [2, 22],
        [2, 10],
      ],
      R,
      K,
    )
    p.rect(7, 14, 18, 5, W)
  }),
  "app-notepad": pixelIcon(32, 32, (p) => {
    p.box(6, 4, 20, 27, W, K)
    p.rect(7, 5, 18, 4, N)
    for (let x = 8; x <= 24; x += 4) p.vline(x, 2, 4, K).set(x, 2, G)
    for (let i = 0; i < 6; i++) p.hline(9, 12 + i * 3, i === 5 ? 8 : 14, T)
    p.vline(26, 5, 26, G)
  }),
  "app-notepad-sm": pixelIcon(16, 16, (p) => {
    p.box(3, 2, 10, 14, W, K)
    p.rect(4, 3, 8, 2, N)
    for (const x of [4, 6, 8, 10]) p.set(x + 1, 1, K)
    for (const y of [7, 9, 11, 13]) p.hline(5, y, 6, T)
  }),
  "app-paint": pixelIcon(32, 32, (p) => {
    p.ellipse(15, 18, 13, 10, S, K)
    p.ellipse(10, 22, 2.5, 2, W, K)
    p.ellipse(9, 15, 2, 2, R)
    p.ellipse(15, 13, 2, 2, Y)
    p.ellipse(21, 14, 2, 2, B)
    p.ellipse(24, 20, 2, 2, D)
    p.ellipse(17, 23, 2, 2, P)
    for (let o = 0; o < 2; o++) p.line(30 - o, 1, 21 - o, 10, M)
    p.rect(19, 10, 3, 3, K).set(18, 13, R).set(17, 14, R)
  }),
  "app-paint-sm": pixelIcon(16, 16, (p) => {
    p.ellipse(7.5, 9.5, 7, 5.5, S, K)
    p.set(4, 8, R).set(7, 6, Y).set(10, 7, B).set(11, 10, D)
    p.rect(5, 11, 2, 1, W)
    p.line(15, 0, 11, 4, M)
    p.set(10, 5, K)
  }),
  "app-mines": pixelIcon(32, 32, (p) => {
    p.vline(16, 4, 25, K).hline(4, 16, 25, K)
    p.line(8, 8, 24, 24, K).line(24, 8, 8, 24, K)
    p.ellipse(16, 16, 8, 8, K)
    p.rect(12, 12, 3, 3, W)
  }),
  "app-mines-sm": pixelIcon(16, 16, (p) => {
    p.vline(8, 1, 14, K).hline(1, 8, 14, K)
    p.set(3, 3, K).set(13, 3, K).set(3, 13, K).set(13, 13, K)
    p.ellipse(8.5, 8.5, 4.5, 4.5, K)
    p.rect(6, 6, 2, 2, W)
  }),
  // Program Manager: a window of program icons in front of another.
  "app-progman": pixelIcon(32, 32, (p) => {
    p.box(8, 2, 22, 18, W, K)
    p.rect(9, 3, 20, 3, N)
    p.box(2, 9, 24, 21, W, K)
    p.rect(3, 10, 22, 3, N)
    p.hline(3, 13, 22, K)
    p.box(5, 16, 6, 5, R, K).box(13, 16, 6, 5, D, K).box(5, 23, 6, 5, Y, K).box(13, 23, 6, 5, B, K)
  }),
  "app-progman-sm": pixelIcon(16, 16, (p) => {
    p.box(1, 2, 14, 13, W, K)
    p.rect(2, 3, 12, 2, N)
    p.rect(3, 7, 3, 3, R).rect(8, 7, 3, 3, D).rect(3, 11, 3, 2, Y).rect(8, 11, 3, 2, B)
  }),
  // A program group, minimized: a little window holding six little icons.
  "pm-group": pixelIcon(32, 32, (p) => {
    p.box(3, 5, 26, 22, W, K)
    p.rect(4, 6, 24, 3, N)
    p.hline(4, 9, 24, K)
    const cols = [R, D, B, Y, P, T]
    cols.forEach((c, i) => p.box(6 + (i % 3) * 7, 12 + Math.floor(i / 3) * 7, 5, 5, c, K))
  }),
  "pm-group-sm": pixelIcon(16, 16, (p) => {
    p.box(1, 2, 14, 12, W, K)
    p.rect(2, 3, 12, 2, N)
    ;[R, D, B, Y, P, T].forEach((c, i) => p.rect(3 + (i % 3) * 4, 7 + Math.floor(i / 3) * 3, 2, 2, c))
  }),
  // File Manager: a two-drawer cabinet with a folder in the open drawer.
  "app-filemgr": pixelIcon(32, 32, (p) => {
    p.box(6, 3, 20, 27, S, K)
    p.vline(7, 4, 25, W).hline(7, 4, 18, W)
    p.box(4, 16, 24, 7, O, K)
    p.box(9, 10, 12, 7, Y, K).hline(10, 11, 10, W)
    p.rect(14, 19, 4, 2, K)
    p.box(8, 24, 16, 5, S, K)
    p.rect(14, 26, 4, 1, K)
  }),
  "app-filemgr-sm": pixelIcon(16, 16, (p) => {
    p.box(3, 1, 10, 14, S, K)
    p.box(2, 8, 12, 4, O, K)
    p.box(5, 5, 6, 4, Y, K)
    p.hline(7, 10, 2, K).hline(7, 13, 2, K)
  }),
  // Control Panel: a monitor with a clock face on its screen, and a mouse.
  "app-control": pixelIcon(32, 32, (p) => {
    monitor32(p, T)
    p.ellipse(16, 10.5, 4.5, 4.5, W, K)
    p.vline(16, 7, 4, K).hline(16, 10, 3, K)
    p.box(3, 23, 17, 6, S, K).hline(4, 24, 15, W)
    p.ellipse(25, 26, 3.5, 4, W, K)
    p.hline(22, 25, 7, K)
    p.line(25, 22, 22, 19, K)
  }),
  "app-control-sm": pixelIcon(16, 16, (p) => {
    monitor16(p, T)
    p.ellipse(8, 6, 2.5, 2.5, W)
    p.set(8, 5, K).set(9, 6, K)
    p.ellipse(13, 13.5, 2, 2.5, W, K)
  }),
  help: pixelIcon(32, 32, (p) => {
    p.box(7, 3, 19, 26, N, K)
    p.vline(9, 4, 24, B)
    p.rect(26, 5, 2, 23, W).vline(27, 5, 23, G).hline(8, 28, 20, K)
    p.stamp(13, 9, [".####.", "##..##", "....##", "...##.", "..##..", "..##..", "......", "..##..", "..##.."].map((r) => r.replace(/\./g, " ")), { "#": Y })
  }),
  "help-sm": pixelIcon(16, 16, (p) => {
    p.box(3, 1, 10, 14, N, K)
    p.vline(13, 2, 13, W)
    p.stamp(6, 4, [".##.", "#..#", "..#.", ".#..", "....", ".#.."].map((r) => r.replace(/\./g, " ")), { "#": Y })
  }),
  speaker: pixelIcon(16, 16, (p) => {
    p.box(2, 6, 3, 5, Y, K)
    p.poly(
      [
        [5, 6],
        [9, 2],
        [9, 14],
        [5, 10],
      ],
      Y,
      K,
    )
    p.set(11, 6, K).set(11, 10, K).vline(12, 7, 3, K)
    p.set(13, 4, K).set(14, 5, K).vline(15, 6, 5, K).set(14, 11, K).set(13, 12, K)
  }),
  "speaker-off": pixelIcon(16, 16, (p) => {
    p.box(2, 6, 3, 5, Y, K)
    p.poly(
      [
        [5, 6],
        [9, 2],
        [9, 14],
        [5, 10],
      ],
      Y,
      K,
    )
    p.line(11, 6, 15, 10, R).line(15, 6, 11, 10, R)
  }),
}

// Caption-button glyphs: Minimize points down, Maximize up, Restore both ways.
const glyph = (rows: string[], off: boolean) =>
  pixelIcon(rows[0].length, rows.length, (p) => {
    p.stamp(0, 0, rows, { "#": off ? G : K })
  })
const CAPS: Record<string, string[]> = {
  min: ["#######", ".#####.", "..###..", "...#..."],
  max: ["...#...", "..###..", ".#####.", "#######"],
  restore: ["...#...", "..###..", ".#####.", "#######", ".......", "#######", ".#####.", "..###..", "...#..."],
}
for (const [k, rows] of Object.entries(CAPS)) {
  const r = rows.map((x) => x.replace(/\./g, " "))
  icons[`cap-${k}`] = glyph(r, false)
  icons[`cap-${k}-off`] = glyph(r, true)
}

// Paint's toolbox, 16px on the button face. Each is drawn here pixel by pixel
// in the era's palette; none is copied from the period program.
const PAL: Record<string, string> = { K, W, S, G, N, T, Y, O, R, M, B, L, A, D, P }
const TOOL_ART: Record<string, string[]> = {
  select: [
    "................",
    "................",
    "..KK.KK.KK.KK...",
    "..K.........K...",
    "................",
    "..K.........K...",
    "..K.........K...",
    "................",
    "..K.........K...",
    "..K.........K...",
    "................",
    "..K.........K...",
    "..KK.KK.KK.KK...",
  ],
  eraser: [
    "................",
    "................",
    "................",
    ".......KKKKKKK..",
    "......KWWWWWKK..",
    ".....KWWWWWKGK..",
    "....KWWWWWKGGK..",
    "...KKKKKKKGGGK..",
    "...KSSSSSKGGGK..",
    "...KSSSSSKGGK...",
    "...KSSSSSKGK....",
    "...KSSSSSKK.....",
    "...KKKKKKK......",
  ],
  fill: [
    "................",
    "....KK..........",
    "...K..K.........",
    "..K..KWK........",
    ".K..KSSWK.......",
    ".K.KSSSSWK......",
    ".KKSSSSSSWK.....",
    ".KGSSSSSSSWK....",
    "..KGSSSSSSK.B...",
    "...KGSSSSK..B...",
    "....KGSSK..BBB..",
    ".....KGK...BBB..",
    "......K.....B...",
  ],
  picker: [
    "................",
    "............KK..",
    "...........KKKK.",
    "..........KKKKK.",
    ".........KGKKK..",
    "........KWWGK...",
    ".......KWWK.....",
    "......KWWK......",
    ".....KWWK.......",
    "....KWWK........",
    "...KWWK.........",
    "..KWK...........",
    ".KK.............",
  ],
  pencil: [
    "................",
    "............K...",
    "...........KRK..",
    "..........KRRMK.",
    ".........KWSMK..",
    "........KYYGK...",
    ".......KYYOK....",
    "......KYYOK.....",
    ".....KYYOK......",
    "....KYYOK.......",
    "...KWYOK........",
    "...KWSK.........",
    "..KKSK..........",
    "..KKK...........",
  ],
  brush: [
    "................",
    "............KK..",
    "...........KMMK.",
    "..........KMMK..",
    ".........KMMK...",
    "........KMMK....",
    ".......KWSK.....",
    "......KWSGK.....",
    ".....KKKKK......",
    "....KKKKKK......",
    "...KKKKKK.......",
    "..KKKKK.........",
    "..KKK...........",
    ".KK.............",
  ],
  spray: [
    "................",
    "..K.............",
    "....K.....KKK...",
    "..K...K...KSK...",
    "....K....KKKKK..",
    "..K......KWSGK..",
    ".........KWSGK..",
    ".........KWSGK..",
    ".........KRRRK..",
    ".........KRRRK..",
    ".........KWSGK..",
    ".........KWSGK..",
    ".........KWSGK..",
    ".........KKKKK..",
  ],
  text: [
    "................",
    "................",
    "................",
    ".......KK.......",
    ".......KK.......",
    "......K.KK......",
    "......K.KK......",
    ".....K...KK.....",
    ".....KKKKKK.....",
    "....K.....KK....",
    "....K.....KK....",
    "...K.......KK...",
    "..KKK.....KKKK..",
  ],
  line: [
    "................",
    "................",
    ".............K..",
    "............K...",
    "...........K....",
    "..........K.....",
    ".........K......",
    "........K.......",
    ".......K........",
    "......K.........",
    ".....K..........",
    "....K...........",
    "...K............",
    "..K.............",
  ],
  rect: [
    "................",
    "................",
    "................",
    "..KKKKKKKKKKKK..",
    "..K..........K..",
    "..K..........K..",
    "..K..........K..",
    "..K..........K..",
    "..K..........K..",
    "..K..........K..",
    "..K..........K..",
    "..K..........K..",
    "..KKKKKKKKKKKK..",
  ],
  rrect: [
    "................",
    "................",
    "................",
    "....KKKKKKKK....",
    "...K........K...",
    "..K..........K..",
    "..K..........K..",
    "..K..........K..",
    "..K..........K..",
    "..K..........K..",
    "..K..........K..",
    "...K........K...",
    "....KKKKKKKK....",
  ],
}
for (const [tool, rows] of Object.entries(TOOL_ART)) icons[`paint-${tool}`] = pixelIcon(16, 16, (p) => p.stamp(0, 0, rows, PAL))
icons["paint-ellipse"] = pixelIcon(16, 16, (p) => p.ellipse(8, 8, 7, 5, null, K))
// Paintbrush drew filled shapes with their own tools: solid in the ink colour.
icons["paint-frect"] = pixelIcon(16, 16, (p) => p.rect(2, 3, 12, 10, G).frame(2, 3, 12, 10, K))
icons["paint-fellipse"] = pixelIcon(16, 16, (p) => p.ellipse(8, 8, 7, 5, G, K))

// Our own splash mark: three windows cascading, one per primary.
icons.mark = pixelIcon(46, 38, (p) => {
  ;[R, D, B].forEach((c, i) => {
    const x = i * 8
    const y = i * 8
    p.box(x, y, 30, 22, W, K)
    p.rect(x + 1, y + 1, 28, 4, c)
    p.hline(x + 1, y + 5, 28, K)
  })
})

// Names the shared apps ask for.
icons.disk = icons.drive
icons["disk-sm"] = icons["drive-sm"]

export default icons
