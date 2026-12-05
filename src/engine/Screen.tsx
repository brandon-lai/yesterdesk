// The era's screen: a fixed resolution, scaled to fit the stage. Above 1×,
// the scale is chosen so each screen pixel covers a whole number of device
// pixels (sharp at any devicePixelRatio); below 1× (phones) it scales to fit.
// The rest of the stage is letterbox.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import type { CrtSettings } from "./types"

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

/**
 * The bloom, as an SVG filter: only what's bright spreads, so flat colours
 * keep their value and light bleeds into the dark beside it, as a tube's
 * phosphor did. Bright is the top half of each channel, stretched to full.
 */
function CrtFilter({ bloom }: { bloom: number }) {
  return (
    <svg className="yd-crt-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <filter id="yd-crt-bloom" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feComponentTransfer in="SourceGraphic" result="bright">
          <feFuncR type="linear" slope="2" intercept="-1" />
          <feFuncG type="linear" slope="2" intercept="-1" />
          <feFuncB type="linear" slope="2" intercept="-1" />
        </feComponentTransfer>
        <feGaussianBlur in="bright" stdDeviation="1.2" result="blur" />
        <feComposite in="SourceGraphic" in2="blur" operator="arithmetic" k1="0" k2="1" k3={bloom} k4="0" />
      </filter>
    </svg>
  )
}

export function Screen({
  width,
  height,
  className,
  pixelated,
  letterbox,
  fill = false,
  crt = null,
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
  /** The CRT glow, when effects are on. */
  crt?: CrtSettings | null
  onScreen: (el: HTMLDivElement | null, k: number) => void
  label: string
  children: ReactNode
}) {
  const stage = useRef<HTMLDivElement>(null)
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const [fit, setFit] = useState<Fit | null>(null)
  const [dpr, setDpr] = useState(1)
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
      setDpr(dpr)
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

  const place = fit
    ? { width, height, transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.k})`, ["--yd-k" as string]: fit.k }
    : { width, height, visibility: "hidden" as const }
  // Scan lines need a screen row to cover two device pixels or more; finer
  // than that they only dim the picture, or beat against the pixel grid.
  const lines = !!crt && !!fit && fit.k * dpr >= 2 - 1e-6

  return (
    <div ref={stage} className="yd-stage" style={{ background: letterbox }}>
      {crt ? <div className="yd-crt-glow" aria-hidden="true" style={{ ...place, ["--crt-glow" as string]: crt.glow }} /> : null}
      <div
        ref={setEl}
        className={`yd-screen ${className}`}
        role="region"
        aria-roledescription="desktop"
        aria-label={label}
        data-pixelated={pixelated || undefined}
        data-soft={(fit && !fit.sharp) || undefined}
        data-crt={crt ? "" : undefined}
        style={place}
      >
        {el && fit && ready ? children : null}
      </div>
      {crt ? (
        <>
          <div className="yd-crt-tube" aria-hidden="true" data-lines={lines || undefined} style={{ ...place, ["--crt-lines" as string]: crt.lines }} />
          <CrtFilter bloom={crt.bloom} />
        </>
      ) : null}
    </div>
  )
}
