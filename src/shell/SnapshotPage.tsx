// /s/<id>: someone's published desk, running read-only on its own volume.
// Nothing here reads or writes this browser's storage until the visitor
// chooses Copy into my desktop. With publishing switched off, every id
// answers with the server's plain refusal, shown here as it is.
import { useEffect, useMemo, useState } from "react"
import { ArrowLeftIcon, ArrowUpRightIcon, ChevronDownIcon } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLinkItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Desk, type DeskHandle, type SharedDesk } from "@/engine/Desk"
import { manifests } from "@/engine/registry"
import type { DeskState, PackManifest } from "@/engine/types"
import type { Copied, Fetched, Snapshot } from "@/fs/publish"
import { AboutDialog } from "./AboutDialog"
import { setFlash } from "./flash"
import { linkClick, navigate } from "./router"
import { SoundToggle } from "./SoundToggle"
import { Wordmark } from "./Wordmark"

type Answer = { state: "loading" } | Fetched

const REPO = "https://github.com/brandon-lai/yesterdesk"
const SOUND_KEY = "yesterdesk.shared-sound"

/** Sound on shared desks is the visitor's choice, kept apart from their own desks'. */
function sharedSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== "0"
  } catch {
    return true
  }
}
function rememberSound(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "1" : "0")
  } catch {
    // Not remembered in a private window; it still applies now.
  }
}

/** The publisher's desk with the visitor's settings: their sound, effects for
 *  their device, and the era's quick boot rather than its first-time one. */
function asVisitor(d: DeskState): DeskState {
  return { ...d, settings: { ...d.settings, sound: sharedSound(), effects: "auto", skipBoot: false }, boots: Math.max(1, d.boots) }
}

const count = (n: number, one: string) => `${n.toLocaleString("en-US")} ${one}${n === 1 ? "" : "s"}`

function copiedMessage(r: Copied): string {
  const parts = [`Copied the shared desk here, with ${count(r.files, "new file")}`]
  const renamed = Object.keys(r.renamed).length
  if (renamed) parts.push(`${renamed} renamed so none of yours was replaced`)
  if (r.skipped) parts.push(`${count(r.skipped, "file")} you already had`)
  return `${parts.join("; ")}.${r.setAside ? " Restore previous desk brings your old desk back." : ""}`
}

export default function SnapshotPage({ id }: { id: string }) {
  const [answer, setAnswer] = useState<Answer>({ state: "loading" })
  useEffect(() => {
    document.title = "Shared desk · Yesterdesk"
    let live = true
    import("@/fs/publish")
      .then((p) => p.fetchShared(id))
      .then(
        (a) => live && setAnswer(a),
        () => live && setAnswer({ state: "error", message: "This page couldn’t load. Check the connection and try again." }),
      )
    return () => {
      live = false
    }
  }, [id])

  const manifest = answer.state === "ok" ? manifests.find((m) => m.id === answer.snap.desk.era) : undefined
  if (answer.state === "ok" && manifest) return <SharedView id={id} snap={answer.snap} manifest={manifest} />

  const title =
    answer.state === "missing" ? "No desk is shared here" : answer.state === "loading" ? "Opening a shared desk…" : "This shared desk can’t open"
  const message =
    answer.state === "off" || answer.state === "error"
      ? answer.message
      : answer.state === "missing"
        ? "The link may be mistyped, or its owner took the desk down."
        : answer.state === "ok"
          ? "It comes from an era this site doesn’t have."
          : ""
  return (
    <div className="yd-wall flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center px-6 py-5 text-[22px]">
        <Wordmark />
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 pb-24">
        <section className="on-paper max-w-md rounded-sm border border-transparent bg-paper p-6 text-ink shadow-paper" aria-live="polite" aria-busy={answer.state === "loading"}>
          <h1 className="font-heading text-[26px] leading-tight font-[680] [font-stretch:118%]">{title}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">{message}</p>
          <a href="/" onClick={linkClick} className={buttonVariants({ variant: "wall", className: "mt-5" })}>
            Go to the timeline
          </a>
        </section>
      </main>
    </div>
  )
}

function SharedView({ id, snap, manifest }: { id: string; snap: Snapshot; manifest: PackManifest }) {
  const [handle, setHandle] = useState<DeskHandle | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [about, setAbout] = useState(false)
  // Made once: a new object would open the desk again.
  const shared = useMemo<SharedDesk>(() => ({ state: asVisitor(snap.desk), folders: snap.folders, files: snap.files }), [snap])
  const report = `${REPO}/issues/new?${new URLSearchParams({
    title: `Shared desk ${id} needs a look`,
    body: `Shared desk: ${location.origin}/s/${id}\n\nWhat’s wrong with it:\n`,
  })}`

  useEffect(() => {
    document.title = `Shared ${manifest.name} desk · Yesterdesk`
  }, [manifest])

  useEffect(
    () =>
      handle?.eng.desk.subscribe((s, p) => {
        if (s.settings.sound !== p.settings.sound) rememberSound(s.settings.sound)
      }),
    [handle],
  )

  async function copy() {
    setConfirm(false)
    setBusy(true)
    try {
      const { copySnapshot } = await import("@/fs/publish")
      const r = await copySnapshot(snap)
      setFlash(copiedMessage(r))
      navigate(manifest.route)
    } catch (e) {
      setFailure(e instanceof Error && e.name === "BackupError" ? e.message : `Something went wrong: ${e instanceof Error ? e.message : String(e)}`)
      setBusy(false)
    }
  }

  return (
    <div className="flex h-dvh flex-col bg-room text-on-wall [--ring-offset:var(--room)]">
      <header className="flex h-10 shrink-0 items-stretch gap-1 px-1.5 pointer-coarse:h-11" aria-label="Yesterdesk">
        <a
          href="/"
          onClick={linkClick}
          className="my-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-sm px-2.5 text-[13px] font-[560] text-on-wall-muted no-underline outline-none hover:text-on-wall focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-room max-sm:min-w-11 pointer-coarse:h-11"
        >
          <ArrowLeftIcon className="size-4" absoluteStrokeWidth strokeWidth={2} aria-hidden="true" />
          {/* On a phone the heading needs the room more: "read-only" must show. */}
          <span className="max-sm:sr-only">Timeline</span>
        </a>
        <span className="my-auto h-4 w-px bg-[var(--hairline-on-room)]" aria-hidden="true" />
        <h1 className="my-auto min-w-0 truncate px-2.5 font-heading text-[14px] font-[640] [font-stretch:112%] max-sm:flex max-sm:flex-col max-sm:leading-[1.15]">
          <span className="truncate">{manifest.name}</span>{" "}
          <span className="truncate font-sans font-[450] text-on-wall-muted max-sm:text-[12px]">
            <span className="max-sm:sr-only">shared desk, </span>read-only
          </span>
        </h1>
        <div className="ms-auto flex shrink-0 items-center gap-0.5">
          <p role="status" className="sr-only">
            {busy ? "Copying the shared desk…" : ""}
          </p>
          {handle ? <SoundToggle handle={handle} /> : null}
          <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirm(true)}>
            {busy ? "Copying…" : (
              // One inline run, so the button's flex gap can't widen the space.
              <span>
                Copy<span className="max-sm:sr-only"> into my desktop</span>
              </span>
            )}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="gap-1 ps-3 pe-2" />}>
              Desk
              <ChevronDownIcon absoluteStrokeWidth strokeWidth={2} aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-60">
              <DropdownMenuItem disabled={busy} onClick={() => setConfirm(true)}>
                Copy into my desktop…
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!handle} onClick={() => handle?.shutDown()}>
                Shut down {manifest.name}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLinkItem href={report} target="_blank" rel="noreferrer" closeOnClick>
                Report this desk
                <span className="sr-only"> (on GitHub, opens in a new tab)</span>
                <ArrowUpRightIcon className="ms-auto text-ink-muted group-data-highlighted/dropdown-menu-item:text-on-wall" absoluteStrokeWidth strokeWidth={2} aria-hidden="true" />
              </DropdownMenuLinkItem>
              <DropdownMenuItem onClick={() => setAbout(true)}>About Yesterdesk</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <main className="yd-era-main relative min-h-0 flex-1" aria-label={`Shared ${manifest.name} screen`}>
        <Desk manifest={manifest} shared={shared} onReady={setHandle} onExit={() => navigate("/")} />
      </main>
      <AboutDialog open={about} onOpenChange={setAbout} />
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Copy this desk into your {manifest.name}?</DialogTitle>
            <DialogDescription>
              {snap.files.length ? `${snap.files.length === 1 ? "Its one file joins" : `Its ${count(snap.files.length, "file")} join`} your own, and none of yours is replaced: a name that’s taken gets a number. ` : ""}Its desk becomes your{" "}
              {manifest.name} desk. If you already have one, it’s set aside, and Restore previous desk in the Desk menu brings it back.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="paper" />}>Cancel</DialogClose>
            <Button variant="wall" onClick={() => void copy()}>
              Copy into my desktop
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={failure !== null} onOpenChange={(o) => !o && setFailure(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Couldn’t copy this desk</DialogTitle>
            <DialogDescription>{failure}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="wall" />}>OK</DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
