// Mac System 1 era sounds, composed here with Web Audio in the character of
// a one-voice 1984 speaker: square waves through a small, boxy filter. None
// reproduces a real sound. The startup is a two-note rise of our own, the
// beep a doubled blip (the era's beep was a single tone), and the shutdown
// the thump and fading whine of a small CRT going dark.
import { noise, notes } from "../../engine/sound"
import type { SoundEvent, SoundRecipe } from "../../engine/types"

/** The compact speaker: a band-limited box around the square wave's edges. */
function speaker(ctx: BaseAudioContext): AudioNode {
  const hp = ctx.createBiquadFilter()
  hp.type = "highpass"
  hp.frequency.value = 220
  const lp = ctx.createBiquadFilter()
  lp.type = "lowpass"
  lp.frequency.value = 3200
  lp.Q.value = 0.9
  hp.connect(lp).connect(ctx.destination)
  return hp
}

const sounds: Partial<Record<SoundEvent, SoundRecipe>> = {
  startup: {
    duration: 1.5,
    render(ctx) {
      const out = speaker(ctx)
      notes(
        ctx,
        [
          { t: 0, d: 0.16, f: 587.33, type: "square", gain: 0.09, attack: 0.004, release: 0.08 },
          { t: 0.15, d: 1.25, f: 880, type: "square", gain: 0.08, attack: 0.004, release: 1.1 },
          { t: 0.15, d: 1.25, f: 1760, type: "triangle", gain: 0.035, attack: 0.004, release: 1.0 },
        ],
        out,
      )
    },
  },
  shutdown: {
    duration: 1.4,
    render(ctx) {
      noise(ctx, 0, 0.09, { freq: 140, q: 0.8, type: "lowpass", gain: 0.5 })
      notes(ctx, [{ t: 0.02, d: 1.3, f: 15700, to: 9000, gain: 0.012, attack: 0.002, release: 1.2 }])
    },
  },
  alert: {
    duration: 0.3,
    render(ctx) {
      const out = speaker(ctx)
      notes(
        ctx,
        [
          { t: 0, d: 0.08, f: 1046.5, type: "square", gain: 0.08, attack: 0.002, release: 0.02 },
          { t: 0.11, d: 0.12, f: 1046.5, type: "square", gain: 0.08, attack: 0.002, release: 0.05 },
        ],
        out,
      )
    },
  },
  error: {
    duration: 0.35,
    render(ctx) {
      const out = speaker(ctx)
      notes(
        ctx,
        [
          { t: 0, d: 0.1, f: 392, type: "square", gain: 0.09, attack: 0.002, release: 0.03 },
          { t: 0.13, d: 0.16, f: 349.23, type: "square", gain: 0.09, attack: 0.002, release: 0.08 },
        ],
        out,
      )
    },
  },
}

export default sounds
