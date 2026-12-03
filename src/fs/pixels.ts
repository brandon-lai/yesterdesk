// Picture rules across eras. Pictures are stored once as PNG at full depth;
// each era shows them through its own palette. Quantising is for display and
// for saving in that era (which warns when it would lose colours).
export interface Pixels {
  width: number
  height: number
  /** RGBA, row-major, like ImageData.data */
  data: Uint8ClampedArray
}

export type RGB = [number, number, number]

export const ONE_BIT: RGB[] = [
  [0, 0, 0],
  [255, 255, 255],
]

/** The 16 colours of standard VGA, the palette of Windows 3.1 and a stock Windows 95. */
export const VGA16: RGB[] = [
  [0, 0, 0],
  [128, 0, 0],
  [0, 128, 0],
  [128, 128, 0],
  [0, 0, 128],
  [128, 0, 128],
  [0, 128, 128],
  [192, 192, 192],
  [128, 128, 128],
  [255, 0, 0],
  [0, 255, 0],
  [255, 255, 0],
  [0, 0, 255],
  [255, 0, 255],
  [0, 255, 255],
  [255, 255, 255],
]

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "")
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

export function nearest(palette: RGB[], r: number, g: number, b: number): number {
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < palette.length; i++) {
    const p = palette[i]
    // Weighted RGB distance: close enough to perceptual for 16 colours.
    const dr = r - p[0]
    const dg = g - p[1]
    const db = b - p[2]
    const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

/** True when every pixel is already one of the palette's colours (opaque). */
export function fitsPalette(px: Pixels, palette: RGB[]): boolean {
  const set = new Set(palette.map(([r, g, b]) => (r << 16) | (g << 8) | b))
  const d = px.data
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] !== 255) return false
    if (!set.has((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])) return false
  }
  return true
}

/** Composite transparent pixels over white, as a period paint app would. */
function opaque(px: Pixels): Float32Array {
  const d = px.data
  const out = new Float32Array((d.length / 4) * 3)
  for (let i = 0, j = 0; i < d.length; i += 4, j += 3) {
    const a = d[i + 3] / 255
    out[j] = d[i] * a + 255 * (1 - a)
    out[j + 1] = d[i + 1] * a + 255 * (1 - a)
    out[j + 2] = d[i + 2] * a + 255 * (1 - a)
  }
  return out
}

/**
 * Atkinson dithering to black and white, the look of 1-bit Mac pictures.
 * It spreads 6/8 of the error, so highlights and shadows stay clean.
 */
export function atkinson(px: Pixels): Pixels {
  const { width: w, height: h } = px
  const rgb = opaque(px)
  const lum = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) lum[i] = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2]
  const out = new Uint8ClampedArray(w * h * 4)
  const spread: [number, number][] = [
    [1, 0],
    [2, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
    [0, 2],
  ]
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const old = lum[i]
      const v = old < 128 ? 0 : 255
      const err = (old - v) / 8
      for (const [dx, dy] of spread) {
        const nx = x + dx
        const ny = y + dy
        if (nx >= 0 && nx < w && ny < h) lum[ny * w + nx] += err
      }
      out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v
      out[i * 4 + 3] = 255
    }
  return { width: w, height: h, data: out }
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/**
 * Map to a palette. 'bayer' adds an ordered 4x4 threshold first, the
 * cross-hatch a 16-colour screen showed for colours it didn't have; pixels
 * already in the palette are left exactly as they are.
 */
export function quantize(px: Pixels, palette: RGB[], dither: "none" | "bayer" | "atkinson"): Pixels {
  if (dither === "atkinson" && palette.length === 2) return atkinson(px)
  const { width: w, height: h } = px
  const rgb = opaque(px)
  const exact = new Map(palette.map(([r, g, b], i) => [(r << 16) | (g << 8) | b, i]))
  const out = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      let r = rgb[i * 3]
      let g = rgb[i * 3 + 1]
      let b = rgb[i * 3 + 2]
      let idx = exact.get((Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b))
      if (idx === undefined) {
        if (dither === "bayer") {
          const t = (BAYER4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 64
          r += t
          g += t
          b += t
        }
        idx = nearest(palette, r, g, b)
      }
      const p = palette[idx]
      out[i * 4] = p[0]
      out[i * 4 + 1] = p[1]
      out[i * 4 + 2] = p[2]
      out[i * 4 + 3] = 255
    }
  return { width: w, height: h, data: out }
}

export function samePixels(a: Pixels, b: Pixels): boolean {
  if (a.width !== b.width || a.height !== b.height) return false
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) return false
  return true
}
