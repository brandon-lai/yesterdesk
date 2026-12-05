// A recording of one visit, as a visitor makes it: the timeline, a hover (the
// exhibit lights and its pack loads), a click (the screen grows into the era
// and, on a first visit, the full boot plays), some work (the welcome note
// opened from the desktop, a line typed and saved, its window dragged, a menu,
// the desktop's right-click menu, Paint and a few strokes, the game), then
// Shut Down from the era's own menu, which ends on the era's last screen and
// returns to the timeline. The page's own sound is tapped where it reaches the
// speakers (Chrome runs muted) and laid under the picture. Writes OUT.mp4.
//
//   ERA=win95 BASE=https://yesterdesk.vercel.app OUT=/tmp/yd/rec-win95 node tests/e2e/record.mjs
//   env: W, H, REDUCED=1
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { launch, sleep } from "./cdp.mjs"

const BASE = process.env.BASE ?? "http://127.0.0.1:5173"
const ERA = process.env.ERA ?? "win95"
const W = +(process.env.W ?? 1440)
const H = +(process.env.H ?? 900)
const OUT = process.env.OUT ?? `/tmp/yd/rec-${ERA}`
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

// Where each era keeps Shut Down: the trigger to press, then the item.
const SHUT = {
  system1: ['.yd-topbar .ydm-trigger[data-menu="special"]', "Shut Down"],
  macosx: ['.yd-topbar .ydm-trigger[data-menu="system"]', "Shut Down"],
  nextstep: ['.ydm-trigger[data-menu="system"], [data-menu="system"]', "Log Out"],
  win31: ['.ydm-trigger[data-menu="file"]', "Exit Windows"],
  win95: ["[data-start]", "Shut Down"],
  winxp: ["[data-start]", "Turn Off Computer"],
}
const mac = ["system1", "macosx", "nextstep"].includes(ERA)

// Every live sound meets the AudioContext's destination; record a copy of
// each one as it connects. Offline contexts (where sounds are rendered) are skipped.
const AUDIO_TAP = `(() => {
  const orig = AudioNode.prototype.connect
  const taps = new WeakMap()
  window.__rec = { chunks: [], start: 0, err: null }
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = orig.call(this, dest, ...rest)
    try {
      if (dest instanceof AudioDestinationNode && this.context instanceof AudioContext) {
        const ctx = this.context
        let tap = taps.get(ctx)
        if (!tap) {
          tap = ctx.createMediaStreamDestination()
          taps.set(ctx, tap)
          const mr = new MediaRecorder(tap.stream, { mimeType: "audio/webm;codecs=opus" })
          mr.ondataavailable = (e) => { if (e.data.size) window.__rec.chunks.push(e.data) }
          mr.start(250)
          window.__rec.start = performance.timeOrigin + performance.now()
          window.__rec.mr = mr
        }
        orig.call(this, tap)
      }
    } catch (e) { window.__rec.err = String(e) }
    return r
  }
})()`

const b = await launch({ width: W, height: H, dpr: 1, reduced: !!process.env.REDUCED, args: ["--mute-audio"] })
const p = b.page
const errors = []
p.on("Runtime.exceptionThrown", (e) => errors.push(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text))
await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: AUDIO_TAP })
const run = (js) => p.eval(`(async()=>{const eng=window.__yd.eng;${js}})()`)
const press = async (sel) => {
  const e = await p.el(sel)
  if (!e) throw new Error(`nothing matches ${sel}`)
  await p.click(e.cx, e.cy)
}
const item = async (label) => {
  const at = `(()=>{const t=[...document.querySelectorAll('[role=menuitem]')].find(x=>x.textContent.trim().replace(/\\s+/g," ").startsWith(${JSON.stringify(label)}));if(!t)return null;const r=t.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`
  await p.waitFor(`!!${at}`, { timeout: 5000 })
  const e = await p.eval(at)
  await p.move(e.x, e.y, { steps: 6 })
  await sleep(250)
  await p.click(e.x, e.y)
}
const escapeMenu = async () => {
  await p.key("Escape")
  await sleep(200)
  if (await p.eval(`!!document.activeElement?.closest(".ydm-bar")`)) await p.key("Escape")
}
const active = () => run(`return eng.desk.getState().focusedId`)
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

let stop
try {
  await p.goto(`${BASE}/`, { settle: 600 })
  await p.waitFor(`document.querySelectorAll("[data-exhibit]").length >= 3`)
  stop = await p.record(`${OUT}/frames`, { maxWidth: W, maxHeight: H, quality: 85 })
  await sleep(1200)

  // The timeline: point at the era, then click it.
  await p.eval(`document.querySelector('[data-exhibit="${ERA}"]').scrollIntoView({ inline: "center", block: "nearest" })`)
  await sleep(700)
  const ex = await p.el(`[data-exhibit="${ERA}"] [data-ex-screen]`)
  await p.move(ex.cx - 160, ex.cy + 120, { steps: 1 })
  await p.move(ex.cx, ex.cy, { steps: 14 })
  await sleep(1400)
  log("click", ERA)
  await p.click(ex.cx, ex.cy)
  await p.waitFor(`!!(window.__yd && window.__yd.readyAt > 0)`, { timeout: 60000 })
  log("desktop ready")
  await sleep(1200)

  // Work: the welcome note, from its desktop icon.
  const note = await p.el('.yd-icon[aria-label^="Welcome"] .yd-icon-img')
  if (note) {
    await p.move(note.cx, note.cy, { steps: 10 })
    await sleep(200)
    await p.dblclick(note.cx, note.cy)
  } else {
    await run(`const l = await eng.vol.list("/Desktop"); const t = l.find((e) => e.kind === "text"); if (t) await eng.openPath(t.path); else eng.launch("text")`)
  }
  await p.waitFor(`!!document.querySelector('.yd-win[data-active] .yd-text textarea')`, { timeout: 15000 })
  await sleep(900)
  await p.eval(`(()=>{const t=document.querySelector('.yd-win[data-active] .yd-text textarea');t.focus();t.setSelectionRange(t.value.length,t.value.length);t.scrollTop=t.scrollHeight})()`)
  await p.type("\n\nTyped here, then saved: it stays where I left it.", { delay: 45 })
  await sleep(400)
  await p.key("s", { modifiers: [mac ? "Meta" : "Control"] })
  await sleep(900)

  // Drag the note's window by its title bar.
  const id = await active()
  const bar = await p.el(`[data-win="${id}"] [data-ctx="win:${id}"]`)
  const sc = await p.el(".yd-era-main .yd-screen")
  if (bar) {
    const x0 = bar.x + bar.w * 0.4
    await p.drag(x0, bar.cy, Math.min(x0 + sc.w * 0.22, sc.x + sc.w - 40), Math.min(bar.cy + sc.h * 0.18, sc.y + sc.h - 60), { steps: 45, stepDelay: 14 })
    await sleep(900)
  }

  // A menu: the editor's File menu (in the window on Windows, on the menu bar on a Mac).
  const fileMenu = await p.eval(
    `[".yd-win[data-active] .ydm-trigger[data-menu=file]", ".yd-topbar .ydm-trigger[data-menu=file]", ".ydm-trigger[data-menu=file]"].find((s) => document.querySelector(s))`,
  )
  if (fileMenu) {
    await press(fileMenu)
    await sleep(1300)
    await escapeMenu()
    await sleep(500)
  }

  // The desktop's right-click menu, on an empty stretch of desktop.
  const pt = await p.eval(`(() => { const r = window.__yd.eng.screen.el.getBoundingClientRect(); return { x: r.left + r.width * 0.16, y: r.top + r.height * 0.78 } })()`)
  await p.move(pt.x, pt.y, { steps: 10 })
  await p.click(pt.x, pt.y, { button: "right" })
  await sleep(1400)
  await p.key("Escape")
  await sleep(500)

  // Paint: a few strokes.
  await run(`eng.launch("paint")`)
  await p.waitFor(`!!document.querySelector('.yd-win[data-active] .yd-paint-canvas')`, { timeout: 15000 })
  await sleep(1000)
  // The visible part of the canvas: MacPaint's page is larger than its window.
  const c = await p.eval(`(()=>{const k=document.querySelector('.yd-win[data-active] .yd-paint-canvas');let r=k.getBoundingClientRect();let x0=r.left,y0=r.top,x1=r.right,y1=r.bottom;
    for(let e=k.parentElement;e;e=e.parentElement){const s=getComputedStyle(e);if(/auto|scroll|hidden|clip/.test(s.overflow+s.overflowX+s.overflowY)){const q=e.getBoundingClientRect();x0=Math.max(x0,q.left);y0=Math.max(y0,q.top);x1=Math.min(x1,q.right);y1=Math.min(y1,q.bottom)}if(e.classList.contains('yd-win'))break}
    return {x:x0+6,y:y0+6,w:x1-x0-12,h:y1-y0-12}})()`)
  const stroke = async (ax, ay, bx, by) => {
    await p.drag(c.x + c.w * ax, c.y + c.h * ay, c.x + c.w * bx, c.y + c.h * by, { steps: 30, stepDelay: 12 })
    await sleep(250)
  }
  await stroke(0.15, 0.2, 0.55, 0.75)
  await stroke(0.55, 0.2, 0.15, 0.75)
  await stroke(0.62, 0.5, 0.88, 0.5)
  await sleep(900)

  // The game.
  const game = await run(`return ["minesweeper", "puzzle"].find((g) => g in eng.pack.apps) ?? null`)
  if (game) {
    await run(`eng.launch(${JSON.stringify(game)})`)
    await p.waitFor(`!!document.querySelector('.yd-win[data-active]')`, { timeout: 15000 })
    await sleep(1000)
    const g = await p.el(".yd-win[data-active] canvas, .yd-win[data-active] [data-game]")
    if (g) {
      await p.click(g.x + g.w * 0.3, g.y + g.h * 0.55)
      await sleep(700)
      await p.click(g.x + g.w * 0.62, g.y + g.h * 0.75)
      await sleep(1200)
    }
  }

  // Shut Down, from the era's own menu.
  const [trigger, label] = SHUT[ERA]
  const t = await p.el(trigger)
  if (t) {
    await p.move(t.cx, t.cy, { steps: 12 })
    await sleep(200)
    await p.click(t.cx, t.cy)
    await sleep(700)
    await item(label)
  } else await run(`eng.shutDown()`)
  await sleep(900)
  if (await p.eval(`!!document.querySelector(".yd-win[data-dialog]")`)) {
    await sleep(900)
    await p.key("Enter")
  }
  log("shutting down")
  await p.waitFor(`location.pathname === "/"`, { timeout: 30000 })
  log("back on the timeline")
  await sleep(2500)
} finally {
  const r = stop ? await stop() : { frames: 0 }
  let audio = null
  try {
    audio = await p.eval(`(async () => {
      const R = window.__rec
      if (!R || !R.mr) return { err: R?.err ?? "no audio context" }
      await new Promise((res) => { R.mr.onstop = res; R.mr.stop() })
      const blob = new Blob(R.chunks, { type: "audio/webm" })
      const buf = new Uint8Array(await blob.arrayBuffer())
      let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000))
      return { start: R.start, b64: btoa(s), err: R.err }
    })()`)
  } catch (e) {
    audio = { err: String(e) }
  }
  if (errors.length) console.log("ERRORS:\n" + errors.join("\n"))
  await b.quit()
  if (r.frames) {
    const args = ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", `${OUT}/frames/list.txt`]
    if (audio?.b64) {
      writeFileSync(`${OUT}/audio.webm`, Buffer.from(audio.b64, "base64"))
      const off = audio.start / 1000 - r.t0
      args.push("-itsoffset", off.toFixed(3), "-i", `${OUT}/audio.webm`, "-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "128k")
      console.log("audio offset", off.toFixed(3), "s")
    } else console.log("no audio:", audio?.err)
    args.push("-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30", "-c:v", "libx264", "-crf", "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", `${OUT}.mp4`)
    execFileSync("ffmpeg", args, { stdio: "inherit" })
    console.log(`${OUT}.mp4`, r.frames, "frames")
  }
}
process.exit(errors.length ? 1 : 0)
