// A small history router: the site has five kinds of page, and a routing
// library would cost more than it saves.
import { useSyncExternalStore, type MouseEvent } from "react"
import { loadFresh } from "@/lib/stale"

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
  // A replace only tidies this page's address, so it never needs the new build.
  if (!opts.replace && loadFresh()) return location.assign(to)
  history[opts.replace ? "replaceState" : "pushState"](null, "", to)
  notify()
}

/** True for a plain click on a same-site link: the page handles it. A modified
 *  click (new tab, new window, download) is left to the browser. */
export function plainClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false
  const a = e.currentTarget
  if (a.target && a.target !== "_self") return false
  return new URL(a.href).origin === location.origin
}

/** An anchor's onClick that navigates in-page but leaves modified clicks to the browser. */
export function linkClick(e: MouseEvent<HTMLAnchorElement>) {
  if (!plainClick(e)) return
  e.preventDefault()
  const url = new URL(e.currentTarget.href)
  navigate(url.pathname + url.search)
}
