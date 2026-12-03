// Mac OS X era wallpapers, drawn here: silky ribbons of light swept across a
// deep gradient, in blue ("Tide") and grey ("Graphite"), plus plain colours.
// No Apple artwork is used; the ribbons are bezier folds stroked in light.
import { pictureUrl } from "../../engine/procedural"
import type { WallpaperDef } from "../../engine/types"

export const AQUA_BLUE = "#3a6fb5"
const GRAPHITE = "#6e747c"

interface Palette {
  /** Background gradient, top-left to bottom-right. */
  ground: [string, string, string]
  glow: string
  /** Ribbon light, as "r, g, b". */
  light: string
}

const PALETTES: Record<string, Palette> = {
  tide: { ground: ["#0b2a66", "#1d5bb5", "#5f9be0"], glow: "rgba(170, 215, 255, 0.55)", light: "205, 232, 255" },
  graphite: { ground: ["#2b2f36", "#5b6169", "#9aa1aa"], glow: "rgba(235, 238, 242, 0.4)", light: "240, 243, 247" },
}

/** A seeded pseudo-random source, so a wallpaper draws the same every time. */
function rng(seed: number) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

/**
 * One ribbon: a fan of thin bezier strokes between two edge curves, so the
 * band reads as a folded sheet catching light. Each curve is
 * [start, control 1, control 2, end] in units of the picture's size.
 */
function ribbon(ctx: CanvasRenderingContext2D, w: number, h: number, a: number[], b: number[], strands: number, light: string, alpha: number) {
  for (let i = 0; i <= strands; i++) {
    const t = i / strands
    const p = a.map((v, k) => v + (b[k] - v) * t)
    // The sheet is brightest along its fold, near one edge, and fades out at both.
    const edge = Math.sin(Math.PI * t)
    const fold = Math.exp(-((t - 0.28) ** 2) / 0.02)
    ctx.strokeStyle = `rgba(${light}, ${(alpha * (edge * 0.55 + fold * 0.9)).toFixed(4)})`
    ctx.lineWidth = 1 + fold * 1.6
    ctx.beginPath()
    ctx.moveTo(p[0] * w, p[1] * h)
    ctx.bezierCurveTo(p[2] * w, p[3] * h, p[4] * w, p[5] * h, p[6] * w, p[7] * h)
    ctx.stroke()
  }
}

export function ribbons(w: number, h: number, name: keyof typeof PALETTES, seed = 3): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  const ctx = c.getContext("2d")
  if (!ctx) return c
  const pal = PALETTES[name]
  const g = ctx.createLinearGradient(0, 0, w * 0.6, h)
  g.addColorStop(0, pal.ground[0])
  g.addColorStop(0.55, pal.ground[1])
  g.addColorStop(1, pal.ground[2])
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  const glow = ctx.createRadialGradient(w * 0.3, h * 0.72, 0, w * 0.3, h * 0.72, w * 0.7)
  glow.addColorStop(0, pal.glow)
  glow.addColorStop(1, "rgba(0, 0, 0, 0)")
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = "lighter"
  const r = rng(seed)
  const j = (v: number, k = 0.04) => v + (r() - 0.5) * k
  ribbon(ctx, w, h, [-0.1, j(0.95), 0.3, j(0.55), 0.6, j(0.95), 1.1, j(0.25)], [-0.1, j(1.1), 0.35, j(0.78), 0.65, j(1.1), 1.1, j(0.45)], 90, pal.light, 0.16)
  ribbon(ctx, w, h, [-0.1, j(0.6), 0.25, j(0.2), 0.7, j(0.75), 1.1, j(0.05)], [-0.1, j(0.72), 0.3, j(0.42), 0.72, j(0.92), 1.1, j(0.2)], 70, pal.light, 0.12)
  ribbon(ctx, w, h, [-0.1, j(1.05), 0.45, j(0.85), 0.75, j(0.45), 1.1, j(0.7)], [-0.1, j(1.15), 0.5, j(1.0), 0.8, j(0.62), 1.1, j(0.9)], 60, pal.light, 0.1)
  ctx.globalCompositeOperation = "source-over"
  // A soft vignette keeps desktop icons legible at the corners.
  const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75)
  v.addColorStop(0, "rgba(0, 0, 0, 0)")
  v.addColorStop(1, "rgba(0, 10, 30, 0.35)")
  ctx.fillStyle = v
  ctx.fillRect(0, 0, w, h)
  return c
}

export const wallpapers: WallpaperDef[] = [
  {
    id: "tide",
    name: "Tide",
    heavy: true,
    css: async ({ w, h }) => `url("${await pictureUrl(`aq-tide-${w}x${h}`, () => ribbons(w, h, "tide", 3))}") center / cover no-repeat, ${AQUA_BLUE}`,
  },
  {
    id: "graphite",
    name: "Graphite",
    heavy: true,
    css: async ({ w, h }) => `url("${await pictureUrl(`aq-graphite-${w}x${h}`, () => ribbons(w, h, "graphite", 8))}") center / cover no-repeat, ${GRAPHITE}`,
  },
  { id: "solid-blue", name: "Solid Aqua Blue", css: () => AQUA_BLUE },
  { id: "solid-graphite", name: "Solid Graphite", css: () => GRAPHITE },
  { id: "solid-kelp", name: "Solid Kelp", css: () => "#2f6457" },
  { id: "solid-sand", name: "Solid Sand", css: () => "#b9a47f" },
]
