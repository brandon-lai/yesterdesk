// The persistence and cross-era gates in Playwright's WebKit and Firefox,
// with real input and a real close: the browser shuts down and relaunches on
// the same profile directory. A reload in the same page wouldn't prove that
// storage survives.
//
// First launch:
//   - Windows 95 (gate 1): a new text document on the desktop, named by
//     typing; text typed into it and saved with Ctrl+S; the Notepad window
//     moved by its title bar; My Computer moved; the wallpaper changed in
//     Display Properties.
//   - System 1 (gate 3): a note typed into Note Pad and saved with Cmd+S.
// Second launch, same profile: /win95 shows everything where it was left,
// and Windows 95 Notepad opens the System 1 note through its Open dialog.
//
// Playwright isn't a dependency of the site. To run:
//   npm i --no-save playwright@1.65.2 && npx playwright install webkit firefox
//   BASE=http://127.0.0.1:4173 BROWSERS=webkit,firefox node tests/e2e/browsers.mjs
// PLAYWRIGHT_FROM=<dir> loads Playwright from another folder's node_modules.
import { createRequire } from "node:module"
import { pathToFileURL } from "node:url"
import { rmSync, mkdirSync, writeFileSync } from "node:fs"

const require = createRequire(process.env.PLAYWRIGHT_FROM ? pathToFileURL(`${process.env.PLAYWRIGHT_FROM}/`).href : import.meta.url)
const pw = require("playwright")
const BASE = process.env.BASE ?? "http://127.0.0.1:5173"
const OUT = process.env.OUT ?? "/tmp/yd/browsers"
const BROWSERS = (process.env.BROWSERS ?? "webkit,firefox").split(",")
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const NOTE = "Written in Windows 95 just before the browser closed.\nIt should still be here."
const S1_NAME = "A note from 1984"
const S1_NOTE = "Written in System 1's Note Pad.\nOpened in Windows 95 after a relaunch."
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

let failed = 0
const all = {}

async function open(type, profile) {
  const ctx = await pw[type].launchPersistentContext(profile, { headless: true, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  const page = ctx.pages()[0] ?? (await ctx.newPage())
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  return { ctx, page, errors }
}

function helpers(page) {
  const h = {
    async boot(url) {
      await page.goto(url)
      await page.waitForFunction(() => !!(document.querySelector(".yd-power-btn") || window.__yd?.eng), null, { timeout: 30000 })
      const power = await page.$(".yd-power-btn")
      if (power) await power.click()
      // A first boot plays in full; later ones are quick.
      await page.waitForFunction(() => window.__yd?.readyAt > 0, null, { timeout: 45000 })
      await sleep(400)
    },
    at: (x, y) => page.evaluate(([x, y]) => window.__yd.toClient(x, y), [x, y]),
    async centre(selector) {
      const r = await page.locator(selector).first().boundingBox()
      if (!r) throw new Error(`nothing at ${selector}`)
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    },
    async item(label) {
      const e = await page.evaluate((label) => {
        const t = [...document.querySelectorAll("[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]")].find((x) => x.textContent.trim().replace(/\s+/g, " ").startsWith(label))
        if (!t) return null
        const r = t.getBoundingClientRect()
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
      }, label)
      if (!e) throw new Error(`no menu item ${label}`)
      await page.mouse.click(e.x, e.y)
      await sleep(300)
    },
    async drag(a, b) {
      await page.mouse.move(a.x, a.y)
      await page.mouse.down()
      await page.mouse.move(b.x, b.y, { steps: 16 })
      await page.mouse.up()
      await sleep(300)
    },
    async saveAs(name) {
      // The dialog opens with its name field focused and selected, so typing replaces it.
      await page.waitForFunction(() => document.activeElement?.closest?.(".yd-fd-namerow") != null, null, { timeout: 8000 })
      await sleep(250)
      await page.keyboard.type(name)
      await page.keyboard.press("Enter")
      await page.waitForFunction(() => !document.querySelector(".yd-win[data-dialog]"), null, { timeout: 8000 })
      await sleep(400)
    },
    async pickInDialog(label) {
      const find = () =>
        page.evaluate((label) => {
          const n = [...document.querySelectorAll(".yd-fd-item .yd-fd-name")].find((n) => n.textContent === label)
          if (!n) return null
          const r = n.closest(".yd-fd-item").getBoundingClientRect()
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
        }, label)
      await page.waitForFunction((label) => [...document.querySelectorAll(".yd-fd-item .yd-fd-name")].some((n) => n.textContent === label), label, { timeout: 8000 })
      const it = await find()
      await page.mouse.dblclick(it.x, it.y)
      await sleep(600)
    },
    summary: () =>
      page.evaluate(async () => {
        const e = window.__yd.eng
        const s = e.desk.getState()
        return {
          id: s.id,
          backend: e.vol.backend,
          wallpaper: s.wallpaper,
          icons: s.icons,
          windows: s.windows.filter((w) => !w.dialog).map((w) => ({ app: w.app, title: w.title, x: w.x, y: w.y, w: w.w, h: w.h, path: w.props.path ?? null })),
          note: await e.vol.readText("/Desktop/Gate note.txt").catch((err) => "ERR " + err.message),
          editor: document.querySelector(".yd-text textarea")?.value ?? null,
          persisted: await navigator.storage?.persisted?.().catch(() => null),
        }
      }),
  }
  return h
}

for (const type of BROWSERS) {
  const dir = `${OUT}/${type}`
  mkdirSync(dir, { recursive: true })
  const profile = `${dir}/profile`
  const res = { browser: type, version: null, checks: {} }
  all[type] = res
  const check = (k, ok, detail = "") => {
    res.checks[k] = !!ok
    if (!ok) failed++
    console.log(`${type.padEnd(7)} ${ok ? "pass" : "FAIL"}  ${k}${detail ? `  (${detail})` : ""}`)
  }

  // ----- First launch -----
  let b = await open(type, profile)
  res.version = b.ctx.browser()?.version() ?? null
  let p = b.page
  let h = helpers(p)
  let before
  try {
    // Playwright's WebKit keeps OPFS outside the profile directory, so a new
    // profile still sees an earlier run's files. Empty this origin's OPFS
    // from a static page before the app first runs.
    await p.goto(`${BASE}/favicon.svg`)
    await p.evaluate(async () => {
      const root = await navigator.storage.getDirectory()
      const names = []
      for await (const name of root.keys()) names.push(name)
      for (const name of names) await root.removeEntry(name, { recursive: true })
    })
    await h.boot(`${BASE}/win95`)
    let pt = await h.at(330, 250)
    await p.mouse.click(pt.x, pt.y, { button: "right" })
    await sleep(300)
    await h.item("New")
    await h.item("Text Document")
    await p.waitForSelector(".yd-rename", { timeout: 5000 })
    await p.keyboard.press("ControlOrMeta+a")
    await p.keyboard.type("Gate note")
    await p.keyboard.press("Enter")
    await p.waitForSelector('.yd-icon[aria-label="Gate note"]', { timeout: 5000 })
    const icon = await h.centre('.yd-icon[aria-label="Gate note"] .yd-icon-img')
    await p.mouse.dblclick(icon.x, icon.y)
    await p.waitForSelector(".yd-text textarea", { timeout: 20000 })
    await sleep(300)
    await p.keyboard.type(NOTE)
    await p.keyboard.press("Control+s")
    await sleep(500)
    const title = await h.centre(".yd-win[data-active] .w95-title")
    await h.drag(title, { x: title.x + 150, y: title.y + 70 })
    const mc = await h.centre('.yd-icon[aria-label="My Computer"] .yd-icon-img')
    await h.drag(mc, await h.at(300, 410))
    pt = await h.at(610, 50)
    await p.mouse.click(pt.x, pt.y, { button: "right" })
    await sleep(300)
    await h.item("Properties")
    await p.waitForSelector(".yd-display .yd-listbox-item", { timeout: 20000 })
    await sleep(300)
    await p.locator(".yd-display .yd-listbox-item", { hasText: /Cumulus/i }).first().click()
    await sleep(200)
    await p.locator(".yd-display .yd-btn", { hasText: /^OK$/ }).first().click()
    await sleep(1500) // past the 500 ms autosave
    before = await h.summary()
    await p.screenshot({ path: `${dir}/A1-win95-before-close.png` })

    // System 1: a note in Note Pad, saved to the shared volume.
    await h.boot(`${BASE}/system1`)
    await p.locator('.s1-bar [data-menu="system"], .yd-topbar [data-menu="system"]').first().click()
    await sleep(300)
    await h.item("Note Pad")
    await p.waitForSelector(".yd-win[data-active] .yd-text textarea", { timeout: 10000 })
    await sleep(300)
    await p.keyboard.type(S1_NOTE)
    await p.keyboard.press("Meta+s")
    await h.saveAs(S1_NAME)
    res.s1Saved = await p.evaluate((n) => window.__yd.eng.vol.readText(`/Documents/${n}.txt`).catch((e) => "ERR " + e.message), S1_NAME)
    check("System 1 saves its note to the shared volume", res.s1Saved === S1_NOTE)
    await sleep(800)
    await p.screenshot({ path: `${dir}/A2-system1-note-pad.png` })
  } catch (e) {
    check(`first launch ran (${e.message.split("\n")[0]})`, false)
    await p.screenshot({ path: `${dir}/fail-A.png` }).catch(() => {})
  }
  res.errorsA = b.errors
  await b.ctx.close()
  await sleep(1000)

  // ----- Second launch, same profile -----
  b = await open(type, profile)
  p = b.page
  h = helpers(p)
  let after
  try {
    await h.boot(`${BASE}/win95`)
    await p.waitForSelector(".yd-text textarea", { timeout: 20000 })
    await sleep(600)
    after = await h.summary()
    await p.screenshot({ path: `${dir}/B1-win95-after-relaunch.png` })
    const note = before?.windows.find((w) => w.app === "text")
    const noteAfter = after.windows.find((w) => w.app === "text")
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
    check("the same desk comes back", !!before && before.id === after.id, after.id)
    check("the file kept its text", after.note === NOTE)
    check("Notepad reopened with the text", after.editor === NOTE)
    check("the Notepad window is where it was left", !!note && !!noteAfter && note.x === noteAfter.x && note.y === noteAfter.y && note.w === noteAfter.w && note.h === noteAfter.h, noteAfter && `${noteAfter.x},${noteAfter.y} ${noteAfter.w}x${noteAfter.h}`)
    check("the icons are where they were left", !!before && same(before.icons, after.icons))
    check("the wallpaper is kept", !!before && same(before.wallpaper, after.wallpaper) && after.wallpaper.id !== "none", after.wallpaper.id)
    check("the files stayed in the same storage", !!before && before.backend === after.backend, after.backend)

    // Gate 3 after a relaunch: Windows 95 Notepad opens the System 1 note.
    await p.evaluate(() => window.__yd.eng.launch("text"))
    await p.waitForFunction(() => !!document.querySelector(".yd-win[data-active] .yd-text textarea") && !document.querySelector(".yd-win[data-active] .yd-text textarea").value, null, { timeout: 10000 })
    await sleep(300)
    await p.keyboard.press("Control+o")
    await h.pickInDialog(S1_NAME)
    const opened = await p.evaluate(() => {
      const w = document.querySelector(".yd-win[data-active]")
      const t = w?.querySelector(".yd-text textarea")
      const s = window.__yd.eng.desk.getState()
      return { text: t?.value ?? null, title: s.windows.find((w) => w.id === s.focusedId)?.title ?? null, font: t ? getComputedStyle(t).fontFamily : null }
    })
    res.opened = opened
    check("Windows 95 Notepad opens the System 1 note", opened.text === S1_NOTE, opened.title)
    await p.screenshot({ path: `${dir}/B2-win95-opens-system1-note.png` })
  } catch (e) {
    check(`second launch ran (${e.message.split("\n")[0]})`, false)
    await p.screenshot({ path: `${dir}/fail-B.png` }).catch(() => {})
  }
  res.before = before
  res.after = after
  res.errorsB = b.errors
  check("no uncaught errors in either launch", res.errorsA.length === 0 && b.errors.length === 0, [...res.errorsA, ...b.errors].join(" | ").slice(0, 200))
  await b.ctx.close()
  console.log(`${type.padEnd(7)} ${res.version ?? ""}: files in ${after?.backend ?? before?.backend ?? "?"}, persisted ${after?.persisted ?? "?"}`)
}

writeFileSync(`${OUT}/results.json`, JSON.stringify(all, null, 2))
console.log(failed ? `${failed} failed` : "all passed")
process.exit(failed ? 1 : 0)
