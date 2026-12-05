// Publishing, end to end, against a real Postgres.
//
//  1. Off: on the dev server with no database (BASE), Desk > Publish says
//     publishing isn't switched on and offers the export instead, and a
//     /s/<id> link says the same.
//  2. On: this script starts a second dev server on a free port, with
//     SNAPSHOT_DATABASE_URL pointing at a fresh local database (yd_e2e).
//  3. Profile A, Windows 95: a note on the desktop, a note in Documents open
//     in Notepad with unsaved text, a private file in Documents that isn't
//     open, something in the Trash. Desk > Publish names what goes; Publish
//     gives the link.
//  4. Profile B, fresh: the link renders the desk with the note and the
//     unsaved text. This browser's storage stays empty, a save is refused in
//     the era's own dialog, the private file and the Trash aren't there, and
//     a reload shows it as published again.
//  5. Profile C, with its own Windows 95 desk and a file at a clashing path:
//     Copy into my desktop lands on /win95 with the clash renamed and the
//     bar saying so, and Restore previous desk brings the old desk back.
//  6. A again: Publish again replaces the link (the old one answers 404).
//  7. A: Take it down. The link answers 404 and the page says so.
//
//   BASE=http://127.0.0.1:5173 OUT=/tmp/yd/publish node tests/e2e/publish.mjs
//   (WIDTH=390 HEIGHT=844 for the phone layout)
import { execFileSync, spawn } from "node:child_process"
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { createServer } from "node:net"
import { boot, launch, sleep } from "./cdp.mjs"

const BASE = process.env.BASE ?? "http://127.0.0.1:5173"
const OUT = process.env.OUT ?? "/tmp/yd/publish"
const DB = process.env.E2E_DB ?? "yd_e2e"
const PG = process.env.PG_URL ?? "postgres://localhost:5432"
const W = Number(process.env.WIDTH ?? 1440)
const H = Number(process.env.HEIGHT ?? 900)
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

let failures = 0
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`)
  if (!ok) failures++
}

const freePort = () =>
  new Promise((res, rej) => {
    const s = createServer()
    s.once("error", rej)
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address()
      s.close(() => res(port))
    })
  })

const psql = (sql) => execFileSync("psql", ["-X", "-A", "-t", "-c", sql, `${PG}/${DB}`], { encoding: "utf8" }).trim()

const menuItem = async (page, label) => {
  const e = await page.eval(
    `(()=>{const t=[...document.querySelectorAll('[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(!t)return null;const r=t.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,disabled:t.hasAttribute('data-disabled')}})()`,
  )
  if (!e) throw new Error(`no menu item ${label}`)
  await page.click(e.x, e.y)
  await sleep(250)
}
const button = async (page, label, scope = "document") => {
  const e = await page.eval(
    `(()=>{const t=[...${scope}.querySelectorAll('button')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(!t)return null;t.scrollIntoView({block:'center'});const r=t.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`,
  )
  if (!e) throw new Error(`no button ${label}`)
  await page.click(e.x, e.y)
  await sleep(250)
}
const DIALOG = `document.querySelector('[data-slot=dialog-content]')`
const openPublish = async (page) => {
  await button(page, "Desk", "document.querySelector('header')")
  await page.waitFor(`!!document.querySelector('[role=menu]')`, { timeout: 5000 })
  await menuItem(page, "Publish a read-only copy…")
  await page.waitFor(`!!${DIALOG}`, { timeout: 5000 })
}
const dialogText = (page) => page.eval(`${DIALOG}?.textContent ?? ''`)
const waitTitle = (page, re, timeout = 15000) =>
  page.waitFor(`(()=>{const t=${DIALOG}?.querySelector('[data-slot=dialog-title]')?.textContent;return t&&${re}.test(t)?t:null})()`, { timeout })
const flush = (page) => page.eval(`window.__yd.autosave.flush().then(()=>true)`)
const status = (page) => page.eval(`document.querySelector('header [role=status]')?.textContent ?? ''`)
const storageEmpty = (page) =>
  page.eval(`(async()=>{const dbs=await indexedDB.databases();let opfs=0;try{const r=await navigator.storage.getDirectory();for await (const _ of r.keys()) opfs++}catch{};return {dbs:dbs.map(d=>d.name),opfs}})()`)

const browsers = []
let server = null
try {
  // ----- 1. Off -----
  const A = await launch({ width: W, height: H, dpr: 1, profile: `${OUT}/profile-a` })
  browsers.push(A)
  const a = A.page
  await boot(a, `${BASE}/win95`)
  await openPublish(a)
  const offTitle = await waitTitle(a, /switched on/)
  const offText = await dialogText(a)
  await a.shot(`${OUT}/1-off-dialog.png`)
  check("off: the dialog says publishing isn't switched on", offTitle === "Publishing isn’t switched on yet", offTitle)
  check("off: it gives the server's own sentence", offText.includes("no desk can be shared or opened from a link"))
  check("off: it offers the export instead", await a.eval(`[...${DIALOG}.querySelectorAll('button')].some(b=>b.textContent.trim()==='Export everything as .zip')`))
  await a.key("Escape")
  await sleep(400)
  check("off: Escape closes it", !(await a.eval(`!!${DIALOG}`)))
  await a.goto(`${BASE}/s/abcdefghijk`, { settle: 300 })
  const offPage = await a.waitFor(`(()=>{const h=document.querySelector('main h1')?.textContent;return h&&!/Opening/.test(h)?{h,p:document.querySelector('main p')?.textContent}:null})()`, { timeout: 10000 })
  await a.shot(`${OUT}/1-off-link.png`)
  check("off: a link says it can't open, and why", offPage.h === "This shared desk can’t open" && /isn['’]t switched on/.test(offPage.p), JSON.stringify(offPage))

  // ----- 2. A second dev server, with a database -----
  execFileSync("psql", ["-X", "-q", "-c", `drop database if exists ${DB}`, "-c", `create database ${DB}`, `${PG}/postgres`])
  const port = await freePort()
  const ON = `http://127.0.0.1:${port}`
  server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--bypass-lock"], {
    env: { ...process.env, SNAPSHOT_DATABASE_URL: `${PG}/${DB}`, SNAPSHOT_SALT: "e2e-salt-not-secret" },
    stdio: ["ignore", "pipe", "pipe"],
    detached: false,
  })
  let log = ""
  server.stdout.on("data", (d) => (log += d))
  server.stderr.on("data", (d) => (log += d))
  let up = null
  for (let i = 0; i < 120 && !up; i++) {
    await sleep(250)
    up = await fetch(`${ON}/api/snapshots`).then((r) => (r.ok ? r.json() : null), () => null)
  }
  check("on: the second server says publishing is on", up?.enabled === true, JSON.stringify(up))
  if (!up) throw new Error(`the second dev server didn't come up:\n${log}`)

  // ----- 3. Publish from A -----
  await boot(a, `${ON}/win95`)
  await a.eval(`(async()=>{const e=window.__yd.eng
    await e.vol.writeText('/Desktop/Shared note.txt', 'Hello from a shared desk.\\n')
    await e.vol.writeText('/Documents/Private.txt', 'Not for sharing.\\n')
    await e.vol.writeText('/Documents/Draft.txt', 'Saved text.\\n')
    await e.vol.writeText('/Desktop/Gone.txt', 'Throw me away.')
    await e.vol.move('/Desktop/Gone.txt', '/Trash/Gone.txt')
    await e.openPath('/Documents/Draft.txt')
    return true})()`)
  await a.waitFor(`!!document.querySelector('textarea')`, { timeout: 10000 })
  const ta = await a.el("textarea")
  await a.click(ta.cx, ta.cy)
  await a.eval(`(()=>{const t=document.querySelector('textarea');t.setSelectionRange(t.value.length,t.value.length);return true})()`)
  await a.type("Unsaved line.")
  await sleep(700)
  await flush(a)
  await openPublish(a)
  await waitTitle(a, /^Publish this Windows 95 desk\?$/)
  const ready = await dialogText(a)
  const goes = await a.eval(`[...${DIALOG}.querySelectorAll('details li')].map(l=>l.textContent)`)
  await a.shot(`${OUT}/3-ready.png`)
  check("ready: it counts the files that go", ready.includes("It carries 3 files"), ready.match(/It carries[^.]*/)?.[0])
  check("ready: it names them, and only them", JSON.stringify(goes) === JSON.stringify(["Desktop/Shared note.txt", "Desktop/Welcome.txt", "Documents/Draft.txt"]), JSON.stringify(goes))
  check("ready: it says unsaved text goes, and the size against the cap", ready.includes("unsaved text included") && /\d+ KB of the 1,024 KB/.test(ready))
  await button(a, "Publish", DIALOG)
  await waitTitle(a, /^Your desk is published$/)
  const link = await a.eval(`${DIALOG}.querySelector('input').value`)
  await a.shot(`${OUT}/3-published.png`)
  check("published: the dialog gives a /s/ link", new RegExp(`^${ON}/s/[A-Za-z0-9_-]{11}$`).test(link), link)
  // Production's link is longer than this one: measure the field against it.
  const fits = await a.eval(`(()=>{const i=${DIALOG}.querySelector('input');const v=i.value;i.value='https://yesterdesk.vercel.app/s/6vkXsVqqO9g';const r={sw:i.scrollWidth,cw:i.clientWidth};i.value=v;return r})()`)
  // On a phone the field scrolls instead: it selects whole on focus, and Copy link copies it all.
  if (W >= 640) check("published: a production link fits its field whole", fits.sw <= fits.cw, JSON.stringify(fits))
  check("published: the bar says so", (await status(a)) === "Published a read-only copy of this desk.")
  const rows = psql("select era || ' ' || size from yesterdesk.snapshots")
  check("server: one snapshot stored, for win95", /^win95 \d+$/.test(rows), rows)
  const keys = psql("select string_agg(key, ',') from yesterdesk.hits")
  check("server: no raw address in the hit keys", !!keys && !keys.includes("127.0.0.1") && !keys.includes("::1"), keys.slice(0, 60))
  await a.key("Escape")
  await sleep(300)

  // ----- 4. Open the link in a fresh profile -----
  const B = await launch({ width: W, height: H, dpr: 1, profile: `${OUT}/profile-b` })
  browsers.push(B)
  const b = B.page
  await boot(b, link)
  await b.waitFor(`!!document.querySelector('textarea')`, { timeout: 10000 })
  await sleep(400)
  await b.shot(`${OUT}/4-shared.png`)
  const seen = await b.eval(`(async()=>{const e=window.__yd.eng
    return {h1:document.querySelector('header h1').textContent,
      desktop:(await e.vol.list('/Desktop')).map(x=>x.name).sort(),
      text:[...document.querySelectorAll('textarea')].map(t=>t.value).join('|'),
      privateThere:await e.vol.exists('/Documents/Private.txt'),
      trash:(await e.vol.list('/Trash')).map(x=>x.name),
      autosave:window.__yd.autosave}})()`)
  check("shared: the bar says whose it is", seen.h1 === "Windows 95 shared desk, read-only", seen.h1)
  check("shared: the desktop holds the note", JSON.stringify(seen.desktop) === JSON.stringify(["Shared note.txt", "Welcome.txt"]), JSON.stringify(seen.desktop))
  check("shared: Notepad shows the unsaved text", seen.text === "Saved text.\nUnsaved line.", JSON.stringify(seen.text))
  check("shared: the private file and the Trash stayed home", !seen.privateThere && seen.trash.length === 0, JSON.stringify(seen.trash))
  check("shared: nothing autosaves", seen.autosave === null)
  const tb = await b.el("textarea")
  await b.click(tb.cx, tb.cy)
  await b.eval(`(()=>{const t=document.querySelector('textarea');t.setSelectionRange(t.value.length,t.value.length);return true})()`)
  await b.type(" B was here.")
  await b.key("s", { modifiers: ["Control"] })
  const refused = await b.waitFor(`(()=>{const t=document.querySelector('.yd-phase')?.textContent??'';return t.includes("someone's shared desk")?t.slice(t.indexOf("This is someone")).slice(0,120):null})()`, { timeout: 5000 }).catch(() => null)
  await b.shot(`${OUT}/4-save-refused.png`)
  check("shared: a save is refused in the era's own dialog", !!refused, refused ?? "no dialog")
  const caption = await b.eval(`window.__yd.eng.desk.getState().windows.find(w=>w.app==='dialog')?.title ?? null`)
  check("shared: the refusal is captioned by the program that raised it", caption === "Notepad", caption)
  const direct = await b.eval(`window.__yd.eng.vol.writeText('/Desktop/x.txt','x').then(()=>'wrote',e=>e.message)`)
  check("shared: the volume itself refuses writes", direct.startsWith("This is someone's shared desk"), direct)
  const stored = await storageEmpty(b)
  check("shared: this browser's storage stays empty", stored.dbs.length === 0 && stored.opfs === 0, JSON.stringify(stored))
  await boot(b, link)
  await b.waitFor(`!!document.querySelector('textarea')`, { timeout: 10000 })
  const again = await b.eval(`[...document.querySelectorAll('textarea')].map(t=>t.value).join('|')`)
  check("shared: a reload shows it as published", again === "Saved text.\nUnsaved line.", JSON.stringify(again))

  // ----- 5. Copy into a desktop that already has things -----
  const C = await launch({ width: W, height: H, dpr: 1, profile: `${OUT}/profile-c` })
  browsers.push(C)
  const c = C.page
  await boot(c, `${ON}/win95`)
  await c.eval(`(async()=>{await window.__yd.eng.vol.writeText('/Desktop/Shared note.txt', 'Mine, not theirs.\\n');return true})()`)
  await sleep(700)
  await flush(c)
  const mine = await c.eval(`window.__yd.eng.desk.getState().id`)
  await boot(c, link)
  await button(c, "Copy into my desktop", "document.querySelector('header')")
  await waitTitle(c, /^Copy this desk into your Windows 95\?$/)
  await c.shot(`${OUT}/5-copy-confirm.png`)
  await button(c, "Copy into my desktop", DIALOG)
  await c.waitFor(`location.pathname==='/win95' && !!(window.__yd && window.__yd.readyAt>0 && window.__yd.autosave)`, { timeout: 30000 })
  await sleep(500)
  const said = await c.waitFor(`document.querySelector('header [role=status]')?.textContent || null`, { timeout: 5000 }).catch(() => "")
  await c.shot(`${OUT}/5-copied.png`)
  const landed = await c.eval(`(async()=>{const e=window.__yd.eng;const s=e.desk.getState()
    return {mineText:await e.vol.readText('/Desktop/Shared note.txt'),
      theirs:await e.vol.exists('/Desktop/Shared note (2).txt') ? await e.vol.readText('/Desktop/Shared note (2).txt') : null,
      draft:await e.vol.exists('/Documents/Draft.txt') ? await e.vol.readText('/Documents/Draft.txt') : null,
      id:s.id, windows:s.windows.map(w=>({app:w.app,path:w.props.path,text:w.props.text,dirty:w.props.dirty}))}})()`)
  check("copy: lands on /win95", (await c.eval(`location.pathname`)) === "/win95")
  check("copy: yours stays, theirs is renamed beside it", landed.mineText === "Mine, not theirs.\n" && landed.theirs === "Hello from a shared desk.\n", JSON.stringify([landed.mineText, landed.theirs]))
  check("copy: their other files land", landed.draft === "Saved text.\n")
  check("copy: their open window comes with its unsaved text", landed.windows.some((w) => w.path === "/Documents/Draft.txt" && w.dirty && w.text === "Saved text.\nUnsaved line."), JSON.stringify(landed.windows))
  check("copy: it's a new desk", landed.id !== mine)
  check(
    "copy: the bar says what happened",
    said === "Copied the shared desk here, with 2 new files; 1 renamed so none of yours was replaced; 1 file you already had. Restore previous desk brings your old desk back.",
    said,
  )
  await button(c, "Desk", "document.querySelector('header')")
  await c.waitFor(`!!document.querySelector('[role=menu]')`, { timeout: 5000 })
  await menuItem(c, "Restore previous desk")
  await c.waitFor(`!!(window.__yd && window.__yd.readyAt>0 && window.__yd.eng.desk.getState().id===${JSON.stringify(mine)})`, { timeout: 30000 }).catch(() => null)
  check("copy: Restore previous desk brings yours back", (await c.eval(`window.__yd?.eng.desk.getState().id`)) === mine)

  // ----- 6. Publish again -----
  await openPublish(a)
  await waitTitle(a, /^This desk is published$/)
  await a.shot(`${OUT}/6-already.png`)
  await button(a, "Publish again", DIALOG)
  await waitTitle(a, /^Publish this Windows 95 desk again\?$/)
  check("again: it says the old link stops working", (await dialogText(a)).includes("and that link stops working"))
  await button(a, "Publish again", DIALOG)
  await waitTitle(a, /^Your desk is published$/)
  const link2 = await a.eval(`${DIALOG}.querySelector('input').value`)
  const oldId = link.split("/").pop()
  const newId = link2.split("/").pop()
  const [oldGet, newGet] = await Promise.all([fetch(`${ON}/api/snapshots/${oldId}`), fetch(`${ON}/api/snapshots/${newId}`)])
  check("again: a new link, and the old one answers 404", newId !== oldId && oldGet.status === 404 && newGet.status === 200, `${oldGet.status} ${newGet.status}`)
  check("again: one snapshot stored", psql("select count(*) from yesterdesk.snapshots") === "1")

  // ----- 7. Take it down -----
  await button(a, "Take it down", DIALOG)
  await a.waitFor(`!${DIALOG}`, { timeout: 10000 })
  const downSaid = await status(a)
  check("down: the bar says it's down", downSaid === "Took your shared desk down. Its link no longer works.", downSaid)
  const gone = await fetch(`${ON}/api/snapshots/${newId}`)
  check("down: the link answers 404", gone.status === 404)
  check("down: nothing stored", psql("select count(*) from yesterdesk.snapshots") === "0")
  await b.goto(link2, { settle: 300 })
  const missing = await b.waitFor(`(()=>{const h=document.querySelector('main h1')?.textContent;return h&&!/Opening/.test(h)?h:null})()`, { timeout: 10000 })
  await b.shot(`${OUT}/7-missing.png`)
  check("down: the page says no desk is shared there", missing === "No desk is shared here", missing)
} catch (e) {
  failures++
  console.log(`FAIL ${e.stack ?? e}`)
} finally {
  for (const br of browsers) await br.quit()
  if (server) {
    server.kill("SIGTERM")
    await sleep(500)
  }
}
writeFileSync(`${OUT}/result.txt`, failures ? `${failures} failed\n` : "all passed\n")
console.log(failures ? `\n${failures} failed` : "\nall passed")
process.exit(failures ? 1 : 0)
