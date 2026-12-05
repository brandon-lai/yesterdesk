// An era's page: the room, a thin strip of the site's own controls, and the
// era's screen. Only this era's desk is mounted; the rest wait in storage.
import { useEffect, useState, useSyncExternalStore } from "react"
import { ArrowLeftIcon, ArrowUpRightIcon, ChevronDownIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Desk, desksSettled, type DeskHandle } from "@/engine/Desk"
import { deviceReport } from "@/engine/effects"
import { unlockAudio } from "@/engine/sound"
import type { DeskSettings, PackManifest } from "@/engine/types"
import { loadArchived, swapArchived } from "@/fs/desks"
import type { PersistState } from "@/fs/persist"
import { STALE, STALE_TITLE } from "@/lib/copy"
import { isStaleChunk, reloadForUpdate, saveBeforeReload } from "@/lib/stale"
import { AboutDialog } from "./AboutDialog"
import { EXPORT_LABEL, IMPORT_LABEL, useBackup } from "./Backup"
import { clearFlash, peekFlash } from "./flash"
import { PUBLISH_LABEL, usePublish } from "./Publish"
import { navigate, plainClick } from "./router"
import { SoundToggle } from "./SoundToggle"
import { useSettings } from "./use-settings"
import { zoomOut } from "./zoom"

const FILL_KEY = "yesterdesk.fill"
const fillListeners = new Set<() => void>()
function readFill() {
  try {
    return localStorage.getItem(FILL_KEY) === "1"
  } catch {
    return false
  }
}
function useFill(): [boolean, (v: boolean) => void] {
  const v = useSyncExternalStore(
    (l) => {
      fillListeners.add(l)
      return () => fillListeners.delete(l)
    },
    readFill,
    () => false,
  )
  return [
    v,
    (next) => {
      try {
        localStorage.setItem(FILL_KEY, next ? "1" : "0")
      } catch {
        // Not remembered in a private window; it still applies now.
      }
      fillListeners.forEach((l) => l())
    },
  ]
}

export default function EraPage({ manifest, fresh }: { manifest: PackManifest; fresh: boolean }) {
  const [session, setSession] = useState({ n: 0, fresh })
  const [mounted, setMounted] = useState(true)
  const [handle, setHandle] = useState<DeskHandle | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [fill, setFill] = useFill()
  const [, setPersist] = useState<PersistState | null>(null)
  const [hasArchive, setHasArchive] = useState(false)
  const [about, setAbout] = useState(false)
  const [confirmFresh, setConfirmFresh] = useState(false)
  // What a copied shared desk brought, said once it has landed here.
  const [flash, setFlashText] = useState(peekFlash)
  useEffect(clearFlash, [])
  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlashText(""), 10_000)
    return () => clearTimeout(t)
  }, [flash])

  useEffect(() => {
    document.title = `${manifest.name} · Yesterdesk`
  }, [manifest])

  // Once the fresh desk exists, drop ?fresh so a reload opens it rather than another.
  useEffect(() => {
    if (handle && fresh) navigate(manifest.route, { replace: true })
  }, [handle, fresh, manifest.route])

  useEffect(() => (handle ? saveBeforeReload(handle.flush) : undefined), [handle])

  // Asked again once the desk is up: ?fresh sets the old desk aside while the
  // desk loads, after this page has mounted.
  const ready = !!handle
  useEffect(() => {
    let live = true
    loadArchived(manifest.id).then(
      (a) => live && setHasArchive(!!a),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [manifest.id, session.n, ready])

  // An import replaces this desk too: put it away first, then open whatever
  // the import left for this era.
  const backup = useBackup({
    flush: async () => {
      await handle?.flush()
    },
    putAway: async () => {
      setMounted(false)
      setHandle(null)
      await desksSettled()
    },
    reopen: () => {
      setSession((s) => ({ n: s.n + 1, fresh: false }))
      setMounted(true)
    },
  })

  const publish = usePublish({
    era: manifest.id,
    eraName: manifest.name,
    flush: async () => {
      await handle?.flush()
    },
    exportAll: () => void backup.startExport(),
  })

  /** Put this desk away and open another: a fresh one, or the one set aside. */
  const replaceDesk = async (how: "fresh" | "restore") => {
    setMounted(false)
    setHandle(null)
    await desksSettled()
    if (how === "restore") await swapArchived(manifest.id)
    setSession((s) => ({ n: s.n + 1, fresh: how === "fresh" }))
    setMounted(true)
  }

  return (
    <div className="flex h-dvh flex-col bg-room text-on-wall [--ring-offset:var(--room)]">
      <header className="relative z-10 flex h-10 shrink-0 items-stretch gap-1 px-1.5 pointer-coarse:h-11" aria-label="Yesterdesk">
        <a
          href="/"
          onClick={(e) => {
            if (!plainClick(e)) return
            e.preventDefault()
            // Leaving saves the desk on the way out, as a shutdown would.
            void handle?.flush()
            zoomOut(manifest.id)
          }}
          className="my-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-sm px-2.5 text-[13px] font-[560] text-on-wall-muted no-underline outline-none hover:text-on-wall focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-room max-sm:min-w-11 pointer-coarse:h-11"
        >
          <ArrowLeftIcon className="size-4" absoluteStrokeWidth strokeWidth={2} aria-hidden="true" />
          {/* On a phone the era's name and year need the room more. */}
          <span className="max-sm:sr-only">Timeline</span>
        </a>
        <span className="my-auto h-4 w-px bg-[var(--hairline-on-room)]" aria-hidden="true" />
        <h1 className="my-auto min-w-0 truncate px-2.5 font-heading text-[14px] font-[640] [font-stretch:112%]">
          {manifest.name} <span className="font-sans font-[450] text-on-wall-muted tabular-nums">{manifest.year}</span>
        </h1>
        <div className="ms-auto flex min-w-0 items-center gap-0.5">
          {/* Below md the header has no room for it, so it hangs under the header
              for the 10 s it lives, over the letterbox; taps go through it. */}
          <p
            role="status"
            className="min-w-0 truncate px-2 text-[13px] text-on-wall-muted max-md:pointer-events-none max-md:absolute max-md:inset-x-0 max-md:top-full max-md:bg-room max-md:px-4 max-md:py-2.5 max-md:text-center max-md:text-pretty max-md:whitespace-normal max-md:empty:hidden"
          >
            {publish.status || backup.status || flash}
          </p>
          {handle ? <SoundToggle handle={handle} /> : null}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="gap-1 ps-3 pe-2" />}>
              Desk
              <ChevronDownIcon absoluteStrokeWidth strokeWidth={2} aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-64">
              {handle ? <SettingsItems handle={handle} /> : null}
              <DropdownMenuCheckboxItem checked={fill} onCheckedChange={(v) => setFill(v)}>
                Fill the window (softer pixels)
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={!handle} onClick={() => handle?.shutDown()}>
                Shut down {manifest.name}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setConfirmFresh(true)}>Start a fresh desk…</DropdownMenuItem>
              <DropdownMenuItem disabled={!hasArchive} onClick={() => void replaceDesk("restore")}>
                Restore previous desk
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={backup.busy} onClick={() => void backup.startExport()}>
                {EXPORT_LABEL}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={backup.busy} onClick={backup.startImport}>
                {IMPORT_LABEL}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!handle} onClick={publish.start}>
                {PUBLISH_LABEL}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setAbout(true)}>About Yesterdesk</DropdownMenuItem>
              {manifest.realThing ? (
                <DropdownMenuLinkItem href={manifest.realThing.url} target="_blank" rel="noreferrer" closeOnClick>
                  Run the real thing at {manifest.realThing.by}
                  <span className="sr-only"> (another site, opens in a new tab)</span>
                  <ArrowUpRightIcon className="ms-auto text-ink-muted group-data-highlighted/dropdown-menu-item:text-on-wall" absoluteStrokeWidth strokeWidth={2} aria-hidden="true" />
                </DropdownMenuLinkItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <main className="yd-era-main relative min-h-0 flex-1" aria-label={`${manifest.name} screen`}>
        {error ? (
          <DeskError
            error={error}
            onRetry={() => {
              setError(null)
              setSession((s) => ({ n: s.n + 1, fresh: false }))
            }}
          />
        ) : mounted ? (
          <Desk
            key={session.n}
            manifest={manifest}
            fresh={session.fresh}
            fill={fill}
            onReady={setHandle}
            onExit={() => zoomOut(manifest.id)}
            onPersist={setPersist}
            onError={setError}
          />
        ) : null}
      </main>
      <AboutDialog open={about} onOpenChange={setAbout} />
      {backup.element}
      {publish.element}
      <Dialog open={confirmFresh} onOpenChange={setConfirmFresh}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start a fresh {manifest.name} desk?</DialogTitle>
            <DialogDescription>
              This desk is set aside, and Restore previous desk brings it back. Only one desk is kept aside, so an older one is replaced. Your files are shared by every era and stay as they are.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="paper" />}>Keep this desk</DialogClose>
            <Button
              variant="wall"
              onClick={() => {
                setConfirmFresh(false)
                void replaceDesk("fresh")
              }}
            >
              Start fresh
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SettingsItems({ handle }: { handle: DeskHandle }) {
  const [settings, set] = useSettings(handle)
  const weak = deviceReport().weak
  const genie = handle.eng.pack.behaviour.minimizeAnimation === "genie"
  return (
    <>
      <DropdownMenuCheckboxItem
        checked={settings.sound}
        onCheckedChange={(v) => {
          unlockAudio()
          set("sound", v)
        }}
      >
        Sound
      </DropdownMenuCheckboxItem>
      <DropdownMenuCheckboxItem checked={settings.skipBoot} onCheckedChange={(v) => set("skipBoot", v)}>
        Skip the startup screens
      </DropdownMenuCheckboxItem>
      <DropdownMenuSeparator />
      <DropdownMenuRadioGroup value={settings.effects} onValueChange={(v) => set("effects", v as DeskSettings["effects"])}>
        <DropdownMenuLabel>Effects (CRT glow{genie ? ", genie" : ""})</DropdownMenuLabel>
        <DropdownMenuRadioItem value="auto">Automatic ({weak ? "off" : "on"} on this device)</DropdownMenuRadioItem>
        <DropdownMenuRadioItem value="on">On</DropdownMenuRadioItem>
        <DropdownMenuRadioItem value="off">Off</DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
      <DropdownMenuSeparator />
    </>
  )
}

function DeskError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const stale = isStaleChunk(error)
  useEffect(() => {
    if (stale) reloadForUpdate()
  }, [stale])
  return (
    <div className="flex h-full items-center justify-center p-6">
      <section role="alert" className="on-paper max-w-md rounded-sm border border-transparent bg-paper p-6 text-ink shadow-paper">
        <h2 className="font-heading text-[20px] font-[660] [font-stretch:112%]">{stale ? STALE_TITLE : "Couldn’t open your desk"}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
          {stale ? STALE : "This browser wouldn’t let Yesterdesk read its storage. A private window, or storage turned off for this site, can do this."}
        </p>
        {stale ? null : <p className="mt-2 font-mono text-[13px] break-words text-ink-muted">{error.message}</p>}
        <Button variant="wall" className="mt-4" onClick={stale ? () => location.reload() : onRetry}>
          {stale ? "Reload the page" : "Try again"}
        </Button>
      </section>
    </div>
  )
}
