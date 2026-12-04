// Windows XP era sounds, composed here with Web Audio in the character of
// 2001: warm pads, soft mallets, a little air on top. None reproduces a real
// system sound, and none carries a melody: the startup is two chords that
// bloom and settle under a shimmer, the shutdown one chord that falls away,
// and the alerts are single soft strikes.
import { noise, notes, reverb, type Note } from "../../engine/sound"
import type { SoundEvent, SoundRecipe } from "../../engine/types"

/** A warm pad: detuned saw-ish triangles and sines, swelling in. */
const pad = (fs: number[], t: number, d: number, gain: number, attack: number, release: number): Note[] =>
  fs.flatMap((f) => [
    { t, d, f, gain, attack, release, detune: -5 },
    { t: t + 0.015, d, f, type: "triangle" as const, gain: gain * 0.55, attack, release, detune: 6 },
  ])

/** A soft mallet: a sine with a quick, quiet overtone. */
const mallet = (t: number, f: number, gain: number, ring = 0.9): Note[] => [
  { t, d: ring, f, gain, attack: 0.004, release: ring * 0.9 },
  { t, d: ring * 0.3, f: f * 4, gain: gain * 0.12, attack: 0.002, release: ring * 0.26 },
]

/** Air on top: high, narrow noise bands that glint and fade. */
function shimmer(ctx: BaseAudioContext, t: number, d: number, count: number, seed: number, gain: number, out: AudioNode) {
  let s = seed
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < count; i++) {
    const at = t + rnd() * d
    noise(ctx, at, 0.35 + rnd() * 0.6, { freq: 5200 + rnd() * 4200, q: 14 + rnd() * 10, gain: gain * (0.4 + rnd() * 0.6) }, out)
  }
}

/** Paper scrunched by hand: clustered crackles that thin out. */
function crumple(ctx: BaseAudioContext, t: number, d: number, count: number, seed: number, gain: number) {
  let s = seed
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < count; i++) {
    const at = t + d * Math.pow(i / count, 1.3) + rnd() * 0.015
    noise(ctx, at, 0.016 + rnd() * 0.045, { freq: 800 + rnd() * 4000, q: 0.9 + rnd() * 1.4, gain: gain * (0.5 + rnd() * 0.5) })
  }
}

const sounds: Partial<Record<SoundEvent, SoundRecipe>> = {
  startup: {
    duration: 4.6,
    render(ctx) {
      const rv = reverb(ctx, 2.4, 0.5)
      // Two chords, held together rather than played as a tune: A-flat with
      // an added ninth, then the same voicing lifted onto D-flat.
      notes(ctx, pad([207.65, 261.63, 311.13, 466.16], 0, 2.2, 0.032, 0.5, 0.9), rv.input)
      notes(ctx, pad([138.59, 277.18, 349.23, 415.3, 523.25], 1.15, 3.3, 0.03, 0.45, 2.2), rv.input)
      notes(
        ctx,
        [
          { t: 0, d: 2.2, f: 103.83, gain: 0.1, attack: 0.4, release: 0.8 },
          { t: 1.15, d: 3.3, f: 69.3, gain: 0.11, attack: 0.4, release: 2.2 },
        ],
        rv.input,
      )
      shimmer(ctx, 0.9, 2.2, 16, 7, 0.05, rv.input)
    },
  },
  shutdown: {
    duration: 3,
    render(ctx) {
      const rv = reverb(ctx, 2, 0.45)
      // One chord that sinks a little as it fades.
      notes(
        ctx,
        [174.61, 220, 261.63, 329.63].flatMap((f) => [
          { t: 0, d: 2.6, f, to: f * 0.96, gain: 0.04, attack: 0.18, release: 2 },
          { t: 0.02, d: 2.6, f, to: f * 0.96, type: "triangle" as const, gain: 0.022, attack: 0.18, release: 2, detune: 7 },
        ]),
        rv.input,
      )
      notes(ctx, [{ t: 0, d: 2.4, f: 87.31, to: 82.41, gain: 0.1, attack: 0.2, release: 2 }], rv.input)
    },
  },
  alert: {
    duration: 1,
    render(ctx) {
      const rv = reverb(ctx, 0.8, 0.22)
      notes(ctx, [...mallet(0, 1046.5, 0.16, 0.8), ...mallet(0, 1568, 0.05, 0.6)], rv.input)
    },
  },
  error: {
    duration: 0.9,
    render(ctx) {
      const rv = reverb(ctx, 0.7, 0.2)
      notes(ctx, [...mallet(0, 349.23, 0.2, 0.25), ...mallet(0.12, 233.08, 0.22, 0.65)], rv.input)
    },
  },
  click: {
    duration: 0.05,
    render(ctx) {
      noise(ctx, 0, 0.01, { freq: 3000, q: 1.6, gain: 0.1 })
    },
  },
  "empty-trash": {
    duration: 1,
    render(ctx) {
      crumple(ctx, 0, 0.8, 30, 9, 0.3)
    },
  },
  win: {
    duration: 1.6,
    render(ctx) {
      const rv = reverb(ctx, 1.2, 0.35)
      notes(ctx, [523.25, 659.25, 783.99].flatMap((f, i) => mallet(i * 0.09, f, 0.12, 1.1)), rv.input)
    },
  },
  lose: {
    duration: 1.2,
    render(ctx) {
      const rv = reverb(ctx, 1, 0.3)
      notes(ctx, [{ t: 0, d: 0.9, f: 196, to: 146.83, type: "triangle", gain: 0.16, attack: 0.01, release: 0.7 }], rv.input)
      noise(ctx, 0, 0.25, { freq: 180, q: 0.8, type: "lowpass", gain: 0.3 })
    },
  },
}

export default sounds
