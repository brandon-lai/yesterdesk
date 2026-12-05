// The keyboard, era by era: the menu bar reached from the keyboard (F10, and
// a lone Alt on Windows), a menu opened and walked with the arrows, Escape
// closing it and then handing focus back to the window, Alt+letter and
// Ctrl+Esc on Windows, a Command (or Ctrl) shortcut opening a dialog, Escape
// closing dialogs and alerts, and Shift+F10 opening the right-click menu.
//
//   BASE=http://127.0.0.1:5296 node tests/e2e/keys.mjs
//   env: ERAS=win95,system1 (default: every era), OUT=dir for captures
import { mkdirSync } from "node:fs"
import { launch, boot, sleep } from "./cdp.mjs"

const BASE = process.env.BASE ?? "http://127.0.0.1:5173"
const ERAS = (process.env.ERAS ?? "system1,nextstep,win31,win95,macosx,winxp").split(",")
const OUT = process.env.OUT ?? "/tmp/yd/keys"
mkdirSync(OUT, { recursive: true })

const b = await launch({ width: 1440, height: 900 })
const p = b.page
const errors = []
p.on("Runtime.exceptionThrown", (e) => errors.push(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text))
let failed = 0
const check = (era, name, ok, detail = "") => {
  if (!ok) failed++
  console.log(`${ok ? "pass" : "FAIL"}  ${era.padEnd(9)} ${name}${detail ? `  (${detail})` : ""}`)
}
const run = (js) => p.eval(`(async()=>{const eng=window.__yd.eng;${js}})()`)
const menus = () => p.eval(`document.querySelectorAll('[role="menu"]').length`)
const dialogs = () => p.eval(`document.querySelectorAll(".yd-win[data-dialog]").length`)
const onBar = () => p.eval(`!!document.activeElement?.closest(".ydm-bar")`)
const inWindow = () => p.eval(`(() => { const w = document.querySelector(".yd-win[data-active]"); return !!w && w.contains(document.activeElement) })()`)
const highlighted = () => p.eval(`!!document.querySelector('[role="menu"] [data-highlighted]')`)
const key = async (k, modifiers = []) => {
  await p.key(k, { modifiers })
  await sleep(250)
}
const focusText = async () => {
  await run(`const s = eng.desk.getState(); const w = s.windows.find((x) => x.app === "text"); if (w) s.focus(w.id)`)
  await p.eval(`(() => { const w = document.querySelector(".yd-win[data-active]"); const t = w && w.querySelector("textarea, [contenteditable=true], [tabindex]"); t && t.focus(); return !!t })()`)
  await sleep(150)
}

try {
  for (const era of ERAS) {
    await boot(p, `${BASE}/${era}?fresh`)
    await sleep(500)
    const d = await run(`return eng.pack.behaviour.dialect`)
    const win = d === "win"
    const mod = win ? "Control" : "Meta"
    await run(`eng.launch("text")`)
    await p.waitFor(`(() => { const s = window.__yd.eng.desk.getState(); return s.windows.find((w) => w.id === s.focusedId)?.app === "text" })()`, { timeout: 15000 })
    await sleep(400)
    await focusText()
    check(era, "the new window has focus", await inWindow())

    // F10 to the menu bar, open the first menu, walk it, close it.
    await key("F10")
    check(era, "F10 focuses the menu bar", await onBar())
    const vertical = await p.eval(`document.activeElement?.closest('[role="menubar"]')?.getAttribute("aria-orientation") === "vertical"`)
    const before = await menus()
    await key(vertical ? "ArrowRight" : "ArrowDown")
    check(era, `${vertical ? "ArrowRight" : "ArrowDown"} opens the menu`, (await menus()) > before)
    await key("ArrowDown")
    check(era, "the arrows move the highlight", await highlighted())
    await p.shot(`${OUT}/${era}-menu-by-keyboard.png`)
    await key("Escape")
    check(era, "Escape closes the menu", (await menus()) === before)
    check(era, "focus stays on the menu bar", await onBar())
    await key("Escape")
    check(era, "a second Escape returns focus to the window", await inWindow())

    if (win) {
      await key("Alt")
      check(era, "a lone Alt focuses the menu bar", await onBar())
      await key("Escape")
      check(era, "Escape from the bar returns to the window", await inWindow())
      await key("f", ["Alt"])
      check(era, "Alt+F opens File", (await menus()) > before)
      await key("Escape")
      await key("Escape")
      check(era, "Escape, Escape closes it and returns to the window", (await menus()) === before && (await inWindow()))

      const d0 = await dialogs()
      await key("Escape", ["Control"])
      const start = (await menus()) > before
      const taskList = (await dialogs()) > d0
      check(era, "Ctrl+Esc opens Start (or the Task List)", start || taskList, start ? "menu" : taskList ? "Task List" : "")
      await p.shot(`${OUT}/${era}-ctrl-esc.png`)
      await key("Escape")
      check(era, "Escape closes it", (await menus()) === before && (await dialogs()) === d0)
      await focusText()
    }

    // A Command (Ctrl on Windows) shortcut: Open..., a dialog Escape closes.
    const d0 = await dialogs()
    await key("o", [mod])
    await p.waitFor(`document.querySelectorAll(".yd-win[data-dialog]").length > ${d0}`, { timeout: 5000 }).catch(() => {})
    check(era, `${win ? "Ctrl" : "Cmd"}+O opens the Open dialog`, (await dialogs()) > d0)
    await sleep(300)
    await key("Escape")
    await sleep(300)
    check(era, "Escape closes the dialog", (await dialogs()) === d0)

    // Shift+F10: the right-click menu of whatever has focus.
    await focusText()
    await key("F10", ["Shift"])
    check(era, "Shift+F10 opens a right-click menu", (await menus()) > before)
    await p.shot(`${OUT}/${era}-shift-f10.png`)
    await key("Escape")
    check(era, "Escape closes the right-click menu", (await menus()) === before)

    // An alert: Escape answers it.
    await run(`void eng.alert({ icon: "warning", message: "Keyboard check.", buttons: ["OK", "Cancel"] })`)
    await p.waitFor(`document.querySelectorAll(".yd-win[data-dialog]").length > ${d0}`, { timeout: 5000 }).catch(() => {})
    const opened = (await dialogs()) > d0
    await sleep(300)
    await key("Escape")
    await sleep(300)
    check(era, "Escape closes an alert", opened && (await dialogs()) === d0)
  }
} finally {
  await b.quit()
}
if (errors.length) {
  failed++
  console.log("page exceptions:", errors)
}
console.log(failed ? `${failed} failed` : "all passed")
process.exit(failed ? 1 : 0)
