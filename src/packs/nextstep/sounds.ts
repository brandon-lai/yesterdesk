// NeXTSTEP era sounds, composed here with Web Audio in the clean voice of the
// era's 16-bit DSP machines: pure sines, soft attacks, a little hall. None
// reproduces a real system sound: the startup is a slow open chord of our
// own, the alerts are struck and plucked tones, and the shutdown folds the
// startup's chord down a step.
import { notes, noise, reverb, type Note } from "../../engine/sound"
import type { SoundEvent, SoundRecipe } from "../../engine/types"

/** A bell-like tone: a sine with a quiet partial a twelfth above. */
const bell = (t: number, f: number, d: number, gain: number): Note[] => [
  { t, d, f, gain, attack: 0.006, release: d * 0.95 },
  { t, d: d * 0.5, f: f * 3, gain: gain * 0.12, attack: 0.003, release: d * 0.45 },
]

const sounds: Partial<Record<SoundEvent, SoundRecipe>> = {
  startup: {
    duration: 3.4,
    render(ctx) {
      const rv = reverb(ctx, 2.2, 0.35)
      notes(
        ctx,
        [
          // A low fifth swells in, then an open chord blooms over it note by note.
          { t: 0, d: 2.9, f: 98, gain: 0.08, attack: 0.5, release: 1.6 },
          { t: 0, d: 2.9, f: 146.83, gain: 0.06, attack: 0.5, release: 1.6, detune: 4 },
          ...bell(0.35, 293.66, 2.4, 0.06),
          ...bell(0.55, 440, 2.2, 0.05),
          ...bell(0.75, 554.37, 2.0, 0.045),
          ...bell(0.95, 659.25, 1.9, 0.045),
        ],
        rv.input,
      )
    },
  },
  shutdown: {
    duration: 2.4,
    render(ctx) {
      const rv = reverb(ctx, 1.8, 0.35)
      notes(ctx, [...bell(0, 659.25, 0.8, 0.05), ...bell(0.25, 554.37, 0.8, 0.05), ...bell(0.5, 440, 1.6, 0.055), { t: 0.5, d: 1.7, f: 110, gain: 0.08, attack: 0.08, release: 1.4 }], rv.input)
    },
  },
  alert: {
    duration: 0.5,
    render(ctx) {
      // A struck wooden block: a falling sine and a click of noise.
      notes(ctx, [
        { t: 0, d: 0.28, f: 880, to: 620, gain: 0.22, attack: 0.001, release: 0.26 },
        { t: 0, d: 0.12, f: 1760, gain: 0.05, attack: 0.001, release: 0.1 },
      ])
      noise(ctx, 0, 0.02, { freq: 2400, q: 1.5, gain: 0.12 })
    },
  },
  error: {
    duration: 0.6,
    render(ctx) {
      // Two dull low knocks.
      notes(ctx, [
        { t: 0, d: 0.18, f: 196, to: 150, type: "triangle", gain: 0.3, attack: 0.001, release: 0.16 },
        { t: 0.16, d: 0.3, f: 174.61, to: 130, type: "triangle", gain: 0.3, attack: 0.001, release: 0.28 },
      ])
    },
  },
  "empty-trash": {
    duration: 0.7,
    render(ctx) {
      // Paper crushed into the Recycler.
      for (let i = 0; i < 9; i++) noise(ctx, i * 0.055 + (i % 3) * 0.012, 0.045, { freq: 1400 + ((i * 7) % 5) * 380, q: 1.2, gain: 0.22 })
    },
  },
}

export default sounds
