// Minesweeper: the game every Windows era shipped. The board is a canvas
// drawn from a sprite sheet; the face and the counters sit above it. A game
// in progress lives in the window's props, so it survives a closed tab.
//
// Beyond the era, for operability: the board plays by keyboard (arrows,
// Space to open or chord, F to flag), a tap on an open number chords, and
// on touch screens a long press flags, with Flag Mode as the no-hold way.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { useDesk, useEngine, useFitWindow, useWinId, useWinProps, useWindowMenus } from "../../engine/react"
import type { MinesOptions } from "../../engine/app-options"
import type { MenuDef } from "../../engine/types"
import { stripMnemonic } from "../../engine/menu-model"
import { CELL, cellSheet, drawFace, drawLed, FACE_SIZE, LED_H, LED_W, num, T, type Mood } from "./art"
import { chord, COVERED, cycleMark, decode, encode, FLAG, flagsLeft, newBoard, OPEN, QUERY, reveal, type Board } from "./logic"

type Level = NonNullable<MinesOptions["levels"]>[number]
type Props = { level?: string; board?: string; time?: number; marks?: boolean; flagMode?: boolean }
type Best = Record<string, { time: number; name: string }>

const DEFAULT_LEVELS: Level[] = [
  { id: "beginner", label: "&Beginner", w: 9, h: 9, mines: 10 },
  { id: "intermediate", label: "&Intermediate", w: 16, h: 16, mines: 40 },
  { id: "expert", label: "&Expert", w: 30, h: 16, mines: 99 },
]
const LONG_PRESS = 450

interface Press {
  cell: number
  chord: boolean
  touch: boolean
  done: boolean
  timer?: number
}

export default function Minesweeper() {
  const eng = useEngine()
  const id = useWinId()
  const [p, set] = useWinProps<Props>()
  const o = (eng.pack.apps.minesweeper?.options ?? {}) as MinesOptions
  const levels = o.levels ?? DEFAULT_LEVELS
  const level = levels.find((l) => l.id === p.level) ?? levels[0]
  const marks = p.marks ?? true
  const coarse = useMemo(() => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches, [])

  const [board, setBoard] = useState<Board>(() => (p.board ? decode(p.board) : null) ?? newBoard(level.w, level.h, level.mines))
  const [time, setTime] = useState(p.time ?? 0)
  const [press, setPress] = useState<Press | null>(null)
  const [faceDown, setFaceDown] = useState(false)
  const [cursor, setCursor] = useState(-1)
  const [kbd, setKbd] = useState(false)
  const [said, setSaid] = useState("")
  const best = (useDesk((s) => s.scores.minesweeper) ?? {}) as Best

  const boardRef = useRef<HTMLCanvasElement>(null)
  const faceRef = useRef<HTMLCanvasElement>(null)
  const leftRef = useRef<HTMLCanvasElement>(null)
  const timeRef = useRef<HTMLCanvasElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  useFitWindow(rootRef, { deps: [board.w, board.h] })

  const live = useRef({ board, time, press })
  live.current = { board, time, press }

  // Keep the game in the window's props: the board on every move, the clock every few seconds.
  useEffect(() => {
    set({ board: encode(board), time: live.current.time })
  }, [board, set])
  useEffect(() => {
    if (time % 5 === 0) set({ time })
  }, [time, set])
  useEffect(() => () => set({ time: live.current.time }), [set])

  // The clock runs from the first click to the end of the game.
  useEffect(() => {
    if (board.status !== "playing") return
    const t = window.setInterval(() => setTime((v) => Math.min(999, v + 1)), 1000)
    return () => window.clearInterval(t)
  }, [board.status])

  const newGame = (lv: Level = level) => {
    setBoard(newBoard(lv.w, lv.h, lv.mines))
    setTime(0)
    setPress(null)
    setCursor(-1)
    set({ level: lv.id, time: 0 })
  }

  const play = (next: Board) => {
    const prev = live.current.board
    if (next === prev) return
    if (prev.status === "ready" && next.status !== "ready") setTime(1)
    setBoard(next)
    if (next.status === "lost" && prev.status !== "lost") setSaid("Game over: you hit a mine.")
    if (next.status === "won" && prev.status !== "won") void celebrate(Math.max(1, live.current.time))
  }

  const celebrate = async (secs: number) => {
    setSaid(`You won in ${secs} seconds.`)
    const mine = best[level.id]
    if (mine && mine.time <= secs) return
    const name = await eng.prompt({
      title: "Congratulations",
      message: `You have the fastest time for ${stripMnemonic(level.label).toLowerCase()} level. Please type your name.`,
      input: { value: "Anonymous", maxLength: 32, label: "Your name" },
      parent: id,
    })
    const cur = (eng.desk.getState().scores.minesweeper ?? {}) as Best
    eng.desk.getState().setScore("minesweeper", { ...cur, [level.id]: { time: secs, name: (name ?? "").trim() || "Anonymous" } })
    void showBest()
  }

  const showBest = async () => {
    const cur = (eng.desk.getState().scores.minesweeper ?? {}) as Best
    const lines = levels.map((l) => `${stripMnemonic(l.label)}: ${cur[l.id] ? `${cur[l.id].time} seconds, ${cur[l.id].name}` : "999 seconds, Anonymous"}`)
    const r = await eng.alert({ title: "Fastest Mine Sweepers", message: lines.join("\n"), buttons: ["OK", "Reset Scores"], parent: id })
    if (r === "Reset Scores") eng.desk.getState().setScore("minesweeper", {})
  }

  /* ------------------------------- Drawing ------------------------------- */

  const pressedCells = useMemo(() => {
    if (!press || press.done || press.cell < 0 || board.status === "won" || board.status === "lost") return new Set<number>()
    if (!press.chord) return new Set([press.cell])
    const x = press.cell % board.w
    const y = (press.cell - x) / board.w
    const out = new Set<number>()
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && y + dy >= 0 && x + dx < board.w && y + dy < board.h) out.add((y + dy) * board.w + x + dx)
    return out
  }, [press, board])

  useLayoutEffect(() => {
    const c = boardRef.current
    if (!c) return
    const g = c.getContext("2d")!
    const sheet = cellSheet()
    const over = board.status === "lost"
    for (let i = 0; i < board.w * board.h; i++) {
      const s = board.state[i]
      let t: number
      if (s === OPEN) t = board.mine[i] ? (i === board.blast ? T.blast : T.mine) : board.count[i] ? num(board.count[i]) : T.open
      else if (s === FLAG) t = over && !board.mine[i] ? T.wrong : T.flag
      else if (over && board.mine[i]) t = T.mine
      else if (s === QUERY) t = pressedCells.has(i) ? T.queryDown : T.query
      else t = pressedCells.has(i) ? T.open : T.covered
      const x = (i % board.w) * CELL
      const y = Math.floor(i / board.w) * CELL
      g.drawImage(sheet, t * CELL, 0, CELL, CELL, x, y, CELL, CELL)
    }
    if (kbd && cursor >= 0) {
      // The keyboard's cell: a dotted rectangle, the era's own focus mark.
      const x = (cursor % board.w) * CELL
      const y = Math.floor(cursor / board.w) * CELL
      g.fillStyle = "#000000"
      for (let k = 1; k < CELL - 1; k += 2) {
        g.fillRect(x + k, y + 1, 1, 1)
        g.fillRect(x + k, y + CELL - 2, 1, 1)
        g.fillRect(x + 1, y + k, 1, 1)
        g.fillRect(x + CELL - 2, y + k, 1, 1)
      }
    }
  }, [board, pressedCells, cursor, kbd])

  const mood: Mood = board.status === "lost" ? "dead" : board.status === "won" ? "cool" : press && !press.done && press.cell >= 0 ? "ooh" : "smile"
  useLayoutEffect(() => {
    const g = faceRef.current?.getContext("2d")
    if (g) drawFace(g, mood)
  }, [mood])
  const left = flagsLeft(board)
  useLayoutEffect(() => {
    const g = leftRef.current?.getContext("2d")
    if (g) drawLed(g, left)
  }, [left])
  useLayoutEffect(() => {
    const g = timeRef.current?.getContext("2d")
    if (g) drawLed(g, time)
  }, [time])

  /* -------------------------------- Input -------------------------------- */

  const cellAt = (e: { clientX: number; clientY: number }) => {
    const c = boardRef.current!
    const r = c.getBoundingClientRect()
    const x = Math.floor(((e.clientX - r.left) / r.width) * board.w)
    const y = Math.floor(((e.clientY - r.top) / r.height) * board.h)
    return x >= 0 && y >= 0 && x < board.w && y < board.h ? y * board.w + x : -1
  }
  const over = board.status === "won" || board.status === "lost"

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    setKbd(false)
    if (over) return
    const cell = cellAt(e)
    if (cell < 0) return
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // A pointer that is no longer down can't be captured; the press still works.
    }
    const touch = e.pointerType === "touch"
    if (touch) {
      const pr: Press = { cell, chord: false, touch, done: false }
      pr.timer = window.setTimeout(() => {
        pr.done = true
        play(cycleMark(live.current.board, pr.cell, marks))
        setPress({ ...pr })
      }, LONG_PRESS)
      setPress(pr)
      return
    }
    const both = (e.button === 0 && (e.buttons & 2) !== 0) || (e.button === 2 && (e.buttons & 1) !== 0) || e.button === 1
    if (both) {
      setPress({ cell, chord: true, touch, done: false })
      return
    }
    if (e.button === 2) {
      // The right button flags at once; held, it can still become a chord.
      play(cycleMark(board, cell, marks))
      setPress({ cell, chord: false, touch, done: true })
      return
    }
    if (e.button === 0) setPress({ cell, chord: false, touch, done: false })
  }

  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const pr = live.current.press
    if (pr && !pr.touch && e.button >= 0) {
      // Pointer events report a second button going down or up as a move.
      const both = (e.buttons & 3) === 3
      if (both && !pr.chord) return setPress({ ...pr, cell: cellAt(e), chord: true, done: false })
      if (!both && pr.chord && !pr.done) {
        setPress({ ...pr, done: true })
        if (pr.cell >= 0) play(chord(live.current.board, pr.cell))
        return
      }
    }
    if (!pr || pr.done) return
    const cell = cellAt(e)
    if (cell === pr.cell) return
    if (pr.touch) {
      // A finger that slides is scrolling or changing its mind, not pressing.
      window.clearTimeout(pr.timer)
      setPress(null)
      return
    }
    setPress({ ...pr, cell })
  }

  const onUp = () => {
    const pr = live.current.press
    if (!pr) return
    window.clearTimeout(pr.timer)
    setPress(null)
    if (pr.done || pr.cell < 0) return
    const b = live.current.board
    if (pr.chord) return play(chord(b, pr.cell))
    if (pr.touch && p.flagMode) return play(cycleMark(b, pr.cell, marks))
    if (b.state[pr.cell] === OPEN) return play(chord(b, pr.cell))
    play(reveal(b, pr.cell))
  }

  const onCancel = () => {
    const pr = live.current.press
    if (pr) window.clearTimeout(pr.timer)
    setPress(null)
  }

  const describe = (b: Board, i: number) => {
    const x = i % b.w
    const y = (i - x) / b.w
    const s = b.state[i]
    const what = s === FLAG ? "flagged" : s === QUERY ? "question mark" : s === COVERED ? "covered" : b.mine[i] ? "mine" : b.count[i] ? String(b.count[i]) : "empty"
    return `Row ${y + 1}, column ${x + 1}: ${what}`
  }

  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const b = board
    const cur = cursor < 0 ? Math.floor(b.h / 2) * b.w + Math.floor(b.w / 2) : cursor
    const x = cur % b.w
    const y = (cur - x) / b.w
    let n = -1
    if (e.key === "ArrowLeft") n = y * b.w + Math.max(0, x - 1)
    else if (e.key === "ArrowRight") n = y * b.w + Math.min(b.w - 1, x + 1)
    else if (e.key === "ArrowUp") n = Math.max(0, y - 1) * b.w + x
    else if (e.key === "ArrowDown") n = Math.min(b.h - 1, y + 1) * b.w + x
    else if (e.key === "Home") n = y * b.w
    else if (e.key === "End") n = y * b.w + b.w - 1
    if (n >= 0) {
      e.preventDefault()
      setKbd(true)
      setCursor(n)
      setSaid(describe(b, n))
      return
    }
    if (over || cursor < 0) return
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault()
      const next = b.state[cursor] === OPEN ? chord(b, cursor) : reveal(b, cursor)
      play(next)
      if (next.status === "playing" || next.status === "ready") setSaid(describe(next, cursor))
    } else if (e.key === "f" || e.key === "F") {
      e.preventDefault()
      const next = cycleMark(b, cursor, marks)
      play(next)
      setSaid(describe(next, cursor))
    }
  }

  /* -------------------------------- Menus -------------------------------- */

  const menus = useMemo<MenuDef[]>(
    () => [
      {
        id: "game",
        label: "&Game",
        items: [
          { id: "new", label: "&New", shortcut: { key: "F2" }, onSelect: () => newGame() },
          { kind: "separator" },
          ...levels.map((l) => ({ id: l.id, label: l.label, radio: true, checked: l.id === level.id, onSelect: () => newGame(l) })),
          { kind: "separator" },
          { id: "marks", label: "&Marks (?)", checked: marks, onSelect: () => set({ marks: !marks }) },
          ...(coarse ? [{ id: "flagmode", label: "&Flag Mode", checked: !!p.flagMode, onSelect: () => set({ flagMode: !p.flagMode }) }] : []),
          { kind: "separator" },
          { id: "best", label: "Best &Times...", onSelect: () => void showBest() },
          { kind: "separator" },
          { id: "exit", label: "E&xit", onSelect: () => void eng.closeWindow(id) },
        ],
      },
      { id: "help", label: "&Help", items: [{ id: "about", label: "&About Minesweeper...", onSelect: () => eng.about() }] },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [level.id, marks, p.flagMode, coarse, levels],
  )
  useWindowMenus(menus)

  const W = board.w * CELL
  const H = board.h * CELL
  return (
    <div className="yd-content yd-mines" data-status={board.status}>
      <div className="yd-mines-inner" ref={rootRef}>
        <div className="yd-mines-head">
          <canvas ref={leftRef} className="yd-led" width={LED_W * 3} height={LED_H} role="img" aria-label={`${left} mines left`} />
          <button
            type="button"
            className="yd-mines-face"
            data-pressed={faceDown || undefined}
            aria-label={board.status === "lost" ? "New game (you lost)" : board.status === "won" ? "New game (you won)" : "New game"}
            onPointerDown={() => setFaceDown(true)}
            onPointerUp={() => setFaceDown(false)}
            onPointerLeave={() => setFaceDown(false)}
            onClick={() => newGame()}
          >
            <canvas ref={faceRef} width={FACE_SIZE} height={FACE_SIZE} aria-hidden="true" />
          </button>
          <canvas ref={timeRef} className="yd-led" width={LED_W * 3} height={LED_H} role="img" aria-label={`${time} seconds`} />
        </div>
        <div className="yd-mines-board">
          <canvas
            ref={boardRef}
            width={W}
            height={H}
            tabIndex={0}
            data-autofocus
            role="application"
            aria-roledescription="minefield"
            aria-label={`Minefield, ${board.w} by ${board.h}, ${board.mines} mines. Arrow keys move, Space opens, F flags.`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onCancel}
            onLostPointerCapture={() => {
              const pr = live.current.press
              if (pr && !pr.chord) onCancel()
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              e.stopPropagation()
            }}
            onKeyDown={onKey}
            onFocus={(e) => setKbd(e.currentTarget.matches(":focus-visible"))}
            onBlur={() => setKbd(false)}
          />
        </div>
        <p className="yd-vh" aria-live="polite">
          {said}
        </p>
      </div>
    </div>
  )
}
