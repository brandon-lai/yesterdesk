// Windows 3.1 era sounds, composed here with Web Audio in the thin, bright
// voice of an early sound card: square and triangle waves, short decays, a
// touch of room. None reproduces a real system sound's melody: the startup is
// a rising figure of our own over a held fifth, the exit a two-step fall.
import { notes, noise, reverb, type Note } from "../../engine/sound"
import type { SoundEvent, SoundRecipe } from "../../engine/types"

/** A plucked square-wave note softened by a triangle an octave down. */
const pluck = (t: number, f: number, d: number, gain: number): Note[] => [
  { t, d, f, type: "square", gain, attack: 0.004, release: d * 0.9 },
  { t, d: d * 1.2, f: f / 2, type: "triangle", gain: gain * 1.6, attack: 0.004, release: d },
]

const sounds: Partial<Record<SoundEvent, SoundRecipe>> = {
  startup: {
    duration: 2.6,
    render(ctx) {
      const rv = reverb(ctx, 1.4, 0.3)
      const lp = ctx.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 3200
      lp.connect(rv.input)
      notes(
        ctx,
        [
          ...pluck(0, 392, 0.22, 0.035),
          ...pluck(0.12, 493.88, 0.22, 0.035),
          ...pluck(0.24, 587.33, 0.22, 0.035),
          ...pluck(0.36, 739.99, 0.3, 0.035),
          ...pluck(0.6, 880, 1.6, 0.04),
          { t: 0.6, d: 1.7, f: 220, type: "triangle", gain: 0.09, attack: 0.02, release: 1.4 },
          { t: 0.6, d: 1.7, f: 329.63, type: "triangle", gain: 0.06, attack: 0.02, release: 1.4 },
        ],
        lp,
      )
    },
  },
  shutdown: {
    duration: 1.8,
    render(ctx) {
      const rv = reverb(ctx, 1.2, 0.3)
      notes(ctx, [...pluck(0, 659.25, 0.3, 0.04), ...pluck(0.22, 493.88, 0.3, 0.04), ...pluck(0.44, 329.63, 1.1, 0.045)], rv.input)
    },
  },
  alert: {
    duration: 0.7,
    render(ctx) {
      notes(ctx, [
        { t: 0, d: 0.65, f: 1567.98, gain: 0.18, attack: 0.002, release: 0.6 },
        { t: 0, d: 0.3, f: 3135.96, gain: 0.04, attack: 0.002, release: 0.25 },
      ])
    },
  },
  error: {
    duration: 0.6,
    render(ctx) {
      notes(ctx, [
        ...[261.63, 311.13, 369.99].map((f) => ({ t: 0, d: 0.45, f, type: "square" as const, gain: 0.03, attack: 0.003, release: 0.4 })),
        { t: 0, d: 0.3, f: 130.81, type: "triangle" as const, gain: 0.16, attack: 0.002, release: 0.26 },
      ])
    },
  },
  "empty-trash": {
    duration: 0.6,
    render(ctx) {
      for (let i = 0; i < 8; i++) noise(ctx, i * 0.06, 0.05, { freq: 900 + i * 260, q: 2, gain: 0.25 })
    },
  },
}

export default sounds
