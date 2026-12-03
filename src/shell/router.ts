// A small history router: the site has five kinds of page, and a routing
// library would cost more than it saves.
import { useSyncExternalStore, type MouseEvent } from "react"

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

if (typeof window !== "undefined") window.addEventListener("popstate", notify)

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

const snap = () => location.pathname + location.search

export function useLocation(): { path: string; params: URLSearchParams } {
  const href = useSyncExternalStore(subscribe, snap, snap)
  const q = href.indexOf("?")
  const path = (q < 0 ? href : href.slice(0, q)).replace(/\/+$/, "") || "/"
  return { path, params: new URLSearchParams(q < 0 ? "" : href.slice(q)) }
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (to === snap()) return
  history[opts.replace ? "replaceState" : "pushState"](null, "", to)
  notify()
}

/** An anchor's onClick that navigates in-page but leaves modified clicks to the browser. */
export function linkClick(e: MouseEvent<HTMLAnchorElement>) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const a = e.currentTarget
  if (a.target && a.target !== "_self") return
  const url = new URL(a.href)
  if (url.origin !== location.origin) return
  e.preventDefault()
  navigate(url.pathname + url.search)
}
