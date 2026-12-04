// Phase 3's gate: "a note written in System 1 opens in Windows 95 Notepad".
// With real input, in one browser profile: write and save a note in System
// 1's Note Pad, then open it through Windows 95 Notepad's Open dialog and
// Mac OS X TextEdit's, Windows 3.1 Notepad's (under its 8.3 name),
// NeXTSTEP Edit's and Windows XP Notepad's, each in its own era's face. Then a painting: draw in
// MacPaint, open it in Windows 95 Paint (the pixels must be identical, since
// black and white are in the 16 colours), add red there, and open it back in
// MacPaint, which shows it dithered and warns before saving the colours away.
// Windows XP's Paint, in true colour, shows the coloured picture unchanged.
//
//   BASE=http://127.0.0.1:5287 OUT=/tmp/yd/gate3 node tests/e2e/gate3.mjs
import { rmSync, mkdirSync, writeFileSync } from "node:fs"
import { launch, sleep, boot } from "./cdp.mjs"

const BASE = process.env.BASE ?? "http://127.0.0.1:5287"
const OUT = process.env.OUT ?? "/tmp/yd/gate3"
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const NAME = "A note from 1984"
const NOTE = "Written in System 1's Note Pad.\nOpened in Windows 95 and in Mac OS X."
const PIC = "Shared sketch"

const b = await launch({ width: 1440, height: 900, dpr: 1, profile: `${OUT}/profile` })
const p = b.page
const errors = []
p.on("Runtime.exceptionThrown", (e) => errors.push(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text))
const checks = {}
const check = (k, ok, detail = "") => {
  checks[k] = !!ok
  console.log(`${ok ? "PASS" : "FAIL"} ${k}${detail ? `  (${detail})` : ""}`)
}
const at = (x, y) => p.eval(`window.__yd.toClient(${x}, ${y})`)
const run = (js) => p.eval(`(async()=>{const eng=window.__yd.eng;${js}})()`)
const mod = (era) => (era === "win" ? ["Control"] : ["Meta"])
const menuItem = async (label) => {
  const e = await p.eval(`(()=>{const t=[...document.querySelectorAll('[role=menuitem]')].find(x=>x.textContent.trim().replace(/\\s+/g," ").startsWith(${JSON.stringify(label)}));if(!t)return null;const r=t.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
  if (!e) throw new Error(`no menu item ${label}`)
  await p.click(e.x, e.y)
  await sleep(300)
}
const pickInDialog = async (label) => {
  await p.waitFor(`[...document.querySelectorAll('.yd-fd-item .yd-fd-name')].some(n=>n.textContent===${JSON.stringify(label)})`, { timeout: 8000 })
  // Aqua's sheet slides down from the title bar: wait for it to come to rest.
  const at = () => p.eval(`(()=>{const n=[...document.querySelectorAll('.yd-fd-item .yd-fd-name')].find(n=>n.textContent===${JSON.stringify(label)});const r=n.closest('.yd-fd-item').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
  let it = await at()
  for (let i = 0; i < 20; i++) {
    await sleep(80)
    const next = await at()
    if (next.x === it.x && next.y === it.y) break
    it = next
  }
  await p.dblclick(it.x, it.y)
  await sleep(600)
}
const saveAs = async (name) => {
  // The dialog opens with the name field focused and its text selected, so
  // typing replaces it, as it would for a person.
  await p.waitFor(`document.activeElement?.closest?.('.yd-fd-namerow') != null`, { timeout: 8000 })
  await sleep(250)
  await p.type(name)
  await p.key("Enter")
  await p.waitFor(`!document.querySelector('.yd-win[data-dialog]')`, { timeout: 8000 })
  // Saving encodes and writes before the window takes the file's name.
  await p.waitFor(`(()=>{const s=window.__yd.eng.desk.getState();return (s.windows.find(w=>w.id===s.focusedId)?.title??'').startsWith(${JSON.stringify(name)})})()`, { timeout: 8000 })
  await sleep(200)
}
const editor = () =>
  p.eval(`(()=>{const w=document.querySelector('.yd-win[data-active]');const t=w?.querySelector('.yd-text textarea');return t?{text:t.value,title:w.querySelector('[data-title], .yd-title-text')?.textContent ?? document.title,font:getComputedStyle(t).fontFamily}:null})()`)
const winTitle = () => run(`const s=eng.desk.getState();return s.windows.find(w=>w.id===s.focusedId)?.title??null`)
// The picture in the active Paint window, against the file's own pixels.
const paintVsFile = (path) =>
  p.eval(`(async()=>{const eng=window.__yd.eng;const c=document.querySelector('.yd-win[data-active] .yd-paint-canvas');
    const bytes=await eng.vol.readBytes(${JSON.stringify(path)});
    const bmp=await createImageBitmap(new Blob([bytes],{type:'image/png'}),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
    const k=document.createElement('canvas');k.width=bmp.width;k.height=bmp.height;const g=k.getContext('2d');g.drawImage(bmp,0,0);
    const a=g.getImageData(0,0,k.width,k.height).data;const b=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let diff=0,ink=0;const colours=new Set();for(let i=0;i<b.length;i+=4){if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])diff++;if(b[i]<128)ink++;colours.add((b[i]<<16)|(b[i+1]<<8)|b[i+2])}
    return {file:[k.width,k.height],canvas:[c.width,c.height],diff,ink,colours:[...colours].slice(0,8).map(x=>'#'+x.toString(16).padStart(6,'0')),ncolours:colours.size}})()`)
const drawOn = async (x0, y0, x1, y1) => {
  const c = await p.el(".yd-win[data-active] .yd-paint-canvas")
  const a = { x: Math.max(c.x + 4, Math.min(c.x + c.w - 4, c.x + x0)), y: Math.max(c.y + 4, Math.min(c.y + c.h - 4, c.y + y0)) }
  const z = { x: Math.max(c.x + 4, Math.min(c.x + c.w - 4, c.x + x1)), y: Math.max(c.y + 4, Math.min(c.y + c.h - 4, c.y + y1)) }
  await p.drag(a.x, a.y, z.x, z.y, { steps: 24 })
  await sleep(200)
}

try {
  /* ---------------- System 1: write the note ---------------- */
  console.log("boot system1", await boot(p, `${BASE}/system1`), "ms")
  await sleep(400)
  const sys = await p.el('.s1-bar [data-menu="system"], .yd-topbar [data-menu="system"]')
  await p.click(sys.cx, sys.cy)
  await sleep(300)
  await menuItem("Note Pad")
  await p.waitFor(`!!document.querySelector('.yd-win[data-active] .yd-text textarea')`, { timeout: 10000 })
  await sleep(300)
  await p.type(NOTE)
  await p.key("s", { modifiers: mod("mac") })
  await saveAs(NAME)
  const s1 = await editor()
  const s1Title = await winTitle()
  const onDisk = await run(`return await eng.vol.readText('/Documents/${NAME}.txt').catch(e=>'ERR '+e.message)`)
  check("System 1 saves the note to the shared volume", onDisk === NOTE, `/Documents/${NAME}.txt`)
  await p.shot(`${OUT}/1-system1-note-pad.png`)

  /* ---------------- System 1: a painting ---------------- */
  await run(`eng.launch("paint")`)
  await p.waitFor(`!!document.querySelector('.yd-win[data-active] .yd-paint-canvas')`, { timeout: 10000 })
  await sleep(500)
  await drawOn(40, 40, 220, 150)
  await drawOn(40, 150, 220, 40)
  await p.key("s", { modifiers: mod("mac") })
  await saveAs(PIC)
  const picPath = `/Pictures/${PIC}.png`
  const s1Pic = await paintVsFile(picPath)
  check("MacPaint saves a 1-bit picture", s1Pic.diff === 0 && s1Pic.ink > 50 && s1Pic.ncolours <= 2, JSON.stringify(s1Pic))
  await p.shot(`${OUT}/2-system1-macpaint.png`)

  /* ---------------- Windows 95: Notepad opens the note ---------------- */
  console.log("boot win95", await boot(p, `${BASE}/win95`), "ms")
  await sleep(400)
  await run(`eng.launch("text")`)
  await p.waitFor(`!!document.querySelector('.yd-win[data-active] .yd-text textarea')`, { timeout: 10000 })
  await sleep(300)
  await p.key("o", { modifiers: mod("win") })
  await pickInDialog(NAME)
  const w95 = await editor()
  const w95Title = await winTitle()
  check("Windows 95 Notepad opens the System 1 note", w95?.text === NOTE, JSON.stringify(w95?.text))
  check("…under its long name, extension hidden", w95Title === `${NAME} - Notepad`, w95Title)
  check("…in Windows 95's face, not System 1's", !!w95 && !!s1 && w95.font !== "" && s1.font !== "", `${s1?.font} | ${w95?.font}`)
  await p.shot(`${OUT}/3-win95-notepad.png`)

  /* ---------------- Windows 95: Paint opens the painting ---------------- */
  await run(`eng.launch("paint")`)
  await p.waitFor(`document.querySelectorAll('.yd-win .yd-paint-canvas').length>0 && !!document.querySelector('.yd-win[data-active] .yd-paint-canvas')`, { timeout: 10000 })
  await sleep(400)
  await p.key("o", { modifiers: mod("win") })
  await pickInDialog(PIC)
  await sleep(400)
  const w95Pic = await paintVsFile(picPath)
  check("Windows 95 Paint shows the 1-bit painting pixel for pixel", w95Pic.diff === 0 && w95Pic.ink === s1Pic.ink, JSON.stringify(w95Pic))
  // Add red, which System 1 can't show, and save it in place.
  const red = await p.eval(`(()=>{const s=[...document.querySelectorAll('.yd-win[data-active] [role=radio], .yd-win[data-active] .yd-paint-swatch')].find(x=>/^red$/i.test(x.getAttribute('aria-label')||x.title||''));if(!s)return null;const r=s.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
  if (red) await p.click(red.x, red.y)
  await drawOn(60, 100, 200, 100)
  await drawOn(60, 104, 200, 104)
  await p.key("s", { modifiers: mod("win") })
  // Saving in place encodes and writes in the background: wait for the file to catch up.
  let w95Saved = await paintVsFile(picPath)
  for (const t0 = Date.now(); w95Saved.diff !== 0 && Date.now() - t0 < 8000; w95Saved = await paintVsFile(picPath)) await sleep(150)
  check("…and saves red into it", !!red && w95Saved.diff === 0 && w95Saved.colours.includes("#ff0000"), JSON.stringify({ red: !!red, ...w95Saved }))
  await p.shot(`${OUT}/4-win95-paint.png`)

  /* ---------------- Mac OS X: TextEdit opens the note ---------------- */
  console.log("boot macosx", await boot(p, `${BASE}/macosx`), "ms")
  await sleep(500)
  await run(`eng.launch("text")`)
  await p.waitFor(`!!document.querySelector('.yd-win[data-active] .yd-text textarea')`, { timeout: 10000 })
  await sleep(400)
  await p.key("o", { modifiers: mod("mac") })
  await pickInDialog(NAME)
  const aq = await editor()
  const aqTitle = await winTitle()
  check("Mac OS X TextEdit opens the same note", aq?.text === NOTE, JSON.stringify(aq?.text))
  check("…titled by its name alone, in Aqua's face", aqTitle === NAME && /Aqua Sans/.test(aq?.font ?? ""), `${aqTitle} | ${aq?.font}`)
  await p.shot(`${OUT}/5-macosx-textedit.png`)

  /* ---------------- Windows 3.1: Notepad opens it under its 8.3 name ---------------- */
  console.log("boot win31", await boot(p, `${BASE}/win31`), "ms")
  await sleep(400)
  await run(`eng.launch("text")`)
  await p.waitFor(`!!document.querySelector('.yd-win[data-active] .yd-text textarea')`, { timeout: 10000 })
  await sleep(300)
  await p.key("o", { modifiers: mod("win") })
  // The period dialog lists names in lower case.
  await pickInDialog("anotef~1.txt")
  const w31 = await editor()
  const w31Title = await winTitle()
  check("Windows 3.1 Notepad opens the same note", w31?.text === NOTE, JSON.stringify(w31?.text))
  check("…under its 8.3 name", /ANOTEF~1\.TXT/i.test(w31Title ?? ""), w31Title)
  await p.shot(`${OUT}/5b-win31-notepad.png`)

  /* ---------------- NeXTSTEP: Edit opens it ---------------- */
  console.log("boot nextstep", await boot(p, `${BASE}/nextstep`), "ms")
  await sleep(400)
  await run(`eng.launch("text")`)
  await p.waitFor(`!!document.querySelector('.yd-win[data-active] .yd-text textarea')`, { timeout: 10000 })
  await sleep(300)
  await p.key("o", { modifiers: mod("mac") })
  await pickInDialog(`${NAME}.txt`)
  const nx = await editor()
  const nxTitle = await winTitle()
  check("NeXTSTEP Edit opens the same note", nx?.text === NOTE, JSON.stringify(nx?.text))
  check("…in NeXT's face", !!nx && nx.font !== s1?.font && nx.font !== aq?.font, `${nxTitle} | ${nx?.font}`)
  await p.shot(`${OUT}/5c-nextstep-edit.png`)

  /* ---------------- Windows XP: Notepad opens it, Paint shows the colours ---------------- */
  console.log("boot winxp", await boot(p, `${BASE}/winxp`), "ms")
  await sleep(400)
  await run(`eng.launch("text")`)
  await p.waitFor(`!!document.querySelector('.yd-win[data-active] .yd-text textarea')`, { timeout: 10000 })
  await sleep(300)
  await p.key("o", { modifiers: mod("win") })
  await pickInDialog(NAME)
  const xp = await editor()
  const xpTitle = await winTitle()
  check("Windows XP Notepad opens the System 1 note", xp?.text === NOTE, JSON.stringify(xp?.text))
  check("…under its long name, in XP's face", xpTitle === `${NAME} - Notepad` && /XP Mono/.test(xp?.font ?? ""), `${xpTitle} | ${xp?.font}`)
  await p.shot(`${OUT}/5d-winxp-notepad.png`)
  await run(`eng.openPath("${picPath}")`)
  await p.waitFor(`!!document.querySelector('.yd-win[data-active] .yd-paint-canvas')`, { timeout: 10000 })
  await sleep(600)
  const xpPic = await paintVsFile(picPath)
  check("Windows XP Paint shows the coloured picture unchanged", xpPic.diff === 0 && xpPic.ncolours > 2, JSON.stringify(xpPic))
  await p.shot(`${OUT}/5e-winxp-paint.png`)

  /* ---------------- Back in System 1: the red painting, dithered ---------------- */
  console.log("boot system1 again", await boot(p, `${BASE}/system1`), "ms")
  await sleep(500)
  await run(`for (const w of eng.desk.getState().windows.filter(w=>w.app==="paint")) await eng.closeWindow(w.id)`)
  await sleep(300)
  await run(`eng.openPath("${picPath}")`)
  await p.waitFor(`!!document.querySelector('.yd-win[data-active] .yd-paint-canvas')`, { timeout: 10000 })
  await sleep(600)
  const back = await paintVsFile(picPath)
  check("MacPaint shows the red as 1-bit, the file keeps its colour", back.ncolours <= 2 && back.diff > 0, JSON.stringify(back))
  await p.shot(`${OUT}/6-system1-macpaint-back.png`)
  await drawOn(250, 60, 300, 90)
  await p.key("s", { modifiers: mod("mac") })
  await p.waitFor(`!!document.querySelector('.yd-win[data-dialog]')`, { timeout: 6000 })
  await sleep(300)
  const warn = await p.eval(`document.querySelector('.yd-win[data-dialog]')?.innerText.replace(/\\s+/g,' ')`)
  check("…and warns before saving the colours away", /can.t show/.test(warn ?? ""), warn)
  await p.shot(`${OUT}/7-system1-lossy-warning.png`)
  await p.key("Escape")
  await sleep(400)
  const still = await paintVsFile(picPath)
  check("…and a No leaves the file's colours alone", still.diff > 0)
} catch (e) {
  check("script ran to the end", false, e.message)
  await p.shot(`${OUT}/fail.png`)
} finally {
  if (errors.length) check("no page errors", false, errors.join(" / "))
  await b.quit()
}
writeFileSync(`${OUT}/result.json`, JSON.stringify(checks, null, 2))
const failed = Object.values(checks).filter((v) => !v).length
console.log(`\n${Object.keys(checks).length - failed}/${Object.keys(checks).length} passed`)
process.exit(failed ? 1 : 0)
