// The last line of defence: a render error anywhere would otherwise unmount
// the whole page and leave it blank. Desks save on every change, so reloading
// loses nothing that was saved.
import { Component, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { STALE, STALE_TITLE } from "@/lib/copy"
import { isStaleChunk, reloadForUpdate } from "@/lib/stale"
import { Wordmark } from "./Wordmark"

export class Crash extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    console.error("Yesterdesk crashed", error)
    if (isStaleChunk(error)) reloadForUpdate()
  }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const stale = isStaleChunk(error)
    return (
      <div className="yd-wall flex min-h-dvh flex-col">
        <header className="mx-auto flex w-full max-w-6xl items-center px-6 py-5 text-[22px]">
          <Wordmark />
        </header>
        <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 pb-24">
          <section role="alert" className="on-paper max-w-md rounded-sm border border-transparent bg-paper p-6 text-ink shadow-paper" aria-labelledby="crash-title">
            <h1 id="crash-title" className="font-heading text-[28px] leading-tight font-[680] [font-stretch:118%]">
              {stale ? STALE_TITLE : "Something on this page broke"}
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
              {stale ? STALE : "Everything saves as you go, so reloading brings it all back."}
            </p>
            {stale ? null : <p className="mt-2 font-mono text-[13px] break-words text-ink-muted">{error.message}</p>}
            <Button variant="wall" className="mt-5" onClick={() => location.reload()}>
              Reload the page
            </Button>
          </section>
        </main>
      </div>
    )
  }
}
