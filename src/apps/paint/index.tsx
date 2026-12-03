// Paint, the picture editor every era shares: Paint in Windows 95, MacPaint
// in System 1. The pixels are raster.ts's; each era picks the tools, the
// palette, the undo depth and the words. A picture is a PNG on the shared
// volume, seen through the era's palette. Unsaved work lives in the
// window's props as a PNG draft, so it survives a closed tab exactly as the
// window does.
//
// Beyond the era, for operability: every tool, option and colour is a radio
// button reachable by keyboard (arrow keys move within each group), Shift+
// Enter on a colour sets the background colour, clicking the colour
// indicator swaps the two colours (the touch way to draw with the
// background colour), and Image > Attributes resizes the picture without a
// drag. Drawing itself needs a pointer, as it always did.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { Icon, useEngine, useWinId, useWinProps, useWindowMenus } from "../../engine/react"
import { Tip } from "../../engine/controls"
import type { PaintOptions, PaintTool } from "../../engine/app-options"
import type { MenuDef, MenuEntry } from "../../engine/types"
import { decodePng, encodePng, eraPalette, eraView } from "../../engine/picture"
import { tileUrl } from "../../engine/pixelart"
import { fitsPalette } from "../../fs/pixels"
import { basename, dirname } from "../../fs/names"
import {
  blank,
  blit,
  clone,
  constrain,
  crop,
  fillRect,
  flood,
  fromRGBA,
  get,
  hexToU32,
  invert,
  pattern,
  resize,
  roundTip,
  shape,
  solid,
  spray,
  squareTip,
  stroke,
  toRGBA,
  u32ToHex,
  type Img,
  type Ink,
} from "./raster"
import { BRUSHES, brushTip, colorName, dataUrlToBytes, DRAFT_MAX, drawText, ERASERS, LINE_WIDTHS, SHAPES, SPRAYS, TOOL_INFO, type BrushShape } from "./tools"

type Props = {
  path?: string
  /** Unsaved work, as a PNG data URL. */
  draft?: string
  dirty?: boolean
  /** The file had colours this era can't show; saving over it asks first. */
  lossy?: boolean
  tool?: PaintTool
  fg?: string
  bg?: string
  line?: number
  brush?: number
  fillStyle?: number
  eraser?: number
  spray?: number
  opaque?: boolean
  /** The chosen fill pattern, where the era paints with patterns. */
  pat?: number
  showTools?: boolean
  showColors?: boolean
  showStatus?: boolean
}

interface Sel {
  x: number
  y: number
  w: number
  h: number
  /** Lifted pixels, floating over the picture until they're set down. */
  float?: Img
}
interface Box {
  x: number
  y: number
  w: number
  h: number
}
interface Drag {
  tool: PaintTool
  button: number
  pointer: number
  x0: number
  y0: number
  x: number
  y: number
  before: Img
  /** The select tool: dragging the selection, held at this offset. */
  move?: { dx: number; dy: number }
  /** The pencil's ink for the whole stroke, fixed where it began. */
  ink?: Ink
  timer?: number
  changed?: boolean
  onKey?: (e: globalThis.KeyboardEvent) => void
}

const DEFAULT_TOOLS: PaintTool[] = ["select", "eraser", "fill", "picker", "pencil", "brush", "spray", "text", "line", "rect", "ellipse", "rrect"]
const DEFAULT_PROMPT: NonNullable<PaintOptions["savePrompt"]> = {
  message: "Save changes to {doc}?",
  buttons: ["Yes", "No", "Cancel"],
  icon: "warning",
}
const MAX_SIDE = 1600
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/** The one clipboard every Paint window shares, as the period's did. */
let clipboard: Img | null = null

/** Arrow keys inside a radio group: move, pick, and take focus along. */
function rove(e: KeyboardEvent<HTMLElement>, i: number, n: number, step: { h: number; v: number }, pick: (j: number) => void) {
  const k = e.key
  const delta = k === "ArrowRight" ? step.h : k === "ArrowLeft" ? -step.h : k === "ArrowDown" ? step.v : k === "ArrowUp" ? -step.v : k === "Home" ? -i : k === "End" ? n - 1 - i : null
  if (delta === null) return
  e.preventDefault()
  const j = i + delta
  if (j < 0 || j >= n || j === i) return
  pick(j)
  e.currentTarget.closest("[role=radiogroup]")?.querySelectorAll<HTMLElement>("[role=radio]")[j]?.focus()
}

export default function Paint() {
  const eng = useEngine()
  const id = useWinId()
  const [p, set] = useWinProps<Props>()
  const skin = eng.pack.apps.paint
  const o = (skin?.options ?? {}) as PaintOptions
  const win = eng.pack.behaviour.dialect === "win"
  const appName = skin?.title ?? "Paint"
  const palette = o.palette ?? eng.pack.paint.palette ?? ["#000000", "#ffffff"]
  const patterns = o.patterns?.length ? o.patterns : null
  const tools = o.tools ?? DEFAULT_TOOLS
  const tool: PaintTool = p.tool && tools.includes(p.tool) ? p.tool : tools.includes("pencil") ? "pencil" : tools[0]
  const fg = p.fg ?? palette[0]
  const bg = p.bg ?? palette[1] ?? "#ffffff"
  const lineW = LINE_WIDTHS[p.line ?? 0] ?? 1
  const brush = BRUSHES[p.brush ?? 1] ?? BRUSHES[1]
  const fillStyle = p.fillStyle ?? 0
  const eraserSize = ERASERS[p.eraser ?? 2] ?? 8
  const sprayR = SPRAYS[p.spray ?? 0] ?? 4
  const opaque = p.opaque ?? true
  const patIdx = patterns ? clamp(p.pat ?? 0, 0, patterns.length - 1) : 0
  const showTools = p.showTools ?? true
  const showColors = p.showColors ?? true
  const showStatus = p.showStatus ?? true
  const undoDepth = o.undo ?? 3
  const toolName = (t: PaintTool) => o.toolNames?.[t] ?? TOOL_INFO[t].name
  const idleHelp = "Pick a tool, then drag in the picture."

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const workRef = useRef<HTMLDivElement>(null)
  const marqRef = useRef<HTMLDivElement>(null)
  const curRef = useRef<HTMLDivElement>(null)
  const posRef = useRef<HTMLSpanElement>(null)
  const sizeRef = useRef<HTMLSpanElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const imgRef = useRef<Img | null>(null)
  const selRef = useRef<Sel | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const undoRef = useRef<Img[]>([])
  const redoRef = useRef<Img[]>([])
  const prevTool = useRef<PaintTool>(tool)
  const frame = useRef(0)
  const handleDrag = useRef<{
    kind: "r" | "b" | "rb"
    x0: number
    y0: number
    w: number
    h: number
    k: number
    to: { w: number; h: number }
  } | null>(null)

  const [dims, setDims] = useState<{ w: number; h: number } | null>(null)
  const [hasSel, setHasSel] = useState(false)
  const [textBox, setTextBox] = useState<Box | null>(null)
  const textBoxRef = useRef<Box | null>(null)
  textBoxRef.current = textBox
  const [ghost, setGhost] = useState<{ w: number; h: number } | null>(null)
  const [, setHist] = useState(0)
  const [help, setHelp] = useState<string | null>(null)

  // The latest render's values, for handlers that outlive it.
  const live = useRef({ p, fg, bg, opaque })
  live.current = { p, fg, bg, opaque }

  /* ------------------------------ Pixels ------------------------------ */

  /** The picture as it shows: the floating selection set down on it. */
  const composite = (): Img => {
    const img = imgRef.current!
    const s = selRef.current
    if (!s?.float) return img
    const out = clone(img)
    blit(out, s.float, s.x, s.y, live.current.opaque ? undefined : hexToU32(live.current.bg))
    return out
  }
  const present = () => {
    frame.current = 0
    const c = canvasRef.current
    const img = imgRef.current
    if (!c || !img) return
    if (c.width !== img.w || c.height !== img.h) {
      c.width = img.w
      c.height = img.h
    }
    const src = composite()
    c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(src.px.buffer as ArrayBuffer, src.px.byteOffset, src.w * src.h * 4), src.w, src.h), 0, 0)
  }
  const schedule = () => {
    if (!frame.current) frame.current = requestAnimationFrame(present)
  }
  const syncSel = () => {
    const el = marqRef.current
    if (!el) return
    const s = selRef.current
    if (!s || s.w <= 0 || s.h <= 0) {
      el.style.display = "none"
      return
    }
    el.style.display = "block"
    el.style.transform = `translate(${s.x}px, ${s.y}px)`
    el.style.width = `${s.w}px`
    el.style.height = `${s.h}px`
  }
  const showSize = (w?: number, h?: number) => {
    if (sizeRef.current) sizeRef.current.textContent = w === undefined ? "" : `${w}x${h}`
  }

  const setImage = (img: Img) => {
    imgRef.current = img
    selRef.current = null
    syncSel()
    setHasSel(false)
    setDims({ w: img.w, h: img.h })
    present()
  }
  // The canvas arrives with the first picture, and is redrawn when its size changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => present(), [dims])

  /** Unsaved now: keep a draft in the window's props, written at once so a closing tab can't outrun it. */
  const markDirty = () => {
    present()
    const c = canvasRef.current
    let draft: string | undefined
    if (c) {
      const url = c.toDataURL("image/png")
      if (url.length <= DRAFT_MAX) draft = url
    }
    set({ dirty: true, draft })
  }

  const pushUndo = (snap: Img) => {
    undoRef.current.push(snap)
    if (undoRef.current.length > undoDepth) undoRef.current.shift()
    redoRef.current = []
    setHist((h) => h + 1)
  }

  /* ------------------------------ Loading ----------------------------- */

  const newSize = o.newSize ?? eng.pack.paint.newSize
  const blankPicture = () => blank(newSize.w, newSize.h, hexToU32(palette[1] ?? "#ffffff"))

  const readPicture = async (path: string): Promise<{ img: Img; lossy: boolean }> => {
    const orig = await decodePng(await eng.vol.readBytes(path))
    const pal = eraPalette(eng.pack)
    const px = eraView(eng.pack, orig)
    return {
      img: fromRGBA(px.width, px.height, px.data),
      lossy: pal ? !fitsPalette(orig, pal) : false,
    }
  }

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        if (p.dirty && p.draft) {
          const px = await decodePng(dataUrlToBytes(p.draft))
          if (alive) setImage(fromRGBA(px.width, px.height, px.data))
          return
        }
        if (p.path) {
          const r = await readPicture(p.path)
          if (!alive) return
          setImage(r.img)
          set({ lossy: r.lossy, dirty: false, draft: undefined })
          return
        }
        if (alive) setImage(blankPicture())
      } catch (err) {
        if (!alive) return
        setImage(blankPicture())
        set({ path: undefined, dirty: false, draft: undefined })
        void eng.fail(err, id)
      }
    })()
    return () => {
      alive = false
    }
    // Load once, for what the window opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      if (dragRef.current?.timer) window.clearInterval(dragRef.current.timer)
    },
    [],
  )

  /* ---------------------------- The document --------------------------- */

  const untitled = eng.pack.vocab.untitledPicture
  const docName = p.path ? eng.label({ name: basename(p.path), path: p.path }) : untitled
  const title = (o.titleFormat ?? "{doc} - {app}").replace("{doc}", docName).replace("{app}", appName)
  useEffect(() => {
    eng.desk.getState().setTitle(id, title)
  }, [eng, id, title])
  const liveDoc = useRef(docName)
  liveDoc.current = docName

  /** Set the floating selection down on the picture, keeping the marquee. */
  const dropFloat = () => {
    const s = selRef.current
    const img = imgRef.current
    if (!s?.float || !img) return
    blit(img, s.float, s.x, s.y, live.current.opaque ? undefined : hexToU32(live.current.bg))
    s.float = undefined
  }
  const deselect = () => {
    dropFloat()
    selRef.current = null
    syncSel()
    setHasSel(false)
    schedule()
  }
  const commitText = () => {
    const box = textBoxRef.current
    const ta = taRef.current
    const img = imgRef.current
    textBoxRef.current = null
    setTextBox(null)
    if (!box || !ta || !img || !ta.value.trim()) return
    const cs = getComputedStyle(ta)
    const before = clone(img)
    const L = live.current
    drawText(img, box, ta.value, `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, parseFloat(cs.lineHeight) || 13, solid(hexToU32(L.fg)), L.opaque ? solid(hexToU32(L.bg)) : null)
    pushUndo(before)
    markDirty()
  }
  const commitAll = () => {
    commitText()
    deselect()
  }

  const pixelsOf = (img: Img) => ({
    width: img.w,
    height: img.h,
    data: toRGBA(img),
  })

  /** Save; the path written, or null if nothing was. */
  const save = async (as: boolean): Promise<string | null> => {
    commitAll()
    const img = imgRef.current
    if (!img) return null
    const L = live.current
    let path = L.p.path
    if (path && !as && !L.p.dirty) return path
    if (path && !as && L.p.lossy) {
      const r = await eng.alert({
        icon: "warning",
        title: appName,
        message: `${liveDoc.current} has colours ${appName} can't show.`,
        detail: "Saving it here keeps only the colours you see. Do you want to save it anyway?",
        buttons: ["Yes", "No"],
        parent: id,
      })
      if (r !== "Yes") return null
    }
    if (!path || as) {
      path =
        (await eng.fileDialog({
          kind: "save",
          filter: "picture",
          name: path ? eng.label({ name: basename(path), path }) : untitled,
          dir: path ? dirname(path) : "/Pictures",
          parent: id,
        })) ?? undefined
      if (!path) return null
    }
    try {
      await eng.vol.writeBytes(path, await encodePng(pixelsOf(imgRef.current ?? img)))
    } catch (err) {
      await eng.fail(err, id)
      return null
    }
    set({ path, draft: undefined, dirty: false, lossy: false })
    eng.desk.getState().addRecent(path)
    return path
  }

  /** Unsaved work: save it, throw it away, or stop. True means go ahead. */
  const settle = async (): Promise<boolean> => {
    commitAll()
    if (!live.current.p.dirty) return true
    const sp = o.savePrompt ?? DEFAULT_PROMPT
    const fill = (s: string) => s.replace("{doc}", liveDoc.current)
    const r = await eng.alert({
      icon: sp.icon ?? "warning",
      title: appName,
      message: fill(sp.message),
      detail: sp.detail && fill(sp.detail),
      buttons: [...sp.buttons],
      parent: id,
    })
    if (r === sp.buttons[0]) return (await save(false)) !== null
    return r === sp.buttons[1]
  }
  const settleRef = useRef(settle)
  settleRef.current = settle
  useEffect(() => {
    eng.closeGuards.set(id, () => settleRef.current())
    return () => {
      eng.closeGuards.delete(id)
    }
  }, [eng, id])

  const fresh = (img: Img, props: Partial<Props>) => {
    undoRef.current = []
    redoRef.current = []
    setHist((h) => h + 1)
    setImage(img)
    set({ draft: undefined, dirty: false, lossy: false, ...props })
  }

  /* ------------------------------ Commands ----------------------------- */

  const resizeTo = (w: number, h: number) => {
    const img = imgRef.current
    if (!img || (w === img.w && h === img.h)) return
    pushUndo(clone(img))
    setImage(resize(img, w, h, hexToU32(live.current.bg)))
    markDirty()
  }

  const commands = {
    async newPicture() {
      if (await settle()) fresh(blankPicture(), { path: undefined })
    },
    async open() {
      if (!(await settle())) return
      const path = await eng.fileDialog({
        kind: "open",
        filter: "picture",
        dir: live.current.p.path ? dirname(live.current.p.path) : "/Pictures",
        parent: id,
      })
      if (!path) return
      try {
        const r = await readPicture(path)
        fresh(r.img, { path, lossy: r.lossy })
        eng.desk.getState().addRecent(path)
      } catch (err) {
        await eng.fail(err, id)
      }
    },
    async wallpaper(mode: "tile" | "center") {
      const path = await save(false)
      if (path) eng.desk.getState().setWallpaper({ id: "file", path, mode })
    },
    undo() {
      commitText()
      const prev = undoRef.current.pop()
      if (!prev || !imgRef.current) return
      // A floating selection goes with it: lifting it was the step undone.
      redoRef.current.push(composite())
      setImage(prev)
      setHist((h) => h + 1)
      markDirty()
    },
    redo() {
      const next = redoRef.current.pop()
      if (!next || !imgRef.current) return
      commitText()
      undoRef.current.push(composite())
      setImage(next)
      setHist((h) => h + 1)
      markDirty()
    },
    copy() {
      const s = selRef.current
      const img = imgRef.current
      if (!s || !img) return
      clipboard = s.float ? clone(s.float) : crop(img, s.x, s.y, s.w, s.h)
      setHist((h) => h + 1)
    },
    clear() {
      const s = selRef.current
      const img = imgRef.current
      if (!s || !img) return
      // A lifted selection has already left the background colour behind.
      if (!s.float) {
        pushUndo(clone(img))
        fillRect(img, s.x, s.y, s.x + s.w - 1, s.y + s.h - 1, solid(hexToU32(live.current.bg)))
      }
      selRef.current = null
      syncSel()
      setHasSel(false)
      markDirty()
    },
    cut() {
      commands.copy()
      commands.clear()
    },
    paste() {
      const img = imgRef.current
      if (!clipboard || !img) return
      commitAll()
      pushUndo(clone(img))
      // It lands at the top left of what's in view.
      const work = workRef.current
      const c = canvasRef.current
      let x = 0
      let y = 0
      if (work && c) {
        const wr = work.getBoundingClientRect()
        const cr = c.getBoundingClientRect()
        const k = cr.width / img.w || 1
        x = clamp(Math.floor((wr.left - cr.left) / k), 0, img.w - 1)
        y = clamp(Math.floor((wr.top - cr.top) / k), 0, img.h - 1)
      }
      selRef.current = {
        x,
        y,
        w: clipboard.w,
        h: clipboard.h,
        float: clone(clipboard),
      }
      syncSel()
      setHasSel(true)
      markDirty()
      if (live.current.p.tool !== "select" && tools.includes("select")) set({ tool: "select" })
    },
    selectAll() {
      const img = imgRef.current
      if (!img) return
      commitAll()
      selRef.current = { x: 0, y: 0, w: img.w, h: img.h }
      syncSel()
      setHasSel(true)
      if (tools.includes("select")) set({ tool: "select" })
    },
    invert() {
      const img = imgRef.current
      if (!img) return
      commitText()
      dropFloat()
      pushUndo(clone(img))
      const s = selRef.current
      if (s) invert(img, s.x, s.y, s.x + s.w - 1, s.y + s.h - 1)
      else invert(img)
      markDirty()
    },
    clearImage() {
      const img = imgRef.current
      if (!img) return
      commitAll()
      pushUndo(clone(img))
      fillRect(img, 0, 0, img.w - 1, img.h - 1, solid(hexToU32(live.current.bg)))
      markDirty()
    },
    async attributes() {
      const img = imgRef.current
      if (!img) return
      commitAll()
      const r = await eng.prompt({
        title: "Attributes",
        message: "Width and height, in pixels:",
        input: {
          value: `${img.w} x ${img.h}`,
          label: "Width and height",
          maxLength: 16,
        },
        buttons: ["OK", "Cancel"],
        parent: id,
      })
      if (r == null) return
      const m = /(\d+)\D+(\d+)/.exec(r)
      if (!m) {
        await eng.alert({
          icon: "warning",
          title: "Attributes",
          message: "Type a width and a height, like 320 x 200.",
          parent: id,
        })
        return
      }
      resizeTo(clamp(+m[1], 1, MAX_SIDE), clamp(+m[2], 1, MAX_SIDE))
    },
  }
  const cmd = useRef(commands)
  cmd.current = commands

  const chooseTool = (t: PaintTool) => {
    if (t === tool) return
    commitAll()
    if (t === "picker") prevTool.current = tool
    set({ tool: t })
  }

  /* ------------------------------ Drawing ------------------------------ */

  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const c = canvasRef.current!
    const r = c.getBoundingClientRect()
    return [Math.floor(((e.clientX - r.left) * c.width) / (r.width || 1)), Math.floor(((e.clientY - r.top) * c.height) / (r.height || 1))]
  }
  const inks = (button: number) => {
    const a = hexToU32(button === 2 ? bg : fg)
    const b = hexToU32(button === 2 ? fg : bg)
    // MacPaint's brush, spray, bucket and filled shapes lay down the chosen
    // pattern; lines, outlines and the pencil stay solid ink.
    const paint = patterns ? pattern(patterns[patIdx], a, b) : solid(a)
    return { ink: solid(a), other: solid(b), paint, a, b }
  }
  const erase = (img: Img, x0: number, y0: number, x1: number, y1: number, button: number) => {
    const tip = squareTip(eraserSize)
    const bgU = hexToU32(bg)
    const fgU = hexToU32(fg)
    // The right button is the colour eraser: only the foreground colour turns to background.
    const ink: Ink = button === 2 ? (x, y) => (img.px[y * img.w + x] === fgU ? bgU : img.px[y * img.w + x]) : solid(bgU)
    stroke(img, x0, y0, x1, y1, tip, ink)
  }
  const drawShape = (img: Img, dr: Drag, x: number, y: number, shift: boolean) => {
    img.px.set(dr.before.px)
    const [x1, y1] = shift ? constrain(dr.x0, dr.y0, x, y, dr.tool === "line" ? "line" : "box") : [x, y]
    const { ink, other, paint } = inks(dr.button)
    if (dr.tool === "line") stroke(img, dr.x0, dr.y0, x1, y1, roundTip(lineW), ink)
    else {
      const kind = dr.tool === "rect" || dr.tool === "frect" ? "rect" : dr.tool === "rrect" ? "rrect" : "ellipse"
      const filled = dr.tool === "frect" || dr.tool === "fellipse"
      const style = filled ? 1 : o.fillStyles ? fillStyle : 0
      shape(img, kind, dr.x0, dr.y0, x1, y1, style === 0 ? { t: lineW, outline: ink } : style === 1 ? { t: lineW, outline: ink, fill: filled ? paint : other } : { t: lineW, fill: ink })
    }
    showSize(Math.abs(x1 - dr.x0) + 1, Math.abs(y1 - dr.y0) + 1)
  }
  const marquee = (dr: Drag, x: number, y: number) => {
    const img = imgRef.current!
    const ax = clamp(Math.min(dr.x0, x), 0, img.w - 1)
    const ay = clamp(Math.min(dr.y0, y), 0, img.h - 1)
    const bx = clamp(Math.max(dr.x0, x), 0, img.w - 1)
    const by = clamp(Math.max(dr.y0, y), 0, img.h - 1)
    selRef.current = { x: ax, y: ay, w: bx - ax + 1, h: by - ay + 1 }
    syncSel()
    showSize(bx - ax + 1, by - ay + 1)
  }
  const pick = (x: number, y: number, button: number) => {
    const v = imgRef.current && get(composite(), x, y)
    if (v === undefined || v === null) return
    set(button === 2 ? { bg: u32ToHex(v) } : { fg: u32ToHex(v) })
  }

  const endDrag = (dr: Drag) => {
    dragRef.current = null
    if (dr.timer) window.clearInterval(dr.timer)
    if (dr.onKey) window.removeEventListener("keydown", dr.onKey, true)
  }
  /** Escape, or the other button, calls off the drag in progress. */
  const cancel = () => {
    const dr = dragRef.current
    const img = imgRef.current
    if (!dr || !img) return
    endDrag(dr)
    showSize()
    if (dr.tool === "select" || dr.tool === "text") {
      if (!dr.move) {
        selRef.current = null
        syncSel()
        setHasSel(false)
      }
      return
    }
    if (img.w === dr.before.w && img.h === dr.before.h) img.px.set(dr.before.px)
    schedule()
  }
  const cancelRef = useRef(cancel)
  cancelRef.current = cancel

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    const img = imgRef.current
    if (!img || dragRef.current || (e.button !== 0 && e.button !== 2)) return
    e.preventDefault()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Capture is a nicety: the drag still works inside the picture.
    }
    if (textBoxRef.current) {
      commitText()
      if (tool === "text") return
    }
    const [x, y] = at(e)
    const dr: Drag = {
      tool,
      button: e.button,
      pointer: e.pointerId,
      x0: x,
      y0: y,
      x,
      y,
      before: clone(img),
    }
    dragRef.current = dr
    dr.onKey = (ev) => {
      if (ev.key !== "Escape") return
      ev.preventDefault()
      ev.stopPropagation()
      cancelRef.current()
    }
    window.addEventListener("keydown", dr.onKey, true)
    const { ink, paint, a, b } = inks(e.button)
    switch (tool) {
      case "pencil":
        // MacPaint's pencil draws white when it starts on a black pixel.
        dr.ink = patterns && get(img, x, y) === a ? solid(b) : ink
        stroke(img, x, y, x, y, [[0, 0]], dr.ink)
        dr.changed = true
        break
      case "brush":
        stroke(img, x, y, x, y, brushTip(brush), paint)
        dr.changed = true
        break
      case "eraser":
        erase(img, x, y, x, y, e.button)
        dr.changed = true
        break
      case "spray": {
        const n = Math.round(sprayR * 1.5) + 2
        spray(img, x, y, sprayR, n, paint)
        dr.changed = true
        dr.timer = window.setInterval(() => {
          const d = dragRef.current
          const im = imgRef.current
          if (!d || !im) return
          spray(im, d.x, d.y, sprayR, n, paint)
          schedule()
        }, 40)
        break
      }
      case "fill":
        endDrag(dr)
        if (flood(img, x, y, paint)) {
          pushUndo(dr.before)
          markDirty()
        }
        return
      case "picker":
        pick(x, y, e.button)
        break
      case "select": {
        const s = selRef.current
        if (s && x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h && e.button === 0) {
          // Lift the selection off the picture, leaving the background colour (Ctrl leaves the original).
          if (!s.float) {
            pushUndo(dr.before)
            s.float = crop(img, s.x, s.y, s.w, s.h)
            if (!e.ctrlKey) fillRect(img, s.x, s.y, s.x + s.w - 1, s.y + s.h - 1, solid(hexToU32(bg)))
          }
          dr.move = { dx: x - s.x, dy: y - s.y }
        } else {
          deselect()
          marquee(dr, x, y)
        }
        break
      }
      case "text":
        marquee(dr, x, y)
        break
    }
    schedule()
  }

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const img = imgRef.current
    if (!img) return
    const [x, y] = at(e)
    const inside = x >= 0 && y >= 0 && x < img.w && y < img.h
    if (posRef.current) posRef.current.textContent = inside ? `${x},${y}` : ""
    const cur = curRef.current
    if (cur) {
      if (tool === "eraser" && inside) {
        const o2 = Math.floor((eraserSize - 1) / 2)
        cur.style.display = "block"
        cur.style.transform = `translate(${x - o2}px, ${y - o2}px)`
        cur.style.width = cur.style.height = `${eraserSize}px`
      } else cur.style.display = "none"
    }
    const dr = dragRef.current
    if (!dr || e.pointerId !== dr.pointer) return
    // The other button pressed mid-drag calls the drag off, as in Paint.
    if (e.button >= 0 && e.button !== dr.button) {
      cancel()
      return
    }
    if (x === dr.x && y === dr.y) return
    const { ink, paint } = inks(dr.button)
    switch (dr.tool) {
      case "pencil":
        stroke(img, dr.x, dr.y, x, y, [[0, 0]], dr.ink ?? ink)
        break
      case "brush":
        stroke(img, dr.x, dr.y, x, y, brushTip(brush), paint)
        break
      case "eraser":
        erase(img, dr.x, dr.y, x, y, dr.button)
        break
      case "picker":
        pick(x, y, dr.button)
        break
      case "select": {
        const s = selRef.current
        if (dr.move && s) {
          s.x = x - dr.move.dx
          s.y = y - dr.move.dy
          syncSel()
          dr.changed = true
        } else marquee(dr, x, y)
        break
      }
      case "text":
        marquee(dr, x, y)
        break
      default:
        if (SHAPES.has(dr.tool)) {
          drawShape(img, dr, x, y, e.shiftKey)
          dr.changed = true
        }
    }
    dr.x = x
    dr.y = y
    schedule()
  }

  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const dr = dragRef.current
    if (!dr || e.pointerId !== dr.pointer) return
    endDrag(dr)
    showSize()
    switch (dr.tool) {
      case "picker":
        set({
          tool: prevTool.current === "picker" ? "pencil" : prevTool.current,
        })
        return
      case "select": {
        const s = selRef.current
        if (dr.move) {
          if (dr.changed) markDirty()
        } else if (!s || (s.w <= 1 && s.h <= 1)) {
          selRef.current = null
          syncSel()
          setHasSel(false)
        } else setHasSel(true)
        return
      }
      case "text": {
        const img = imgRef.current!
        const s = selRef.current
        selRef.current = null
        syncSel()
        // A click opens a box a line or two deep; a drag sets its size.
        const box =
          s && s.w > 4 && s.h > 4
            ? { x: s.x, y: s.y, w: s.w, h: s.h }
            : {
                x: dr.x0,
                y: dr.y0,
                w: Math.max(8, Math.min(160, img.w - dr.x0)),
                h: Math.max(8, Math.min(26, img.h - dr.y0)),
              }
        if (box.x < 0 || box.y < 0 || box.x >= img.w || box.y >= img.h) return
        setTextBox(box)
        return
      }
    }
    if (dr.changed) {
      pushUndo(dr.before)
      markDirty()
    }
  }

  // A new text box takes the keyboard.
  useEffect(() => {
    if (textBox) taRef.current?.focus({ preventScroll: true })
  }, [textBox])

  // A colour change shows through a transparent floating selection at once.
  useEffect(schedule, [bg, opaque])

  /* --------------------------- Resize handles -------------------------- */

  const onHandleDown = (kind: "r" | "b" | "rb") => (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation()
    e.preventDefault()
    const img = imgRef.current
    const c = canvasRef.current
    if (e.button !== 0 || !img || !c) return
    commitAll()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // As above.
    }
    handleDrag.current = {
      kind,
      x0: e.clientX,
      y0: e.clientY,
      w: img.w,
      h: img.h,
      k: c.getBoundingClientRect().width / img.w || 1,
      to: { w: img.w, h: img.h },
    }
    setGhost({ w: img.w, h: img.h })
  }
  const onHandleMove = (e: PointerEvent<HTMLDivElement>) => {
    const h = handleDrag.current
    if (!h) return
    const w = h.kind === "b" ? h.w : clamp(Math.round(h.w + (e.clientX - h.x0) / h.k), 1, MAX_SIDE)
    const hh = h.kind === "r" ? h.h : clamp(Math.round(h.h + (e.clientY - h.y0) / h.k), 1, MAX_SIDE)
    h.to = { w, h: hh }
    setGhost(h.to)
    showSize(w, hh)
  }
  const onHandleUp = () => {
    const h = handleDrag.current
    if (!h) return
    handleDrag.current = null
    setGhost(null)
    showSize()
    resizeTo(h.to.w, h.to.h)
  }

  /* -------------------------------- Menus ------------------------------- */

  const canUndo = undoRef.current.length > 0
  const canRedo = redoRef.current.length > 0
  const canPaste = clipboard !== null
  const menus = useMemo((): MenuDef[] => {
    const run = (k: Exclude<keyof typeof commands, "wallpaper">) => () => void cmd.current[k]()
    if (win) {
      const file: MenuEntry[] = [
        { id: "new", label: "&New", onSelect: run("newPicture") },
        {
          id: "open",
          label: "&Open...",
          shortcut: { key: "O", mod: true },
          onSelect: run("open"),
        },
        {
          id: "save",
          label: "&Save",
          shortcut: { key: "S", mod: true },
          onSelect: () => void save(false),
        },
        {
          id: "save-as",
          label: "Save &As...",
          onSelect: () => void save(true),
        },
      ]
      if (o.setAsWallpaper)
        file.push(
          { kind: "separator" },
          {
            id: "wall-tile",
            label: "Set As &Wallpaper (Tiled)",
            onSelect: () => void cmd.current.wallpaper("tile"),
          },
          {
            id: "wall-center",
            label: "Set As Wa&llpaper (Centered)",
            onSelect: () => void cmd.current.wallpaper("center"),
          },
        )
      file.push(
        { kind: "separator" },
        {
          id: "exit",
          label: "E&xit",
          onSelect: () => void eng.closeWindow(id),
        },
      )
      return [
        { id: "file", label: "&File", items: file },
        {
          id: "edit",
          label: "&Edit",
          items: [
            {
              id: "undo",
              label: "&Undo",
              shortcut: { key: "Z", mod: true },
              disabled: !canUndo,
              onSelect: run("undo"),
            },
            {
              id: "repeat",
              label: "&Repeat",
              shortcut: { key: "F4" },
              disabled: !canRedo,
              onSelect: run("redo"),
            },
            { kind: "separator" },
            {
              id: "cut",
              label: "Cu&t",
              shortcut: { key: "X", mod: true },
              disabled: !hasSel,
              onSelect: run("cut"),
            },
            {
              id: "copy",
              label: "&Copy",
              shortcut: { key: "C", mod: true },
              disabled: !hasSel,
              onSelect: run("copy"),
            },
            {
              id: "paste",
              label: "&Paste",
              shortcut: { key: "V", mod: true },
              disabled: !canPaste,
              onSelect: run("paste"),
            },
            {
              id: "clear-sel",
              label: "C&lear Selection",
              shortcut: { key: "Delete" },
              disabled: !hasSel,
              onSelect: run("clear"),
            },
            {
              id: "select-all",
              label: "Select &All",
              shortcut: { key: "A", mod: true },
              onSelect: run("selectAll"),
            },
          ],
        },
        {
          id: "view",
          label: "&View",
          items: [
            {
              id: "tools",
              label: "&Tool Box",
              checked: showTools,
              onSelect: () => set({ showTools: !showTools }),
            },
            {
              id: "colors",
              label: "&Color Box",
              checked: showColors,
              onSelect: () => set({ showColors: !showColors }),
            },
            {
              id: "status",
              label: "&Status Bar",
              checked: showStatus,
              onSelect: () => set({ showStatus: !showStatus }),
            },
          ],
        },
        {
          id: "image",
          label: "&Image",
          items: [
            {
              id: "invert",
              label: "&Invert Colors",
              shortcut: { key: "I", mod: true },
              onSelect: run("invert"),
            },
            {
              id: "attributes",
              label: "&Attributes...",
              onSelect: run("attributes"),
            },
            { id: "clear", label: "&Clear Image", onSelect: run("clearImage") },
            { kind: "separator" },
            {
              id: "opaque",
              label: "&Draw Opaque",
              checked: opaque,
              onSelect: () => set({ opaque: !opaque }),
            },
          ],
        },
        {
          id: "help",
          label: "&Help",
          items: [
            {
              id: "about",
              label: `&About ${appName}`,
              onSelect: () => eng.about(),
            },
          ],
        },
      ]
    }
    return [
      {
        id: "file",
        label: "File",
        items: [
          { id: "new", label: "New", onSelect: run("newPicture") },
          {
            id: "open",
            label: "Open…",
            shortcut: { key: "O", mod: true },
            onSelect: run("open"),
          },
          { kind: "separator" },
          {
            id: "close",
            label: "Close",
            onSelect: () => void eng.closeWindow(id),
          },
          {
            id: "save",
            label: "Save",
            shortcut: { key: "S", mod: true },
            onSelect: () => void save(false),
          },
          { id: "save-as", label: "Save As…", onSelect: () => void save(true) },
        ],
      },
      {
        id: "edit",
        label: "Edit",
        items: [
          {
            id: "undo",
            label: "Undo",
            shortcut: { key: "Z", mod: true },
            disabled: !canUndo,
            onSelect: run("undo"),
          },
          { kind: "separator" },
          {
            id: "cut",
            label: "Cut",
            shortcut: { key: "X", mod: true },
            disabled: !hasSel,
            onSelect: run("cut"),
          },
          {
            id: "copy",
            label: "Copy",
            shortcut: { key: "C", mod: true },
            disabled: !hasSel,
            onSelect: run("copy"),
          },
          {
            id: "paste",
            label: "Paste",
            shortcut: { key: "V", mod: true },
            disabled: !canPaste,
            onSelect: run("paste"),
          },
          {
            id: "clear-sel",
            label: "Clear",
            disabled: !hasSel,
            onSelect: run("clear"),
          },
          { kind: "separator" },
          {
            id: "invert",
            label: "Invert",
            disabled: !hasSel,
            onSelect: run("invert"),
          },
          {
            id: "select-all",
            label: "Select All",
            shortcut: { key: "A", mod: true },
            onSelect: run("selectAll"),
          },
        ],
      },
    ]
    // Menus change with what they show; the handlers read live refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win, appName, canUndo, canRedo, canPaste, hasSel, showTools, showColors, showStatus, opaque, o.setAsWallpaper])
  useWindowMenus(menus)

  /* ------------------------------- Parts -------------------------------- */

  const optionGroup = (label: string, n: number, cur: number, onPick: (i: number) => void, glyph: (i: number) => ReactNode, cols = 1, names?: (i: number) => string) => (
    <div className="yd-paint-opts" role="radiogroup" aria-label={label} data-cols={cols}>
      {Array.from({ length: n }, (_, i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={i === cur}
          aria-label={names?.(i) ?? `${label} ${i + 1}`}
          tabIndex={i === cur ? 0 : -1}
          className="yd-paint-opt"
          onClick={() => onPick(i)}
          onKeyDown={(e) => rove(e, i, n, { h: 1, v: cols }, onPick)}
        >
          {glyph(i)}
        </button>
      ))}
    </div>
  )

  let options: ReactNode = <div className="yd-paint-opts" aria-hidden="true" />
  if (tool === "select" || tool === "text")
    options = optionGroup(
      "Background",
      2,
      opaque ? 0 : 1,
      (i) => set({ opaque: i === 0 }),
      (i) => <OpaqueGlyph opaque={i === 0} />,
      1,
      (i) => (i === 0 ? "Opaque background" : "Transparent background"),
    )
  else if (tool === "eraser")
    options = optionGroup(
      "Eraser size",
      ERASERS.length,
      p.eraser ?? 2,
      (i) => set({ eraser: i }),
      (i) => <SquareGlyph size={ERASERS[i]} />,
      1,
      (i) => `Eraser ${ERASERS[i]} pixels`,
    )
  else if (tool === "brush")
    options = optionGroup(
      "Brush",
      BRUSHES.length,
      p.brush ?? 1,
      (i) => set({ brush: i }),
      (i) => <BrushGlyph shape={BRUSHES[i].shape} d={BRUSHES[i].d} />,
      3,
      (i) => `${BRUSHES[i].shape === "slash" ? "Slanted right" : BRUSHES[i].shape === "backslash" ? "Slanted left" : BRUSHES[i].shape === "round" ? "Round" : "Square"} brush, ${BRUSHES[i].d} pixels`,
    )
  else if (tool === "spray")
    options = optionGroup(
      "Spray size",
      SPRAYS.length,
      p.spray ?? 0,
      (i) => set({ spray: i }),
      (i) => <SprayGlyph r={SPRAYS[i]} />,
      1,
      (i) => `Spray ${["small", "medium", "large"][i] ?? i + 1}`,
    )
  else if (tool === "line")
    options = optionGroup(
      "Line width",
      LINE_WIDTHS.length,
      p.line ?? 0,
      (i) => set({ line: i }),
      (i) => <LineGlyph w={LINE_WIDTHS[i]} />,
      1,
      (i) => `Line ${LINE_WIDTHS[i]} pixel${LINE_WIDTHS[i] > 1 ? "s" : ""}`,
    )
  else if ((tool === "rect" || tool === "ellipse" || tool === "rrect") && o.fillStyles)
    options = optionGroup(
      "Fill style",
      3,
      fillStyle,
      (i) => set({ fillStyle: i }),
      (i) => <FillGlyph style={i} />,
      1,
      (i) => ["Outline", "Outline and fill", "Fill"][i],
    )

  const swap = () => set({ fg: bg, bg: fg })
  const patUrls = useMemo(() => patterns?.map((rows) => tileUrl(patternRows(rows), fg, bg)), [patterns, fg, bg])

  return (
    <div className="yd-content yd-paint" data-tool={tool}>
      <div className="yd-paint-main">
        {showTools && (
          <div className="yd-paint-toolbox">
            <div className="yd-paint-tools" role="radiogroup" aria-label="Tools">
              {tools.map((t, i) => (
                <Tip key={t} label={toolName(t)} side="right">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={t === tool}
                    aria-label={toolName(t)}
                    tabIndex={t === tool ? 0 : -1}
                    className="yd-paint-tool"
                    onClick={() => chooseTool(t)}
                    onKeyDown={(e) => rove(e, i, tools.length, { h: 1, v: 2 }, (j) => chooseTool(tools[j]))}
                    onPointerEnter={() => setHelp(TOOL_INFO[t].help)}
                    onPointerLeave={() => setHelp(null)}
                    onFocus={() => setHelp(TOOL_INFO[t].help)}
                    onBlur={() => setHelp(null)}
                  >
                    {eng.icon(`paint-${t}`) ? <Icon id={`paint-${t}`} /> : <span aria-hidden="true">{toolName(t).slice(0, 1)}</span>}
                  </button>
                </Tip>
              ))}
            </div>
            {options}
          </div>
        )}
        {/* The picture takes the first focus, as it did in 1995: a tool's tooltip
            shouldn't pop up the moment the window opens. */}
        {/* A still frame round the scroller, so a focus marquee can sit inside the scroll bars. */}
        <div className="yd-paint-view">
          <div className="yd-paint-work yd-scroll" ref={workRef} tabIndex={0} role="group" aria-label="Picture" data-autofocus="">
            {dims && (
              <div className="yd-paint-page" style={{ width: dims.w, height: dims.h }}>
                <div
                  className="yd-paint-surface"
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={cancel}
                  onPointerLeave={() => {
                    if (posRef.current) posRef.current.textContent = ""
                    if (curRef.current) curRef.current.style.display = "none"
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                  }}
                >
                  <canvas ref={canvasRef} className="yd-paint-canvas" role="img" aria-label={`${docName}, ${dims.w} by ${dims.h} pixels`} />
                  <div ref={marqRef} className="yd-paint-sel" aria-hidden="true" />
                  <div ref={curRef} className="yd-paint-cursor" aria-hidden="true" />
                </div>
                {textBox && (
                  <textarea
                    ref={taRef}
                    className="yd-paint-text"
                    aria-label="Text to add to the picture"
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    style={{
                      left: textBox.x,
                      top: textBox.y,
                      width: textBox.w,
                      height: textBox.h,
                      color: fg,
                      background: opaque ? bg : "transparent",
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onInput={(e) => {
                      const ta = e.currentTarget
                      const img = imgRef.current
                      if (img && ta.scrollHeight > textBox.h)
                        setTextBox({
                          ...textBox,
                          h: Math.min(img.h - textBox.y, ta.scrollHeight),
                        })
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault()
                        e.stopPropagation()
                        commitText()
                      }
                    }}
                  />
                )}
                {ghost && <div className="yd-paint-ghost" aria-hidden="true" style={{ width: ghost.w, height: ghost.h }} />}
                <div className="yd-paint-handle" data-edge="r" aria-hidden="true" onPointerDown={onHandleDown("r")} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={onHandleUp} />
                <div className="yd-paint-handle" data-edge="b" aria-hidden="true" onPointerDown={onHandleDown("b")} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={onHandleUp} />
                <div
                  className="yd-paint-handle"
                  data-edge="rb"
                  aria-hidden="true"
                  onPointerDown={onHandleDown("rb")}
                  onPointerMove={onHandleMove}
                  onPointerUp={onHandleUp}
                  onPointerCancel={onHandleUp}
                />
              </div>
            )}
          </div>
        </div>
      </div>
      {showColors && patterns && patUrls && (
        <div className="yd-paint-colors" data-patterns="">
          <span className="yd-paint-curpat" aria-hidden="true" style={{ backgroundImage: patUrls[patIdx] }} />
          <div className="yd-paint-patterns" role="radiogroup" aria-label="Patterns">
            {patterns.map((rows, i) => (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={i === patIdx}
                aria-label={`Pattern ${i + 1}, ${coverage(rows)}% ${colorName(fg).toLowerCase()}`}
                tabIndex={i === patIdx ? 0 : -1}
                className="yd-paint-pattern"
                style={{ backgroundImage: patUrls[i] }}
                onClick={() => set({ pat: i })}
                onKeyDown={(e) => rove(e, i, patterns.length, { h: 2, v: 1 }, (j) => set({ pat: j }))}
              />
            ))}
          </div>
        </div>
      )}
      {showColors && !patterns && (
        <div className="yd-paint-colors">
          <button type="button" className="yd-paint-fgbg" aria-label={`Foreground ${colorName(fg)}, background ${colorName(bg)}. Swap them.`} onClick={swap}>
            <span className="yd-paint-bgchip" style={{ background: bg }} />
            <span className="yd-paint-fgchip" style={{ background: fg }} />
          </button>
          <div className="yd-paint-swatches" role="radiogroup" aria-label="Colors: Enter sets the foreground, Shift+Enter the background">
            {palette.map((c, i) => {
              const cur = palette.indexOf(fg)
              return (
                <button
                  key={c + i}
                  type="button"
                  role="radio"
                  aria-checked={c === fg}
                  aria-label={colorName(c)}
                  tabIndex={i === (cur < 0 ? 0 : cur) ? 0 : -1}
                  className="yd-paint-swatch"
                  style={{ background: c }}
                  onClick={(e) => set(e.shiftKey ? { bg: c } : { fg: c })}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    set({ bg: c })
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && e.shiftKey) {
                      e.preventDefault()
                      set({ bg: c })
                      return
                    }
                    rove(e, i, palette.length, { h: 2, v: 1 }, (j) => set({ fg: palette[j] }))
                  }}
                />
              )
            })}
          </div>
        </div>
      )}
      {showStatus && (
        <div className="yd-paint-status">
          <span className="yd-paint-help">{help ?? idleHelp}</span>
          <span className="yd-paint-pos" ref={posRef} />
          <span className="yd-paint-size" ref={sizeRef} />
        </div>
      )}
    </div>
  )
}

/** An 8x8 pattern's bytes as tile rows: '#' where the bit is set. */
const patternRows = (rows: number[]) => rows.map((b) => Array.from({ length: 8 }, (_, i) => ((b >> (7 - i)) & 1 ? "#" : ".")).join(""))
/** How much of a pattern is ink, in percent, for its accessible name. */
const coverage = (rows: number[]) => Math.round((rows.reduce((n, b) => n + [...b.toString(2)].filter((c) => c === "1").length, 0) / 64) * 100)

/* ------------------------------- Glyphs -------------------------------- */
// The option box's pictures, in currentColor so a chosen option inverts.

function Glyph({ w, h, children }: { w: number; h: number; children: ReactNode }) {
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      {children}
    </svg>
  )
}
function SquareGlyph({ size }: { size: number }) {
  return (
    <Glyph w={12} h={12}>
      <rect x={Math.floor((12 - size) / 2)} y={Math.floor((12 - size) / 2)} width={size} height={size} fill="currentColor" />
    </Glyph>
  )
}
function LineGlyph({ w }: { w: number }) {
  return (
    <Glyph w={28} h={7}>
      <rect x={0} y={Math.floor((7 - w) / 2)} width={28} height={w} fill="currentColor" />
    </Glyph>
  )
}
function BrushGlyph({ shape: s, d }: { shape: BrushShape; d: number }) {
  return (
    <Glyph w={9} h={9}>
      {brushTip({ shape: s, d }).map(([x, y]) => (
        <rect key={`${x},${y}`} x={4 + x} y={4 + y} width={1} height={1} fill="currentColor" />
      ))}
    </Glyph>
  )
}
function SprayGlyph({ r }: { r: number }) {
  // A fixed scatter, so the picture doesn't change between renders.
  const dots: [number, number][] = []
  let seed = r * 7919
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  for (let n = 0; n < r * 3; n++) {
    const a = rand() * Math.PI * 2
    const dd = Math.sqrt(rand()) * r
    dots.push([Math.round(12 + Math.cos(a) * dd), Math.round(12 + Math.sin(a) * dd)])
  }
  return (
    <Glyph w={25} h={25}>
      {dots.map(([x, y], i) => (
        <rect key={i} x={x} y={y} width={1} height={1} fill="currentColor" />
      ))}
    </Glyph>
  )
}
function FillGlyph({ style }: { style: number }) {
  return (
    <Glyph w={28} h={12}>
      {style !== 2 && <rect x={0.5} y={0.5} width={27} height={11} fill="none" stroke="currentColor" />}
      {style !== 0 && <rect className="yd-paint-glyph-fill" x={style === 2 ? 0 : 1} y={style === 2 ? 0 : 1} width={style === 2 ? 28 : 26} height={style === 2 ? 12 : 10} />}
    </Glyph>
  )
}
function OpaqueGlyph({ opaque }: { opaque: boolean }) {
  return (
    <Glyph w={32} h={20}>
      <rect x={2} y={8} width={10} height={10} fill="currentColor" />
      <rect className={opaque ? "yd-paint-glyph-paper" : undefined} x={7.5} y={2.5} width={22} height={13} fill={opaque ? undefined : "none"} stroke="currentColor" />
      <rect x={13} y={6} width={6} height={6} className="yd-paint-glyph-fill" />
      <rect x={21} y={8} width={5} height={5} className="yd-paint-glyph-fill" />
    </Glyph>
  )
}
