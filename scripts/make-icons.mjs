// Renders the favicon PNGs and the apple-touch-icon from public/favicon.svg,
// and the og:image from scripts/og.html, with headless Chrome.
// Usage: node scripts/make-icons.mjs [og-url]
import { readFileSync } from "node:fs"
import { launch, sleep } from "../tests/e2e/cdp.mjs"

const svg = readFileSync(new URL("../public/favicon.svg", import.meta.url), "utf8")
const icon = (size, pad = 0, bg = "transparent") =>
  `data:text/html,${encodeURIComponent(`<html><body style="margin:0;background:${bg}"><div style="width:${size}px;height:${size}px;padding:${pad}px;box-sizing:border-box">${svg.replace("<svg ", `<svg width="${size - 2 * pad}" height="${size - 2 * pad}" `)}</div></body></html>`)}`

async function render(url, w, h, out, { transparent = false } = {}) {
  const b = await launch({ width: w, height: h })
  try {
    if (transparent) await b.page.cdp("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } })
    await b.page.goto(url, { settle: 400 })
    await sleep(300)
    await b.page.shot(out)
  } finally {
    await b.quit()
  }
}

await render(icon(32), 32, 32, "public/favicon-32.png", { transparent: true })
// iOS draws its own rounded mask; give it a full-bleed square in the wall colour.
await render(icon(180, 0, "#681a1f").replace(encodeURIComponent('rx="7"'), encodeURIComponent('rx="0"')), 180, 180, "public/apple-touch-icon.png")
if (process.argv[2]) await render(process.argv[2], 1200, 630, "public/og.png")
console.log("icons written")
