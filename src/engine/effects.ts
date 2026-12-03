// Optional effects (CRT glow, the genie, glass blur) are on by default only
// on capable devices. A device counts as weak when it reports 4 GB of memory
// or less, 4 cores or fewer, asks to save data, or renders WebGL in software
// (or has none).
export interface DeviceReport {
  memory: number | null
  cores: number | null
  saveData: boolean
  webgl: "hardware" | "software" | "none"
  renderer: string | null
  weak: boolean
}

let cached: DeviceReport | null = null

export function deviceReport(): DeviceReport {
  if (cached) return cached
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  const memory = nav.deviceMemory ?? null
  const cores = nav.hardwareConcurrency ?? null
  const saveData = !!nav.connection?.saveData
  let webgl: DeviceReport["webgl"] = "none"
  let renderer: string | null = null
  try {
    const c = document.createElement("canvas")
    const gl = (c.getContext("webgl2") ?? c.getContext("webgl")) as WebGLRenderingContext | null
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info")
      renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER))
      webgl = /swiftshader|llvmpipe|software|basic render/i.test(renderer) ? "software" : "hardware"
      gl.getExtension("WEBGL_lose_context")?.loseContext()
    }
  } catch {
    webgl = "none"
  }
  const weak = (memory !== null && memory <= 4) || (cores !== null && cores <= 4) || saveData || webgl !== "hardware"
  cached = { memory, cores, saveData, webgl, renderer, weak }
  return cached
}

export function effectsOn(setting: "auto" | "on" | "off"): boolean {
  if (setting === "on") return true
  if (setting === "off") return false
  return !deviceReport().weak
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches
}
