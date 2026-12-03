// Renders each era's poster: a still of the desk a visitor gets the first time
// they open it, at the era's own resolution. The timeline shows it while the
// exhibit sleeps. It is our own render of our own pack, written into the
// pack's folder so the manifest can import it.
// Usage: node scripts/posters.mjs [base-url]   (default http://127.0.0.1:5287)
import { readFileSync, readdirSync, writeFileSync, rmSync, existsSync } from "node:fs"
import { launch, boot, sleep } from "../tests/e2e/cdp.mjs"

const base = process.argv[2] ?? "http://127.0.0.1:5287"
const packs = readdirSync("src/packs")
  .filter((d) => existsSync(`src/packs/${d}/manifest.ts`))
  .map((dir) => {
    const src = readFileSync(`src/packs/${dir}/manifest.ts`, "utf8")
    return { dir, id: /\bid: "([^"]+)"/.exec(src)[1], route: /\broute: "([^"]+)"/.exec(src)[1] }
  })

// Every poster shows the same morning, so regenerating one doesn't churn the others.
const fixedClock = `(() => {
  const T = new Date(2001, 9, 24, 10, 24, 0).getTime()
  const D = Date
  function F(...a) { return new.target ? (a.length ? new D(...a) : new D(T)) : new D(T).toString() }
  F.prototype = D.prototype; F.now = D.now; F.parse = D.parse; F.UTC = D.UTC
  window.Date = F
})()`

const b = await launch({ width: 1440, height: 900 })
try {
  const p = b.page
  await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: fixedClock })
  for (const pk of packs) {
    await boot(p, `${base}${pk.route}?fresh`)
    await p.eval(`document.fonts.ready.then(() => true)`)
    await p.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 })
    await sleep(600)
    const s = await p.eval(`(() => {
      const el = document.querySelector(".yd-screen"), r = el.getBoundingClientRect(), e = window.__yd.eng
      return { x: r.x, y: r.y, w: r.width, h: r.height, k: e.screen.scale, pixelated: !!e.pack.screen.pixelated }
    })()`)
    const format = s.pixelated ? "png" : "webp"
    const r = await p.cdp("Page.captureScreenshot", {
      format,
      ...(format === "webp" ? { quality: 86 } : {}),
      clip: { x: s.x, y: s.y, width: s.w, height: s.h, scale: 1 / s.k },
    })
    for (const ext of ["png", "webp"]) rmSync(`src/packs/${pk.dir}/poster.${ext}`, { force: true })
    const out = `src/packs/${pk.dir}/poster.${format}`
    writeFileSync(out, Buffer.from(r.data, "base64"))
    console.log(`${pk.id}: ${out} ${Math.round(s.w / s.k)}x${Math.round(s.h / s.k)} ${(Buffer.from(r.data, "base64").length / 1024).toFixed(1)} KB`)
  }
} finally {
  await b.quit()
}
