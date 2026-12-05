// Export and import, end to end in a real Chrome.
//
//  1. Make a desk worth keeping in three eras: a note, an empty folder, a
//     picture, something in the Trash, open windows, icons, a wallpaper, a
//     high score, and a desk set aside by ?fresh.
//  2. Export from the Desk menu, right after a change autosave hasn't saved
//     yet (the export must flush it).
//  3. Clear the site's data (Storage.clearDataForOrigin, every type).
//  4. Import from the Desk menu through the real file chooser, and compare
//     files (SHA-256) and desk state exactly, read straight from OPFS and
//     IndexedDB rather than through the app.
//  5. A file that isn't an export: the error dialog, closed with Escape.
//  6. An interrupted import: the journal left as a closed tab leaves it. The
//     next load must finish it.
//  7. Two tabs: one has a desk open with an unsaved change while the other
//     imports. The open one must not save over the import, and reloads.
//
//   BASE=http://127.0.0.1:5173 OUT=/tmp/yd/zip node tests/e2e/zip.mjs
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { unzipSync } from "fflate"
import { Page, boot, launch, sleep } from "./cdp.mjs"

const BASE = process.env.BASE ?? "http://127.0.0.1:5173"
const OUT = process.env.OUT ?? "/tmp/yd/zip"
const DL = `${OUT}/downloads`
rmSync(OUT, { recursive: true, force: true })
mkdirSync(DL, { recursive: true })

let failures = 0
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`)
  if (!ok) failures++
}

// Everything the site keeps, read without the app's own code.
const SNAPSHOT = `(async()=>{
  const db = await new Promise((res, rej) => { const r = indexedDB.open('yesterdesk'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })
  const has = (s) => db.objectStoreNames.contains(s)
  const all = (store) => !has(store) ? Promise.resolve({}) : new Promise((res, rej) => { const t = db.transaction(store); const s = t.objectStore(store); const k = s.getAllKeys(); const v = s.getAll(); t.oncomplete = () => res(Object.fromEntries(k.result.map((key, i) => [String(key), v.result[i]]))); t.onerror = () => rej(t.error) })
  const desks = await all('desks'), archive = await all('archive'), meta = await all('meta'), recs = await all('files')
  db.close()
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
  const sum = async (buf) => hex(await crypto.subtle.digest('SHA-256', buf)).slice(0, 16) + ':' + buf.byteLength
  const files = {}
  if (meta.backend === 'opfs') {
    const top = await navigator.storage.getDirectory()
    const root = await top.getDirectoryHandle('volume').catch(() => null)
    const walk = async (d, pre) => { for await (const [name, h] of d.entries()) { const path = pre + '/' + name; if (h.kind === 'directory') { files[path + '/'] = 'dir'; await walk(h, path) } else files[path] = await sum(await (await h.getFile()).arrayBuffer()) } }
    if (root) await walk(root, '')
  } else {
    for (const r of Object.values(recs)) files[r.dir ? r.path + '/' : r.path] = r.dir ? 'dir' : await sum(r.data ?? new ArrayBuffer(0))
  }
  return JSON.stringify({ desks, archive, trash: meta['trash-origins'] ?? {}, importing: 'importing' in meta, backend: meta.backend ?? null, files })
})()`

const snapshot = async (page) => JSON.parse(await page.eval(SNAPSHOT))
// savedAt changes with every save, and boots with every boot: neither is the visitor's work.
const comparable = (s) => {
  const strip = (m) => Object.fromEntries(Object.entries(m).map(([k, d]) => [k, { ...d, savedAt: 0, boots: 0 }]))
  return JSON.stringify({ desks: strip(s.desks), archive: strip(s.archive), trash: s.trash, files: Object.fromEntries(Object.entries(s.files).sort()) })
}
const diff = (a, b) => {
  const x = JSON.parse(comparable(a))
  const y = JSON.parse(comparable(b))
  const out = []
  for (const k of ["desks", "archive", "trash", "files"]) {
    for (const key of new Set([...Object.keys(x[k]), ...Object.keys(y[k])])) {
      if (JSON.stringify(x[k][key]) !== JSON.stringify(y[k][key])) out.push(`${k}.${key}`)
    }
  }
  return out
}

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
const openDeskMenu = async (page) => {
  await button(page, "Desk", "document.querySelector('header')")
  await page.waitFor(`!!document.querySelector('[role=menu]')`, { timeout: 5000 })
}
const flush = (page) => page.eval(`window.__yd.autosave.flush().then(()=>true)`)
const dialogText = (page) => page.eval(`[...document.querySelectorAll('[role=dialog],[role=alertdialog]')].map(d=>d.textContent.trim()).join(' | ')`)

/** Pick a file in the next file chooser the page opens, as a visitor would. */
async function chooseFile(page, path, open) {
  await page.cdp("Page.setInterceptFileChooserDialog", { enabled: true })
  let off
  const opened = new Promise((resolve) => (off = page.on("Page.fileChooserOpened", resolve)))
  await open()
  const ev = await Promise.race([opened, sleep(5000).then(() => null)])
  off()
  if (!ev) throw new Error("no file chooser opened")
  await page.cdp("DOM.setFileInputFiles", { files: [path], backendNodeId: ev.backendNodeId })
  await page.cdp("Page.setInterceptFileChooserDialog", { enabled: false })
}

// Headless Chrome takes about 5 s to land a download, and longer on a busy machine.
async function waitForDownload() {
  for (let i = 0; i < 300; i++) {
    const f = readdirSync(DL).find((n) => /^yesterdesk-\d{4}-\d{2}-\d{2}\.zip$/.test(n))
    if (f && !readdirSync(DL).some((n) => n.endsWith(".crdownload"))) return `${DL}/${f}`
    await sleep(100)
  }
  throw new Error("no download")
}

const b = await launch({ width: 1440, height: 900, dpr: 1, profile: `${OUT}/profile` })
const p = b.page
try {
  await b.conn.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: DL })

  // ----- 1. A desk worth keeping -----
  await boot(p, `${BASE}/system1`)
  await p.eval(`(async()=>{const e=window.__yd.eng
    await e.vol.writeText('/Documents/From 1984.txt', 'Written on the Macintosh.\\nKept in a zip.\\n')
    await e.vol.mkdir('/Documents/Empty folder')
    const c=new OffscreenCanvas(64,48);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,64,48);g.fillStyle='#000';for(let i=0;i<48;i+=4)g.fillRect(i,i,16,2)
    await e.vol.writeBytes('/Pictures/Stripes.png', new Uint8Array(await (await c.convertToBlob({type:'image/png'})).arrayBuffer()))
    await e.openPath('/Documents/From 1984.txt')
    // The Mac trashes without asking; Windows would wait on its confirm.
    await e.vol.writeText('/Desktop/Old.txt', 'Throw me away.')
    await e.trash(['/Desktop/Old.txt'])
    e.desk.getState().setScore('test', { best: 42 })
    return true})()`)
  await sleep(600)
  await flush(p)

  await boot(p, `${BASE}/win95`)
  await p.eval(`(async()=>{const e=window.__yd.eng
    await e.vol.writeText('/Desktop/Shopping.txt', 'Milk\\nFloppy disks\\n')
    await e.openPath('/Desktop/Shopping.txt')
    const s=e.desk.getState(); s.setIcon('/Desktop/Shopping.txt',{x:300,y:220})
    const wp=e.pack.wallpapers.find(w=>w.id!==s.wallpaper.id); if(wp) s.setWallpaper({id:wp.id})
    return true})()`)
  await sleep(600)
  await flush(p)

  // ?fresh sets that desk aside; the new one gets its own wallpaper.
  await boot(p, `${BASE}/win95?fresh`)
  await p.eval(`(()=>{const e=window.__yd.eng;const s=e.desk.getState();const wp=e.pack.wallpapers.at(-1);s.setWallpaper({id:wp.id});return true})()`)
  await sleep(600)
  await flush(p)

  await boot(p, `${BASE}/macosx`)
  await p.eval(`(async()=>{await window.__yd.eng.openPath('/Documents/From 1984.txt');return true})()`)
  await sleep(600)
  await flush(p)
  // The last change goes unsaved: the export has to flush it.
  await p.eval(`(()=>{window.__yd.eng.desk.getState().setIcon('@last-change',{x:123,y:45});return true})()`)

  // ----- 2. Export from the Desk menu -----
  // Every word the header's status says, in order.
  await p.eval(`(()=>{const s=document.querySelector('header [role=status]');window.__said=[];new MutationObserver(()=>__said.push({t:Date.now(),text:s.textContent})).observe(s,{subtree:true,childList:true,characterData:true});return true})()`)
  await openDeskMenu(p)
  await p.shot(`${OUT}/1-desk-menu.png`)
  const t0 = Date.now()
  await menuItem(p, "Export everything as .zip")
  const zipPath = await waitForDownload()
  const tFile = Date.now()
  const said = await p.waitFor(`window.__said.find(s=>/^Exported yesterdesk-/.test(s.text))`, { timeout: 5000 }).catch(async () => ({ text: JSON.stringify(await p.eval(`window.__said`)), t: 0 }))
  await p.shot(`${OUT}/2-exported.png`)
  check("export downloads yesterdesk-YYYY-MM-DD.zip", true, `${zipPath.split("/").pop()}: the page said so after ${said.t - t0} ms, the file landed after ${tFile - t0} ms`)
  check("the header says what was exported", /^Exported yesterdesk-\d{4}-\d{2}-\d{2}\.zip, with 3 desks and \d+ files\.$/.test(said.text), said.text)

  await p.goto(`${BASE}/`, { settle: 800 })
  const before = await snapshot(p)
  writeFileSync(`${OUT}/before.json`, JSON.stringify(before, null, 2))
  check("the export flushed the change autosave hadn't saved", before.desks.macosx?.icons?.["@last-change"]?.x === 123)
  check("state spans three eras, a set-aside desk and the Trash", ["system1", "win95", "macosx"].every((k) => before.desks[k]) && !!before.archive.win95 && Object.keys(before.trash).length === 1)

  // The zip itself holds exactly the volume and the desks.
  const z = unzipSync(new Uint8Array(readFileSync(zipPath)))
  const sha = (u8) => createHash("sha256").update(u8).digest("hex").slice(0, 16) + ":" + u8.length
  const zipFiles = Object.fromEntries(
    Object.entries(z)
      .filter(([k]) => k.startsWith("files/") && k !== "files/")
      .map(([k, v]) => [k.slice(5), k.endsWith("/") ? "dir" : sha(v)]),
  )
  check("the zip holds every file and folder, byte for byte", JSON.stringify(Object.fromEntries(Object.entries(zipFiles).sort())) === JSON.stringify(Object.fromEntries(Object.entries(before.files).sort())))
  check("the zip holds every desk and set-aside desk", Object.keys(z).filter((k) => /^(desks|archive)\//.test(k)).sort().join() === [...Object.keys(before.desks).map((k) => `desks/${k}.json`), ...Object.keys(before.archive).map((k) => `archive/${k}.json`)].sort().join())
  const manifest = JSON.parse(new TextDecoder().decode(z["yesterdesk.json"]))
  check("yesterdesk.json names the format and version", manifest.format === "yesterdesk" && manifest.version === 1, JSON.stringify({ files: manifest.files, folders: manifest.folders, bytes: manifest.bytes }))

  // ----- 3. Clear the site's data -----
  await p.cdp("Storage.clearDataForOrigin", { origin: new URL(BASE).origin, storageTypes: "all" })
  await p.goto(`${BASE}/`, { settle: 800 })
  const cleared = await snapshot(p)
  check("clearing the site's data leaves no desks and no files", Object.keys(cleared.desks).length === 0 && Object.keys(cleared.files).length === 0, `${Object.keys(cleared.desks).length} desks, ${Object.keys(cleared.files).length} files`)

  // ----- 4. Import from the Desk menu -----
  await boot(p, `${BASE}/win95`)
  const blankId = await p.eval(`window.__yd.eng.desk.getState().id`)
  await openDeskMenu(p)
  await chooseFile(p, zipPath, () => menuItem(p, "Import from a .zip…"))
  await p.waitFor(`[...document.querySelectorAll('[role=dialog]')].some(d=>/Replace everything in this browser/.test(d.textContent))`, { timeout: 5000 })
  await sleep(300)
  await p.shot(`${OUT}/3-confirm.png`)
  const confirmText = await dialogText(p)
  check("the confirm dialog says what the file holds", /holds 3 desks and \d+ files, exported on/.test(confirmText), confirmText.slice(0, 160))
  await button(p, "Replace everything")
  await p.waitFor(`!!(window.__yd && window.__yd.eng && window.__yd.eng.desk.getState().id===${JSON.stringify(before.desks.win95.id)} && window.__yd.readyAt>0)`, { timeout: 30000 })
  await sleep(500)
  await p.shot(`${OUT}/4-imported.png`)
  check("the open era reopens on the imported desk", (await p.eval(`window.__yd.eng.desk.getState().id`)) !== blankId)
  check("the header says it was imported", /Imported yesterdesk-/.test(await p.eval(`document.querySelector('header [role=status]')?.textContent||''`)))
  await flush(p)
  await p.goto(`${BASE}/`, { settle: 800 })
  const after = await snapshot(p)
  writeFileSync(`${OUT}/after.json`, JSON.stringify(after, null, 2))
  const d1 = diff(before, after)
  check("files and desk state match the export exactly", d1.length === 0, d1.join(", ") || `${Object.keys(after.files).length} files and folders, ${Object.keys(after.desks).length} desks`)
  check("no import journal is left behind", !after.importing)

  // ----- 5. A file that isn't an export -----
  const bad = `${OUT}/not-a-backup.zip`
  writeFileSync(bad, "This is a shopping list, not a zip.")
  await chooseFile(p, bad, () => button(p, "Import from a .zip…", "document.querySelector('footer')"))
  await p.waitFor(`[...document.querySelectorAll('[role=dialog]')].some(d=>/Couldn['’]t import not-a-backup\\.zip/.test(d.textContent))`, { timeout: 5000 })
  await sleep(300)
  await p.shot(`${OUT}/5-not-an-export.png`)
  check("a file that isn't an export is refused, and says why", /isn['’]t a \.zip Yesterdesk can read/.test(await dialogText(p)))
  await p.key("Escape")
  await sleep(400)
  check("Escape closes the refusal", (await p.eval(`document.querySelectorAll('[role=dialog]').length`)) === 0)
  check("the refused file changed nothing", diff(before, await snapshot(p)).length === 0)

  // ----- 6. An interrupted import -----
  await p.cdp("Storage.clearDataForOrigin", { origin: new URL(BASE).origin, storageTypes: "all" })
  await boot(p, `${BASE}/system1`)
  await p.eval(`(async()=>{await window.__yd.eng.vol.writeText('/Desktop/Junk.txt','made after the export');return true})()`)
  await sleep(600)
  await flush(p)
  // What a tab closed mid-import leaves: the journal, beside a half-replaced volume.
  const b64 = readFileSync(zipPath).toString("base64")
  await p.eval(`(async()=>{const bytes=Uint8Array.from(atob(${JSON.stringify(b64)}),c=>c.charCodeAt(0));
    const db=await new Promise((res,rej)=>{const r=indexedDB.open('yesterdesk');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
    await new Promise((res,rej)=>{const t=db.transaction('meta','readwrite');t.objectStore('meta').put(bytes,'importing');t.oncomplete=res;t.onerror=()=>rej(t.error)});db.close();
    await window.__yd.eng.vol.remove('/Desktop/Welcome.txt');return true})()`)
  await p.goto(`${BASE}/`, { settle: 300 })
  await p.waitFor(`${SNAPSHOT.replace(/\n/g, " ")}.then(s=>!JSON.parse(s).importing)`, { timeout: 20000 }).catch(() => {})
  await sleep(500)
  const resumed = await snapshot(p)
  const d2 = diff(before, resumed)
  check("the next load finishes an interrupted import", !resumed.importing && d2.length === 0, d2.join(", ") || "journal gone, state matches")
  check("what was there before the import is gone", !resumed.files["/Desktop/Junk.txt"])

  // ----- 7. Another tab with a desk open -----
  await boot(p, `${BASE}/win95`)
  const { targetId } = await b.conn.send("Target.createTarget", { url: "about:blank" })
  const { sessionId } = await b.conn.send("Target.attachToTarget", { targetId, flatten: true })
  const q = new Page(b.conn, sessionId, { width: 1440, height: 900, dpr: 1 })
  await q.setup()
  await q.goto(`${BASE}/`, { settle: 800 })

  // The word between tabs, sent by hand: while another tab imports, this one
  // writes nothing, neither files nor its desk.
  await p.eval(`(()=>{window.__marker=1;return true})()`)
  await q.eval(`(()=>{new BroadcastChannel('yesterdesk-import').postMessage({type:'importing'});return true})()`)
  await sleep(300)
  const refused = await p.eval(`window.__yd.eng.vol.writeText('/Desktop/During.txt','x').then(()=>'written',e=>e.message)`)
  check("a tab frozen by another's import refuses file writes", /Another tab is importing/.test(refused), refused)
  await p.eval(`(()=>{window.__yd.eng.desk.getState().setIcon('@frozen',{x:1,y:1});return true})()`)
  await flush(p)
  const frozenSnap = await snapshot(q)
  check("...and doesn't save its desk", !frozenSnap.desks.win95?.icons?.["@frozen"] && !frozenSnap.files["/Desktop/During.txt"])
  await q.eval(`(()=>{new BroadcastChannel('yesterdesk-import').postMessage({type:'imported'});return true})()`)
  check("...and reloads when the import is done", (await p.waitFor(`window.__marker===undefined`, { timeout: 10000 }).catch(() => false)) === true)
  // A reload lands on the power button, like any direct visit (sound needs a
  // gesture). The tab is behind the other one, where rAF doesn't run, so
  // bring it forward to see its desk come up.
  await p.cdp("Page.bringToFront")
  await p.waitFor(`!!(document.querySelector(".yd-power-btn") || (window.__yd && window.__yd.readyAt>0))`, { timeout: 30000 })
  const pw = await p.el(".yd-power-btn")
  if (pw) await p.click(pw.cx, pw.cy)
  await p.waitFor(`!!(window.__yd && window.__yd.readyAt>0)`, { timeout: 30000 })
  await q.cdp("Page.bringToFront")

  await chooseFile(q, zipPath, () => button(q, "Import from a .zip…", "document.querySelector('footer')"))
  await q.waitFor(`[...document.querySelectorAll('[role=dialog]')].some(d=>/Replace everything/.test(d.textContent))`, { timeout: 5000 })
  // A change in the open desk that autosave will try to save mid-import.
  await p.eval(`(()=>{window.__marker=1;window.__yd.eng.desk.getState().setIcon('@stale-tab',{x:9,y:9});return true})()`)
  await button(q, "Replace everything")
  await q.waitFor(`/Imported /.test(document.querySelector('footer [role=status]')?.textContent||'')`, { timeout: 20000 })
  await sleep(300)
  await q.shot(`${OUT}/6-landing-imported.png`)
  const reloaded = await p.waitFor(`window.__marker===undefined`, { timeout: 10000 }).catch(() => false)
  check("the other tab reloaded onto the import", reloaded === true)
  await p.waitFor(`!!(window.__yd && window.__yd.readyAt>0)`, { timeout: 30000 }).catch(() => {})
  await sleep(1000)
  const twoTabs = await snapshot(q)
  const d3 = diff(before, twoTabs)
  check("the other tab's unsaved change didn't land on the import", !twoTabs.desks.win95?.icons?.["@stale-tab"] && d3.length === 0, d3.join(", "))
} catch (e) {
  console.error(e)
  failures++
  await p.shot(`${OUT}/error.png`).catch(() => {})
} finally {
  await b.quit()
}
console.log(failures ? `${failures} FAILED` : "all passed")
if (existsSync(`${OUT}/profile`)) rmSync(`${OUT}/profile`, { recursive: true, force: true })
process.exit(failures ? 1 : 0)
