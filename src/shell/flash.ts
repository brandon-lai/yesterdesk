// One sentence carried to the next page, said where the visitor lands: what
// copying a shared desk did, shown in the era's bar once it opens.
let pending = ""

export function setFlash(s: string) {
  pending = s
}

/** Reads without clearing, so it's safe in a render (StrictMode calls it twice). */
export function peekFlash(): string {
  return pending
}

export function clearFlash() {
  pending = ""
}
