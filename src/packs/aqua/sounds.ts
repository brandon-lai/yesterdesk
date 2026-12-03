// Mac OS X era sounds, composed here with Web Audio in the character of the
// early 2000s: glassy, airy, with a long reverb tail. None reproduces a real
// system sound. The startup is not a struck chord: a soft pad swells in and a
// rising arpeggio of glass tones of our own floats over it. Alerts are a
// single glass tap, minimize and restore are filtered-air whooshes that
// follow the genie, and emptying the Trash crumples paper.
import { noise, notes, reverb, type Note } from "../../engine/sound"
import type { SoundEvent, SoundRecipe } from "../../engine/types"

/** Detuned sine pairs: a soft, wide pad. */
const pad = (fs: number[], t: number, d: number, gain: number, attack: number, release: number): Note[] =>
  fs.flatMap((f) => [
    { t, d, f, gain, attack, release, detune: -6 },
    { t: t + 0.02, d, f, type: "triangle" as const, gain: gain * 0.6, attack, release, detune: 7 },
  ])

/** A struck glass: a pitched tone with two inharmonic partials that die fast. */
const glass = (t: number, f: number, gain: number, ring = 1.2): Note[] => [
  { t, d: ring, f, gain, attack: 0.002, release: ring * 0.92 },
  { t, d: ring * 0.45, f: f * 2.76, gain: gain * 0.28, attack: 0.002, release: ring * 0.4 },
  { t, d: ring * 0.2, f: f * 5.4, gain: gain * 0.12, attack: 0.001, release: ring * 0.18 },
]

/** Air through a moving band: the genie's whoosh. */
function whoosh(ctx: BaseAudioContext, t: number, d: number, from: number, to: number, gain: number, out: AudioNode = ctx.destination) {
  const len = Math.max(1, Math.ceil(d * ctx.sampleRate))
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  let seed = 98765
  for (let i = 0; i < len; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    const x = i / len
    data[i] = (seed / 0x3fffffff - 1) * Math.sin(Math.PI * Math.min(1, x * 1.15)) ** 1.5
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  const f = ctx.createBiquadFilter()
  f.type = "bandpass"
  f.Q.value = 1.6
  f.frequency.setValueAtTime(from, t)
  f.frequency.exponentialRampToValueAtTime(to, t + d)
  const g = ctx.createGain()
  g.gain.value = gain
  src.connect(f).connect(g).connect(out)
  src.start(t)
}

/** Paper scrunched by hand: clustered crackles that thin out. */
function crumple(ctx: BaseAudioContext, t: number, d: number, count: number, seed: number, gain: number) {
  let s = seed
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < count; i++) {
    const at = t + d * Math.pow(i / count, 1.4) + rnd() * 0.015
    noise(ctx, at, 0.018 + rnd() * 0.05, { freq: 900 + rnd() * 4200, q: 0.9 + rnd() * 1.6, gain: gain * (0.5 + rnd() * 0.5) })
  }
}

const sounds: Partial<Record<SoundEvent, SoundRecipe>> = {
  startup: {
    duration: 5,
    render(ctx) {
      const rv = reverb(ctx, 2.8, 0.55)
      // E-flat lydian: an open, unresolved colour rather than a major triad.
      notes(ctx, pad([155.56, 233.08, 293.66, 349.23, 440], 0, 4.4, 0.035, 1.4, 2.4), rv.input)
      notes(ctx, [{ t: 0, d: 4.2, f: 77.78, gain: 0.12, attack: 1.2, release: 2.2 }], rv.input)
      const rise = [466.16, 587.33, 698.46, 880, 932.33, 1174.66]
      notes(
        ctx,
        rise.flatMap((f, i) => glass(0.55 + i * 0.16, f, 0.07 - i * 0.004, 2.4)),
        rv.input,
      )
    },
  },
  shutdown: {
    duration: 3.2,
    render(ctx) {
      const rv = reverb(ctx, 2.2, 0.5)
      notes(
        ctx,
        [440, 349.23, 293.66, 233.08].flatMap((f, i) => [
          { t: i * 0.18, d: 2.6 - i * 0.18, f, to: f * 0.94, gain: 0.04, attack: 0.25, release: 1.8 },
          { t: i * 0.18 + 0.02, d: 2.6 - i * 0.18, f, to: f * 0.94, type: "triangle" as const, gain: 0.025, attack: 0.25, release: 1.8, detune: 8 },
        ]),
        rv.input,
      )
    },
  },
  alert: {
    duration: 1.1,
    render(ctx) {
      const rv = reverb(ctx, 0.9, 0.25)
      notes(ctx, glass(0, 1567.98, 0.2, 0.95), rv.input)
    },
  },
  error: {
    duration: 0.8,
    render(ctx) {
      const lp = ctx.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 1600
      lp.connect(ctx.destination)
      notes(
        ctx,
        [
          { t: 0, d: 0.16, f: 523.25, type: "triangle", gain: 0.2, attack: 0.004, release: 0.1 },
          { t: 0.15, d: 0.5, f: 415.3, type: "triangle", gain: 0.2, attack: 0.004, release: 0.42 },
          { t: 0.15, d: 0.3, f: 207.65, gain: 0.12, attack: 0.004, release: 0.25 },
        ],
        lp,
      )
    },
  },
  click: {
    duration: 0.05,
    render(ctx) {
      noise(ctx, 0, 0.012, { freq: 3800, q: 2, gain: 0.12 })
    },
  },
  minimize: {
    duration: 0.6,
    render(ctx) {
      whoosh(ctx, 0, 0.52, 2600, 520, 0.42)
    },
  },
  restore: {
    duration: 0.6,
    render(ctx) {
      whoosh(ctx, 0, 0.48, 520, 2600, 0.4)
    },
  },
  trash: {
    duration: 0.45,
    render(ctx) {
      crumple(ctx, 0, 0.3, 9, 11, 0.16)
      noise(ctx, 0.3, 0.08, { freq: 220, q: 0.7, type: "lowpass", gain: 0.28 })
    },
  },
  "empty-trash": {
    duration: 1.1,
    render(ctx) {
      crumple(ctx, 0, 0.85, 34, 5, 0.32)
    },
  },
  win: {
    duration: 2.2,
    render(ctx) {
      const rv = reverb(ctx, 1.6, 0.4)
      notes(ctx, [698.46, 880, 1046.5, 1396.91].flatMap((f, i) => glass(i * 0.1, f, 0.09, 1.6)), rv.input)
    },
  },
  lose: {
    duration: 1.4,
    render(ctx) {
      const rv = reverb(ctx, 1.2, 0.35)
      notes(
        ctx,
        [
          { t: 0, d: 0.5, f: 392, type: "triangle", gain: 0.14, release: 0.4 },
          { t: 0.22, d: 0.9, f: 311.13, to: 293.66, type: "triangle", gain: 0.14, release: 0.8 },
        ],
        rv.input,
      )
    },
  },
}

export default sounds
