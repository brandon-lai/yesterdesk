// Autosave: save about 500 ms after the last change, but never wait more
// than 2 s while changes keep coming (a long drag of many icons), and save at
// once when asked (tab hidden, page hidden, shutdown).
//
// Each save starts its write in the task that asks for it. A page that is
// going away gets no later task, so a save queued behind a slower one would
// be lost with the tab (the render check found exactly that: a picture drawn
// 100 ms before a reload came back blank). Order is the store's job, and
// IndexedDB gives it: read-write transactions over the same store commit in
// the order they were created, so an older state can never land after a
// newer one.
export interface Autosave<T> {
  schedule(value: T): void
  /** Save now; settles once this save and every earlier one have. */
  flush(): Promise<void>
  /** True while a change is waiting to be saved. */
  pending(): boolean
  dispose(): void
}

export interface AutosaveOptions {
  delay?: number
  maxWait?: number
  onSaved?: (at: number) => void
  onError?: (e: unknown) => void
}

export function createAutosave<T>(save: (value: T) => Promise<void>, opts: AutosaveOptions = {}): Autosave<T> {
  const delay = opts.delay ?? 500
  const maxWait = opts.maxWait ?? 2000
  let next: { value: T } | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let firstAt = 0
  let all: Promise<void> = Promise.resolve()
  let disposed = false

  const run = (): Promise<void> => {
    if (timer) clearTimeout(timer)
    timer = null
    if (!next) return all
    const { value } = next
    next = null
    firstAt = 0
    let started: Promise<void>
    try {
      started = save(value)
    } catch (e) {
      started = Promise.reject(e)
    }
    const settled = started.then(
      () => opts.onSaved?.(Date.now()),
      (e) => opts.onError?.(e),
    )
    all = Promise.all([all, settled]).then(() => undefined)
    return all
  }

  return {
    schedule(value) {
      if (disposed) return
      next = { value }
      const now = Date.now()
      if (!firstAt) firstAt = now
      if (timer) clearTimeout(timer)
      const wait = Math.max(0, Math.min(delay, maxWait - (now - firstAt)))
      timer = setTimeout(run, wait)
    },
    flush: run,
    pending: () => next !== null,
    dispose() {
      disposed = true
      if (timer) clearTimeout(timer)
      timer = null
    },
  }
}
