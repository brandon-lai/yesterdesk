// About: every era's About box says the same three things in its own chrome.
// This is an unofficial recreation, not affiliated with the companies that
// made these systems; the credits say where every picture, sound and font
// came from; and this browser is keeping your desk, and for how long (the
// period box listed the memory free, so this one lists the storage used).
import { useEffect, useRef, useState } from "react"
import { useEngine, useFitWindow, useWinId } from "../../engine/react"
import { Button, dialogKeys } from "../../engine/controls"
import type { AboutOptions } from "../../engine/app-options"
import { persistState, type PersistState } from "../../fs/persist"
import { CREDITS_URL, NOTICE } from "../../lib/copy"

const LABELS: Required<NonNullable<AboutOptions["labels"]>> = {
  ok: "OK",
  credits: "&Credits...",
  storage: "Storage in use: {kb} KB",
  kept: "This browser keeps your files until you delete them.",
  mayClear: "This browser may clear your files if it runs short of space. Export a copy from the Desk menu above the screen to be safe.",
}

export default function AboutApp() {
  const eng = useEngine()
  const id = useWinId()
  const o = (eng.pack.apps.about?.options ?? {}) as AboutOptions
  const L = { ...LABELS, ...o.labels }
  const { manifest } = eng
  const ref = useRef<HTMLDivElement>(null)
  const bannerRef = useRef<HTMLDivElement>(null)
  const [usage, setUsage] = useState<number | null>(null)
  const [kept, setKept] = useState<PersistState | null>(null)
  const [banner, setBanner] = useState("")
  useFitWindow(ref, { center: "screen" })

  useEffect(() => {
    let live = true
    navigator.storage
      ?.estimate?.()
      .then((e) => live && setUsage(e.usage ?? null))
      .catch(() => {})
    void persistState().then((s) => live && setKept(s))
    const el = bannerRef.current
    if (o.banner && el) void o.banner.css(el.clientWidth, o.banner.h).then((css) => live && setBanner(css))
    return () => {
      live = false
    }
  }, [o.banner])

  const close = () => eng.closeWindow(id)
  const credits = () => window.open(CREDITS_URL, "_blank", "noopener,noreferrer")
  const caption = (o.caption ?? "{era}, as it looked in {year}.").replace("{era}", manifest.name).replace("{year}", String(manifest.year))
  const kb = usage == null ? null : Math.max(1, Math.ceil(usage / 1024)).toLocaleString("en-US")

  return (
    <div className="yd-content yd-dialog yd-about" onKeyDown={(e) => dialogKeys(e, { onEscape: close })}>
      <div className="yd-dlg" ref={ref}>
        {o.banner ? (
          <div className="yd-about-banner" ref={bannerRef} style={{ height: o.banner.h, background: banner || undefined }} aria-hidden="true">
            <span className="yd-about-mark">Yesterdesk</span>
          </div>
        ) : null}
        <div className="yd-about-text yd-selectable">
          {o.banner ? null : <p className="yd-about-name">Yesterdesk</p>}
          <p className="yd-about-caption">{caption}</p>
          <p className="yd-about-notice">{NOTICE}</p>
          <hr className="yd-rule" />
          <p>{kb == null ? L.storage.replace("{kb}", "?") : L.storage.replace("{kb}", kb)}</p>
          {kept ? <p>{kept === "granted" ? L.kept : L.mayClear}</p> : null}
        </div>
        <div className="yd-btnrow">
          <Button label={L.credits} onClick={credits} />
          <Button label={L.ok} isDefault autoFocus onClick={close} />
        </div>
      </div>
    </div>
  )
}
