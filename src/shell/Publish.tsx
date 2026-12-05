// Desk > Publish a read-only copy: one link per era that anyone can open,
// look around and copy into their own desktop. It says plainly when the
// site's publishing isn't switched on, and what goes before anything does.
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { Collected, Published } from "@/fs/publish"
import { STALE } from "@/lib/copy"
import { isStaleChunk } from "@/lib/stale"

export const PUBLISH_LABEL = "Publish a read-only copy…"

type View =
  | { s: "busy"; label: string }
  | { s: "off"; message: string }
  | { s: "ready"; c: Collected; maxBytes: number; prev?: Published }
  | { s: "too-big"; size: number; maxBytes: number }
  | { s: "published"; p: Published; just: boolean }
  | { s: "error"; title: string; message: string }

const count = (n: number, one: string) => `${n.toLocaleString("en-US")} ${one}${n === 1 ? "" : "s"}`
const kb = (bytes: number) => `${Math.max(1, Math.ceil(bytes / 1024)).toLocaleString("en-US")} KB`
const when = (at: number) => new Date(at).toLocaleString("en-US", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })
const SHOWN = 8

export function usePublish({
  era,
  eraName,
  flush,
  exportAll,
}: {
  era: string
  eraName: string
  /** Save what's open, so the snapshot has it. */
  flush: () => Promise<void>
  /** Desk > Export everything as .zip: the way to share when publishing is off. */
  exportAll: () => void
}) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<View>({ s: "busy", label: "Checking whether publishing is switched on…" })
  const [status, setStatus] = useState("")
  const [copied, setCopied] = useState(false)
  // A step still running when the dialog closes, or opens again, stands down.
  const run = useRef(0)
  const popup = useRef<HTMLDivElement>(null)
  const primary = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!status) return
    const t = setTimeout(() => setStatus(""), 10_000)
    return () => clearTimeout(t)
  }, [status])

  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(t)
  }, [copied])

  // A view's buttons replace the last one's: keep focus inside the dialog.
  useEffect(() => {
    if (!open) return
    const f = requestAnimationFrame(() => {
      const p = popup.current
      if (p && !p.contains(document.activeElement)) (primary.current ?? p).focus()
    })
    return () => cancelAnimationFrame(f)
  }, [open, view])

  const fail = (title: string, e: unknown) => {
    const ours = e instanceof Error && e.name === "BackupError"
    const why = e instanceof Error ? e.message : String(e)
    return { s: "error", title, message: isStaleChunk(e) ? STALE : ours ? why : `Something went wrong: ${why}` } as const
  }

  /** Gather what would go, and ask. */
  async function prepare(n: number, maxBytes: number, prev?: Published) {
    setView({ s: "busy", label: "Gathering what goes…" })
    try {
      await flush()
      const { collectSnapshot, checkSnapshot } = await import("@/fs/publish")
      const c = await collectSnapshot(era)
      if (n !== run.current) return
      if (c.bytes.length > maxBytes) return setView({ s: "too-big", size: c.bytes.length, maxBytes })
      checkSnapshot(c.bytes)
      setView({ s: "ready", c, maxBytes, prev })
    } catch (e) {
      if (n === run.current) setView(fail("Can’t publish this desk", e))
    }
  }

  async function start() {
    const n = ++run.current
    setCopied(false)
    setView({ s: "busy", label: "Checking whether publishing is switched on…" })
    setOpen(true)
    try {
      const p = await import("@/fs/publish")
      void p.retryLeftovers()
      const st = await p.publishingStatus()
      if (n !== run.current) return
      if (!st.on) return setView({ s: "off", message: st.message })
      const prev = await p.publishedFor(era)
      if (n !== run.current) return
      if (prev) setView({ s: "published", p: prev, just: false })
      else await prepare(n, st.maxBytes)
    } catch (e) {
      if (n === run.current) setView(fail("Can’t publish this desk", e))
    }
  }

  async function again(prev: Published) {
    const n = ++run.current
    setView({ s: "busy", label: "Checking whether publishing is switched on…" })
    try {
      const { publishingStatus } = await import("@/fs/publish")
      const st = await publishingStatus()
      if (n !== run.current) return
      if (!st.on) return setView({ s: "off", message: st.message })
      await prepare(n, st.maxBytes, prev)
    } catch (e) {
      if (n === run.current) setView(fail("Can’t publish this desk", e))
    }
  }

  async function publish(c: Collected) {
    const n = ++run.current
    setView({ s: "busy", label: "Publishing…" })
    try {
      const { publishSnapshot } = await import("@/fs/publish")
      const p = await publishSnapshot(c)
      if (n === run.current) setView({ s: "published", p, just: true })
      setStatus("Published a read-only copy of this desk.")
    } catch (e) {
      if (n === run.current) setView(fail("Couldn’t publish this desk", e))
    }
  }

  async function takeItDown() {
    const n = ++run.current
    setView({ s: "busy", label: "Taking it down…" })
    try {
      const { takeDown } = await import("@/fs/publish")
      await takeDown(era)
      if (n !== run.current) return
      setOpen(false)
      setStatus("Took your shared desk down. Its link no longer works.")
    } catch (e) {
      if (n === run.current) setView(fail("Couldn’t take it down", e))
    }
  }

  async function copyLink(url: string, field: HTMLInputElement | null) {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      // No clipboard here: select the link, so a copy shortcut takes it.
      field?.focus()
      field?.select()
    }
  }

  // Each view marks its main control; React clears the last view's first.
  const setPrimary = (el: HTMLElement | null) => {
    primary.current = el
  }
  const field = useRef<HTMLInputElement>(null)

  let title: string
  let body: ReactNode
  let footer: ReactNode
  switch (view.s) {
    case "busy":
      title = `Publish this ${eraName} desk`
      body = <DialogDescription aria-busy="true">{view.label}</DialogDescription>
      footer = (
        <DialogClose ref={setPrimary} render={<Button variant="paper" />}>
          Close
        </DialogClose>
      )
      break
    case "off":
      title = "Publishing isn’t switched on yet"
      body = (
        <>
          <DialogDescription>{view.message}</DialogDescription>
          <p className="text-[15px] leading-relaxed text-ink-muted">
            To share a desk now, use Export everything as .zip and send the file. Import opens it in any browser, with every desk and file it holds.
          </p>
        </>
      )
      footer = (
        <>
          <DialogClose render={<Button variant="paper" />}>Close</DialogClose>
          <Button
            ref={setPrimary}
            variant="wall"
            onClick={() => {
              setOpen(false)
              exportAll()
            }}
          >
            Export everything as .zip
          </Button>
        </>
      )
      break
    case "ready": {
      const { c, maxBytes, prev } = view
      const names = c.paths.map((p) => p.slice(1))
      title = prev ? `Publish this ${eraName} desk again?` : `Publish this ${eraName} desk?`
      body = (
        <>
          <DialogDescription>
            Anyone with its link can look around a read-only copy, open its files and copy it into their own desktop. Nothing they do changes yours.
          </DialogDescription>
          <ul className="grid list-disc gap-1.5 ps-5 text-[15px] leading-relaxed text-ink-muted">
            <li>
              {c.files ? (
                <>
                  It carries {count(c.files, "file")}: everything on the desktop, whatever is open in a window, and the wallpaper. Nothing in the Trash goes.
                </>
              ) : (
                "It carries no files: the desktop is empty and nothing is open. Nothing in the Trash goes."
              )}
            </li>
            <li>Open windows go as they look now, unsaved text included.</li>
            <li>
              {kb(c.bytes.length)} of the {kb(maxBytes)} a shared desk can hold.
            </li>
            {prev ? <li>It replaces the desk you published on {when(prev.at)}, and that link stops working.</li> : null}
          </ul>
          {names.length ? (
            <details className="text-[14px] text-ink-muted">
              <summary className="cursor-default rounded-sm font-[560] text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover">
                The files that go
              </summary>
              <ul className="mt-2 grid gap-0.5 text-[14px] break-all">
                {names.slice(0, SHOWN).map((n) => (
                  <li key={n}>{n}</li>
                ))}
                {names.length > SHOWN ? <li className="font-sans">and {count(names.length - SHOWN, "more file")}</li> : null}
              </ul>
            </details>
          ) : null}
        </>
      )
      footer = (
        <>
          <DialogClose render={<Button variant="paper" />}>Cancel</DialogClose>
          <Button ref={setPrimary} variant="wall" onClick={() => void publish(c)}>
            {prev ? "Publish again" : "Publish"}
          </Button>
        </>
      )
      break
    }
    case "too-big":
      title = "This desk is too big to publish"
      body = (
        <DialogDescription>
          It comes to {kb(view.size)}, and a shared desk can hold {kb(view.maxBytes)}. Pictures take the most room: move some off the desktop or close their windows, then try again.
        </DialogDescription>
      )
      footer = (
        <DialogClose ref={setPrimary} render={<Button variant="wall" />}>
          OK
        </DialogClose>
      )
      break
    case "published": {
      const { p, just } = view
      const url = `${location.origin}${p.url}`
      title = just ? "Your desk is published" : "This desk is published"
      body = (
        <>
          <DialogDescription>
            Anyone with the link can see a read-only copy until you take it down. {just ? "" : `You published it on ${when(p.at)}. `}Changes you make from now on stay here; publish again to share them.
          </DialogDescription>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={field}
              readOnly
              value={url}
              aria-label="Link to the shared desk"
              onFocus={(e) => e.currentTarget.select()}
              className="h-11 min-w-[min(100%,18rem)] flex-1 rounded-sm border border-input bg-paper-sunk px-3 font-mono text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
            />
            <Button ref={setPrimary} variant="paper" onClick={() => void copyLink(url, field.current)}>
              {copied ? "Copied" : "Copy link"}
            </Button>
          </div>
          <p role="status" className="sr-only">
            {copied ? "Link copied" : ""}
          </p>
        </>
      )
      footer = (
        <>
          <Button variant="destructive" onClick={() => void takeItDown()}>
            Take it down
          </Button>
          <Button variant="paper" onClick={() => void again(p)}>
            Publish again
          </Button>
          <DialogClose render={<Button variant="wall" />}>Done</DialogClose>
        </>
      )
      break
    }
    case "error":
      title = view.title
      body = <DialogDescription>{view.message}</DialogDescription>
      footer = (
        <DialogClose ref={setPrimary} render={<Button variant="wall" />}>
          OK
        </DialogClose>
      )
      break
  }

  const element: ReactNode = (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) run.current++
        setOpen(o)
      }}
    >
      {/* The published view is wider so a whole link fits in its field. */}
      <DialogContent ref={popup} className={view.s === "published" ? "w-[min(32rem,calc(100%-2rem))]" : undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4" aria-live="polite">
          {body}
        </div>
        <DialogFooter>{footer}</DialogFooter>
      </DialogContent>
    </Dialog>
  )

  return { start: () => void start(), status, element }
}
