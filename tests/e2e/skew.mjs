// Deploy skew, in a real Chrome. Every deploy renames the built files, so a
// page left open across one asks for files the server no longer has. Blocking
// those URLs with CDP stands in for the deploy:
//
//  A. The era page's code is gone when you click an era: one automatic
//     reload, then (still gone) the update message instead of a loop, and
//     its Reload button opens the desk once the file is back.
//  B. A direct visit, and the era's pack is gone: the same, not the
//     storage error it used to show.
//  C. An app's code is gone mid-session: the desk saves, reloads once, and
//     the app's window says in the era's words to reload.
//  D. Hovering an era failed to fetch its code: the click is a full page
//     load of the new build, with no error at all.
//
// Needs the production build (the dev server has no hashed files):
//   npm run build && npm run preview -- --port 4173
//   BASE=http://127.0.0.1:4173 node tests/e2e/skew.mjs
import { boot, launch, sleep } from "./cdp.mjs"

const BASE = process.env.BASE ?? "http://127.0.0.1:4173"
const out = []
const ok = (name, cond, detail = "") => {
  out.push(`${cond ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`)
  console.log(out.at(-1))
}

const navType = `performance.getEntriesByType("navigation")[0]?.type`
const block = (p, urls) => p.cdp("Network.setBlockedURLs", { urls })

async function fresh() {
  const b = await launch({ width: 1440, height: 900 })
  await b.page.cdp("Network.enable", {})
  return b
}

// A: the era page's own chunk is gone when you click an era.
{
  const b = await fresh()
  const p = b.page
  try {
    await p.goto(`${BASE}/`)
    await p.eval(`window.__mark = 1`)
    await block(p, ["*EraPage-*"])
    await p.eval(`document.querySelector('a.yd-ex-link[href="/win95"]').click()`)
    await p.waitFor(`document.querySelector("#crash-title")?.textContent === "Part of Yesterdesk didn’t load" && !window.__mark`, { timeout: 15000 })
    const st = await p.eval(`({ path: location.pathname, nav: ${navType}, body: document.querySelector("#crash-title").nextElementSibling.textContent, raw: !!document.querySelector(".font-mono") })`)
    ok("A: era chunk gone -> one automatic reload, then the update message", st.path === "/win95" && st.nav === "reload" && !st.raw, JSON.stringify(st))
    await sleep(1500)
    ok("A: no second reload (loop guard)", (await p.eval(`!window.__mark2 && (window.__mark2 = 1)`)) && (await sleep(2500), await p.eval(`window.__mark2 === 1`)))
    await block(p, [])
    const btn = await p.el("section[role=alert] button")
    await p.click(btn.cx, btn.cy)
    await p.waitFor(`!!(document.querySelector(".yd-power-btn") || (window.__yd && window.__yd.eng))`, { timeout: 15000 })
    ok("A: Reload the page opens the desk once the file is back", true)
  } catch (e) {
    ok("A", false, String(e))
  } finally {
    await b.quit()
  }
}

// B: a direct visit, and the era's pack is gone.
{
  const b = await fresh()
  const p = b.page
  try {
    await block(p, ["*/assets/win95-*"])
    await p.goto(`${BASE}/win95`)
    await p.waitFor(`[...document.querySelectorAll("section[role=alert] h2")].some((h) => h.textContent === "Part of Yesterdesk didn’t load")`, { timeout: 15000 })
    await sleep(2500)
    const st = await p.eval(`({ nav: ${navType}, text: document.querySelector("section[role=alert]").innerText, storageCopy: /wouldn’t let Yesterdesk read its storage/.test(document.body.innerText) })`)
    ok("B: pack gone -> reloaded once, says it may be a new version (not a storage error)", st.nav === "reload" && !st.storageCopy && /new version/.test(st.text) && /Reload the page/.test(st.text), JSON.stringify(st))
    await block(p, [])
    const btn = await p.el("section[role=alert] button")
    await p.click(btn.cx, btn.cy)
    await p.waitFor(`!!(document.querySelector(".yd-power-btn") || (window.__yd && window.__yd.eng))`, { timeout: 15000 })
    ok("B: Reload the page opens the desk", true)
  } catch (e) {
    ok("B", false, String(e))
  } finally {
    await b.quit()
  }
}

// C: an app's chunk is gone mid-session. The desk saves before the reload.
{
  const b = await fresh()
  const p = b.page
  try {
    await boot(p, `${BASE}/win95`)
    // Sound off and boot skipped, so a reload with no click opens the desk.
    await p.eval(`(() => { const s = window.__yd.eng.desk.getState(); s.setSetting("skipBoot", true); s.setSetting("sound", false) })()`)
    await p.eval(`window.__yd.autosave.flush()`)
    await block(p, ["*/assets/paint-*"])
    // Reload so the desk's idle preload of every app fails too, as it would after a deploy.
    await p.goto(`${BASE}/win95`)
    await p.waitFor(`!!(window.__yd && window.__yd.readyAt > 0)`, { timeout: 30000 })
    await sleep(800)
    await p.eval(`(window.__mark = 1, window.__yd.eng.launch("paint"), 1)`)
    await p.waitFor(`!window.__mark && !!(window.__yd && window.__yd.readyAt > 0) && !!document.querySelector(".yd-crash")`, { timeout: 30000 })
    const st = await p.eval(`({ nav: ${navType}, text: document.querySelector(".yd-crash").textContent, paintSaved: window.__yd.eng.desk.getState().windows.some((w) => w.app === "paint") })`)
    ok("C: app chunk gone -> desk saved, one reload, Paint still open after it", st.nav === "reload" && st.paintSaved, JSON.stringify(st))
    ok("C: in-era message is ASCII and says to reload", /couldn't load/.test(st.text) && /Reload the page/.test(st.text) && !/[^\x20-\x7e]/.test(st.text), st.text)
    await block(p, [])
    await p.goto(`${BASE}/win95`)
    await p.waitFor(`!!(window.__yd && window.__yd.readyAt > 0)`, { timeout: 30000 })
    await p.waitFor(`!!document.querySelector('[data-app="paint"] canvas, .yd-window canvas')`, { timeout: 15000 })
    ok("C: with the file back, Paint opens where it was", !(await p.eval(`!!document.querySelector(".yd-crash")`)))
  } catch (e) {
    ok("C", false, String(e))
  } finally {
    await b.quit()
  }
}

// D: hovering an era failed to prefetch; the click then loads the new build in full.
{
  const b = await fresh()
  const p = b.page
  try {
    await p.goto(`${BASE}/`)
    await p.eval(`window.__mark = 1`)
    await block(p, ["*EraPage-*"])
    await p.eval(`(window.__pe = 0, addEventListener("vite:preloadError", () => window.__pe++), 1)`)
    const ex = await p.el('[data-exhibit="system1"] .yd-ex-screen')
    await p.move(ex.cx, ex.cy)
    await p.waitFor(`window.__pe > 0`, { timeout: 10000 })
    await block(p, [])
    const link = await p.el('a.yd-ex-link[href="/system1"]')
    await p.click(link.cx, link.cy)
    await p.waitFor(`!window.__mark && !!(document.querySelector(".yd-power-btn") || (window.__yd && window.__yd.eng))`, { timeout: 15000 })
    const st = await p.eval(`({ path: location.pathname, nav: ${navType}, crash: !!document.querySelector("#crash-title") })`)
    ok("D: failed prefetch -> the click is a full load to /system1, no error shown", st.path === "/system1" && st.nav === "navigate" && !st.crash, JSON.stringify(st))
  } catch (e) {
    ok("D", false, String(e))
  } finally {
    await b.quit()
  }
}

const passed = out.every((l) => l.startsWith("PASS"))
console.log(passed ? "all passed" : "SOME FAILED")
if (!passed) process.exitCode = 1
