// The era's screen: a fixed resolution, scaled to fit the stage. Above 1×,
// the scale is chosen so each screen pixel covers a whole number of device
// pixels (sharp at any devicePixelRatio); below 1× (phones) it scales to fit.
// The rest of the stage is letterbox.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react"

export interface Fit {
  k: number
  x: number
  y: number
  /** Each screen pixel covers a whole number of device pixels. */
  sharp: boolean
}

export function fitScreen(stageW: number, stageH: number, w: number, h: number, dpr: number, fill: boolean): Fit {
  const raw = Math.min(stageW / w, stageH / h)
  const k = fill || raw < 1 ? raw : Math.max(1, Math.floor(raw * dpr + 1e-6) / dpr)
  const x = Math.round(((stageW - w * k) / 2) * dpr) / dpr
  const y = Math.round(((stageH - h * k) / 2) * dpr) / dpr
  const d = k * dpr
  return { k, x, y, sharp: d >= 1 - 1e-6 && Math.abs(d - Math.round(d)) < 1e-3 }
}

export function Screen({
  width,
  height,
  className,
  pixelated,
  letterbox,
  fill = false,
  onScreen,
  label,
  children,
}: {
  width: number
  height: number
  className: string
  pixelated: boolean
  letterbox: string
  fill?: boolean
  onScreen: (el: HTMLDivElement | null, k: number) => void
  label: string
  children: ReactNode
}) {
  const stage = useRef<HTMLDivElement>(null)
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const [fit, setFit] = useState<Fit | null>(null)
  // Children mount only after the engine knows the screen element, so the
  // first render of a menu already portals into the scaled screen.
  const [ready, setReady] = useState(false)
  const cb = useRef(onScreen)
  cb.current = onScreen

  useLayoutEffect(() => {
    const s = stage.current!
    let mq: MediaQueryList | null = null
    const measure = () => {
      const r = s.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      setFit(fitScreen(r.width, r.height, width, height, dpr, fill))
      mq?.removeEventListener("change", measure)
      mq = matchMedia(`(resolution: ${dpr}dppx)`)
      mq.addEventListener("change", measure)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(s)
    return () => {
      ro.disconnect()
      mq?.removeEventListener("change", measure)
    }
  }, [width, height, fill])

  useLayoutEffect(() => {
    if (!fit) return
    cb.current(el, fit.k)
    if (el) setReady(true)
  }, [el, fit])

  return (
    <div ref={stage} className="yd-stage" style={{ background: letterbox }}>
      <div
        ref={setEl}
        className={`yd-screen ${className}`}
        role="region"
        aria-roledescription="desktop"
        aria-label={label}
        data-pixelated={pixelated || undefined}
        data-soft={(fit && !fit.sharp) || undefined}
        style={{
          width,
          height,
          transform: fit ? `translate(${fit.x}px, ${fit.y}px) scale(${fit.k})` : undefined,
          visibility: fit ? undefined : "hidden",
          ["--yd-k" as string]: fit?.k ?? 1,
        }}
      >
        {el && fit && ready ? children : null}
      </div>
    </div>
  )
}
