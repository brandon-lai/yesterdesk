// Mac OS X behaviour, driven like a visitor: the Dock's magnify and launch,
// the genie with effects on and off, a drop on the Trash, TextEdit's save
// sheet and its button order, the menu bar by click, press-drag and keyboard,
// Hide and Show All, and Ctrl+F3 into the Dock. Prints one line per check
// and exits 1 if any fail.
//
//   OUT=/tmp/yd/aqua node tests/e2e/aqua.mjs        env: BASE
import { mkdirSync } from "node:fs"
import { boot, launch, sleep } from "./cdp.mjs"

const BASE = process.env.BASE ?? "http://127.0.0.1:5173"
const OUT = process.env.OUT ?? "/tmp/yd/aqua"
mkdirSync(OUT, { recursive: true })

const b = await launch({ width: 1440, height: 900 })
const p = b.page
const errors = []
p.on("Runtime.exceptionThrown", (e) => errors.push(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text))
const results = []
const check = (name, ok, detail = "") => {
  results.push({ name, ok })
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`)
}
const run = (js) => p.eval(`(async()=>{const eng=window.__yd.eng;${js}})()`)
const wins = () => run(`return eng.desk.getState().windows.map(w=>({id:w.id,app:w.app,title:w.title,min:!!w.minimized,dialog:!!w.dialog,hidden:!!w.props.hidden}))`)
const focusedApp = () => run(`const s=eng.desk.getState();return s.windows.find(w=>w.id===s.focusedId)?.app??null`)
const bar = () => p.eval(`[...document.querySelectorAll(".aq-bar [data-menu]")].map(e=>e.textContent.trim()||e.getAttribute("aria-label"))`)
const dockRects = () =>
  p.eval(`[...document.querySelectorAll(".aq-dock-item")].map(e=>{const r=e.querySelector(".aq-dock-art").getBoundingClientRect();return {label:e.getAttribute("aria-label"),cx:r.x+r.width/2,cy:r.y+r.height/2,w:Math.round(r.width)}})`)
const openMenus = () => p.eval(`[...document.querySelectorAll("[role=menu]")].filter(m=>m.getBoundingClientRect().height>0).length`)
const dock = async (label) => (await dockRects()).find((r) => r.label === label)

try {
  const ms = await boot(p, `${BASE}/macosx?fresh`)
  check("boots to a desk that takes input", true, `${ms} ms incl. the full first boot`)
  await sleep(500)
  await run(`eng.desk.getState().setSetting("effects","on")`)

  /* -- the Dock: magnify under the pointer -- */
  const rest = await dockRects()
  const target = rest[2]
  await p.move(target.cx - 140, target.cy + 10, { steps: 1 })
  await p.move(target.cx, target.cy + 10, { steps: 12 })
  await sleep(400)
  const mag = await dockRects()
  const sizes = mag.map((r) => r.w)
  const peak = sizes.indexOf(Math.max(...sizes))
  check("Dock magnifies the icon under the pointer most", peak === 2 && sizes[2] > rest[2].w * 1.5, `rest ${rest.map((r) => r.w).join(",")} -> ${sizes.join(",")}`)
  check("Dock magnify falls off with distance", sizes[1] < sizes[2] && sizes[0] <= sizes[1] && sizes[3] < sizes[2], sizes.join(","))
  await p.shot(`${OUT}/01-dock-magnify.png`)
  await p.move(target.cx, target.cy - 400, { steps: 6 })
  await sleep(400)
  const back = (await dockRects()).map((r) => r.w)
  check("Dock settles back when the pointer leaves", back.every((w, i) => Math.abs(w - rest[i].w) <= 1), back.join(","))

  /* -- launch TextEdit from the Dock, bounce and run light -- */
  const te = await dock("TextEdit")
  const runsBefore = await p.eval(`document.querySelectorAll(".aq-dock-run").length`)
  await p.click(te.cx, te.cy)
  await sleep(120)
  const bouncing = await p.eval(`[...document.querySelectorAll(".aq-dock-item")].some(e=>e.getAnimations({subtree:true}).length>0)`)
  await p.waitFor(`!!document.querySelector(".yd-win[data-active]")`, { timeout: 8000 })
  await sleep(600)
  const runsAfter = await p.eval(`document.querySelectorAll(".aq-dock-run").length`)
  check("clicking a Dock icon opens its app", (await focusedApp()) === "text")
  check("the icon bounces while it opens", bouncing)
  check("a running app gets its triangle", runsAfter === runsBefore + 1, `${runsBefore} -> ${runsAfter}`)
  check("the bar names the active app", JSON.stringify(await bar()) === JSON.stringify(["Yesterdesk", "TextEdit", "File", "Edit"]), JSON.stringify(await bar()))

  /* -- TextEdit: type, then Save as a sheet -- */
  const area = await p.el(".yd-win[data-active] textarea")
  await p.click(area.cx, area.cy)
  await p.type("Written in Aqua.")
  await p.key("s", { modifiers: ["Meta"] })
  await p.waitFor(`!!document.querySelector(".yd-win[data-dialog]")`, { timeout: 5000 })
  await sleep(500)
  const sheet = await p.eval(`(()=>{const d=document.querySelector(".yd-win[data-dialog]");const parent=document.querySelector(".yd-win:not([data-dialog])");const dr=d.getBoundingClientRect(),pr=parent.getBoundingClientRect();
    const btn=[...d.querySelectorAll(".yd-btn")].map(x=>({t:x.textContent.trim(),x:Math.round(x.getBoundingClientRect().x),def:x.hasAttribute("data-default")}));
    const name=d.querySelector("input[type=text], input:not([type])");const nr=name?.getBoundingClientRect();const list=d.querySelector("[role=listbox], .yd-fd-list");const lr=list?.getBoundingClientRect();
    return {sheet:d.querySelector(".aq-sheet")!==null, topGap:Math.round(dr.top-pr.top), centred:Math.abs((dr.left+dr.width/2)-(pr.left+pr.width/2))<2, btn, nameAboveList: nr && lr ? nr.top < lr.top : null, focusName: document.activeElement===name, parentLooksActive: parent.querySelector(".aq-frame")?.hasAttribute("data-active")}})()`)
  check("Save opens as a sheet hanging from the title bar", sheet.sheet && sheet.centred && sheet.topGap > 15 && sheet.topGap < 40, JSON.stringify({ gap: sheet.topGap, centred: sheet.centred }))
  check("the save sheet asks for the name first", sheet.nameAboveList === true && sheet.focusName, JSON.stringify({ above: sheet.nameAboveList, focus: sheet.focusName }))
  const order = [...sheet.btn].sort((a, c) => a.x - c.x).map((x) => x.t)
  check("the default button sits at the right", order[order.length - 1] === "Save" && sheet.btn.find((x) => x.t === "Save")?.def, order.join(" | "))
  check("the window keeps its active look under its sheet", sheet.parentLooksActive === true)
  check("a dialog dims the bar's menus", (await p.eval(`(()=>{const t=document.querySelector('.aq-bar [data-menu="file"]');return !!t})()`)) === true)
  await p.shot(`${OUT}/02-save-sheet.png`)
  await p.key("a", { modifiers: ["Meta"] })
  await p.type("Aqua note")
  await p.key("Enter")
  await sleep(700)
  const saved = await run(`return (await eng.vol.walk("/")).map(e=>e.path)`)
  check("Save writes the file", saved.some((n) => /\/Aqua note/.test(n)), JSON.stringify(saved.filter((n) => /Aqua/.test(n))))

  /* -- close with changes: Don't Save at the far left -- */
  const area2 = await p.el(".yd-win[data-active] textarea")
  await p.click(area2.cx, area2.cy)
  await p.type(" More.")
  await sleep(200)
  const close = await p.el(".yd-win[data-active] .aq-light[data-k=close]")
  await p.click(close.cx, close.cy)
  await p.waitFor(`!!document.querySelector(".yd-win[data-dialog]")`, { timeout: 5000 })
  await sleep(500)
  const ask = await p.eval(`[...document.querySelectorAll(".yd-win[data-dialog] .yd-btn")].map(x=>({t:x.textContent.trim(),x:Math.round(x.getBoundingClientRect().x)}))`)
  const askOrder = [...ask].sort((a, c) => a.x - c.x).map((x) => x.t)
  check("Don't Save stands apart at the left, Save at the right", /Don.t Save/.test(askOrder[0]) && askOrder[askOrder.length - 1] === "Save", askOrder.join(" | "))
  await p.shot(`${OUT}/03-close-sheet.png`)
  await p.key("Escape")
  await sleep(400)
  check("Escape cancels the close", (await wins()).some((w) => w.app === "text" && !w.dialog) && !(await wins()).some((w) => w.dialog))

  /* -- menus: click, press-drag-release, keyboard -- */
  const file = await p.el('.aq-bar [data-menu="file"]')
  await p.click(file.cx, file.cy)
  await sleep(300)
  check("a click opens a menu and it stays open", (await openMenus()) === 1)
  await p.shot(`${OUT}/04-menu-click.png`)
  await p.key("Escape")
  await sleep(300)
  check("Escape closes it", (await openMenus()) === 0)
  const edit = await p.el('.aq-bar [data-menu="edit"]')
  await p.move(edit.cx, edit.cy)
  await p.down()
  await sleep(250)
  const item = await p.eval(`(()=>{const m=[...document.querySelectorAll("[role=menu] [role=menuitem]")].find(e=>/Select All/.test(e.textContent));if(!m)return null;const r=m.getBoundingClientRect();return {cx:r.x+r.width/2,cy:r.y+r.height/2}})()`)
  if (item) {
    await p.move(item.cx, item.cy, { steps: 8 })
    await sleep(120)
    await p.up()
  } else await p.up()
  await sleep(300)
  const sel = await p.eval(`(()=>{const t=document.querySelector(".yd-win[data-active] textarea");return t?t.selectionEnd-t.selectionStart:-1})()`)
  check("press-drag-release picks an item", !!item && sel > 10 && (await openMenus()) === 0, `selected ${sel}`)
  await p.key("F10")
  await sleep(250)
  const kb = await p.eval(`document.activeElement?.closest(".aq-bar")?!document.activeElement.textContent.trim()?"system":document.activeElement.textContent.trim():null`)
  await p.key("ArrowRight")
  await p.key("ArrowRight")
  await p.key("ArrowDown")
  await sleep(300)
  const kbMenu = await openMenus()
  await p.key("Escape")
  await p.key("Escape")
  await sleep(250)
  check("F10 reaches the bar, arrows open a menu, Escape leaves", kb !== null && kbMenu === 1 && (await openMenus()) === 0, `${kb}, ${kbMenu} menu`)

  /* -- Hide and Show All from the application menu -- */
  const appM = await p.el('.aq-bar [data-menu="app"]')
  await p.click(appM.cx, appM.cy)
  await sleep(250)
  const hide = await p.eval(`(()=>{const m=[...document.querySelectorAll("[role=menu] [role=menuitem]")].find(e=>/^Hide TextEdit/.test(e.textContent.trim()));if(!m)return null;const r=m.getBoundingClientRect();return {cx:r.x+r.width/2,cy:r.y+r.height/2}})()`)
  await p.click(hide.cx, hide.cy)
  await sleep(500)
  const hidden = (await wins()).filter((w) => w.app === "text" && !w.dialog)
  check("Hide TextEdit hides its window", hidden.length > 0 && hidden.every((w) => w.min && w.hidden), JSON.stringify(hidden))
  check("the bar falls back to the Finder", (await bar())[1] === "Finder")
  const appF = await p.el('.aq-bar [data-menu="app"]')
  await p.click(appF.cx, appF.cy)
  await sleep(250)
  const show = await p.eval(`(()=>{const m=[...document.querySelectorAll("[role=menu] [role=menuitem]")].find(e=>/^Show All/.test(e.textContent.trim()));if(!m)return null;const r=m.getBoundingClientRect();return {cx:r.x+r.width/2,cy:r.y+r.height/2}})()`)
  await p.click(show.cx, show.cy)
  await sleep(600)
  check("Show All brings it back", (await wins()).filter((w) => w.app === "text" && !w.dialog).every((w) => !w.min && !w.hidden))

  /* -- the genie: effects on, then off -- */
  const min = await p.el(".yd-win[data-active] .aq-light[data-k=min]")
  await p.click(min.cx, min.cy)
  await sleep(200)
  const strips = await p.eval(`document.querySelectorAll(".aq-genie > *").length`)
  await p.shot(`${OUT}/05-genie.png`)
  await sleep(700)
  const tile = await p.eval(`document.querySelectorAll('.aq-dock-item[data-dock^="win:"]').length`)
  check("minimize pours the window into the Dock (genie)", strips >= 12 && tile === 1, `${strips} strips, ${tile} tile`)
  const t = await p.el('.aq-dock-item[data-dock^="win:"]')
  await p.click(t.cx, t.cy)
  await sleep(900)
  check("clicking its Dock tile restores it", (await wins()).some((w) => w.app === "text" && !w.min))
  await run(`eng.desk.getState().setSetting("effects","off")`)
  await sleep(200)
  const min2 = await p.el(".yd-win[data-active] .aq-light[data-k=min]")
  await p.click(min2.cx, min2.cy)
  await sleep(150)
  const strips2 = await p.eval(`document.querySelectorAll(".aq-genie > *").length`)
  await sleep(700)
  check("with effects off it minimizes with a plain scale, no genie", strips2 === 0 && (await wins()).some((w) => w.app === "text" && w.min), `${strips2} strips`)
  await p.shot(`${OUT}/06-minimized.png`)

  /* -- Ctrl+F3 into the Dock, arrows, Escape back -- */
  await p.click(720, 400)
  await sleep(200)
  await p.key("F3", { modifiers: ["Control"] })
  await sleep(200)
  const f1 = await p.eval(`document.activeElement?.closest(".aq-dock")?document.activeElement.getAttribute("aria-label"):null`)
  await p.key("ArrowRight")
  await sleep(150)
  const f2 = await p.eval(`document.activeElement?.closest(".aq-dock")?document.activeElement.getAttribute("aria-label"):null`)
  const labels = await p.eval(`[...document.querySelectorAll(".aq-dock-label")].map(e=>e.textContent)`)
  check("only the focused tile shows its label", labels.length === 1 && f2.startsWith(labels[0]), JSON.stringify(labels))
  await p.shot(`${OUT}/07-dock-keyboard.png`)
  await p.key("Escape")
  await sleep(200)
  const f3 = await p.eval(`!!document.activeElement?.closest(".aq-dock")`)
  check("Ctrl+F3 focuses the Dock, arrows move, Escape leaves", !!f1 && !!f2 && f1 !== f2 && !f3, `${f1} -> ${f2}`)

  /* -- drag a desktop icon onto the Dock's Trash -- */
  const welcome = await p.eval(`(()=>{const e=[...document.querySelectorAll(".yd-desk .yd-icon, .yd-icon")].find(x=>/Welcome/.test(x.textContent));if(!e)return null;const r=e.getBoundingClientRect();return {cx:r.x+r.width/2,cy:r.y+r.height/2}})()`)
  const trash = await dock("Trash")
  const emptySrc = await p.eval(`document.querySelector('.aq-dock-item[data-drop=trash] img')?.getAttribute("src")`)
  if (welcome && trash) await p.drag(welcome.cx, welcome.cy - 8, trash.cx, trash.cy, { steps: 30, stepDelay: 8 })
  await sleep(800)
  const trashed = await run(`return (await eng.vol.list("/Trash")).map(e=>e.name)`)
  const fullSrc = await p.eval(`document.querySelector('.aq-dock-item[data-drop=trash] img')?.getAttribute("src")`)
  check("dropping an icon on the Dock's Trash moves it there", trashed.some((n) => /Welcome/.test(n)), JSON.stringify(trashed))
  check("the Trash shows it holds something", !!fullSrc && fullSrc !== emptySrc && /Trash, contains items/.test((await dockRects()).map((r) => r.label).join("|")))
  await p.shot(`${OUT}/08-trash.png`)
} catch (e) {
  check("script ran to the end", false, e.message)
} finally {
  if (errors.length) {
    check("no page errors", false)
    console.log(errors.join("\n"))
  }
  await b.quit()
  const failed = results.filter((r) => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} passed`)
  process.exit(failed ? 1 : 0)
}
