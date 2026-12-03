// Paint's tool model, shared by every era: what each tool is called and
// does, the option sizes the tool box offers, and the helpers that turn
// typed text and saved drafts into pixels.
import type { PaintTool } from "../../engine/app-options"
import { fillRect, plot, roundTip, slashTip, squareTip, type Img, type Ink, type Tip } from "./raster"

export const TOOL_INFO: Record<PaintTool, { name: string; help: string }> = {
  select: { name: "Select", help: "Selects a rectangle of the picture to move, copy or clear." },
  eraser: { name: "Eraser/Color Eraser", help: "Erases to the background colour. The right button erases only the foreground colour." },
  fill: { name: "Fill With Color", help: "Fills an enclosed area with the foreground colour, or the background colour with the right button." },
  picker: { name: "Pick Color", help: "Picks up a colour from the picture for drawing." },
  pencil: { name: "Pencil", help: "Draws a free-form line one pixel wide." },
  brush: { name: "Brush", help: "Draws with a brush of the shape and size you choose." },
  spray: { name: "Airbrush", help: "Sprays paint for as long as you hold the button down." },
  text: { name: "Text", help: "Drag a box, then type text into the picture." },
  line: { name: "Line", help: "Draws a straight line. Hold Shift for steps of 45 degrees." },
  rect: { name: "Rectangle", help: "Draws a rectangle. Hold Shift for a square." },
  frect: { name: "Filled Rectangle", help: "Draws a filled rectangle. Hold Shift for a square." },
  rrect: { name: "Rounded Rectangle", help: "Draws a rectangle with rounded corners. Hold Shift for a square." },
  ellipse: { name: "Ellipse", help: "Draws an ellipse. Hold Shift for a circle." },
  fellipse: { name: "Filled Oval", help: "Draws a filled oval. Hold Shift for a circle." },
}

/** Tools that take a drag from corner to corner and draw on release. */
export const SHAPES = new Set<PaintTool>(["line", "rect", "frect", "rrect", "ellipse", "fellipse"])

export const LINE_WIDTHS = [1, 2, 3, 4, 5]
export const ERASERS = [4, 6, 8, 10]
/** The airbrush's spray radii. */
export const SPRAYS = [4, 8, 12]
export type BrushShape = "round" | "square" | "slash" | "backslash"
/** Windows Paint's twelve brushes: four shapes, three sizes, biggest first. */
export const BRUSHES: { shape: BrushShape; d: number }[] = (["round", "square", "slash", "backslash"] as const).flatMap((shape) =>
  (shape === "round" ? [7, 4, 1] : [8, 5, 2]).map((d) => ({ shape, d })),
)
export function brushTip(b: { shape: BrushShape; d: number }): Tip {
  if (b.shape === "round") return roundTip(b.d)
  if (b.shape === "square") return squareTip(b.d)
  return slashTip(b.d, b.shape === "slash" ? 1 : -1)
}

/** Names for the swatches, read by screen readers. */
const COLOR_NAMES: Record<string, string> = {
  "#000000": "Black",
  "#ffffff": "White",
  "#808080": "Gray",
  "#c0c0c0": "Light gray",
  "#800000": "Dark red",
  "#ff0000": "Red",
  "#808000": "Olive",
  "#ffff00": "Yellow",
  "#008000": "Dark green",
  "#00ff00": "Green",
  "#008080": "Teal",
  "#00ffff": "Cyan",
  "#000080": "Navy",
  "#0000ff": "Blue",
  "#800080": "Purple",
  "#ff00ff": "Magenta",
}
export const colorName = (hex: string) => COLOR_NAMES[hex.toLowerCase()] ?? describeColor(hex)

/**
 * A plain name for a colour outside the VGA set, from its hue and lightness:
 * "Dark blue", "Light orange", "Brown". Eras with a full-colour palette name
 * their swatches this way, so a screen reader never reads out a hex code.
 */
export function describeColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const r = (n >> 16) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  if (s < 0.15 || d < 0.08) return l < 0.12 ? "Black" : l > 0.94 ? "White" : l < 0.4 ? "Dark gray" : l > 0.69 ? "Light gray" : "Gray"
  const h = ((max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360
  const hue = h < 15 || h >= 345 ? "red" : h < 45 ? "orange" : h < 70 ? "yellow" : h < 160 ? "green" : h < 195 ? (l < 0.45 ? "teal" : "cyan") : h < 255 ? "blue" : h < 290 ? "purple" : "magenta"
  if (hue === "orange" && l < 0.4) return "Brown"
  if (hue === "yellow" && l < 0.35) return "Olive"
  if ((hue === "red" || hue === "magenta") && l > 0.75) return "Pink"
  const shade = l < 0.4 ? "Dark " : l > 0.69 ? "Light " : ""
  const name = `${shade}${hue}`
  return name[0].toUpperCase() + name.slice(1)
}

/** Lines of text as they wrap in a box `w` pixels wide. */
export function wrapLines(measure: (s: string) => number, text: string, w: number): string[] {
  const out: string[] = []
  for (const para of text.split("\n")) {
    let line = ""
    for (const word of para.split(/(\s+)/)) {
      if (!word) continue
      if (!line || measure(line + word) <= w) line += word
      else {
        out.push(line.trimEnd())
        line = word.trimStart()
      }
    }
    out.push(line)
  }
  return out
}

/**
 * Typed text into the picture, hard-edged: the text is drawn with the
 * canvas, then every pixel at least half covered takes the ink. The
 * baseline sits where CSS puts it in a line box `lineH` tall, so the text
 * lands exactly where it was typed.
 */
export function drawText(img: Img, box: { x: number; y: number; w: number; h: number }, text: string, font: string, lineH: number, ink: Ink, paper: Ink | null) {
  const c = document.createElement("canvas")
  c.width = Math.max(1, box.w)
  c.height = Math.max(1, box.h)
  const g = c.getContext("2d", { willReadFrequently: true })!
  g.font = font
  g.textBaseline = "alphabetic"
  g.fillStyle = "#000"
  const m = g.measureText("Mg")
  const ascent = m.fontBoundingBoxAscent || m.actualBoundingBoxAscent
  const descent = m.fontBoundingBoxDescent || m.actualBoundingBoxDescent
  const base = Math.round((lineH - (ascent + descent)) / 2 + ascent)
  wrapLines((s) => g.measureText(s).width, text, box.w).forEach((ln, i) => g.fillText(ln, 0, i * lineH + base))
  const d = g.getImageData(0, 0, c.width, c.height).data
  if (paper) fillRect(img, box.x, box.y, box.x + box.w - 1, box.y + box.h - 1, paper)
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 127) plot(img, box.x + x, box.y + y, ink)
}

export function bytesToDataUrl(bytes: Uint8Array, type = "image/png"): string {
  let s = ""
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:${type};base64,${btoa(s)}`
}
export function dataUrlToBytes(url: string): Uint8Array {
  const b = atob(url.slice(url.indexOf(",") + 1))
  const out = new Uint8Array(b.length)
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i)
  return out
}

/** A draft bigger than this isn't kept in the window's state; Save keeps it. */
export const DRAFT_MAX = 2 * 1024 * 1024
