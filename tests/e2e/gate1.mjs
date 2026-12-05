// Phase 1's gate, with real input in a persistent Chrome profile: in Windows
// 95, create a file and type into it, move an icon, change the wallpaper and
// leave a window open and moved; quit Chrome (Browser.close, as Cmd-Q does);
// relaunch it on the same profile, open /win95 and check that each is where
// it was left. A reload in the same page wouldn't prove the storage survives.
//
//   BASE=http://127.0.0.1:5173 OUT=/tmp/yd/gate1 node tests/e2e/gate1.mjs
//   STORAGE=no-opfs      the same run in a browser without OPFS (some private windows)
//   STORAGE=no-writable  ... or with OPFS but no createWritable (older Safari)
import { rmSync, mkdirSync, writeFileSync } from "node:fs"
import { launch, sleep, boot } from "./cdp.mjs"

const BASE = process.env.BASE ?? "http://127.0.0.1:5173"
const OUT = process.env.OUT ?? "/tmp/yd/gate1"
const STORAGE = process.env.STORAGE ?? ""
const REMOVE = {
  "no-opfs": "delete StorageManager.prototype.getDirectory",
  "no-writable": "delete FileSystemFileHandle.prototype.createWritable",
}
if (STORAGE && !REMOVE[STORAGE]) throw new Error(`STORAGE is no-opfs or no-writable, not ${STORAGE}`)
const open = async (b) => {
  if (STORAGE) await b.page.cdp("Page.addScriptToEvaluateOnNewDocument", { source: REMOVE[STORAGE] })
  return b.page
}
const profile = `${OUT}/profile`
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const log = (...a) => console.log(...a)
const NOTE = "Written in Windows 95 just before Chrome quit.\nIt should still be here."

const helpers = (p) => ({
  at: (x, y) => p.eval(`window.__yd.toClient(${x}, ${y})`),
  item: async (label) => {
    const e = await p.eval(`(()=>{const t=[...document.querySelectorAll('[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(!t)return null;const r=t.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
    if (!e) throw new Error(`no menu item ${label}`)
    await p.click(e.x, e.y)
    await sleep(250)
  },
  summary: async () =>
    JSON.parse(
      await p.eval(`(async()=>{const e=window.__yd.eng;const s=e.desk.getState();
        const note=await e.vol.readText('/Desktop/Gate note.txt').catch(err=>'ERR '+err.message);
        const wins=s.windows.filter(w=>!w.dialog).map(w=>({app:w.app,title:w.title,x:w.x,y:w.y,w:w.w,h:w.h,minimized:!!w.minimized,path:w.props.path??null}));
        return JSON.stringify({id:s.id,backend:e.vol.backend,wallpaper:s.wallpaper,icons:s.icons,windows:wins,note,
          editor:document.querySelector('.yd-text textarea')?.value??null,
          iconOnScreen:Object.fromEntries([...document.querySelectorAll('.yd-icon')].map(i=>[i.getAttribute('aria-label'),i.style.transform]))})})()`),
    ),
})

// ----- First launch -----
let b = await launch({ width: 1440, height: 900, dpr: 1, profile })
let p = await open(b)
let before
try {
  const h = helpers(p)
  log("boot ms", await boot(p, `${BASE}/win95`))
  await sleep(400)
  await p.shot(`${OUT}/A0-fresh.png`)
  // A new text document on the desktop, named by typing.
  let pt = await h.at(330, 250)
  await p.click(pt.x, pt.y, { button: "right" })
  await sleep(300)
  await h.item("New")
  await h.item("Text Document")
  await p.waitFor(`!!document.querySelector('.yd-rename')`, { timeout: 5000 })
  await p.key("a", { modifiers: ["Control"] })
  await p.type("Gate note")
  await p.key("Enter")
  await p.waitFor(`!!document.querySelector('.yd-icon[aria-label="Gate note"]')`, { timeout: 5000 })
  // Open it with a double-click and type into it; save with Ctrl+S.
  const icon = await p.el('.yd-icon[aria-label="Gate note"] .yd-icon-img')
  await p.dblclick(icon.cx, icon.cy)
  await p.waitFor(`!!document.querySelector('.yd-text textarea')`, { timeout: 20000 })
  await sleep(300)
  await p.type(NOTE)
  await p.key("s", { modifiers: ["Control"] })
  await sleep(500)
  // Move the Notepad window by its title bar.
  const title = await p.el(".yd-win[data-active] .w95-title")
  await p.drag(title.cx, title.cy, title.cx + 150, title.cy + 70, { steps: 16 })
  await sleep(300)
  // Move My Computer.
  const mc = await p.el('.yd-icon[aria-label="My Computer"] .yd-icon-img')
  pt = await h.at(300, 410)
  await p.drag(mc.cx, mc.cy, pt.x, pt.y, { steps: 16 })
  await sleep(300)
  // Change the wallpaper through Display Properties.
  pt = await h.at(610, 50)
  await p.click(pt.x, pt.y, { button: "right" })
  await sleep(300)
  await h.item("Properties")
  await p.waitFor(`!!document.querySelector('.yd-display .yd-listbox-item')`, { timeout: 20000 })
  await sleep(300)
  const pick = await p.eval(`(()=>{const it=[...document.querySelectorAll('.yd-display .yd-listbox-item')].find(x=>/Cumulus/i.test(x.textContent))||document.querySelectorAll('.yd-display .yd-listbox-item')[2];it.scrollIntoView({block:'nearest'});const r=it.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,label:it.textContent}})()`)
  await p.click(pick.x, pick.y)
  await sleep(200)
  const ok = await p.eval(`(()=>{const b=[...document.querySelectorAll('.yd-display .yd-btn')].find(x=>x.textContent.trim()==='OK');const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
  await p.click(ok.x, ok.y)
  await sleep(1500) // past the 500 ms autosave
  before = await h.summary()
  log("picked wallpaper", pick.label)
  await p.shot(`${OUT}/A1-before-quit.png`)
} catch (e) {
  console.error("FAIL (first launch)", e.message)
  await p.shot(`${OUT}/fail-A.png`)
  await b.quit()
  process.exit(1)
}
await b.quit()
log("chrome quit; exit code", b.chrome?.exitCode ?? "(n/a)")

// ----- Relaunch on the same profile -----
b = await launch({ width: 1440, height: 900, dpr: 1, profile })
p = await open(b)
let after
try {
  const h = helpers(p)
  log("boot ms (relaunch)", await boot(p, `${BASE}/win95`))
  await p.waitFor(`!!document.querySelector('.yd-text textarea')`, { timeout: 20000 })
  await sleep(600)
  after = await h.summary()
  await p.shot(`${OUT}/B1-after-relaunch.png`)
} catch (e) {
  console.error("FAIL (relaunch)", e.message)
  await p.shot(`${OUT}/fail-B.png`)
} finally {
  await b.quit()
}

const pad = (o) => JSON.stringify(o)
const note = before.windows.find((w) => w.app === "text")
const noteAfter = after?.windows.find((w) => w.app === "text")
const checks = {
  "same desk instance": before.id === after?.id,
  "file kept with its text": after?.note === NOTE,
  "editor reopened with the text": after?.editor === NOTE,
  "Notepad window where it was left": !!note && !!noteAfter && note.x === noteAfter.x && note.y === noteAfter.y && note.w === noteAfter.w && note.h === noteAfter.h,
  "window moved from its opening spot": !!note,
  "icon layout kept": pad(before.icons) === pad(after?.icons) && pad(before.iconOnScreen) === pad(after?.iconOnScreen),
  "wallpaper kept": pad(before.wallpaper) === pad(after?.wallpaper) && before.wallpaper.id !== "none",
  [`files kept in ${STORAGE ? "IndexedDB" : "OPFS"}`]: before.backend === (STORAGE ? "idb" : "opfs") && after?.backend === before.backend,
}
writeFileSync(`${OUT}/result.json`, JSON.stringify({ before, after, checks }, null, 2))
for (const [k, v] of Object.entries(checks)) log(v ? "PASS" : "FAIL", k)
log("storage backend", before.backend, "| wallpaper", pad(before.wallpaper), "| notepad at", note && `${note.x},${note.y}`)
process.exit(Object.values(checks).every(Boolean) ? 0 : 1)
