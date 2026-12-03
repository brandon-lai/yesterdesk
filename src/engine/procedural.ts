// Procedural pictures for wallpapers and boot screens: clouds and rolling
// hills from seeded noise, so no era ships a photograph or a copied bitmap.
// Rendered once per size at runtime (they're excluded from pack budgets).
export type RGB = [number, number, number]

function hash(seed: number) {
  return (x: number, y: number) => {
    let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295
  }
}

/** Smooth value noise in [0, 1]. */
export function valueNoise(seed: number) {
  const h = hash(seed)
  return (x: number, y: number) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const xf = x - xi
    const yf = y - yi
    const u = xf * xf * (3 - 2 * xf)
    const v = yf * yf * (3 - 2 * yf)
    const a = h(xi, yi)
    const b = h(xi + 1, yi)
    const c = h(xi, yi + 1)
    const d = h(xi + 1, yi + 1)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
}

export function fbm(n: (x: number, y: number) => number, x: number, y: number, octaves = 5) {
  let sum = 0
  let amp = 0.5
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += n(x, y) * amp
    norm += amp
    x *= 2.03
    y *= 2.03
    amp *= 0.5
  }
  return sum / norm
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/** Write pixels to a canvas, optionally posterised with ordered dithering (the 256-colour look). */
function paint(w: number, h: number, fn: (x: number, y: number) => RGB, levels = 0): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  const ctx = c.getContext("2d")
  if (!ctx) return c
  const img = ctx.createImageData(w, h)
  const d = img.data
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fn(x, y)
      const i = (y * w + x) * 4
      if (levels > 1) {
        const step = 255 / (levels - 1)
        const t = (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5
        d[i] = Math.round(r / step + t) * step
        d[i + 1] = Math.round(g / step + t) * step
        d[i + 2] = Math.round(b / step + t) * step
      } else {
        d[i] = r
        d[i + 1] = g
        d[i + 2] = b
      }
      d[i + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
  return c
}

export interface CloudOptions {
  seed?: number
  top?: RGB
  bottom?: RGB
  /** 0 (clear) to 1 (overcast). */
  cover?: number
  /** Features per screen width. */
  scale?: number
  levels?: number
}

/** A sky of soft cumulus: domain-warped fbm, lit from above. */
export function clouds(w: number, h: number, o: CloudOptions = {}): HTMLCanvasElement {
  const n = valueNoise(o.seed ?? 3)
  const warp = valueNoise((o.seed ?? 3) + 17)
  const top = o.top ?? [24, 72, 190]
  const bottom = o.bottom ?? [120, 168, 236]
  const cover = o.cover ?? 0.55
  const s = (o.scale ?? 3.2) / w
  const lo = 0.62 - cover * 0.3
  return paint(
    w,
    h,
    (x, y) => {
      const fx = x * s
      const fy = y * s * 1.6
      const wx = fx + (warp(fx * 1.3, fy * 1.3) - 0.5) * 0.9
      const wy = fy + (warp(fx * 1.3 + 9, fy * 1.3 + 4) - 0.5) * 0.5
      const d = fbm(n, wx, wy, 5)
      const c = smooth(lo, lo + 0.22, d)
      const lit = smooth(-0.05, 0.08, d - fbm(n, wx + 0.02, wy + 0.06, 4))
      const sky = mix(top, bottom, y / h)
      const cloud = mix([168, 180, 214], [255, 255, 255], 0.35 + lit * 0.65)
      return mix(sky, cloud, c)
    },
    o.levels ?? 0,
  )
}

export interface HillOptions {
  seed?: number
  sky?: [RGB, RGB]
  /** Hill colours from the farthest to the nearest: [light, dark] per layer. */
  layers?: [RGB, RGB][]
  levels?: number
  cloudCover?: number
}

/** Rolling hills under a cloudy sky: layered sine-and-noise ridges. */
export function hills(w: number, h: number, o: HillOptions = {}): HTMLCanvasElement {
  const n = valueNoise(o.seed ?? 11)
  const sky = o.sky ?? [
    [38, 96, 206],
    [148, 196, 246],
  ]
  const layers = o.layers ?? [
    [
      [112, 170, 92],
      [82, 140, 70],
    ],
    [
      [84, 160, 52],
      [52, 120, 34],
    ],
    [
      [70, 150, 36],
      [36, 104, 22],
    ],
  ]
  const sk = clouds(w, h, { seed: (o.seed ?? 11) + 5, top: sky[0], bottom: sky[1], cover: o.cloudCover ?? 0.35, scale: 2.4 })
  const skyPx = sk.getContext("2d")?.getImageData(0, 0, w, h).data
  const ridge = (i: number, x: number) => {
    const u = x / w
    const base = [0.5, 0.62, 0.74][i] ?? 0.7
    const amp = [0.06, 0.08, 0.1][i] ?? 0.08
    return (base + Math.sin(u * (2.2 + i) * Math.PI + i * 1.7) * amp + (n(u * (3 + i * 2), i * 7) - 0.5) * amp * 0.8) * h
  }
  const tops = layers.map((_, i) => Array.from({ length: w }, (_, x) => ridge(i, x)))
  return paint(
    w,
    h,
    (x, y) => {
      for (let i = layers.length - 1; i >= 0; i--) {
        const t = tops[i][x]
        if (y >= t) {
          const depth = Math.min(1, (y - t) / (h * 0.35))
          const slope = (tops[i][Math.min(w - 1, x + 1)] - tops[i][Math.max(0, x - 1)]) / 2
          const lit = Math.min(1, Math.max(0, 0.55 - slope * 0.35))
          return mix(layers[i][0], layers[i][1], Math.min(1, depth * 0.8 + (1 - lit) * 0.5))
        }
      }
      if (!skyPx) return sky[0]
      const k = (y * w + x) * 4
      return [skyPx[k], skyPx[k + 1], skyPx[k + 2]]
    },
    o.levels ?? 0,
  )
}

const urls = new Map<string, Promise<string>>()
const CACHE = "yd-pictures-v1"

const toBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob | null>((resolve) => {
    if (c.toBlob) c.toBlob((b) => resolve(b), "image/png")
    else resolve(null)
  })

/**
 * A blob URL for a generated picture, made once per key: kept for the visit,
 * and in the Cache API between visits, so a heavy wallpaper is drawn once
 * per browser rather than on every era open.
 */
export function pictureUrl(key: string, make: () => HTMLCanvasElement): Promise<string> {
  let p = urls.get(key)
  if (!p) {
    p = (async () => {
      const req = `/__yd/pictures/${encodeURIComponent(key)}.png`
      const cache = typeof caches !== "undefined" ? await caches.open(CACHE).catch(() => null) : null
      const hit = await cache?.match(req).catch(() => undefined)
      if (hit) return URL.createObjectURL(await hit.blob())
      const c = make()
      const blob = await toBlob(c)
      if (!blob) return c.toDataURL()
      void cache?.put(req, new Response(blob, { headers: { "content-type": "image/png" } })).catch(() => {})
      return URL.createObjectURL(blob)
    })()
    urls.set(key, p)
  }
  return p
}
