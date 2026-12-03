// The timeline's walk: hover an era (it lights and its pack starts loading),
// click it (its screen grows into the era), leave by the Timeline link and by
// shutting down (the screen shrinks back onto the wall, lit, with your desk
// live inside it). Screenshots, zoom frames and the request log go to OUT.
//
//   OUT=/tmp/yd/landing node tests/e2e/landing.mjs
//   env: BASE, W, H, REDUCED=1, NOVT=1 (a browser without View Transitions)
import { mkdirSync, writeFileSync } from "node:fs"
import { launch, saveJSON, sleep } from "./cdp.mjs"

const BASE = process.env.BASE ?? "http://127.0.0.1:5287"
const W = +(process.env.W ?? 1440)
const H = +(process.env.H ?? 900)
const OUT = process.env.OUT ?? `/tmp/yd/landing-${W}`
mkdirSync(OUT, { recursive: true })

const b = await launch({ width: W, height: H, reduced: !!process.env.REDUCED })
const p = b.page
const errors = []
p.on("Runtime.exceptionThrown", (e) => errors.push(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text))
if (process.env.NOVT)
  await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "delete Document.prototype.startViewTransition" })
await p.cdp("Network.enable")
const requests = []
p.on("Network.requestWillBeSent", (e) => requests.push({ t: Date.now(), url: e.request.url.replace(BASE, "") }))

const checks = []
const check = (name, ok, detail) => {
  checks.push({ name, ok: !!ok, detail })
  console.log(ok ? "PASS" : "FAIL", name, detail === undefined ? "" : JSON.stringify(detail))
}
const state = () =>
  p.eval(`(()=>({
    path: location.pathname,
    lit: [...document.querySelectorAll("[data-exhibit][data-lit]")].map(e=>e.dataset.exhibit),
    previews: [...document.querySelectorAll(".yd-preview")].map(e=>({era:e.closest("[data-exhibit]")?.dataset.exhibit, shown:e.hasAttribute("data-shown")})),
    focus: document.activeElement?.closest("[data-exhibit]")?.dataset.exhibit ?? document.activeElement?.tagName,
    vt: document.documentElement.dataset.vt ?? null,
    zooming: document.documentElement.classList.contains("yd-zooming"),
  }))()`)
// The track scrolls sideways, so at narrow widths an exhibit can sit off
// screen; bring it in the way a visitor would before pointing at it.
const screenOf = async (era) => {
  const r = await p.el(`[data-exhibit="${era}"] [data-ex-screen]`)
  if (r && r.x >= 0 && r.x + r.w <= W) return r
  await p.eval(`document.querySelector('[data-exhibit="${era}"]').scrollIntoView({ inline: "nearest", block: "nearest" })`)
  await sleep(700)
  return p.el(`[data-exhibit="${era}"] [data-ex-screen]`)
}
const zoomFrames = async (name, act, until) => {
  const stop = await p.record(`${OUT}/${name}`, { maxWidth: W, maxHeight: H })
  const t0 = Date.now()
  await act()
  await p.waitFor(until, { timeout: 30000 })
  const ms = Date.now() - t0
  await sleep(700)
  const r = await stop()
  return { ms, frames: r.frames }
}

try {
  await p.goto(`${BASE}/`, { settle: 500 })
  await p.waitFor(`document.querySelectorAll("[data-exhibit]").length >= 3`)
  await p.shot(`${OUT}/01-wall.png`)
  let s = await state()
  check("nothing lit before any pointer or focus", s.lit.length === 0, s.lit)

  // Hover: the exhibit lights, and its era's code starts loading.
  const w95 = await screenOf("win95")
  const tHover = Date.now()
  await p.move(w95.cx, w95.cy, { steps: 4 })
  await sleep(500)
  s = await state()
  check("hover lights win95", s.lit.join() === "win95", s.lit)
  check("no preview without a desk", s.previews.length === 0, s.previews)
  const fetched = requests.filter((r) => r.t >= tHover).map((r) => r.url)
  check("hover prefetches the win95 pack", fetched.some((u) => /packs\/win95|win95/.test(u)), fetched.slice(0, 12))
  await p.shot(`${OUT}/02-hover-win95.png`)

  // Click: the screen grows into the era, which boots with sound (the click is the gesture).
  const into = await zoomFrames(
    "zoom-in",
    () => p.click(w95.cx, w95.cy),
    `location.pathname === "/win95" && !!document.querySelector(".yd-era-main .yd-phase:not([data-phase=off])")`,
  )
  s = await state()
  check("click opens /win95 without the power button", s.path === "/win95" && !(await p.el(".yd-power-btn")), into)
  await p.waitFor(`!!(window.__yd && window.__yd.readyAt > 0)`, { timeout: 30000 })
  check("the zoom classes are cleared after the transition", !s.zooming || !(await state()).zooming)

  // Make the desk recognisably yours: open My Computer.
  await sleep(600)
  const icon = await p.el('.yd-icon[aria-label="My Computer"] .yd-icon-img')
  await p.dblclick(icon.cx, icon.cy)
  await p.waitFor(`!!document.querySelector(".yd-win[data-active]")`)
  await sleep(400)
  await p.shot(`${OUT}/03-in-win95.png`)

  // Leave by the Timeline link: the screen shrinks back onto the wall.
  const tl = await p.eval(
    `(()=>{const a=[...document.querySelectorAll("a")].find(x=>/Timeline/.test(x.textContent));const r=a.getBoundingClientRect();return {cx:r.x+r.width/2,cy:r.y+r.height/2}})()`,
  )
  const out = await zoomFrames(
    "zoom-out",
    () => p.click(tl.cx, tl.cy),
    `!!document.querySelector('[data-exhibit="win95"] .yd-preview[data-shown]')`,
  )
  s = await state()
  check("Timeline returns to the wall with win95 focused and lit", s.path === "/" && s.focus === "win95" && s.lit.join() === "win95", { ...s, ...out })
  check("your win95 desk shows live in its exhibit", s.previews.length === 1 && s.previews[0].era === "win95" && s.previews[0].shown, s.previews)
  await sleep(400)
  await p.shot(`${OUT}/04-back-on-the-wall.png`)

  // Hover another era: only one preview is ever mounted.
  const s1 = await screenOf("system1")
  await p.move(s1.cx, s1.cy, { steps: 4 })
  await sleep(500)
  s = await state()
  check("hovering system1 lights it and drops the win95 preview", s.lit.join() === "system1" && s.previews.length === 0, s)

  // Shutting down returns to the wall the same way.
  const w95b = await screenOf("win95")
  await p.click(w95b.cx, w95b.cy)
  await p.waitFor(`!!(window.__yd && window.__yd.readyAt > 0)`, { timeout: 30000 })
  await sleep(400)
  await p.eval(`(()=>{window.__yd.eng.shutDown()})()`)
  await sleep(600)
  if (await p.eval(`!!document.querySelector(".yd-win[data-dialog]")`)) await p.key("Enter")
  await p.waitFor(`location.pathname === "/"`, { timeout: 15000 })
  await p.waitFor(`!!document.querySelector('[data-exhibit="win95"] .yd-preview[data-shown]')`, { timeout: 10000 })
  s = await state()
  check("shutting down returns to the wall, win95 focused and lit", s.focus === "win95" && s.lit.join() === "win95", s)
  await sleep(400)
  await p.shot(`${OUT}/05-after-shutdown.png`)
} finally {
  if (errors.length) console.log("ERRORS:\n" + errors.join("\n"))
  check("no page exceptions", errors.length === 0, errors)
  saveJSON(`${OUT}/checks.json`, checks)
  writeFileSync(`${OUT}/requests.txt`, requests.map((r) => `${r.t} ${r.url}`).join("\n"))
  await b.quit()
}
process.exit(checks.every((c) => c.ok) ? 0 : 1)
