// The sliding puzzle: n×n tiles numbered 1..n²-1 and one space (0). A board
// is the tiles in reading order. Half of all arrangements can't be solved,
// so a shuffle checks the parity and fixes it with one swap.

export type Tiles = number[]

export function solved(n: number): Tiles {
  return Array.from({ length: n * n }, (_, i) => (i === n * n - 1 ? 0 : i + 1))
}

export function isSolved(t: Tiles): boolean {
  for (let i = 0; i < t.length - 1; i++) if (t[i] !== i + 1) return false
  return t[t.length - 1] === 0
}

/**
 * Whether the solved board can be reached. Count the pairs out of order; on
 * an odd width that count must be even. On an even width, each vertical move
 * changes the parity too, so add the space's row counted from the bottom.
 */
export function solvable(t: Tiles, n: number): boolean {
  let inv = 0
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) if (t[i] && t[j] && t[i] > t[j]) inv++
  if (n % 2 === 1) return inv % 2 === 0
  const fromBottom = n - Math.floor(t.indexOf(0) / n)
  return (inv + fromBottom) % 2 === 1
}

export function shuffle(n: number, rand: () => number = Math.random): Tiles {
  for (;;) {
    const t = solved(n)
    for (let i = t.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[t[i], t[j]] = [t[j], t[i]]
    }
    if (!solvable(t, n)) {
      // Swapping two numbered tiles flips the parity.
      const a = t.findIndex((v) => v !== 0)
      const b = t.findIndex((v, i) => v !== 0 && i !== a)
      ;[t[a], t[b]] = [t[b], t[a]]
    }
    if (!isSolved(t)) return t
  }
}

/**
 * Slide the tile at i toward the space, carrying the tiles between them, when
 * it shares a row or a column with the space. Null when it can't move.
 */
export function slide(t: Tiles, n: number, i: number): Tiles | null {
  const z = t.indexOf(0)
  if (i < 0 || i >= t.length || i === z) return null
  const [ix, iy, zx, zy] = [i % n, Math.floor(i / n), z % n, Math.floor(z / n)]
  let step: number
  if (iy === zy) step = ix < zx ? 1 : -1
  else if (ix === zx) step = iy < zy ? n : -n
  else return null
  const out = t.slice()
  for (let k = z; k !== i; k -= step) out[k] = out[k - step]
  out[i] = 0
  return out
}

export type Dir = "up" | "down" | "left" | "right"

/** Move the neighbouring tile into the space, in the direction of the arrow. */
export function push(t: Tiles, n: number, dir: Dir): Tiles | null {
  const z = t.indexOf(0)
  const zx = z % n
  const zy = Math.floor(z / n)
  // The tile that moves sits on the far side of the space from where it goes.
  const from = dir === "up" ? (zy < n - 1 ? z + n : -1) : dir === "down" ? (zy > 0 ? z - n : -1) : dir === "left" ? (zx < n - 1 ? z + 1 : -1) : zx > 0 ? z - 1 : -1
  return from < 0 ? null : slide(t, n, from)
}

export const encode = (t: Tiles) => t.join(",")
export function decode(s: string, n: number): Tiles | null {
  const t = s.split(",").map(Number)
  if (t.length !== n * n || [...t].sort((a, b) => a - b).some((v, i) => v !== i)) return null
  return t
}
