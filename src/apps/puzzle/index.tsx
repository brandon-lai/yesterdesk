// Puzzle: the sliding 15-puzzle the Macs shipped as a desk accessory, and
// the game for every era that had no Minesweeper. The board is a canvas; its
// colours, font and edges come from the pack's CSS (--pz-face, --pz-ink,
// --pz-line, --pz-hole, --pz-light, --pz-dark, --pz-gloss, --pz-radius,
// --pz-gap), so an era skins it without code. A game in progress lives in the
// window's props, so it survives a closed tab; the fewest moves are kept in
// the desktop's scores.
//
// Beyond the era, for operability: the arrow keys slide the tile next to
// the space in that direction, and the moves are read out as they happen.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { useDesk, useEngine, useFitWindow, useWinId, useWinProps, useWindowMenus } from "../../engine/react"
import type { PuzzleOptions } from "../../engine/app-options"
import type { MenuDef } from "../../engine/types"
import { decode, encode, isSolved, push, shuffle, slide, type Dir, type Tiles } from "./logic"

type Props = { tiles?: string; moves?: number; time?: number }
type Best = { moves: number; time: number }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const ARROWS: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }

function hexRgb(c: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(c.trim())
  if (!m) return null
  const v = parseInt(m[1], 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

/** The canvas font from the longhands: the `font` shorthand serialises as "" when kerning or synthesis is off. */
const canvasFont = (cs: CSSStyleDeclaration) => `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`

/** Draw the board at k device pixels per screen pixel. */
function draw(c: HTMLCanvasElement, t: Tiles, n: number, size: number, k: number, twoTone: string[] | null) {
  const cs = getComputedStyle(c)
  const v = (name: string) => cs.getPropertyValue(name).trim()
  const face = v("--pz-face") || "#ffffff"
  const ink = v("--pz-ink") || "#000000"
  const line = v("--pz-line") || ink
  const hole = v("--pz-hole")
  const light = v("--pz-light")
  const dark = v("--pz-dark")
  const gloss = v("--pz-gloss")
  const radius = parseFloat(v("--pz-radius")) || 0
  const gap = parseFloat(v("--pz-gap")) || 0
  const W = n * size
  if (c.width !== W * k) c.width = c.height = W * k
  const g = c.getContext("2d")!
  g.setTransform(k, 0, 0, k, 0, 0)
  g.clearRect(0, 0, W, W)
  if (hole === "dither") {
    // A 50% checkerboard of ink on face: the 1-bit grey.
    const tileC = document.createElement("canvas")
    tileC.width = tileC.height = 2
    const tg = tileC.getContext("2d")!
    tg.fillStyle = face
    tg.fillRect(0, 0, 2, 2)
    tg.fillStyle = ink
    tg.fillRect(0, 0, 1, 1)
    tg.fillRect(1, 1, 1, 1)
    g.fillStyle = g.createPattern(tileC, "repeat")!
    g.fillRect(0, 0, W, W)
  } else if (hole) {
    g.fillStyle = hole
    g.fillRect(0, 0, W, W)
  }
  g.font = canvasFont(cs)
  g.textAlign = "center"
  g.textBaseline = "middle"
  for (let i = 0; i < t.length; i++) {
    if (!t[i]) continue
    const x = (i % n) * size + gap / 2
    const y = Math.floor(i / n) * size + gap / 2
    const s = size - gap
    g.beginPath()
    if (radius) g.roundRect(x + 0.5, y + 0.5, s - 1, s - 1, radius)
    else g.rect(x + 0.5, y + 0.5, s - 1, s - 1)
    g.fillStyle = face
    g.fill()
    if (gloss) {
      // Aqua's lozenge: a lighter band across the top half.
      const gr = g.createLinearGradient(0, y, 0, y + s / 2)
      gr.addColorStop(0, gloss)
      gr.addColorStop(1, "transparent")
      g.fillStyle = gr
      g.fill()
    }
    if (light && dark) {
      g.fillStyle = light
      g.fillRect(x + 1, y + 1, s - 3, 1)
      g.fillRect(x + 1, y + 1, 1, s - 3)
      g.fillStyle = dark
      g.fillRect(x + 1, y + s - 2, s - 2, 1)
      g.fillRect(x + s - 2, y + 1, 1, s - 2)
    }
    g.strokeStyle = line
    g.lineWidth = 1
    g.stroke()
    g.fillStyle = ink
    g.fillText(String(t[i]), x + s / 2, y + s / 2 + 1)
  }
  if (twoTone) {
    // A 1-bit era: every pixel to the nearer of its two colours, so the
    // numbers come out as hard as the rest of the screen.
    const [a, b] = twoTone.map(hexRgb)
    if (!a || !b) return
    const img = g.getImageData(0, 0, c.width, c.height)
    const d = img.data
    for (let p = 0; p < d.length; p += 4) {
      if (d[p + 3] === 0) continue
      const da = (d[p] - a[0]) ** 2 + (d[p + 1] - a[1]) ** 2 + (d[p + 2] - a[2]) ** 2
      const db = (d[p] - b[0]) ** 2 + (d[p + 1] - b[1]) ** 2 + (d[p + 2] - b[2]) ** 2
      const to = da <= db ? a : b
      d[p] = to[0]
      d[p + 1] = to[1]
      d[p + 2] = to[2]
      d[p + 3] = 255
    }
    g.putImageData(img, 0, 0)
  }
}

export default function Puzzle() {
  const eng = useEngine()
  const id = useWinId()
  const [p, set] = useWinProps<Props>()
  const skin = eng.pack.apps.puzzle
  const o = (skin?.options ?? {}) as PuzzleOptions
  const appName = skin?.title ?? "Puzzle"
  const win = eng.pack.behaviour.dialect === "win"
  const n = clamp(o.size ?? 4, 3, 6)
  const size = o.tile ?? 24
  const pal = eng.pack.paint.palette
  const twoTone = pal?.length === 2 ? pal : null

  const [tiles, setTiles] = useState<Tiles>(() => (p.tiles ? decode(p.tiles, n) : null) ?? shuffle(n))
  const [moves, setMoves] = useState(p.moves ?? 0)
  const [time, setTime] = useState(p.time ?? 0)
  const [said, setSaid] = useState("")
  const [fontsIn, setFontsIn] = useState(0)
  const best = useDesk((s) => s.scores.puzzle) as Best | undefined
  const done = isSolved(tiles)

  const boardRef = useRef<HTMLCanvasElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  useFitWindow(rootRef, { deps: [n, size] })
  const live = useRef({ tiles, moves, time })
  live.current = { tiles, moves, time }

  useEffect(() => {
    set({ tiles: encode(tiles), moves, time: live.current.time })
  }, [tiles, moves, set])
  useEffect(() => {
    if (time % 5 === 0) set({ time })
  }, [time, set])
  useEffect(() => () => set({ time: live.current.time }), [set])

  // The clock runs from the first move to the last.
  useEffect(() => {
    if (done || moves === 0) return
    const t = window.setInterval(() => setTime((v) => Math.min(9999, v + 1)), 1000)
    return () => window.clearInterval(t)
  }, [done, moves])

  // The numbers are drawn in the era's font, which may still be on its way.
  useEffect(() => {
    const c = boardRef.current
    if (!c || !document.fonts) return
    let alive = true
    void document.fonts.load(canvasFont(getComputedStyle(c))).then(() => alive && setFontsIn((v) => v + 1))
    return () => {
      alive = false
    }
  }, [])

  useLayoutEffect(() => {
    const c = boardRef.current
    if (!c) return
    const k = eng.pack.screen.pixelated ? 1 : Math.max(1, Math.ceil((window.devicePixelRatio || 1) * (eng.screen.scale || 1)))
    draw(c, tiles, n, size, k, twoTone)
  }, [eng, tiles, n, size, twoTone, fontsIn])

  const newGame = () => {
    setTiles(shuffle(n))
    setMoves(0)
    setTime(0)
    setSaid("New game.")
  }

  const finish = (m: number) => {
    const secs = Math.max(1, live.current.time)
    const cur = eng.desk.getState().scores.puzzle as Best | undefined
    const record = !cur || m < cur.moves || (m === cur.moves && secs < cur.time)
    if (record) eng.desk.getState().setScore("puzzle", { moves: m, time: secs })
    setSaid(`Solved in ${m} moves and ${secs} seconds.${record ? " That's your best." : ""}`)
    void eng.sound.play("alert")
  }

  const move = (next: Tiles | null, moved: number) => {
    if (!next || done) return
    const m = moves + 1
    setTiles(next)
    setMoves(m)
    if (isSolved(next)) finish(m)
    else setSaid(`Moved ${moved}. ${m} ${m === 1 ? "move" : "moves"}.`)
  }

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = Math.floor(((e.clientX - r.left) / r.width) * n)
    const y = Math.floor(((e.clientY - r.top) / r.height) * n)
    if (x < 0 || y < 0 || x >= n || y >= n) return
    const i = y * n + x
    move(slide(tiles, n, i), tiles[i])
  }

  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const dir = ARROWS[e.key]
    if (!dir) return
    e.preventDefault()
    const next = push(tiles, n, dir)
    if (!next) return
    const z = tiles.indexOf(0)
    move(next, next[z])
  }

  const describe = () => {
    const rows: string[] = []
    for (let y = 0; y < n; y++)
      rows.push(
        `Row ${y + 1}: ${tiles
          .slice(y * n, y * n + n)
          .map((v) => v || "space")
          .join(", ")}`,
      )
    return rows.join(". ")
  }

  const showBest = async () => {
    const cur = eng.desk.getState().scores.puzzle as Best | undefined
    const r = await eng.alert({
      title: appName,
      message: cur ? `Your best: ${cur.moves} moves, in ${cur.time} seconds.` : "No puzzle solved yet.",
      buttons: cur ? ["OK", "Reset"] : ["OK"],
      parent: id,
    })
    if (r === "Reset") eng.desk.getState().setScore("puzzle", undefined)
  }

  const menus = useMemo<MenuDef[]>(
    () =>
      win
        ? [
            {
              id: "game",
              label: "&Game",
              items: [
                { id: "new", label: "&New", shortcut: { key: "F2" }, onSelect: newGame },
                { id: "best", label: "&Best Score...", onSelect: () => void showBest() },
                { kind: "separator" },
                { id: "exit", label: "E&xit", onSelect: () => void eng.closeWindow(id) },
              ],
            },
          ]
        : [
            {
              id: "game",
              label: "Game",
              items: [
                { id: "new", label: "New Game", shortcut: { key: "N", mod: true }, onSelect: newGame },
                { id: "best", label: "Best Score…", onSelect: () => void showBest() },
                { kind: "separator" },
                { id: "close", label: "Close", onSelect: () => void eng.closeWindow(id) },
              ],
            },
          ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [win, n],
  )
  useWindowMenus(menus)

  return (
    <div className="yd-content yd-puzzle" data-done={done || undefined}>
      <div className="yd-puzzle-inner" ref={rootRef}>
        <canvas
          ref={boardRef}
          className="yd-puzzle-board"
          style={{ width: n * size, height: n * size }}
          tabIndex={0}
          data-autofocus
          role="application"
          aria-roledescription="sliding puzzle"
          aria-label={`${appName}, ${n} by ${n}. Arrow keys slide a tile into the space.${done ? " Solved." : ""}`}
          onPointerDown={onDown}
          onKeyDown={onKey}
          onFocus={(e) => e.currentTarget.matches(":focus-visible") && setSaid(describe())}
          onContextMenu={(e) => {
            e.preventDefault()
            e.stopPropagation()
          }}
        />
        {o.status && (
          <p className="yd-puzzle-status">
            {done ? `Solved in ${moves} moves` : `Moves: ${moves}`}
            {best ? ` · Best: ${best.moves}` : ""}
          </p>
        )}
        <p className="yd-vh" aria-live="polite">
          {said}
        </p>
      </div>
    </div>
  )
}
