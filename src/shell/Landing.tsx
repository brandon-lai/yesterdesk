// The landing: a gallery wall with the eras hung on one brass rail in date
// order (DESIGN.md). A sleeping screen wakes when you point at it, showing
// your own desk once you have one; click, and it grows into the era.
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { manifests } from "@/engine/registry"
import type { DeskState, PackManifest } from "@/engine/types"
import { AboutDialog } from "./AboutDialog"
import { NOTICE } from "@/lib/copy"
import { EXPORT_LABEL, IMPORT_LABEL, useBackup } from "./Backup"
import { deskStatus, useDesks } from "./desks"
import { plainClick } from "./router"
import { returning, zoomInto, zoomMemory } from "./zoom"
import { Wordmark } from "./Wordmark"

const Preview = lazy(() => import("./Preview"))

/** Start fetching what opening an era needs: the engine and that era's pack. */
function prefetch(m: PackManifest) {
  void import("./EraPage").catch(() => undefined)
  void import("./Preview").catch(() => undefined)
  void m.load().catch(() => undefined)
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches

export function Landing() {
  const [about, setAbout] = useState(false)
  // Bumped by an import, so every exhibit reads its desk again.
  const [version, setVersion] = useState(0)
  const desks = useDesks(version)
  const backup = useBackup({ reopen: () => setVersion((v) => v + 1) })
  const [hovered, setHovered] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const [centred, setCentred] = useState<string | null>(null)
  const lit = hovered ?? focused ?? centred
  const track = useRef<HTMLOListElement>(null)
  const [ends, setEnds] = useState({ overflow: false, start: true, end: true })

  useEffect(() => {
    document.title = "Yesterdesk"
  }, [])

  // Coming back from an era: its exhibit is in view and has focus.
  useLayoutEffect(() => {
    const t = track.current
    const li = zoomMemory.era ? t?.querySelector<HTMLElement>(`[data-exhibit="${zoomMemory.era}"]`) : null
    if (!t || !li) return
    t.scrollLeft = li.offsetLeft - (parseFloat(getComputedStyle(t).scrollPaddingLeft) || 0)
    li.querySelector("a")?.focus({ preventScroll: true })
  }, [])

  useLayoutEffect(() => {
    const t = track.current!
    const update = () =>
      setEnds({
        overflow: t.scrollWidth > t.clientWidth + 1,
        start: t.scrollLeft <= 1,
        end: t.scrollLeft + t.clientWidth >= t.scrollWidth - 1,
      })
    update()
    t.addEventListener("scroll", update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(t)
    return () => {
      t.removeEventListener("scroll", update)
      ro.disconnect()
    }
  }, [])

  // Without hover (phones, tablets), the exhibit in view is the one awake.
  useEffect(() => {
    if (!matchMedia("(hover: none)").matches) return
    const t = track.current!
    const seen = new Map<string, number>()
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set((e.target as HTMLElement).dataset.exhibit!, e.intersectionRatio)
        let best: string | null = null
        let most = 0.6
        for (const [id, r] of seen) if (r > most) [best, most] = [id, r]
        setCentred(best)
      },
      { root: t, threshold: [0, 0.3, 0.6, 0.8, 1] },
    )
    t.querySelectorAll("[data-exhibit]").forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  const step = (dir: 1 | -1) => {
    const t = track.current!
    const li = t.querySelector<HTMLElement>("[data-exhibit]")
    const gap = parseFloat(getComputedStyle(t).columnGap) || 0
    t.scrollBy({ left: dir * ((li?.offsetWidth ?? 300) + gap), behavior: reducedMotion() ? "auto" : "smooth" })
  }

  return (
    <div className="yd-wall flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-4">
        <Wordmark className="text-[22px]" />
        <Button variant="ghost" onClick={() => setAbout(true)}>
          About
        </Button>
      </header>
      <main className="flex-1 pb-6">
        <div className="mx-auto w-full max-w-6xl px-6 pt-4">
          <h1 className="max-w-[26ch] font-heading text-[clamp(30px,4.2vw,44px)] leading-[1.08] font-[680] [font-stretch:118%]">
            Step into the desktops of the 1980s, 90s and 2000s.
          </h1>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <p className="max-w-[58ch] text-[16px] leading-relaxed text-on-wall-muted">
              Each one is a desk of your own. Leave a window open or a note on the desktop, and it's still there when you come back. The files are shared, so a note written on one machine opens on the next.
            </p>
            {ends.overflow ? (
              <div className="ms-auto flex gap-1">
                <Button variant="ghost" size="icon" aria-label="Earlier eras" disabled={ends.start} onClick={() => step(-1)}>
                  <ChevronLeftIcon className="size-5" absoluteStrokeWidth strokeWidth={2} aria-hidden="true" />
                </Button>
                <Button variant="ghost" size="icon" aria-label="Later eras" disabled={ends.end} onClick={() => step(1)}>
                  <ChevronRightIcon className="size-5" absoluteStrokeWidth strokeWidth={2} aria-hidden="true" />
                </Button>
              </div>
            ) : null}
          </div>
        </div>
        <ol ref={track} className="yd-track" aria-label="The eras, oldest first">
          {manifests.map((m) => (
            <Exhibit
              key={`${m.id}:${version}`}
              m={m}
              desk={desks?.[m.id]}
              known={desks !== null}
              lit={lit === m.id}
              onHover={setHovered}
              onFocusChange={setFocused}
            />
          ))}
        </ol>
      </main>
      <footer className="mx-auto w-full max-w-6xl px-6 pb-10">
        <div className="mb-3 flex flex-wrap items-center gap-x-1 gap-y-1">
          <p className="me-2 text-[14px] text-on-wall-muted">Your desks and files stay in this browser.</p>
          <Button variant="ghost" size="sm" className="-ms-1" disabled={backup.busy} onClick={() => void backup.startExport()}>
            {EXPORT_LABEL}
          </Button>
          <Button variant="ghost" size="sm" disabled={backup.busy} onClick={backup.startImport}>
            {IMPORT_LABEL}
          </Button>
          <p role="status" className="basis-full text-[14px] text-on-wall sm:basis-auto sm:ps-2">
            {backup.status}
          </p>
        </div>
        <p className="max-w-[78ch] text-[13px] leading-relaxed text-on-wall-muted">{NOTICE}</p>
      </footer>
      <AboutDialog open={about} onOpenChange={setAbout} />
      {backup.element}
    </div>
  )
}

function Exhibit({
  m,
  desk,
  known,
  lit,
  onHover,
  onFocusChange,
}: {
  m: PackManifest
  desk: DeskState | undefined
  known: boolean
  lit: boolean
  onHover: (id: string | null) => void
  onFocusChange: (id: string | null) => void
}) {
  const screen = useRef<HTMLDivElement>(null)
  // Awake a beat after it's lit, so sweeping the pointer across the wall
  // doesn't start a desk under every exhibit it crosses. The era you just
  // left wakes at once: its desk is what the zoom shrinks back onto.
  const [awake, setAwake] = useState(false)
  useEffect(() => {
    if (!lit) return
    prefetch(m)
    const t = setTimeout(() => setAwake(true), zoomMemory.era === m.id && returning() ? 0 : 120)
    return () => {
      clearTimeout(t)
      setAwake(false)
    }
  }, [lit, m])
  const live = lit && awake && !!desk

  return (
    <li
      data-exhibit={m.id}
      data-lit={lit || undefined}
      className="yd-exhibit group"
      onPointerEnter={(e) => e.pointerType === "mouse" && onHover(m.id)}
      onPointerLeave={(e) => e.pointerType === "mouse" && onHover(null)}
    >
      <div className="yd-ex-box">
        <div ref={screen} className="yd-ex-screen" data-ex-screen="" style={{ aspectRatio: `${m.screen.w} / ${m.screen.h}` }}>
          <img src={m.poster} alt="" width={m.screen.w} height={m.screen.h} decoding="async" draggable={false} />
          {live ? (
            <Suspense fallback={null}>
              <Preview manifest={m} />
            </Suspense>
          ) : null}
        </div>
      </div>
      <div className="yd-ex-rail" aria-hidden="true" />
      <p className="yd-ex-year">{m.year}</p>
      <div className="on-paper yd-placard">
        <h2 className="font-heading text-[19px] leading-tight font-[660] [font-stretch:112%]">
          <a
            href={m.route}
            className="yd-ex-link"
            onFocus={() => onFocusChange(m.id)}
            onBlur={() => onFocusChange(null)}
            onClick={(e) => {
              if (!plainClick(e)) return
              e.preventDefault()
              zoomInto(m.route, m.id, screen.current)
            }}
          >
            {m.name}
          </a>
        </h2>
        <p className="mt-0.5 text-[13px] text-ink-muted">
          {m.maker} · <span className="tabular-nums">{m.screen.w} × {m.screen.h}</span>
        </p>
        <p className="mt-2 text-[14px] leading-snug">{m.blurb}</p>
        <p className="mt-2 min-h-[1lh] text-[13px] text-ink-muted">{known ? deskStatus(desk) : ""}</p>
      </div>
    </li>
  )
}
