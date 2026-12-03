import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { manifests } from "@/engine/registry"
import type { DeskState, PackManifest } from "@/engine/types"
import { AboutDialog } from "./AboutDialog"
import { NOTICE } from "@/lib/copy"
import { deskStatus, useDesks } from "./desks"
import { linkClick } from "./router"
import { Wordmark } from "./Wordmark"

export function Landing() {
  const [about, setAbout] = useState(false)
  const desks = useDesks()
  useEffect(() => {
    document.title = "Yesterdesk"
  }, [])
  return (
    <div className="yd-wall flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-4">
        <Wordmark className="text-[22px]" />
        <Button variant="ghost" onClick={() => setAbout(true)}>
          About
        </Button>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pt-6 pb-16">
        <h1 className="max-w-[20ch] font-heading text-[clamp(30px,4.2vw,44px)] leading-[1.08] font-[680] [font-stretch:118%]">
          Step into the desktops of the 1980s, 90s and 2000s.
        </h1>
        <p className="mt-4 max-w-[58ch] text-[16px] leading-relaxed text-on-wall-muted">
          Each one is a desk of your own. Leave a window open or a note on the desktop, and it's still there when you come back. The files are shared, so a note written on one machine opens on the next.
        </p>
        <ol className="mt-12 flex flex-col gap-10" aria-label="Eras">
          {manifests.map((m) => (
            <Exhibit key={m.id} m={m} desk={desks?.[m.id]} known={desks !== null} />
          ))}
        </ol>
      </main>
      <footer className="mx-auto w-full max-w-6xl px-6 pb-10">
        <p className="max-w-[78ch] text-[13px] leading-relaxed text-on-wall-muted">{NOTICE}</p>
      </footer>
      <AboutDialog open={about} onOpenChange={setAbout} />
    </div>
  )
}

function Exhibit({ m, desk, known }: { m: PackManifest; desk: DeskState | undefined; known: boolean }) {
  return (
    <li>
      <a
        href={m.route}
        onClick={linkClick}
        className="group flex flex-col items-start gap-4 rounded-sm text-on-wall no-underline outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-wall sm:flex-row sm:items-center sm:gap-6"
      >
        <span
          aria-hidden="true"
          className="relative block w-48 shrink-0 overflow-hidden rounded-[2px] shadow-[inset_0_0_0_1px_var(--room)]"
          style={{ aspectRatio: `${m.screen.w} / ${m.screen.h}`, background: m.swatch.desktop }}
        >
          <span className="absolute inset-x-0 bottom-0 block h-[9%]" style={{ background: m.swatch.chrome }} />
        </span>
        <span className="on-paper block max-w-md rounded-sm border border-transparent bg-paper px-4 py-3 text-ink shadow-paper">
          <span className="block font-heading text-[19px] leading-tight font-[660] [font-stretch:112%] group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
            {m.name}
          </span>
          <span className="mt-0.5 block text-[13px] text-ink-muted tabular-nums">
            {m.maker}, {m.year}
          </span>
          <span className="mt-2 block text-[14px] leading-snug">{m.blurb}</span>
          <span className="mt-2 block min-h-[1lh] text-[13px] text-ink-muted">{known ? deskStatus(desk) : ""}</span>
        </span>
      </a>
    </li>
  )
}
