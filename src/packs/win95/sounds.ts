// Windows 95 era sounds, composed here with Web Audio. None of them
// reproduces a real system sound's melody: the startup is a slow-swelling
// pad with a falling bell figure of our own, the "ding" a single bell tone,
// the error a soft minor stab.
import { noise, notes, reverb, type Note } from "../../engine/sound"
import type { SoundEvent, SoundRecipe } from "../../engine/types"

const pad = (fs: number[], t: number, d: number, gain: number, attack: number, release: number): Note[] =>
  fs.flatMap((f) => [
    { t, d, f, type: "sawtooth" as const, gain, attack, release, detune: -7 },
    { t: t + 0.03, d, f, type: "sawtooth" as const, gain, attack, release, detune: 6 },
  ])

const sweep = (ctx: BaseAudioContext, out: AudioNode, from: number, peak: number, at: number, end: number, dur: number) => {
  const lp = ctx.createBiquadFilter()
  lp.type = "lowpass"
  lp.Q.value = 0.7
  lp.frequency.setValueAtTime(from, 0)
  lp.frequency.linearRampToValueAtTime(peak, at)
  lp.frequency.linearRampToValueAtTime(end, dur)
  lp.connect(out)
  return lp
}

const sounds: Partial<Record<SoundEvent, SoundRecipe>> = {
  startup: {
    duration: 5.2,
    render(ctx) {
      const rv = reverb(ctx, 2.6, 0.5)
      const lp = sweep(ctx, rv.input, 500, 3400, 1.7, 1200, 4.8)
      notes(ctx, pad([138.59, 207.65, 261.63, 349.23, 415.3], 0, 4.7, 0.03, 1.2, 2.3), lp)
      notes(ctx, [{ t: 0, d: 4.6, f: 69.3, gain: 0.13, attack: 0.9, release: 2.2 }], rv.input)
      notes(
        ctx,
        [
          { t: 1.05, d: 2.0, f: 1396.9, gain: 0.07, release: 1.6 },
          { t: 1.4, d: 2.0, f: 1046.5, gain: 0.07, release: 1.6 },
          { t: 1.75, d: 2.2, f: 1244.5, gain: 0.06, release: 1.8 },
          { t: 2.5, d: 2.5, f: 1661.2, gain: 0.045, release: 2.1 },
        ],
        rv.input,
      )
    },
  },
  shutdown: {
    duration: 3.4,
    render(ctx) {
      const rv = reverb(ctx, 2.2, 0.45)
      const lp = sweep(ctx, rv.input, 2600, 1800, 0.6, 400, 3)
      notes(ctx, pad([155.56, 233.08, 277.18, 369.99], 0, 2.9, 0.03, 0.25, 1.8), lp)
      notes(
        ctx,
        [
          { t: 0.05, d: 1.4, f: 1244.5, gain: 0.07, release: 1.1 },
          { t: 0.4, d: 1.4, f: 932.3, gain: 0.07, release: 1.1 },
          { t: 0.75, d: 1.9, f: 739.99, gain: 0.07, release: 1.6 },
        ],
        rv.input,
      )
    },
  },
  alert: {
    duration: 1,
    render(ctx) {
      notes(ctx, [
        { t: 0, d: 0.95, f: 1318.5, gain: 0.22, attack: 0.003, release: 0.9 },
        { t: 0, d: 0.45, f: 2637, gain: 0.05, attack: 0.003, release: 0.4 },
        { t: 0, d: 0.25, f: 3627, gain: 0.025, attack: 0.002, release: 0.22 },
      ])
    },
  },
  error: {
    duration: 0.8,
    render(ctx) {
      notes(ctx, [
        ...[392, 466.16, 587.33].map((f) => ({ t: 0, d: 0.6, f, type: "triangle" as const, gain: 0.11, attack: 0.004, release: 0.55 })),
        { t: 0, d: 0.3, f: 98, gain: 0.2, attack: 0.002, release: 0.26 },
      ])
    },
  },
  "empty-trash": {
    duration: 0.9,
    render(ctx) {
      let s = 7
      const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
      for (let i = 0; i < 16; i++) noise(ctx, i * 0.042 + rnd() * 0.02, 0.05 + rnd() * 0.04, { freq: 1400 + rnd() * 3200, q: 1.5, gain: 0.3 })
    },
  },
}

export default sounds
