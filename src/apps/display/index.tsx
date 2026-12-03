// Display: the desktop's wallpaper, picked from the era's own patterns and
// pictures, or from a picture on the shared volume. Windows previews in a
// drawn monitor and waits for OK or Apply; a Mac control panel changes the
// desktop as you click.
import { useMemo, useRef, useState, type KeyboardEvent } from "react"
import { useDesk, useEngine, useFitWindow, useWinId } from "../../engine/react"
import { useWallpaperCss } from "../../engine/Desktop"
import { Button, dialogKeys } from "../../engine/controls"
import { MnemonicLabel } from "../../engine/Menus"
import { parseMnemonic } from "../../engine/menu-model"
import type { DisplayOptions } from "../../engine/app-options"
import type { WallpaperRef } from "../../engine/types"
import { basename } from "../../fs/names"

type Mode = NonNullable<WallpaperRef["mode"]>

const LABELS: Required<NonNullable<DisplayOptions["labels"]>> = {
  wallpaper: "&Wallpaper",
  display: "Display:",
  browse: "&Browse...",
  tile: "&Tile",
  center: "&Center",
  stretch: "&Stretch",
  ok: "OK",
  cancel: "Cancel",
  apply: "&Apply",
  none: "(None)",
}

const same = (a: WallpaperRef, b: WallpaperRef) => a.id === b.id && (a.path ?? "") === (b.path ?? "") && (a.mode ?? "center") === (b.mode ?? "center")

export default function DisplayApp() {
  const eng = useEngine()
  const id = useWinId()
  const { pack } = eng
  const o = (pack.apps.display?.options ?? {}) as DisplayOptions
  const L = { ...LABELS, ...o.labels }
  const live = o.apply === "live"
  const modes = o.modes ?? ["tile", "center"]
  const d = pack.behaviour.dialect
  const current = useDesk((s) => s.wallpaper)
  const [pick, setPick] = useState<WallpaperRef>(current)
  // A picture chosen with Browse joins the list for this session.
  const [files, setFiles] = useState<string[]>(() => (current.id === "file" && current.path ? [current.path] : []))
  const ref = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  useFitWindow(ref, { center: "screen" })

  const items = useMemo(
    () => [
      ...pack.wallpapers.map((w) => ({ key: w.id, label: w.id === "none" ? L.none : w.name, ref: { id: w.id } as WallpaperRef })),
      ...files.map((path) => ({ key: `file:${path}`, label: eng.label({ name: basename(path), path }), ref: { id: "file", path, mode: pick.id === "file" ? pick.mode : "center" } as WallpaperRef })),
    ],
    [pack, files, eng, L.none, pick],
  )
  const keyOf = (r: WallpaperRef) => (r.id === "file" ? `file:${r.path}` : r.id)
  const sel = Math.max(0, items.findIndex((x) => x.key === keyOf(pick)))

  const choose = (r: WallpaperRef) => {
    setPick(r)
    if (live) eng.desk.getState().setWallpaper(r)
  }
  const apply = () => {
    if (!same(pick, eng.desk.getState().wallpaper)) eng.desk.getState().setWallpaper(pick)
  }
  const close = () => void eng.closeWindow(id)
  const ok = () => {
    apply()
    close()
  }

  const browse = async () => {
    const path = await eng.fileDialog({ kind: "open", filter: "picture", title: "Browsing for wallpaper", dir: "/Documents", parent: id })
    if (!path) return
    setFiles((f) => (f.includes(path) ? f : [...f, path]))
    choose({ id: "file", path, mode: pick.id === "file" ? (pick.mode ?? "center") : "center" })
  }

  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    let n = sel
    if (e.key === "ArrowDown" || e.key === "ArrowRight") n = Math.min(items.length - 1, sel + 1)
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") n = Math.max(0, sel - 1)
    else if (e.key === "Home") n = 0
    else if (e.key === "End") n = items.length - 1
    else if (e.key.length === 1 && /\S/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) {
      // Type-ahead: the next item starting with the letter.
      const k = e.key.toLowerCase()
      const order = [...items.slice(sel + 1), ...items.slice(0, sel + 1)]
      const hit = order.find((x) => x.label.replace(/^\(/, "").toLowerCase().startsWith(k))
      if (!hit) return
      n = items.indexOf(hit)
    } else return
    e.preventDefault()
    e.stopPropagation()
    choose(items[n].ref)
    listRef.current?.querySelector(`#${CSS.escape(`${id}-wp-${n}`)}`)?.scrollIntoView({ block: "nearest" })
  }

  // The preview is the screen at a quarter of its size or so, kept to the
  // screen's aspect ratio.
  const pw = Math.round(pack.screen.width * (o.previewMonitor === false ? 0.2 : 0.24))
  const ph = Math.round((pw * pack.screen.height) / pack.screen.width)
  const css = useWallpaperCss(eng, pick, { w: pw, h: ph })
  const fileMode = pick.id === "file"

  return (
    <div className="yd-content yd-dialog yd-display" onKeyDown={(e) => dialogKeys(e, { onEscape: close, onEnter: live ? close : ok })}>
      <div className="yd-dlg yd-display-dlg" ref={ref}>
        {o.tab ? (
          <div className="yd-tabs" role="tablist">
            <button type="button" role="tab" id={`${id}-tab`} aria-selected="true" aria-controls={`${id}-panel`} className="yd-tab" tabIndex={-1}>
              {o.tab}
            </button>
          </div>
        ) : null}
        <div className="yd-tabpanel" role={o.tab ? "tabpanel" : undefined} id={`${id}-panel`} aria-labelledby={o.tab ? `${id}-tab` : undefined}>
          <div className={o.previewMonitor === false ? "yd-preview" : "yd-monitor"} aria-hidden="true">
            <div className="yd-preview-screen" style={{ width: pw, height: ph, background: css }} />
          </div>
          <div className="yd-display-row">
            <div className="yd-display-col">
              <span className="yd-display-label" id={`${id}-wl`} data-mn={parseMnemonic(L.wallpaper).key?.toLowerCase()} onClick={() => listRef.current?.focus()}>
                <MnemonicLabel text={L.wallpaper} dialect={d} />
              </span>
              <div
                ref={listRef}
                className="yd-listbox yd-sunken"
                role="listbox"
                tabIndex={0}
                data-autofocus
                aria-labelledby={`${id}-wl`}
                aria-activedescendant={`${id}-wp-${sel}`}
                onKeyDown={onListKey}
              >
                {items.map((x, i) => (
                  <div
                    key={x.key}
                    id={`${id}-wp-${i}`}
                    role="option"
                    aria-selected={i === sel}
                    className="yd-listbox-item"
                    data-selected={i === sel || undefined}
                    onPointerDown={(e) => {
                      if (e.button === 0) choose(x.ref)
                    }}
                  >
                    {x.label}
                  </div>
                ))}
              </div>
            </div>
            {o.pictures === false ? null : (
              <div className="yd-display-side">
                <Button label={L.browse} onClick={() => void browse()} />
                <fieldset className="yd-group" disabled={!fileMode}>
                  <legend>{L.display}</legend>
                  {modes.map((m) => (
                    <label key={m} className="yd-radio" data-mn={parseMnemonic(L[m]).key?.toLowerCase()}>
                      <input type="radio" name={`${id}-mode`} checked={fileMode && (pick.mode ?? "center") === m} onChange={() => choose({ ...pick, mode: m as Mode })} />
                      <span className="yd-radio-label">
                        <MnemonicLabel text={L[m]} dialect={d} />
                      </span>
                    </label>
                  ))}
                </fieldset>
              </div>
            )}
          </div>
        </div>
        {live ? null : (
          <div className="yd-btnrow yd-display-buttons">
            <Button label={L.ok} isDefault onClick={ok} />
            <Button label={L.cancel} onClick={close} />
            <Button label={L.apply} disabled={same(pick, current)} onClick={apply} />
          </div>
        )}
      </div>
    </div>
  )
}
