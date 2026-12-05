// Export and import: the same two commands in every era's Desk menu and at
// the foot of the landing. The zip code loads only when one is used.
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { STALE } from "@/lib/copy"
import { isStaleChunk } from "@/lib/stale"

export const EXPORT_LABEL = "Export everything as .zip"
export const IMPORT_LABEL = "Import from a .zip…"

interface Picked {
  name: string
  bytes: Uint8Array
  summary: string
}

const count = (n: number, one: string) => `${n.toLocaleString("en-US")} ${one}${n === 1 ? "" : "s"}`

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = name
  a.rel = "noopener"
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function useBackup({
  flush,
  putAway,
  reopen,
}: {
  /** Save what's open, so the export has it. */
  flush?: () => Promise<void>
  /** Put this page's desk away before an import replaces it. */
  putAway?: () => Promise<void>
  /** Open again on whatever is there now. */
  reopen?: () => void
} = {}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  // Kept after the dialog closes, so its words don't vanish mid-fade.
  const [picked, setPicked] = useState<Picked | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [failure, setFailure] = useState<{ title: string; message: string } | null>(null)
  const [failed, setFailed] = useState(false)

  // A finished export or import says so for a while, then makes room.
  useEffect(() => {
    if (!status || status.endsWith("…")) return
    const t = setTimeout(() => setStatus(""), 10_000)
    return () => clearTimeout(t)
  }, [status])

  const fail = (title: string, e: unknown, after = "") => {
    const isOurs = e instanceof Error && e.name === "BackupError"
    const why = e instanceof Error ? e.message : String(e)
    setFailure({ title, message: isStaleChunk(e) ? STALE : `${isOurs ? why : `Something went wrong: ${why}`}${after}` })
    setFailed(true)
  }

  async function startExport() {
    if (busy) return
    setBusy(true)
    setStatus("Exporting…")
    try {
      await flush?.()
      const { exportBackup } = await import("@/fs/backup")
      const r = await exportBackup()
      download(r.blob, r.name)
      setStatus(`Exported ${r.name}, with ${count(r.desks, "desk")} and ${count(r.files, "file")}.`)
    } catch (e) {
      setStatus("")
      fail("Couldn’t export", e)
    } finally {
      setBusy(false)
    }
  }

  async function onPick(file: File) {
    setBusy(true)
    try {
      const { checkBackup, describeBackup } = await import("@/fs/backup")
      const bytes = new Uint8Array(await file.arrayBuffer())
      const backup = checkBackup(bytes)
      setPicked({ name: file.name, bytes, summary: describeBackup(backup) })
      setConfirming(true)
    } catch (e) {
      fail(`Couldn’t import ${file.name}`, e)
    } finally {
      setBusy(false)
    }
  }

  async function confirmImport() {
    const p = picked
    if (!p) return
    setConfirming(false)
    setBusy(true)
    setStatus("Importing…")
    try {
      await putAway?.()
      const { importBackup } = await import("@/fs/backup")
      await importBackup(p.bytes)
      setStatus(`Imported ${p.name}.`)
    } catch (e) {
      setStatus("")
      // A BackupError comes before the first change; anything else came after
      // the journal was written, and the next desk to open finishes the job.
      if (e instanceof Error && e.name === "BackupError") fail(`Couldn’t import ${p.name}`, e)
      else fail("The import didn’t finish", e, " Yesterdesk will try again the next time a desk opens.")
    } finally {
      setBusy(false)
      setPicked(null)
      reopen?.()
    }
  }

  const element: ReactNode = (
    <>
      <input
        ref={input}
        id="yd-import-file"
        type="file"
        accept=".zip,application/zip"
        hidden
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0]
          e.currentTarget.value = ""
          if (f) void onPick(f)
        }}
      />
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Replace everything in this browser?</DialogTitle>
            <DialogDescription>
              {picked?.name} holds {picked?.summary}. Importing it replaces every desk and file here, in every era. To keep what’s here, cancel and export it first.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="paper" />}>Cancel</DialogClose>
            <Button variant="destructive" onClick={() => void confirmImport()}>
              Replace everything
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={failed} onOpenChange={setFailed}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{failure?.title}</DialogTitle>
            <DialogDescription>{failure?.message}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="wall" />}>OK</DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )

  return { startExport, startImport: () => input.current?.click(), busy, status, element }
}
