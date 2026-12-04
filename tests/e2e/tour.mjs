// A capture tour of one era: the boot, the desktop, a desktop menu, the
// desktop's right-click menu, each app open (with its own menu), the file
// dialog, an alert, About, and the shutdown screen. Each step is a PNG.
//
//   ERA=/system1 W=1440 H=900 OUT=/tmp/yd/caps/system1-1440 node tests/e2e/tour.mjs
//   env: BASE, ONLY=desktop,text (step names), REDUCED=1, BOOT_AT=ms (when to shoot the boot)
import { mkdirSync } from "node:fs"
import { launch, sleep } from "./cdp.mjs"

const BASE = process.env.BASE ?? "http://127.0.0.1:5287"
const ROUTE = process.env.ERA ?? "/win95"
const W = +(process.env.W ?? 1440)
const H = +(process.env.H ?? 900)
const OUT = process.env.OUT ?? `/tmp/yd/tour${ROUTE}-${W}`
const ONLY = process.env.ONLY?.split(",")
const phone = W < 500
mkdirSync(OUT, { recursive: true })

const b = await launch({ width: W, height: H, reduced: !!process.env.REDUCED, touch: phone, mobile: phone })
const p = b.page
const errors = []
p.on("Runtime.exceptionThrown", (e) => errors.push(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text))
let n = 0
const want = (name) => !ONLY || ONLY.includes(name)
const shot = async (name) => {
  n++
  if (!want(name)) return
  await sleep(300)
  await p.shot(`${OUT}/${String(n).padStart(2, "0")}-${name}.png`)
  console.log("shot", name)
}
const run = (js) => p.eval(`(async()=>{const eng=window.__yd.eng;${js}})()`)
const press = async (sel) => {
  const e = await p.el(sel)
  if (!e) throw new Error(`nothing matches ${sel}`)
  if (phone) await p.tap(e.cx, e.cy)
  else await p.click(e.cx, e.cy)
  await sleep(300)
}
const closeAll = () => run(`for (const w of eng.desk.getState().windows) await eng.closeWindow(w.id)`)
const waitWin = (sel = ".yd-win[data-active]") => p.waitFor(`!!document.querySelector(${JSON.stringify(sel)})`, { timeout: 15000 })
const escape = async () => {
  await p.key("Escape")
  await sleep(200)
}
// A menu bar keeps focus after its menu closes; a second Escape hands it back to the window.
const escapeMenu = async () => {
  await escape()
  if (await p.eval(`!!document.activeElement?.closest(".ydm-bar")`)) await escape()
}

try {
  await p.goto(`${BASE}${ROUTE}`, { settle: 300 })
  await p.waitFor(`!!(document.querySelector(".yd-power-btn") || (window.__yd && window.__yd.eng))`, { timeout: 20000 })
  const pw = await p.el(".yd-power-btn")
  if (pw) await p.click(pw.cx, pw.cy)
  await sleep(+(process.env.BOOT_AT ?? 1600))
  await shot("boot")
  await p.waitFor(`!!(window.__yd && window.__yd.readyAt > 0)`, { timeout: 30000 })
  await sleep(600)
  await shot("desktop")

  // The desktop's own menu: File on a Mac's menu bar, the Start menu on Windows.
  const menuSel = await p.eval(
    `[".yd-topbar .ydm-trigger[data-menu=file]", ".yd-topbar .ydm-trigger:not([data-menu=system])", "[data-start]", ".ydm-trigger"].find((s) => document.querySelector(s))`,
  )
  if (menuSel) {
    await press(menuSel)
    await shot("menu")
    await escapeMenu()
  }

  // Right-click on an empty stretch of desktop (a long press on a phone).
  const pt = await p.eval(`(() => { const r = window.__yd.eng.screen.el.getBoundingClientRect(); const s = window.__yd.eng.screen.scale; return { x: r.left + r.width * 0.45, y: r.top + r.height * 0.55, s } })()`)
  if (phone) {
    await p.touch("touchStart", [[pt.x, pt.y]])
    await sleep(700)
    await p.touch("touchEnd", [])
  } else await p.click(pt.x, pt.y, { button: "right" })
  await sleep(300)
  await shot("context")
  await escape()

  // Each app, with its own first menu open once.
  const apps = await run(`return Object.keys(eng.pack.apps)`)
  const game = ["minesweeper", "puzzle"].find((g) => apps.includes(g))
  const text = await run(`const l = await eng.vol.list("/Desktop"); return (l.find((e) => e.kind === "text") ?? {}).path ?? null`)
  const steps = [
    ["files", `await eng.openPath("/")`],
    ["text", text ? `await eng.openPath(${JSON.stringify(text)})` : `eng.launch("text")`],
    ["paint", `eng.launch("paint")`],
    ...(game ? [[game, `eng.launch(${JSON.stringify(game)})`]] : []),
    ["display", `eng.launch("display")`],
    ["about", `eng.about()`],
  ]
  for (const [name, js] of steps) {
    await closeAll()
    await sleep(200)
    await run(js)
    await waitWin()
    await sleep(700)
    await shot(name)
    if (name === "text" || name === "paint") {
      const sel = await p.eval(
        `[".yd-win[data-active] .ydm-trigger[data-menu=file]", ".yd-topbar .ydm-trigger[data-menu=file]"].find((s) => document.querySelector(s))`,
      )
      if (sel) {
        await press(sel)
        await shot(`${name}-menu`)
        await escapeMenu()
      }
    }
  }

  // Open, from the text editor's File menu as a visitor would reach it: the
  // dialog belongs to that window (a sheet in Aqua), and lists the desktop.
  await closeAll()
  await run(`eng.launch("text", {})`)
  await waitWin()
  await sleep(400)
  await run(`void eng.fileDialog({ kind: "open", filter: "text", dir: "/Desktop", parent: eng.desk.getState().focusedId })`)
  await waitWin(".yd-win[data-dialog]")
  await sleep(500)
  await shot("open-dialog")
  await escape()
  await closeAll()

  await run(`void eng.alert({ icon: "warning", message: "Are you sure you want to empty the Trash? It holds 3 items." , buttons: ["OK", "Cancel"] })`)
  await waitWin(".yd-win[data-dialog]")
  await shot("alert")
  await escape()
  await closeAll()

  // Shut down: a confirmation first where the era asked for one, then the era's last screen.
  await run(`eng.shutDown()`)
  await sleep(600)
  if (await p.eval(`!!document.querySelector(".yd-win[data-dialog]")`)) {
    await shot("shutdown-confirm")
    await p.key("Enter")
  }
  await sleep(+(process.env.SAFE_AT ?? 2600))
  await shot("shutdown")
} finally {
  if (errors.length) console.log("ERRORS:\n" + errors.join("\n"))
  await b.quit()
}
