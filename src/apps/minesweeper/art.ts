// Minesweeper's pictures, drawn in code into a sprite sheet: covered and
// open cells, the numbers, the mine, flag and question mark, the LED digits
// and the face. All original pixel drawings on the 16-colour palette.

export const CELL = 16
export const T = { covered: 0, open: 1, mine: 10, blast: 11, wrong: 12, flag: 13, query: 14, queryDown: 15 } as const
/** The tile of an open cell showing n (1..8). */
export const num = (n: number) => 1 + n

const FACE = "#c0c0c0"
const HI = "#ffffff"
const SHADOW = "#808080"
const INK = "#000000"
const RED = "#ff0000"

const NUM_COLOURS = ["", "#0000ff", "#008000", "#ff0000", "#000080", "#800000", "#008080", "#000000", "#808080"]

// 5x6 digits, drawn at twice the width and height: bold 2px strokes.
const DIGITS: Record<number, string[]> = {
  1: ["..#..", ".##..", "..#..", "..#..", "..#..", ".###."],
  2: [".###.", "#...#", "...#.", "..#..", ".#...", "#####"],
  3: ["####.", "....#", ".###.", "....#", "....#", "####."],
  4: ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#."],
  5: ["#####", "#....", "####.", "....#", "....#", "####."],
  6: [".###.", "#....", "####.", "#...#", "#...#", ".###."],
  7: ["#####", "....#", "...#.", "..#..", "..#..", "..#.."],
  8: [".###.", "#...#", ".###.", "#...#", "#...#", ".###."],
}

const QUESTION = [".###.", "#...#", "...#.", "..#..", ".....", "..#.."]

type G = CanvasRenderingContext2D

function px(g: G, x: number, y: number, w: number, h: number, c: string) {
  g.fillStyle = c
  g.fillRect(x, y, w, h)
}

function rows(g: G, ox: number, oy: number, art: string[], c: string, scale = 1) {
  g.fillStyle = c
  art.forEach((r, y) => [...r].forEach((ch, x) => ch === "#" && g.fillRect(ox + x * scale, oy + y * scale, scale, scale)))
}

function covered(g: G, ox: number) {
  px(g, ox, 0, CELL, CELL, FACE)
  px(g, ox, 0, CELL - 1, 2, HI)
  px(g, ox, 0, 2, CELL - 1, HI)
  px(g, ox + 1, CELL - 2, CELL - 1, 2, SHADOW)
  px(g, ox + CELL - 2, 1, 2, CELL - 1, SHADOW)
  px(g, ox + CELL - 1, 0, 1, 1, SHADOW)
  px(g, ox, CELL - 1, 1, 1, SHADOW)
}

function open(g: G, ox: number, bg = FACE) {
  px(g, ox, 0, CELL, CELL, bg)
  px(g, ox, 0, CELL, 1, SHADOW)
  px(g, ox, 0, 1, CELL, SHADOW)
}

function mine(g: G, ox: number) {
  // A spiked ball: a 9px body, four long spikes and four short ones.
  const body: [number, number, number][] = [
    [5, 3, 5],
    [4, 4, 7],
    [3, 5, 9],
    [3, 6, 9],
    [3, 8, 9],
    [3, 9, 9],
    [4, 10, 7],
    [5, 11, 5],
  ]
  for (const [x, y, w] of body) px(g, ox + x, y, w, 1, INK)
  px(g, ox + 1, 7, 13, 1, INK)
  px(g, ox + 7, 1, 1, 13, INK)
  for (const [x, y] of [
    [3, 3],
    [11, 3],
    [3, 11],
    [11, 11],
  ])
    px(g, ox + x, y, 1, 1, INK)
  px(g, ox + 5, 5, 2, 2, HI)
}

function flag(g: G, ox: number) {
  px(g, ox + 6, 3, 2, 1, RED)
  px(g, ox + 4, 4, 4, 1, RED)
  px(g, ox + 3, 5, 5, 1, RED)
  px(g, ox + 4, 6, 4, 1, RED)
  px(g, ox + 6, 7, 2, 1, RED)
  px(g, ox + 8, 3, 1, 8, INK)
  px(g, ox + 6, 10, 5, 1, INK)
  px(g, ox + 4, 11, 9, 2, INK)
}

let sheet: HTMLCanvasElement | null = null

/** All cell tiles in a row, 16px each, drawn once. */
export function cellSheet(): HTMLCanvasElement {
  if (sheet) return sheet
  const c = document.createElement("canvas")
  c.width = CELL * 16
  c.height = CELL
  const g = c.getContext("2d")!
  covered(g, T.covered * CELL)
  open(g, T.open * CELL)
  for (let n = 1; n <= 8; n++) {
    open(g, num(n) * CELL)
    rows(g, num(n) * CELL + 3, 2, DIGITS[n], NUM_COLOURS[n], 2)
  }
  open(g, T.mine * CELL)
  mine(g, T.mine * CELL)
  open(g, T.blast * CELL, RED)
  mine(g, T.blast * CELL)
  open(g, T.wrong * CELL)
  mine(g, T.wrong * CELL)
  for (let i = 0; i < 10; i++) {
    px(g, T.wrong * CELL + 3 + i, 3 + i, 1, 1, RED)
    px(g, T.wrong * CELL + 3 + i, 12 - i, 1, 1, RED)
  }
  covered(g, T.flag * CELL)
  flag(g, T.flag * CELL)
  covered(g, T.query * CELL)
  rows(g, T.query * CELL + 3, 2, QUESTION, INK, 2)
  open(g, T.queryDown * CELL)
  rows(g, T.queryDown * CELL + 3, 2, QUESTION, INK, 2)
  sheet = c
  return c
}

/* ------------------------------ LED digits ------------------------------ */

export const LED_W = 13
export const LED_H = 23

// Each segment as runs of [x, y, w, h], tapering at the ends.
const SEG: Record<string, [number, number, number, number][]> = {
  a: [
    [2, 1, 9, 1],
    [3, 2, 7, 1],
  ],
  b: [
    [11, 2, 1, 9],
    [10, 3, 1, 7],
  ],
  c: [
    [11, 12, 1, 9],
    [10, 13, 1, 7],
  ],
  d: [
    [2, 21, 9, 1],
    [3, 20, 7, 1],
  ],
  e: [
    [1, 12, 1, 9],
    [2, 13, 1, 7],
  ],
  f: [
    [1, 2, 1, 9],
    [2, 3, 1, 7],
  ],
  g: [
    [3, 10, 7, 1],
    [2, 11, 9, 1],
    [3, 12, 7, 1],
  ],
}
const LIT: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg", "-": "g" }

/** Three LED digits: -99 to 999, as the era's counters showed. */
export function drawLed(g: G, value: number) {
  const v = Math.max(-99, Math.min(999, Math.trunc(value)))
  const text = v < 0 ? `-${String(-v).padStart(2, "0")}` : String(v).padStart(3, "0")
  px(g, 0, 0, LED_W * 3, LED_H, INK)
  ;[...text].forEach((ch, i) => {
    const on = LIT[ch] ?? ""
    for (const s of "abcdefg") for (const [x, y, w, h] of SEG[s]) px(g, i * LED_W + x, y, w, h, on.includes(s) ? RED : "#800000")
  })
}

/* --------------------------------- Face --------------------------------- */

export type Mood = "smile" | "ooh" | "dead" | "cool"
export const FACE_SIZE = 17

export function drawFace(g: G, mood: Mood) {
  g.clearRect(0, 0, FACE_SIZE, FACE_SIZE)
  for (let y = 0; y < FACE_SIZE; y++)
    for (let x = 0; x < FACE_SIZE; x++) {
      const d = Math.hypot(x - 8, y - 8)
      if (d <= 7.1) px(g, x, y, 1, 1, "#ffff00")
      else if (d <= 8.3) px(g, x, y, 1, 1, INK)
    }
  if (mood === "dead") {
    for (const cx of [5, 11]) for (let i = -1; i <= 1; i++) {
      px(g, cx + i, 6 + i, 1, 1, INK)
      px(g, cx + i, 6 - i, 1, 1, INK)
    }
  } else if (mood === "cool") {
    px(g, 3, 5, 11, 1, INK)
    px(g, 4, 6, 4, 2, INK)
    px(g, 9, 6, 4, 2, INK)
    px(g, 5, 8, 2, 1, INK)
    px(g, 10, 8, 2, 1, INK)
  } else {
    px(g, 6, 5, 2, 2, INK)
    px(g, 10, 5, 2, 2, INK)
  }
  if (mood === "ooh") {
    px(g, 7, 10, 3, 1, INK)
    px(g, 6, 11, 1, 2, INK)
    px(g, 10, 11, 1, 2, INK)
    px(g, 7, 13, 3, 1, INK)
  } else if (mood === "dead") {
    px(g, 6, 11, 5, 1, INK)
    px(g, 5, 12, 1, 1, INK)
    px(g, 11, 12, 1, 1, INK)
  } else {
    px(g, 5, 10, 1, 1, INK)
    px(g, 11, 10, 1, 1, INK)
    px(g, 6, 11, 1, 1, INK)
    px(g, 10, 11, 1, 1, INK)
    px(g, 7, 12, 3, 1, INK)
  }
}
