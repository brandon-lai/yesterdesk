// Autosave: save about 500 ms after the last change, but never wait more
// than 2 s while changes keep coming (a long drag of many icons), and save at
// once when asked (tab hidden, page hidden, shutdown). Saves run one at a
// time, in order, so an older state can never land after a newer one.
export interface Autosave<T> {
  schedule(value: T): void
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
  let chain: Promise<void> = Promise.resolve()
  let disposed = false

  const run = (): Promise<void> => {
    if (timer) clearTimeout(timer)
    timer = null
    if (!next) return chain
    const { value } = next
    next = null
    firstAt = 0
    chain = chain
      .then(() => save(value))
      .then(
        () => opts.onSaved?.(Date.now()),
        (e) => opts.onError?.(e),
      )
    return chain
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
