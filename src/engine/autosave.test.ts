import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createAutosave } from "./autosave"

describe("autosave debounce", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it("saves 500 ms after the last change, once", async () => {
    const saved: number[] = []
    const a = createAutosave(async (v: number) => void saved.push(v))
    a.schedule(1)
    await vi.advanceTimersByTimeAsync(300)
    a.schedule(2)
    await vi.advanceTimersByTimeAsync(499)
    expect(saved).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(saved).toEqual([2])
    await vi.advanceTimersByTimeAsync(5000)
    expect(saved).toEqual([2])
  })

  it("never waits more than 2 s while changes keep coming", async () => {
    const saved: number[] = []
    const a = createAutosave(async (v: number) => void saved.push(v))
    for (let i = 0; i < 30; i++) {
      a.schedule(i)
      await vi.advanceTimersByTimeAsync(100)
    }
    // 3 s of changes 100 ms apart: saved at 2 s, and again 2 s after that run's first change.
    expect(saved.length).toBeGreaterThanOrEqual(1)
    expect(saved[0]).toBe(19)
  })

  it("flush saves at once (tab hidden, shutdown)", async () => {
    const saved: string[] = []
    const a = createAutosave(async (v: string) => void saved.push(v))
    a.schedule("x")
    expect(a.pending()).toBe(true)
    await a.flush()
    expect(saved).toEqual(["x"])
    expect(a.pending()).toBe(false)
    await vi.advanceTimersByTimeAsync(1000)
    expect(saved).toEqual(["x"])
  })

  it("starts each save at once, even while an earlier one is slow, and flush waits for both", async () => {
    // A page that is going away gets no later task: a save queued behind a
    // slow one would never start. IndexedDB keeps them in order.
    const started: number[] = []
    const landed: number[] = []
    const a = createAutosave(async (v: number) => {
      started.push(v)
      if (v === 1) await new Promise((r) => setTimeout(r, 1000))
      landed.push(v)
    })
    a.schedule(1)
    const first = a.flush()
    a.schedule(2)
    let done = false
    const second = a.flush().then(() => void (done = true))
    expect(started).toEqual([1, 2])
    await vi.advanceTimersByTimeAsync(500)
    expect(landed).toEqual([2])
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(500)
    await Promise.all([first, second])
    expect(done).toBe(true)
  })

  it("a failed save reports and doesn't block the next one", async () => {
    const errors: unknown[] = []
    const saved: number[] = []
    let fail = true
    const a = createAutosave(
      async (v: number) => {
        if (fail) {
          fail = false
          throw new Error("quota")
        }
        saved.push(v)
      },
      { onError: (e) => errors.push(e) },
    )
    a.schedule(1)
    await a.flush()
    a.schedule(2)
    await a.flush()
    expect(errors).toHaveLength(1)
    expect(saved).toEqual([2])
  })
})
