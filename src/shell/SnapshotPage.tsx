// /s/<id>: a published, read-only desk. Publishing needs a server store that
// isn't switched on yet, so in production every id answers with the API's
// plain refusal, shown here as it is.
import { useEffect, useState } from "react"
import { buttonVariants } from "@/components/ui/button"
import { linkClick } from "./router"
import { Wordmark } from "./Wordmark"

type Answer = { state: "loading" } | { state: "off"; message: string } | { state: "missing" } | { state: "error"; message: string }

export default function SnapshotPage({ id }: { id: string }) {
  const [answer, setAnswer] = useState<Answer>({ state: "loading" })
  useEffect(() => {
    document.title = "Shared desk · Yesterdesk"
    let live = true
    fetch(`/api/snapshots/${encodeURIComponent(id)}`, { headers: { accept: "application/json" } })
      .then(async (r) => {
        const body = (await r.json().catch(() => ({}))) as { message?: string }
        if (!live) return
        if (r.status === 503) setAnswer({ state: "off", message: body.message ?? "Publishing isn't switched on for this site yet." })
        else if (r.status === 404) setAnswer({ state: "missing" })
        else setAnswer({ state: "error", message: body.message ?? `The server answered ${r.status}.` })
      })
      .catch(() => live && setAnswer({ state: "error", message: "The snapshot server couldn't be reached." }))
    return () => {
      live = false
    }
  }, [id])
  return (
    <div className="yd-wall flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center px-6 py-5 text-[22px]">
        <Wordmark />
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 pb-24">
        <section className="on-paper max-w-md rounded-sm border border-transparent bg-paper p-6 text-ink shadow-paper" aria-live="polite">
          <h1 className="font-heading text-[26px] leading-tight font-[680] [font-stretch:118%]">
            {answer.state === "missing" ? "No desk was shared here" : answer.state === "loading" ? "Opening a shared desk…" : "This shared desk can't open"}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
            {answer.state === "off" || answer.state === "error"
              ? answer.message
              : answer.state === "missing"
                ? "The link may be mistyped, or its owner took the desk down."
                : ""}
          </p>
          <a href="/" onClick={linkClick} className={buttonVariants({ variant: "wall", className: "mt-5" })}>
            Go to the timeline
          </a>
        </section>
      </main>
    </div>
  )
}
