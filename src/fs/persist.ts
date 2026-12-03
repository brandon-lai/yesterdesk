// Asking the browser to keep our storage. Chrome decides on its own from how
// much the site is used; Firefox asks the visitor. Either way the answer is
// remembered here, and a refusal shows a nudge toward Export.
export type PersistState = "granted" | "denied" | "unsupported"

const KEY = "yesterdesk.persist"

export async function persistState(): Promise<PersistState> {
  if (typeof navigator === "undefined" || !navigator.storage?.persisted) return "unsupported"
  try {
    return (await navigator.storage.persisted()) ? "granted" : "denied"
  } catch {
    return "unsupported"
  }
}

let asked: Promise<PersistState> | null = null

/** Ask once per page, from inside a gesture where possible. */
export function requestPersist(): Promise<PersistState> {
  asked ??= (async () => {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) return "unsupported" as const
    try {
      const ok = (await navigator.storage.persisted()) || (await navigator.storage.persist())
      const r: PersistState = ok ? "granted" : "denied"
      try {
        localStorage.setItem(KEY, r)
      } catch {
        // Private windows may refuse localStorage; the answer just isn't remembered.
      }
      return r
    } catch {
      return "unsupported" as const
    }
  })()
  return asked
}

export function lastPersistAnswer(): PersistState | null {
  try {
    return (localStorage.getItem(KEY) as PersistState | null) ?? null
  } catch {
    return null
  }
}
