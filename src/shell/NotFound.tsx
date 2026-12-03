import { useEffect } from "react"
import { buttonVariants } from "@/components/ui/button"
import { Wordmark } from "./Wordmark"
import { linkClick, useLocation } from "./router"

export function NotFound() {
  const { path } = useLocation()
  useEffect(() => {
    document.title = "Not found · Yesterdesk"
  }, [])
  return (
    <div className="yd-wall flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center px-6 py-5 text-[22px]">
        <Wordmark />
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 pb-24">
        <section className="on-paper max-w-md rounded-sm border border-transparent bg-paper p-6 text-ink shadow-paper" aria-labelledby="nf-title">
          <p className="text-[13px] text-ink-muted tabular-nums">404</p>
          <h1 id="nf-title" className="mt-1 font-heading text-[28px] leading-tight font-[680] [font-stretch:118%]">
            Nothing hangs here
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
            There's no exhibit at <code className="font-mono text-[14px] break-all text-ink">{path}</code>. Every era is on the timeline.
          </p>
          <a href="/" onClick={linkClick} className={buttonVariants({ variant: "wall", className: "mt-5" })}>
            Back to the timeline
          </a>
        </section>
      </main>
    </div>
  )
}
