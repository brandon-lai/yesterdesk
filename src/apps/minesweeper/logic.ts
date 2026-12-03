// Minesweeper's rules, apart from any drawing: a board is a flat array of
// cells, and every move returns a new board. The first reveal is never a
// mine (mines are laid after it, around it), as in the era's game.

export const COVERED = 0
export const OPEN = 1
export const FLAG = 2
export const QUERY = 3
export type CellState = typeof COVERED | typeof OPEN | typeof FLAG | typeof QUERY

export interface Board {
  w: number
  h: number
  mines: number
  /** Laid on the first reveal; until then every cell is empty. */
  laid: boolean
  mine: boolean[]
  state: CellState[]
  /** Neighbouring mines, per cell. */
  count: number[]
  status: "ready" | "playing" | "won" | "lost"
  /** The mine that went off. */
  blast: number
}

export function newBoard(w: number, h: number, mines: number): Board {
  const n = w * h
  return { w, h, mines: Math.min(mines, n - 1), laid: false, mine: new Array(n).fill(false), state: new Array(n).fill(COVERED), count: new Array(n).fill(0), status: "ready", blast: -1 }
}

export function neighbours(b: Pick<Board, "w" | "h">, i: number): number[] {
  const x = i % b.w
  const y = (i - x) / b.w
  const out: number[] = []
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue
      const nx = x + dx
      const ny = y + dy
      if (nx >= 0 && ny >= 0 && nx < b.w && ny < b.h) out.push(ny * b.w + nx)
    }
  return out
}

/** Lay the mines anywhere but `safe`, using `rand` (0..1). */
export function lay(b: Board, safe: number, rand: () => number = Math.random): Board {
  const n = b.w * b.h
  const cells = Array.from({ length: n }, (_, i) => i).filter((i) => i !== safe)
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[cells[i], cells[j]] = [cells[j], cells[i]]
  }
  const mine = new Array(n).fill(false)
  for (const i of cells.slice(0, b.mines)) mine[i] = true
  const count = mine.map((_, i) => neighbours(b, i).filter((j) => mine[j]).length)
  return { ...b, laid: true, mine, count }
}

const won = (b: Board) => b.state.every((s, i) => b.mine[i] || s === OPEN)

function finish(b: Board): Board {
  if (b.status !== "playing" || !won(b)) return b
  // A win flags every mine, as the counter reaching zero says.
  return { ...b, status: "won", state: b.state.map((s, i) => (b.mine[i] ? FLAG : s)) }
}

/** Open a cell; an empty one opens its neighbours, and so on outwards. */
export function reveal(b0: Board, i: number, rand?: () => number): Board {
  if (b0.status === "won" || b0.status === "lost") return b0
  if (b0.state[i] === OPEN || b0.state[i] === FLAG) return b0
  let b = b0.laid ? b0 : lay(b0, i, rand)
  b = { ...b, status: "playing", state: b.state.slice() }
  if (b.mine[i]) {
    b.state[i] = OPEN
    return { ...b, status: "lost", blast: i }
  }
  const stack = [i]
  while (stack.length) {
    const c = stack.pop()!
    if (b.state[c] === OPEN || b.state[c] === FLAG) continue
    b.state[c] = OPEN
    if (b.count[c] === 0) for (const j of neighbours(b, c)) if (b.state[j] !== OPEN && b.state[j] !== FLAG) stack.push(j)
  }
  return finish(b)
}

/** Right-click: covered, flagged, then (with marks on) a question mark. */
export function cycleMark(b: Board, i: number, marks: boolean): Board {
  if (b.status === "won" || b.status === "lost" || b.state[i] === OPEN) return b
  const next: CellState = b.state[i] === COVERED ? FLAG : b.state[i] === FLAG ? (marks ? QUERY : COVERED) : COVERED
  const state = b.state.slice()
  state[i] = next
  return { ...b, state }
}

/** Both buttons on an open number with as many flags around it: open the rest. */
export function chord(b: Board, i: number): Board {
  if (b.status !== "playing" || b.state[i] !== OPEN || b.count[i] === 0) return b
  const around = neighbours(b, i)
  if (around.filter((j) => b.state[j] === FLAG).length !== b.count[i]) return b
  let out = b
  for (const j of around) {
    if (out.state[j] === COVERED || out.state[j] === QUERY) out = reveal(out, j)
    if (out.status === "lost") break
  }
  return out
}

export const flagsLeft = (b: Board) => b.mines - b.state.filter((s) => s === FLAG).length

/** A board as a short string for the window's saved props, and back. */
export function encode(b: Board): string {
  const cells = b.state.map((s, i) => String((b.mine[i] ? 1 : 0) | (s << 1))).join("")
  return [b.w, b.h, b.mines, b.laid ? 1 : 0, b.status, b.blast, cells].join("|")
}

export function decode(s: string): Board | null {
  const [w, h, mines, laid, status, blast, cells] = s.split("|")
  const W = +w
  const H = +h
  if (!(W > 0 && H > 0) || !cells || cells.length !== W * H || !["ready", "playing", "won", "lost"].includes(status)) return null
  const mine = [...cells].map((c) => (+c & 1) === 1)
  const state = [...cells].map((c) => (+c >> 1) as CellState)
  const count = mine.map((_, i) => neighbours({ w: W, h: H }, i).filter((j) => mine[j]).length)
  return { w: W, h: H, mines: +mines, laid: laid === "1", mine, state, count, status: status as Board["status"], blast: +blast }
}
