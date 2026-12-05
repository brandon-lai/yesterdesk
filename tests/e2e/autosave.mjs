// Saving, as a visitor meets it, in a real Chrome:
//
//  1. A change reaches IndexedDB about 500 ms later (ten samples), and
//     changes that keep coming still land within the 2 s cap.
//  2. Hiding the tab (another tab brought to the front) saves at once.
//  3. ?fresh starts a clean desk with a new ID, sets the old one aside where
//     Restore previous desk brings it back, and leaves the shared files alone.
//  4. An interrupted save: Chrome is killed (SIGKILL, no chance to flush) at
//     points through an overwrite of a 2 MB file, a new 1 MB file and the
//     desk change that opens it. Each relaunch on the same profile must find
//     every file whole (old or new, never part of one), no temp files in
//     view, no desk reference to a file that isn't there, and a desk that
//     opens without an error.
//
//   BASE=http://127.0.0.1:5296 OUT=/tmp/yd/autosave node tests/e2e/autosave.mjs
//   env: ONLY=timing,hide,fresh,interrupt
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { launch, boot, sleep } from "./cdp.mjs"

const BASE = process.env.BASE ?? "http://127.0.0.1:5173"
const OUT = process.env.OUT ?? "/tmp/yd/autosave"
const ONLY = process.env.ONLY?.split(",")
const want = (s) => !ONLY || ONLY.includes(s)
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
let failed = 0
const results = {}
const check = (name, ok, detail = "") => {
  if (!ok) failed++
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`)
}
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]

// In-page helpers: a second IndexedDB connection that reads what was saved.
const HELPERS = `(() => {
  window.__idb = () => new Promise((r, j) => { const q = indexedDB.open("yesterdesk", 1); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error) });
  window.__read = async (store, key) => { const db = await window.__idb(); try { return await new Promise((r) => { const q = db.transaction(store).objectStore(store).get(key); q.onsuccess = () => r(q.result) }) } finally { db.close() } };
  // Resolves with ms from now until the saved desk passes the test.
  window.__until = async (era, test) => { const db = await window.__idb(); const t0 = performance.now(); try { for (;;) { const d = await new Promise((r) => { const q = db.transaction("desks").objectStore("desks").get(era); q.onsuccess = () => r(q.result) }); if (d && test(d)) return performance.now() - t0; await new Promise((r) => setTimeout(r, 4)) } } finally { db.close() } };
  return true })()`

try {
  // ----- 1 and 2: timing -----
  if (want("timing") || want("hide")) {
    const b = await launch({ width: 1440, height: 900 })
    const p = b.page
    try {
      await boot(p, `${BASE}/win95?fresh`)
      await p.waitFor(`!window.__yd.autosave.pending()`, { timeout: 10000 })
      await p.eval(HELPERS)
      if (want("timing")) {
        const lat = []
        for (let i = 0; i < 10; i++) {
          const x = 100 + i * 7
          lat.push(
            await p.eval(`(async () => {
              const eng = window.__yd.eng
              const wait = window.__until("win95", (d) => d.icons?.["/Desktop/probe"]?.x === ${x})
              eng.desk.getState().setIcon("/Desktop/probe", { x: ${x}, y: 40 })
              return Math.round(await wait)
            })()`),
          )
          await sleep(300)
        }
        results.debounce = lat
        check("a change is saved about 500 ms later", lat.every((t) => t >= 450 && t <= 800), `ms: ${lat.join(", ")}; median ${med(lat)}`)

        // A change every 100 ms for 3 s: the first save still lands by the 2 s cap.
        const burst = await p.eval(`(async () => {
          const eng = window.__yd.eng
          const t0 = performance.now()
          const first = window.__until("win95", (d) => (d.icons?.["/Desktop/burst"]?.x ?? -1) >= 0)
          let i = 0
          const move = () => eng.desk.getState().setIcon("/Desktop/burst", { x: i++, y: 80 })
          move()
          const iv = setInterval(move, 100)
          const at = await first
          await new Promise((r) => setTimeout(r, Math.max(0, 3000 - (performance.now() - t0))))
          clearInterval(iv)
          return Math.round(at)
        })()`)
        results.burstFirstSave = burst
        check("changes that keep coming still save within 2 s", burst >= 1900 && burst <= 2200, `first save ${burst} ms after the first change`)
      }

      if (want("hide")) {
        await p.waitFor(`!window.__yd.autosave.pending()`, { timeout: 10000 })
        const { targetInfos } = await b.conn.send("Target.getTargets")
        const me = targetInfos.find((t) => t.type === "page" && t.url.startsWith(`${BASE}/win95`))
        await p.eval(`(() => {
          window.__vis = []
          document.addEventListener("visibilitychange", () => window.__vis.push([Math.round(performance.now() - window.__t0), document.visibilityState]))
          window.__t0 = performance.now()
          window.__hideSave = window.__until("win95", (d) => d.icons?.["/Desktop/hide"]?.x === 7).then((t) => Math.round(t))
          window.__yd.eng.desk.getState().setIcon("/Desktop/hide", { x: 7, y: 7 })
          return true
        })()`)
        const other = await b.conn.send("Target.createTarget", { url: `${BASE}/robots.txt` })
        await b.conn.send("Target.activateTarget", { targetId: other.targetId })
        await sleep(1500)
        const r = await p.eval(`(async () => ({ saved: await window.__hideSave, vis: window.__vis, state: document.visibilityState }))()`)
        results.hide = r
        const hiddenAt = r.vis.find(([, s]) => s === "hidden")?.[0]
        check("bringing another tab forward hides this one", hiddenAt !== undefined, JSON.stringify(r.vis))
        check("hiding the tab saves at once", hiddenAt !== undefined && r.saved < 400 && r.saved - hiddenAt < 150, `hidden at ${hiddenAt} ms, saved at ${r.saved} ms (the debounce alone would be 500)`)
        await b.conn.send("Target.closeTarget", { targetId: other.targetId })
        if (me) await b.conn.send("Target.activateTarget", { targetId: me.targetId })
      }
    } finally {
      await b.quit()
    }
  }

  // ----- 3: ?fresh -----
  if (want("fresh")) {
    const b = await launch({ width: 1440, height: 900 })
    const p = b.page
    const run = (js) => p.eval(`(async()=>{const eng=window.__yd.eng;${js}})()`)
    const NOTE = "Written on the old desk; ?fresh must not touch it."
    try {
      await boot(p, `${BASE}/win95?fresh`)
      await sleep(400)
      // Make the desk its own: a shared file, a moved icon, another wallpaper, an open window.
      await run(`await eng.vol.writeText("/Desktop/Shared note.txt", ${JSON.stringify(NOTE)})`)
      await sleep(300)
      await run(`const s = eng.desk.getState(); s.setIcon("/Desktop/Shared note.txt", { x: 300, y: 200 }); s.setWallpaper({ id: "cumulus" })`)
      await run(`await eng.openPath("/Desktop/Shared note.txt")`)
      await sleep(600)
      await run(`await window.__yd.autosave.flush()`)
      const old = await run(`const d = eng.desk.getState(); return { id: d.id, windows: d.windows.length, note: d.icons["/Desktop/Shared note.txt"], wallpaper: d.wallpaper }`)
      await p.shot(`${OUT}/fresh-1-old-desk.png`)

      await boot(p, `${BASE}/win95?fresh`)
      await sleep(600)
      await p.eval(HELPERS)
      const now = await run(`const d = eng.desk.getState(); return { id: d.id, windows: d.windows.length, note: d.icons["/Desktop/Shared note.txt"], wallpaper: d.wallpaper, url: location.pathname + location.search }`)
      const archived = await p.eval(`window.__read("archive", "win95").then((d) => d && { id: d.id, windows: d.windows.length, wallpaper: d.wallpaper })`)
      const file = await run(`return eng.vol.readText("/Desktop/Shared note.txt").catch(() => null)`)
      const onDesk = await p.eval(`[...document.querySelectorAll(".yd-icon")].some((e) => /Shared note/i.test(e.textContent))`)
      await p.shot(`${OUT}/fresh-2-new-desk.png`)
      results.fresh = { old, now, archived, fileKept: file === NOTE, onDesk }
      check("?fresh makes a desk with a new ID", now.id !== old.id, `${old.id} -> ${now.id}`)
      // A new desk lays every icon out in its own column, so the moved note is back in line.
      check(
        "the new desk is clean (no windows, the moved icon back in the column, the default wallpaper)",
        old.note?.x === 300 && now.windows === 0 && now.note?.x !== 300 && now.wallpaper?.id === "none",
        `windows ${now.windows}, note ${JSON.stringify(now.note)}, wallpaper ${now.wallpaper?.id}`,
      )
      check("the address drops ?fresh", now.url === "/win95", now.url)
      check("the old desk is set aside, whole", archived?.id === old.id && archived.windows === old.windows, JSON.stringify(archived))
      check("the shared file is untouched and on the new desk", file === NOTE && onDesk)

      // Restore previous desk, from the Desk menu as a visitor would.
      const desk = await p.el(`header button[aria-haspopup="menu"]`)
      await p.click(desk.cx, desk.cy)
      await sleep(400)
      await p.eval(`[...document.querySelectorAll('[role="menuitem"]')].find((e) => e.textContent.includes("Restore previous desk")).click()`)
      await p.waitFor(`!!(window.__yd && window.__yd.eng && window.__yd.eng.desk.getState().id === ${JSON.stringify(old.id)} && window.__yd.readyAt > 0)`, { timeout: 20000 }).catch(() => {})
      await sleep(800)
      await p.eval(HELPERS)
      const back = await run(`const d = eng.desk.getState(); return { id: d.id, windows: d.windows.length, wallpaper: d.wallpaper }`)
      const nowAside = await p.eval(`window.__read("archive", "win95").then((d) => d && d.id)`)
      await p.shot(`${OUT}/fresh-3-restored.png`)
      results.restore = { back, nowAside }
      check("Restore previous desk brings the old desk back, window and wallpaper", back.id === old.id && back.windows === old.windows && JSON.stringify(back.wallpaper) === JSON.stringify(old.wallpaper))
      check("... and sets the fresh one aside in its place", nowAside === now.id)
    } finally {
      await b.quit()
    }
  }

  // ----- 4: an interrupted save -----
  if (want("interrupt")) {
    const profile = `${OUT}/profile`
    // Past 500 ms the kill lands on or after the desk save that records the new window.
    const DELAYS = [0, 5, 15, 30, 60, 100, 200, 400, 520, 560, 700]
    const SIZE = 2 << 20
    const NEW = 1 << 20
    const rows = []
    const verify = async (p, errors, i) => {
      await p.eval(HELPERS)
      const st = await p.eval(`(async () => {
        const eng = window.__yd.eng
        const whole = async (path, size) => {
          const e = await eng.vol.stat(path)
          if (!e) return "absent"
          const t = await eng.vol.readText(path)
          return t.length === size && /^(.)\\1*$/s.test(t) ? "whole:" + t[0] : "BROKEN:" + t.length
        }
        const all = await eng.vol.walk("/")
        const stored = await window.__read("desks", "win95")
        // What the desk shows after loading: every window's file must exist.
        const refs = []
        for (const w of eng.desk.getState().windows) for (const k of ["path", "dir"]) if (typeof w.props[k] === "string") refs.push(w.props[k])
        const missing = []
        for (const r of refs) if (!(await eng.vol.exists(r))) missing.push(r)
        return {
          big: await whole("/Desktop/big.txt", ${SIZE}),
          added: ${i} > 0 ? await whole("/Desktop/new-" + ${i - 1} + ".txt", ${NEW}) : "n/a",
          temp: all.filter((e) => e.name.startsWith(".yd-tmp-") || e.name.endsWith(".crswap")).map((e) => e.path),
          refs: refs.length,
          missing,
          windows: eng.desk.getState().windows.map((w) => w.title),
          storedWindows: stored.windows.length,
          backend: eng.vol.backend,
        }
      })()`)
      return { ...st, errors: [...errors] }
    }
    for (let i = 0; i <= DELAYS.length; i++) {
      const b = await launch({ width: 1440, height: 900, profile })
      const p = b.page
      const errors = []
      p.on("Runtime.exceptionThrown", (e) => errors.push(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text))
      await boot(p, `${BASE}/win95${i === 0 ? "?fresh" : ""}`)
      await sleep(500)
      if (i === 0) {
        await p.eval(`window.__yd.eng.vol.writeText("/Desktop/big.txt", "A".repeat(${SIZE})).then(() => true)`)
      } else {
        const st = await verify(p, errors, i)
        const ok = !st.big.startsWith("BROKEN") && st.big !== "absent" && !st.added.startsWith("BROKEN") && st.temp.length === 0 && st.missing.length === 0 && st.errors.length === 0
        rows.push({ killedAfterMs: DELAYS[i - 1], ...st })
        check(`killed ${String(DELAYS[i - 1]).padStart(3)} ms into a save: every file whole, nothing dangling`, ok, `big ${st.big}, new ${st.added}, windows saved ${st.storedWindows} shown ${st.windows.length}, temp ${st.temp.length}, missing ${st.missing.length}, errors ${st.errors.length}`)
        if (i === DELAYS.length) {
          await p.shot(`${OUT}/interrupt-last-relaunch.png`)
          await b.quit()
          break
        }
        await run_close(p)
      }
      await p.eval(`window.__yd.autosave.flush().then(() => true)`)
      // The save that gets cut off: overwrite the big file, add a new one, open it.
      const ch = String.fromCharCode(66 + (i % 20))
      await p.eval(`(window.__go = (async () => {
        const eng = window.__yd.eng
        const over = eng.vol.writeText("/Desktop/big.txt", ${JSON.stringify(ch)}.repeat(${SIZE}))
        await eng.vol.writeText("/Desktop/new-${i}.txt", ${JSON.stringify(ch)}.repeat(${NEW}))
        await eng.openPath("/Desktop/new-${i}.txt")
        await over
      })(), true)`)
      await sleep(DELAYS[i])
      b.kill()
      await sleep(1500)
    }
    results.interrupt = rows

    // The other way a desk could point at nothing: its file deleted, then a
    // crash before the desk saves again.
    {
      let b = await launch({ width: 1440, height: 900, profile })
      let p = b.page
      await boot(p, `${BASE}/win95`)
      await sleep(500)
      await run_close(p)
      await p.eval(HELPERS)
      // Two documents: one as it was opened, one with changes not yet saved.
      await p.eval(`(async () => {
        const eng = window.__yd.eng
        await eng.vol.writeText("/Desktop/doomed.txt", "about to go")
        await eng.vol.writeText("/Desktop/edited.txt", "about to go too")
        await eng.openPath("/Desktop/doomed.txt")
        await eng.openPath("/Desktop/edited.txt")
        await new Promise((r) => setTimeout(r, 300))
        const s = eng.desk.getState()
        const w = s.windows.find((w) => w.props.path === "/Desktop/edited.txt")
        s.setProps(w.id, { text: "words not yet saved", dirty: true })
        await window.__yd.autosave.flush()
        await eng.vol.remove("/Desktop/doomed.txt")
        await eng.vol.remove("/Desktop/edited.txt")
        return true
      })()`)
      b.kill()
      await sleep(1500)
      b = await launch({ width: 1440, height: 900, profile })
      p = b.page
      const errors = []
      p.on("Runtime.exceptionThrown", (e) => errors.push(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text))
      await boot(p, `${BASE}/win95`)
      await sleep(500)
      await p.eval(HELPERS)
      const d = await p.eval(`(async () => {
        const stored = await window.__read("desks", "win95")
        const live = window.__yd.eng.desk.getState().windows
        return {
          stored: stored.windows.map((w) => w.props.path ?? w.props.dir ?? w.app),
          live: live.map((w) => ({ app: w.app, path: w.props.path, text: w.props.text, orphaned: w.props.orphaned })),
          shown: [...document.querySelectorAll(".yd-win textarea")].map((t) => t.value),
          exists: (await window.__yd.eng.vol.exists("/Desktop/doomed.txt")) || (await window.__yd.eng.vol.exists("/Desktop/edited.txt")),
        }
      })()`)
      results.deleted = { ...d, errors }
      await p.shot(`${OUT}/interrupt-deleted-relaunch.png`)
      const draft = d.live.find((w) => w.text === "words not yet saved")
      check(
        "files deleted just before a crash: the desk that still names them opens with no window on a missing file",
        d.stored.includes("/Desktop/doomed.txt") && d.stored.includes("/Desktop/edited.txt") && !d.exists && d.live.every((w) => !w.path) && errors.length === 0,
        `saved desk ${JSON.stringify(d.stored)}, shown ${JSON.stringify(d.live)}, errors ${errors.length}`,
      )
      check(
        "... the unchanged one closes, and the changed one stays as an unsaved draft with its words",
        d.live.length === 1 && !!draft && draft.orphaned === true && d.shown.includes("words not yet saved"),
        `windows ${d.live.length}, textareas ${JSON.stringify(d.shown)}`,
      )
      await b.quit()
    }
  }
} finally {
  writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2))
}

// Close the windows a previous run left open, so each run starts the same.
async function run_close(p) {
  await p.eval(`(async () => { const eng = window.__yd.eng; for (const w of eng.desk.getState().windows) await eng.closeWindow(w.id); return true })()`)
  await sleep(300)
}

console.log(failed ? `${failed} failed` : "all passed")
process.exit(failed ? 1 : 0)
