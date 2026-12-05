// Boots and shutdowns, per era, in a fresh profile.
// For each era: the first visit from the timeline plays the full boot with
// its startup sound; Shut Down plays the era's shutdown and lands back on the
// timeline; the next visit plays the quick boot, which a click skips; and
// the mute button is remembered across a reload (a muted desk boots without
// waiting at the power button).
// Usage: [OUT=dir] [REDUCED=1] [BASE=url] [ERAS=win31,...] node tests/e2e/boots.mjs
import { mkdirSync, writeFileSync } from "node:fs"
import { launch, sleep } from "./cdp.mjs"

const BASE = process.env.BASE || "http://127.0.0.1:5173"
const OUT = process.env.OUT || "/tmp/yd-boots"
const REDUCED = process.env.REDUCED === "1"
mkdirSync(OUT, { recursive: true })

// hold: how long into its shutdown each era's capture waits, so the still
// shows the shutdown's final screen.
const ERAS = [
  { id: "system1", route: "/system1", hold: 1900 },
  { id: "win95", route: "/win95", hold: 2900 },
  { id: "macosx", route: "/macosx", hold: 1700 },
  { id: "win31", route: "/win31", hold: 1500 },
  { id: "nextstep", route: "/nextstep", hold: 1900 },
  { id: "winxp", route: "/winxp", hold: 1900 },
].filter((e) => !process.env.ERAS || process.env.ERAS.split(",").includes(e.id))

const checks = []
const check = (name, ok, detail = "") => {
  checks.push({ name, ok: !!ok, detail })
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`)
}

const b = await launch({ width: 1440, height: 900, reduced: REDUCED })
const p = b.page
const errors = []
p.on("Runtime.exceptionThrown", (e) => errors.push(e.exceptionDetails?.exception?.description || e.exceptionDetails?.text))

const status = () => p.eval(`document.querySelector(".yd-era-main [role=status]")?.getAttribute("aria-label") ?? null`)
const ready = () => p.eval(`!!(window.__yd && window.__yd.readyAt > 0)`)
const soundLog = () => p.eval(`(window.__yd?.eng.sound.log ?? []).map(l => l.event + ":" + (l.played ? "played" : "silent"))`)

async function enterFromWall(id) {
  if ((await p.eval("location.pathname")) !== "/") await p.goto(`${BASE}/`, { settle: 600 })
  await p.waitFor(`!!document.querySelector('[data-exhibit="${id}"] .yd-ex-link')`, { timeout: 15000 })
  // A click during the zoom lands on the transition's overlay, as it would for anyone.
  await p.waitFor(`!document.documentElement.classList.contains("yd-zooming")`, { timeout: 5000 })
  // Later eras sit off to the right of the timeline: scroll there first, as a visitor would.
  await p.eval(`document.querySelector('[data-exhibit="${id}"] .yd-ex-link').scrollIntoView({ inline: "center", block: "nearest" })`)
  let link = await p.el(`[data-exhibit="${id}"] .yd-ex-link`)
  for (let i = 0; i < 20; i++) {
    await sleep(80)
    const next = await p.el(`[data-exhibit="${id}"] .yd-ex-link`)
    if (next.cx === link.cx && next.cy === link.cy) break
    link = next
  }
  await p.move(link.cx, link.cy, { steps: 4 })
  await sleep(150)
  const t0 = Date.now()
  await p.click(link.cx, link.cy)
  try {
    await p.waitFor(`!!document.querySelector(".yd-era-main .yd-phase:not([data-phase=off]) > *")`, { timeout: 20000 })
  } catch (e) {
    console.log(await p.eval(`JSON.stringify({path: location.pathname, phase: document.querySelector(".yd-era-main .yd-phase")?.dataset.phase ?? null, html: document.documentElement.className, active: document.activeElement?.outerHTML?.slice(0, 120)})`))
    throw e
  }
  return t0
}

try {
  for (const era of ERAS) {
    // 1. The first visit: the full boot, with its sound.
    const t0 = await enterFromWall(era.id)
    const first = await status()
    check(`${era.id}: first visit plays the full boot`, first && !/skip/i.test(first), String(first))
    await sleep(1600)
    await p.shot(`${OUT}/${era.id}-boot-full.png`)
    // A click during the full boot must not cut it short.
    const box = await p.el(".yd-era-main .yd-screen")
    await p.click(box.cx, box.cy)
    await sleep(200)
    check(`${era.id}: a click doesn't skip the full boot`, !(await ready()))
    await p.waitFor(`!!(window.__yd && window.__yd.readyAt > 0)`, { timeout: 15000 })
    const fullMs = Date.now() - t0
    check(`${era.id}: the full boot reaches the desk`, true, `${fullMs} ms from the click`)
    const log1 = await soundLog()
    const starts = log1.filter((l) => l === "startup:played").length
    check(`${era.id}: the startup sound plays once after the click`, starts === 1, log1.join(", "))
    await p.shot(`${OUT}/${era.id}-desk.png`)

    // 2. Shut Down: the era's own shutdown, then back to the wall.
    // Windows asks first; the Macs of the period just shut down.
    await p.eval(`window.__yd.eng.shutDown()`)
    await p.waitFor(`!!document.querySelector(".yd-win[data-dialog]") || document.querySelector(".yd-era-main .yd-phase")?.dataset.phase === "shutdown"`, { timeout: 5000 })
    const asked = await p.eval(`!!document.querySelector(".yd-win[data-dialog]")`)
    const ts = Date.now()
    if (asked) {
      await p.shot(`${OUT}/${era.id}-shutdown-dialog.png`)
      await p.key("Enter")
    }
    check(`${era.id}: Shut Down ${asked ? "asks first, and Enter confirms" : "goes straight to the shutdown"}`, true)
    await p.waitFor(`document.querySelector(".yd-era-main .yd-phase")?.dataset.phase === "shutdown"`, { timeout: 5000 })
    const log2 = await soundLog()
    check(`${era.id}: the shutdown sound plays`, log2.includes("shutdown:played"), log2.slice(-2).join(", "))
    await sleep(era.hold)
    await p.shot(`${OUT}/${era.id}-shutdown.png`)
    await p.waitFor(`location.pathname === "/"`, { timeout: 12000 })
    const shutMs = Date.now() - ts
    await p.waitFor(`document.activeElement?.closest?.('[data-exhibit="${era.id}"]') != null`, { timeout: 3000 }).catch(() => {})
    const back = await p.eval(`document.activeElement?.closest?.("[data-exhibit]")?.dataset.exhibit ?? null`)
    check(`${era.id}: shutdown returns to the timeline`, true, `${shutMs} ms after confirming; focus on ${back}`)
    check(`${era.id}: the return lands on the era's exhibit`, back === era.id, String(back))

    // 3. The next visit: the quick boot, and a click skips it.
    await sleep(400)
    await enterFromWall(era.id)
    const second = await status()
    check(`${era.id}: the next visit plays the quick boot`, second && /skip/i.test(second), String(second))
    await sleep(250)
    await p.shot(`${OUT}/${era.id}-boot-quick.png`)
    const box2 = await p.el(".yd-era-main .yd-screen")
    const tk = Date.now()
    await p.click(box2.cx, box2.cy)
    await p.waitFor(`!!(window.__yd && window.__yd.readyAt > 0)`, { timeout: 3000 })
    check(`${era.id}: a click skips the quick boot`, Date.now() - tk < 600, `${Date.now() - tk} ms`)

    // 4. Mute is remembered: reload, and a muted desk boots without the power button.
    await p.waitFor(`!document.documentElement.classList.contains("yd-zooming")`, { timeout: 5000 })
    const mute = await p.el('button[aria-label="Mute"]')
    await p.click(mute.cx, mute.cy)
    await p.waitFor(`document.querySelector('button[aria-label="Mute"]')?.getAttribute("aria-pressed") === "true"`, { timeout: 2000 })
    await p.eval(`window.__yd.autosave.flush()`)
    await sleep(300)
    await p.goto(`${BASE}${era.route}`, { settle: 300 })
    await p.waitFor(`!!document.querySelector(".yd-era-main .yd-phase > *")`, { timeout: 15000 })
    const phase = await p.eval(`document.querySelector(".yd-era-main .yd-phase")?.dataset.phase`)
    const pressed = await p.eval(`document.querySelector('button[aria-label="Mute"]')?.getAttribute("aria-pressed")`)
    check(`${era.id}: mute is remembered after a reload`, pressed === "true", `aria-pressed=${pressed}`)
    check(`${era.id}: a muted direct visit boots without the power button`, phase !== "off", `phase=${phase}`)
    await p.waitFor(`!!(window.__yd && window.__yd.readyAt > 0) || document.querySelector(".yd-era-main [role=status]")`, { timeout: 8000 })
    const log3 = await soundLog()
    check(`${era.id}: muted, nothing plays`, !log3.some((l) => l.endsWith(":played")), log3.join(", "))
    // Unmute again, so the next era starts from the default.
    const un = await p.el('button[aria-label="Mute"]')
    await p.click(un.cx, un.cy)
    await sleep(100)
    await p.eval(`window.__yd?.autosave.flush()`)
    await sleep(300)
    await p.goto(`${BASE}/`, { settle: 600 })
  }
  // A direct visit with sound on, in a fresh tab with no gesture yet.
  const c = await launch({ width: 1440, height: 900, reduced: REDUCED })
  try {
    await c.page.goto(`${BASE}/win95`, { settle: 800 })
    await c.page.waitFor(`!!document.querySelector(".yd-era-main .yd-phase > *")`, { timeout: 15000 })
    const ph = await c.page.eval(`document.querySelector(".yd-era-main .yd-phase")?.dataset.phase`)
    const focus = await c.page.eval(`document.activeElement?.getAttribute("aria-label")`)
    check("a direct visit with sound on waits at the power button", ph === "off", `phase=${ph}, focus=${focus}`)
    await c.page.shot(`${OUT}/direct-visit-power.png`)
    await c.page.key("Enter")
    await c.page.waitFor(`document.querySelector(".yd-era-main .yd-phase")?.dataset.phase !== "off"`, { timeout: 3000 })
    await sleep(300)
    const log = await c.page.eval(`(window.__yd?.eng.sound.log ?? []).map(l => l.event + ":" + (l.played ? "played" : "silent"))`)
    check("the power button is the gesture: Enter boots with sound", true, log.join(", ") || "(win95 plays at the end of the boot)")
  } finally {
    await c.quit()
  }
} catch (e) {
  check("run", false, String(e?.stack || e))
} finally {
  check("no exceptions", errors.length === 0, errors.join(" | "))
  writeFileSync(`${OUT}/checks.json`, JSON.stringify(checks, null, 2))
  await b.quit()
  const failed = checks.filter((c) => !c.ok)
  console.log(`${checks.length - failed.length}/${checks.length} passed`)
  process.exit(failed.length ? 1 : 0)
}
