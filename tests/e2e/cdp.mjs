// Dependency-free Chrome DevTools Protocol driver for Yesterdesk's scripted
// checks: real mouse, keyboard and touch input, persistent profiles with a
// graceful quit (Browser.close, the same as Cmd-Q), viewport screenshots,
// screencast frames for recordings, throttling and tracing.
import { spawn } from "node:child_process"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

export const CHROME =
  process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class Connection {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    this.listeners = new Map()
    ws.onmessage = (e) => {
      const msg = JSON.parse(typeof e.data === "string" ? e.data : e.data.toString())
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`))
        else resolve(msg.result)
      } else if (msg.method) {
        const key = `${msg.sessionId ?? ""}:${msg.method}`
        for (const fn of this.listeners.get(key) ?? []) fn(msg.params)
      }
    }
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
    })
  }
  on(sessionId, method, fn) {
    const key = `${sessionId ?? ""}:${method}`
    if (!this.listeners.has(key)) this.listeners.set(key, new Set())
    this.listeners.get(key).add(fn)
    return () => this.listeners.get(key).delete(fn)
  }
}

const KEYS = {
  Enter: { key: "Enter", code: "Enter", keyCode: 13, text: "\r" },
  Escape: { key: "Escape", code: "Escape", keyCode: 27 },
  Tab: { key: "Tab", code: "Tab", keyCode: 9 },
  Backspace: { key: "Backspace", code: "Backspace", keyCode: 8 },
  Delete: { key: "Delete", code: "Delete", keyCode: 46 },
  ArrowUp: { key: "ArrowUp", code: "ArrowUp", keyCode: 38 },
  ArrowDown: { key: "ArrowDown", code: "ArrowDown", keyCode: 40 },
  ArrowLeft: { key: "ArrowLeft", code: "ArrowLeft", keyCode: 37 },
  ArrowRight: { key: "ArrowRight", code: "ArrowRight", keyCode: 39 },
  Home: { key: "Home", code: "Home", keyCode: 36 },
  End: { key: "End", code: "End", keyCode: 35 },
  Alt: { key: "Alt", code: "AltLeft", keyCode: 18 },
  Control: { key: "Control", code: "ControlLeft", keyCode: 17 },
  Meta: { key: "Meta", code: "MetaLeft", keyCode: 91 },
  Shift: { key: "Shift", code: "ShiftLeft", keyCode: 16 },
  F2: { key: "F2", code: "F2", keyCode: 113 },
  F10: { key: "F10", code: "F10", keyCode: 121 },
  Space: { key: " ", code: "Space", keyCode: 32, text: " " },
  ContextMenu: { key: "ContextMenu", code: "ContextMenu", keyCode: 93 },
}
const MOD = { Alt: 1, Control: 2, Meta: 4, Shift: 8 }

export class Page {
  constructor(conn, sessionId, opts) {
    this.conn = conn
    this.sid = sessionId
    this.opts = opts
    this.mx = 0
    this.my = 0
    this.buttons = 0
  }
  cdp(method, params) {
    return this.conn.send(method, params, this.sid)
  }
  on(method, fn) {
    return this.conn.on(this.sid, method, fn)
  }
  async setup() {
    const { width, height, dpr = 1, mobile = false, reduced, touch } = this.opts
    await this.cdp("Page.enable")
    await this.cdp("Runtime.enable")
    await this.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dpr, mobile })
    if (touch) await this.cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 })
    const features = []
    if (reduced) features.push({ name: "prefers-reduced-motion", value: "reduce" })
    if (features.length) await this.cdp("Emulation.setEmulatedMedia", { features })
    this.on("Runtime.consoleAPICalled", (p) => {
      if (process.env.CDP_CONSOLE || p.type === "error")
        console.log(`[page ${p.type}]`, p.args.map((a) => a.value ?? a.description).join(" "))
    })
    this.on("Runtime.exceptionThrown", (p) =>
      console.log("[page exception]", p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text),
    )
  }
  async goto(url, { settle = 300 } = {}) {
    const loaded = new Promise((r) => {
      const off = this.on("Page.loadEventFired", () => {
        off()
        r()
      })
    })
    await this.cdp("Page.navigate", { url })
    await Promise.race([loaded, sleep(20000)])
    await sleep(settle)
  }
  async eval(expression) {
    const r = await this.cdp("Runtime.evaluate", {
      expression: `Promise.resolve((async()=>(${expression}))()).then((v)=>JSON.stringify(v===undefined?null:v))`,
      awaitPromise: true,
      returnByValue: true,
    })
    if (r.exceptionDetails)
      throw new Error("eval failed: " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text))
    return r.result.value === undefined ? undefined : JSON.parse(r.result.value)
  }
  async waitFor(expression, { timeout = 10000, interval = 50 } = {}) {
    const t0 = Date.now()
    for (;;) {
      let v
      try {
        v = await this.eval(expression)
      } catch {
        v = undefined
      }
      if (v) return v
      if (Date.now() - t0 > timeout) throw new Error(`waitFor timed out: ${expression}`)
      await sleep(interval)
    }
  }
  async mouseEvent(type, x, y, extra = {}) {
    await this.cdp("Input.dispatchMouseEvent", { type, x, y, pointerType: "mouse", ...extra })
  }
  async move(x, y, { steps = 1 } = {}) {
    const x0 = this.mx
    const y0 = this.my
    for (let i = 1; i <= steps; i++) {
      const cx = x0 + ((x - x0) * i) / steps
      const cy = y0 + ((y - y0) * i) / steps
      await this.mouseEvent("mouseMoved", cx, cy, {
        buttons: this.buttons,
        button: this.buttons ? (this.buttons & 2 ? "right" : "left") : "none",
      })
    }
    this.mx = x
    this.my = y
  }
  async down({ button = "left", clickCount = 1, modifiers = 0 } = {}) {
    this.buttons = button === "right" ? 2 : 1
    await this.mouseEvent("mousePressed", this.mx, this.my, { button, clickCount, buttons: this.buttons, modifiers })
  }
  async up({ button = "left", clickCount = 1, modifiers = 0 } = {}) {
    this.buttons = 0
    await this.mouseEvent("mouseReleased", this.mx, this.my, { button, clickCount, buttons: 0, modifiers })
  }
  async click(x, y, { button = "left", modifiers = 0 } = {}) {
    await this.move(x, y)
    await this.down({ button, modifiers })
    await this.up({ button, modifiers })
  }
  async dblclick(x, y) {
    await this.move(x, y)
    await this.down({ clickCount: 1 })
    await this.up({ clickCount: 1 })
    await sleep(60)
    await this.down({ clickCount: 2 })
    await this.up({ clickCount: 2 })
  }
  async drag(x0, y0, x1, y1, { steps = 20, hold = 0, stepDelay = 0 } = {}) {
    await this.move(x0, y0)
    await this.down()
    if (hold) await sleep(hold)
    for (let i = 1; i <= steps; i++) {
      await this.move(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps)
      if (stepDelay) await sleep(stepDelay)
    }
    await this.up()
  }
  async touch(type, points) {
    await this.cdp("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], i) => ({ x, y, id: i })),
    })
  }
  async tap(x, y) {
    await this.touch("touchStart", [[x, y]])
    await this.touch("touchEnd", [])
  }
  async key(name, { modifiers = [] } = {}) {
    const k = KEYS[name] ?? {
      key: name,
      code: name.length === 1 ? `Key${name.toUpperCase()}` : name,
      keyCode: name.toUpperCase().charCodeAt(0),
      text: name,
    }
    const mods = modifiers.reduce((m, n) => m | MOD[n], 0)
    for (const m of modifiers)
      await this.cdp("Input.dispatchKeyEvent", { type: "rawKeyDown", ...KEYS[m], windowsVirtualKeyCode: KEYS[m].keyCode, modifiers: mods })
    const text = mods & (MOD.Control | MOD.Meta | MOD.Alt) ? undefined : k.text
    await this.cdp("Input.dispatchKeyEvent", {
      type: text ? "keyDown" : "rawKeyDown",
      key: k.key,
      code: k.code,
      windowsVirtualKeyCode: k.keyCode,
      text,
      unmodifiedText: text,
      modifiers: mods,
    })
    await this.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: k.key, code: k.code, windowsVirtualKeyCode: k.keyCode, modifiers: mods })
    for (const m of [...modifiers].reverse())
      await this.cdp("Input.dispatchKeyEvent", { type: "keyUp", ...KEYS[m], windowsVirtualKeyCode: KEYS[m].keyCode, modifiers: 0 })
  }
  async type(text, { delay = 15 } = {}) {
    for (const ch of text) {
      if (ch === "\n") await this.key("Enter")
      else {
        await this.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch, unmodifiedText: ch })
        await this.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: ch })
      }
      if (delay) await sleep(delay)
    }
  }
  async shot(path, { full = false, clip } = {}) {
    const r = await this.cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: full, ...(clip ? { clip: { scale: 1, ...clip } } : {}) })
    writeFileSync(path, Buffer.from(r.data, "base64"))
    return path
  }
  // Logical (era screen) point -> client point, via the engine's test hook.
  async screenPoint(x, y) {
    return this.eval(`window.__yd.toClient(${x},${y})`)
  }
  async el(selector) {
    return this.eval(
      `(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,cx:r.x+r.width/2,cy:r.y+r.height/2}})()`,
    )
  }
  async throttle({ cpu = 4, down = 20e6 / 8, up = 20e6 / 8, latency = 40 } = {}) {
    await this.cdp("Emulation.setCPUThrottlingRate", { rate: cpu })
    await this.cdp("Network.enable")
    await this.cdp("Network.emulateNetworkConditions", { offline: false, latency, downloadThroughput: down, uploadThroughput: up })
  }
  async noCache() {
    await this.cdp("Network.enable")
    await this.cdp("Network.setCacheDisabled", { cacheDisabled: true })
  }
  // Records screencast frames to a directory; stop() writes an ffmpeg concat
  // list with the real frame timings.
  async record(dir, { maxWidth = 1440, maxHeight = 900, quality = 80 } = {}) {
    mkdirSync(dir, { recursive: true })
    const frames = []
    const off = this.on("Page.screencastFrame", (p) => {
      const file = join(dir, `f${String(frames.length).padStart(5, "0")}.jpg`)
      writeFileSync(file, Buffer.from(p.data, "base64"))
      frames.push({ file, t: p.metadata.timestamp })
      this.cdp("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {})
    })
    await this.cdp("Page.startScreencast", { format: "jpeg", quality, maxWidth, maxHeight, everyNthFrame: 1 })
    return async () => {
      await this.cdp("Page.stopScreencast")
      off()
      const lines = []
      for (let i = 0; i < frames.length; i++) {
        const d = i + 1 < frames.length ? frames[i + 1].t - frames[i].t : 0.5
        lines.push(`file '${frames[i].file}'`, `duration ${Math.max(0.001, d).toFixed(4)}`)
      }
      if (frames.length) lines.push(`file '${frames[frames.length - 1].file}'`)
      writeFileSync(join(dir, "list.txt"), lines.join("\n"))
      return { frames: frames.length, list: join(dir, "list.txt"), t0: frames[0]?.t }
    }
  }
}

export async function launch(opts = {}) {
  const {
    width = 1440,
    height = 900,
    headless = true,
    profile = join(tmpdir(), `yd-cdp-${process.pid}-${Date.now()}`),
    gpu = !!process.env.GPU,
    args = [],
  } = opts
  // Port 0 lets Chrome pick a free port and write it into the profile. A guessed
  // port can belong to another Chrome on a shared machine, and then this driver
  // would attach to that browser and close it on quit().
  const portFile = join(profile, "DevToolsActivePort")
  rmSync(portFile, { force: true })
  const chrome = spawn(
    CHROME,
    [
      ...(headless ? ["--headless=new"] : []),
      ...(gpu
        ? ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"]
        : process.env.GL
          ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-gl=angle"]
          : ["--disable-gpu"]),
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      `--window-size=${width},${height}`,
      ...args,
      "about:blank",
    ],
    { stdio: "ignore" },
  )
  let version
  for (let i = 0; i < 80; i++) {
    try {
      const port = readFileSync(portFile, "utf8").split("\n")[0]
      version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()
      if (version) break
    } catch {}
    await sleep(250)
  }
  if (!version) {
    chrome.kill()
    throw new Error("chrome did not open its debugging port")
  }
  const ws = new WebSocket(version.webSocketDebuggerUrl)
  await new Promise((r, j) => {
    ws.onopen = r
    ws.onerror = j
  })
  const conn = new Connection(ws)
  const { targetInfos } = await conn.send("Target.getTargets")
  let target = targetInfos.find((t) => t.type === "page")
  if (!target) target = { targetId: (await conn.send("Target.createTarget", { url: "about:blank" })).targetId }
  const { sessionId } = await conn.send("Target.attachToTarget", { targetId: target.targetId, flatten: true })
  const page = new Page(conn, sessionId, { width, height, ...opts })
  await page.setup()
  return {
    page,
    pid: chrome.pid,
    profile,
    conn,
    // Graceful quit, as Cmd-Q would: Chrome flushes storage before exiting.
    async quit() {
      try {
        await Promise.race([conn.send("Browser.close"), sleep(5000)])
      } catch {}
      for (let i = 0; i < 40 && chrome.exitCode === null; i++) await sleep(250)
      if (chrome.exitCode === null) chrome.kill()
    },
    kill() {
      chrome.kill("SIGKILL")
    },
  }
}

export function saveJSON(path, data) {
  writeFileSync(path, JSON.stringify(data, null, 2))
}

// Opens an era route and waits until its desk takes input, pressing the power
// button first when the page asks for a gesture. Returns ms from the press
// (or load) to ready.
export async function boot(page, url, { timeout = 30000, skip = true } = {}) {
  await page.goto(url, { settle: 200 })
  await page.waitFor(`!!(document.querySelector(".yd-power-btn") || (window.__yd && window.__yd.eng))`, { timeout })
  const t0 = Date.now()
  const pw = await page.el(".yd-power-btn")
  if (pw) await page.click(pw.cx, pw.cy)
  if (skip) {
    // Click through the boot once it can be skipped (the first full boot can't).
    const end = Date.now() + timeout
    while (Date.now() < end) {
      if (await page.eval(`!!(window.__yd && window.__yd.readyAt > 0)`)) break
      await sleep(100)
    }
  }
  await page.waitFor(`!!(window.__yd && window.__yd.readyAt > 0)`, { timeout })
  return Date.now() - t0
}
