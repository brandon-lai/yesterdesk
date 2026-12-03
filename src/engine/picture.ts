// Pictures on the shared volume are PNGs at full depth. Each era looks at
// them through its own palette: System 1 sees Atkinson-dithered black and
// white, the 16-colour Windows eras see the VGA palette with an ordered
// dither, Aqua and XP see them as they are.
import type { ThemePack } from "./types"
import { hexToRgb, quantize, type Pixels, type RGB } from "../fs/pixels"

export async function decodePng(bytes: Uint8Array): Promise<Pixels> {
  const blob = new Blob([bytes as BlobPart], { type: "image/png" })
  const bmp = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" })
  const c = document.createElement("canvas")
  c.width = bmp.width
  c.height = bmp.height
  const g = c.getContext("2d", { willReadFrequently: true })!
  g.drawImage(bmp, 0, 0)
  bmp.close()
  const img = g.getImageData(0, 0, c.width, c.height)
  return { width: img.width, height: img.height, data: img.data }
}

export function toCanvas(px: Pixels, c: HTMLCanvasElement = document.createElement("canvas")): HTMLCanvasElement {
  c.width = px.width
  c.height = px.height
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(px.data), px.width, px.height), 0, 0)
  return c
}

export function encodePng(px: Pixels): Promise<Uint8Array> {
  const c = toCanvas(px)
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? b.arrayBuffer().then((a) => resolve(new Uint8Array(a)), reject) : reject(new Error("PNG encode failed"))), "image/png"),
  )
}

export function eraPalette(pack: ThemePack): RGB[] | null {
  return pack.paint.palette ? pack.paint.palette.map(hexToRgb) : null
}

/** A picture as this era shows it. */
export function eraView(pack: ThemePack, px: Pixels): Pixels {
  const pal = eraPalette(pack)
  if (!pal) return px
  return quantize(px, pal, pack.paint.dither)
}

/** A blob URL of a volume picture in the era's palette (wallpapers, previews). */
export async function eraPictureUrl(pack: ThemePack, bytes: Uint8Array): Promise<string> {
  const px = eraView(pack, await decodePng(bytes))
  const png = await encodePng(px)
  return URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }))
}
