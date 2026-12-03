// Sound: every era's sounds are recipes composed with Web Audio, rendered
// once into buffers the first time they play. Nothing plays before a user
// gesture; the context is created or resumed inside one.
import type { SoundEvent, SoundRecipe } from "./types"

type Ctor = typeof AudioContext
const AC: Ctor | undefined =
  typeof window !== "undefined" ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext) : undefined

let shared: AudioContext | null = null

/** Create or resume the audio context. Call from a click, tap or key press. */
export function unlockAudio(): AudioContext | null {
  if (!AC) return null
  try {
    shared ??= new AC({ latencyHint: "interactive" })
    if (shared.state === "suspended") void shared.resume()
  } catch {
    return null
  }
  return shared
}

/** True once the page has had a user gesture (sound may start). */
export function hasGesture(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
  return ua ? ua.hasBeenActive : shared?.state === "running"
}

if (typeof window !== "undefined") {
  // The first gesture anywhere unlocks audio for the rest of the visit.
  const once = () => {
    unlockAudio()
    window.removeEventListener("pointerdown", once, true)
    window.removeEventListener("keydown", once, true)
  }
  window.addEventListener("pointerdown", once, true)
  window.addEventListener("keydown", once, true)
}

export class SoundPlayer {
  private buffers = new Map<SoundEvent, Promise<AudioBuffer | null>>()
  private recipes: Partial<Record<SoundEvent, SoundRecipe>>
  muted: boolean
  /** Every play request, for the sound checks. */
  log: { event: SoundEvent; at: number; played: boolean }[] = []

  constructor(recipes: Partial<Record<SoundEvent, SoundRecipe>>, muted: boolean) {
    this.recipes = recipes
    this.muted = muted
  }

  private render(e: SoundEvent): Promise<AudioBuffer | null> {
    let p = this.buffers.get(e)
    if (p) return p
    const r = this.recipes[e]
    if (!r || typeof OfflineAudioContext === "undefined") return Promise.resolve(null)
    const rate = 44100
    p = (async () => {
      try {
        const off = new OfflineAudioContext(2, Math.ceil(r.duration * rate), rate)
        r.render(off)
        return await off.startRendering()
      } catch {
        return null
      }
    })()
    this.buffers.set(e, p)
    return p
  }

  /** Render a sound ahead of time (the startup sound, during the boot). */
  prepare(...events: SoundEvent[]) {
    for (const e of events) void this.render(e)
  }

  async play(e: SoundEvent, opts: { volume?: number } = {}): Promise<number> {
    const ctx = shared
    const now = performance.now()
    // The same sound asked for twice at once (a re-run effect, a key and a
    // click on one action) plays once, rather than stacking into a phased double.
    const twice = this.log.some((l) => l.event === e && l.played && now - l.at < 80)
    const ok = !twice && !this.muted && !!ctx && ctx.state === "running" && !!this.recipes[e]
    this.log.push({ event: e, at: now, played: ok })
    if (!ok) return 0
    const buf = await this.render(e)
    if (!buf || this.muted) return 0
    const src = ctx!.createBufferSource()
    src.buffer = buf
    const g = ctx!.createGain()
    g.gain.value = opts.volume ?? 0.8
    src.connect(g).connect(ctx!.destination)
    src.start()
    return buf.duration
  }
}

/* ---------------- Helpers packs use to compose their sounds ---------------- */

export interface Note {
  /** Start, seconds */
  t: number
  /** Length, seconds */
  d: number
  /** Frequency, Hz */
  f: number
  type?: OscillatorType
  gain?: number
  /** Glide to this frequency over the note */
  to?: number
  attack?: number
  release?: number
  detune?: number
}

/** Schedule notes on an offline context, each with a short attack and release envelope. */
export function notes(ctx: BaseAudioContext, list: Note[], out: AudioNode = ctx.destination) {
  for (const n of list) {
    const o = ctx.createOscillator()
    o.type = n.type ?? "sine"
    o.frequency.setValueAtTime(n.f, n.t)
    if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, n.t + n.d)
    if (n.detune) o.detune.value = n.detune
    const g = ctx.createGain()
    const peak = n.gain ?? 0.3
    const a = n.attack ?? 0.008
    const r = n.release ?? Math.min(0.2, n.d * 0.5)
    g.gain.setValueAtTime(0, n.t)
    g.gain.linearRampToValueAtTime(peak, n.t + a)
    g.gain.setValueAtTime(peak, Math.max(n.t + a, n.t + n.d - r))
    g.gain.exponentialRampToValueAtTime(0.0001, n.t + n.d)
    o.connect(g).connect(out)
    o.start(n.t)
    o.stop(n.t + n.d + 0.02)
  }
}

/** A burst of filtered noise: clicks, the disk drive, the trash. */
export function noise(ctx: BaseAudioContext, t: number, d: number, opts: { gain?: number; freq?: number; q?: number; type?: BiquadFilterType } = {}, out: AudioNode = ctx.destination) {
  const len = Math.max(1, Math.ceil(d * ctx.sampleRate))
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  let seed = 1234567
  for (let i = 0; i < len; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    data[i] = (seed / 0x3fffffff - 1) * (1 - i / len)
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  const f = ctx.createBiquadFilter()
  f.type = opts.type ?? "bandpass"
  f.frequency.value = opts.freq ?? 2000
  f.Q.value = opts.q ?? 1
  const g = ctx.createGain()
  g.gain.value = opts.gain ?? 0.3
  src.connect(f).connect(g).connect(out)
  src.start(t)
}

/** A simple reverb send: a decaying noise impulse. */
export function reverb(ctx: BaseAudioContext, seconds = 1.6, wet = 0.3): { input: AudioNode } {
  const len = Math.ceil(seconds * ctx.sampleRate)
  const ir = ctx.createBuffer(2, len, ctx.sampleRate)
  let seed = 42
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c)
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      d[i] = (seed / 0x3fffffff - 1) * Math.pow(1 - i / len, 2.5)
    }
  }
  const input = ctx.createGain()
  const conv = ctx.createConvolver()
  conv.buffer = ir
  const wetG = ctx.createGain()
  wetG.gain.value = wet
  const dry = ctx.createGain()
  dry.gain.value = 1
  input.connect(dry).connect(ctx.destination)
  input.connect(conv).connect(wetG).connect(ctx.destination)
  return { input }
}
