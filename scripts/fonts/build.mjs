// Builds the Yesterdesk Pixel family (Regular, Bold, Mono) from glyphs.mjs.
// Each glyph's ink is traced into closed outlines (holes included), so no
// seams appear between pixels at fractional zoom. Bold is the classic bitmap
// emboldening: every ink pixel smeared one pixel to the right.
//
//   node scripts/fonts/build.mjs   -> src/fonts/*.woff
import opentype from "opentype.js"
import ttf2woff from "ttf2woff"
import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"
import { regular, boldOverrides, monoOverrides, SPACE_ADVANCE } from "./glyphs.mjs"

const OUT = join(dirname(fileURLToPath(import.meta.url)), "../../src/fonts")
const U = 100 // font units per pixel
const EM = 11 * U
const ASCENT = 10 * U
const DESCENT = 3 * U

function parse([top, rows]) {
  const r = rows.trim().split(/\s+/)
  const w = r[0].length
  for (const row of r) if (row.length !== w) throw new Error(`ragged glyph rows: ${rows}`)
  // pixels as a set of "x,h" with h the height above baseline (1 = on the baseline)
  const px = new Set()
  r.forEach((row, i) => [...row].forEach((c, x) => c === "#" && px.add(`${x},${top - i}`)))
  return { w, px }
}

function embolden({ w, px }) {
  const out = new Set(px)
  for (const k of px) {
    const [x, h] = k.split(",").map(Number)
    out.add(`${x + 1},${h}`)
  }
  return { w: w + 1, px: out }
}

// Trace pixel regions into clockwise outer contours and counter-clockwise
// holes (y up), by cancelling shared edges and chaining the rest.
function trace(px, dx = 0) {
  const has = (x, h) => px.has(`${x},${h}`)
  const edges = new Map() // "x,y" -> list of [x2,y2]
  const add = (x1, y1, x2, y2) => {
    const k = `${x1},${y1}`
    if (!edges.has(k)) edges.set(k, [])
    edges.get(k).push([x2, y2])
  }
  for (const k of px) {
    const [x, h] = k.split(",").map(Number)
    // pixel spans x..x+1 and y = h-1..h (in pixel units)
    const y0 = h - 1
    const y1 = h
    if (!has(x - 1, h)) add(x, y0, x, y1) // left edge, going up
    if (!has(x, h + 1)) add(x, y1, x + 1, y1) // top edge, going right
    if (!has(x + 1, h)) add(x + 1, y1, x + 1, y0) // right edge, going down
    if (!has(x, h - 1)) add(x + 1, y0, x, y0) // bottom edge, going left
  }
  const contours = []
  const take = (k) => {
    const list = edges.get(k)
    const e = list.pop()
    if (!list.length) edges.delete(k)
    return e
  }
  while (edges.size) {
    const start = edges.keys().next().value
    const [sx, sy] = start.split(",").map(Number)
    const pts = [[sx, sy]]
    let cur = take(start)
    let prev = [sx, sy]
    while (!(cur[0] === sx && cur[1] === sy)) {
      pts.push(cur)
      const k = `${cur[0]},${cur[1]}`
      const list = edges.get(k)
      if (!list) break
      let pick = 0
      if (list.length > 1) {
        // at a pinch point, turn right (keeps diagonal pixels as separate loops)
        const din = [cur[0] - prev[0], cur[1] - prev[1]]
        const right = [din[1], -din[0]]
        const i = list.findIndex(([nx, ny]) => nx - cur[0] === right[0] && ny - cur[1] === right[1])
        pick = i >= 0 ? i : 0
      }
      const next = list.splice(pick, 1)[0]
      if (!list.length) edges.delete(k)
      prev = cur
      cur = next
    }
    // drop collinear points
    const simple = pts.filter((p, i) => {
      const a = pts[(i - 1 + pts.length) % pts.length]
      const b = pts[(i + 1) % pts.length]
      return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]))
    })
    contours.push(simple.map(([x, y]) => [(x + dx) * U, y * U]))
  }
  return contours
}

function glyphPath(px, dx) {
  const path = new opentype.Path()
  for (const c of trace(px, dx)) {
    c.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)))
    path.close()
  }
  return path
}

function buildFont({ family, style, weight, glyphs, mono }) {
  const list = [
    new opentype.Glyph({ name: ".notdef", unicode: 0, advanceWidth: 6 * U, path: glyphPath(parse([8, "##### #...# #...# #...# #...# #...# #...# #####"]).px, 0) }),
    new opentype.Glyph({ name: "space", unicode: 32, advanceWidth: (mono ? mono : SPACE_ADVANCE + (style === "Bold" ? 1 : 0)) * U, path: new opentype.Path() }),
    new opentype.Glyph({ name: "nbsp", unicode: 0xa0, advanceWidth: (mono ? mono : SPACE_ADVANCE) * U, path: new opentype.Path() }),
  ]
  for (const [ch, g] of Object.entries(glyphs)) {
    const cp = ch.codePointAt(0)
    const cell = mono ?? g.w + 1
    const dx = mono ? Math.floor((mono - g.w) / 2) : 0
    list.push(
      new opentype.Glyph({
        name: `u${cp.toString(16).padStart(4, "0")}`,
        unicode: cp,
        advanceWidth: cell * U,
        path: glyphPath(g.px, dx),
      }),
    )
  }
  const font = new opentype.Font({
    familyName: family,
    styleName: style,
    unitsPerEm: EM,
    ascender: ASCENT,
    descender: -DESCENT,
    glyphs: list,
    weightClass: weight,
    designer: "Yesterdesk",
    copyright: "Copyright 2025 Yesterdesk contributors. Original design.",
    license: "SIL Open Font License 1.1",
    licenseURL: "https://openfontlicense.org",
    version: "1.000",
  })
  font.tables.os2.sTypoAscender = ASCENT
  font.tables.os2.sTypoDescender = -DESCENT
  font.tables.os2.sTypoLineGap = 0
  font.tables.os2.usWinAscent = ASCENT
  font.tables.os2.usWinDescent = DESCENT
  return Buffer.from(font.toArrayBuffer())
}

const base = Object.fromEntries(Object.entries(regular).map(([k, v]) => [k, parse(v)]))
const bold = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, embolden(v)]))
for (const [k, v] of Object.entries(boldOverrides)) bold[k] = parse(v)
const monoGlyphs = Object.fromEntries(Object.entries(base).map(([k, g]) => [k, k in boldOverrides ? parse(boldOverrides[k]) : g.w <= 6 ? embolden(g) : g]))
for (const [k, v] of Object.entries(monoOverrides)) monoGlyphs[k] = parse(v)
for (const [k, g] of Object.entries(monoGlyphs)) if (g.w > 7) throw new Error(`mono glyph too wide: ${k} (${g.w})`)

const faces = [
  { file: "yd-pixel", family: "Yesterdesk Pixel", style: "Regular", weight: 400, glyphs: base },
  { file: "yd-pixel-bold", family: "Yesterdesk Pixel", style: "Bold", weight: 700, glyphs: bold },
  { file: "yd-pixel-mono", family: "Yesterdesk Pixel Mono", style: "Regular", weight: 400, glyphs: monoGlyphs, mono: 8 },
]
for (const f of faces) {
  const ttf = buildFont(f)
  const w = ttf2woff(new Uint8Array(ttf))
  const woff = Buffer.from(w.buffer, w.byteOffset, w.byteLength)
  // ttf2woff 3.0.0 takes the WOFF flavor from the head table's version (always
  // 1.0), so these CFF fonts were labelled TrueType. Chrome and Firefox
  // sanitize past that; WebKit hands the font to CoreText, which rejects a
  // TrueType font with no glyf table, and Safari fell back to a system
  // monospace. Copy the sfnt's real version ('OTTO') into the header.
  woff.writeUInt32BE(ttf.readUInt32BE(0), 4)
  writeFileSync(join(OUT, `${f.file}.woff`), woff)
  console.log(`${f.file}.woff`, woff.length, "bytes,", Object.keys(f.glyphs).length + 3, "glyphs")
}
