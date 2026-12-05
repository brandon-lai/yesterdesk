// Windows on screen. Position comes from state as translate3d; a drag moves
// the element (or the outline) inside requestAnimationFrame and commits to
// state on release, so React never re-renders during a drag.
import { Component, memo, Suspense, useEffect, useLayoutEffect, useRef, type PointerEvent as RPointerEvent, type ReactNode } from "react"
import { useShallow } from "zustand/react/shallow"
import { WinContext, useDesk, useDoubleClick, useEngine, useUi } from "./react"
import { MenuBar } from "./Menus"
import { appComponent } from "./registry"
import { workArea } from "./store"
import * as wm from "./wm"
import { zoomRects } from "./anim"
import { focusTarget, keepFocusThroughPress, noteFocus } from "./focus"
import type { Engine } from "./engine"
import type { Rect, ResizeEdge } from "./types"
import { isStaleChunk, reloadForUpdate } from "@/lib/stale"

const EDGES: ResizeEdge[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"]

function outlineEl(eng: Engine): HTMLDivElement {
  const screen = eng.screen.el!
  let o = screen.querySelector<HTMLDivElement>(":scope > .yd-outline")
  if (!o) {
    o = document.createElement("div")
    o.className = "yd-outline"
    o.hidden = true
    o.setAttribute("aria-hidden", "true")
    screen.appendChild(o)
  }
  return o
}

function place(el: HTMLElement, r: Rect) {
  el.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`
  el.style.width = `${r.w}px`
  el.style.height = `${r.h}px`
}

class AppBoundary extends Component<{ children: ReactNode; title: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    if (isStaleChunk(error)) reloadForUpdate()
  }
  render() {
    const { error } = this.state
    if (error && isStaleChunk(error))
      return (
        <div className="yd-crash" role="alert">
          {this.props.title} couldn't load. Yesterdesk may have been updated since this page opened, or the connection dropped. Reload the page to try again; your files are safe.
        </div>
      )
    if (error)
      return (
        <div className="yd-crash" role="alert">
          {this.props.title} stopped working and was closed off. Your files are safe. ({error.message})
        </div>
      )
    return this.props.children
  }
}

/** Runs once when its Suspense boundary's content has committed. */
function Mounted({ run }: { run: () => void }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(run, [])
  return null
}

export function WindowLayer() {
  const ids = useDesk(useShallow((s) => s.windows.map((w) => w.id)))
  return (
    <>
      {ids.map((id) => (
        <WindowView key={id} id={id} />
      ))}
    </>
  )
}

const WindowView = memo(function WindowView({ id }: { id: string }) {
  const eng = useEngine()
  const win = useDesk((s) => s.windows.find((w) => w.id === id))
  const active = useDesk((s) => s.focusedId === id)
  const blocked = useDesk((s) => !!wm.modalFor(s, id))
  const menus = useUi((s) => s.menus[id])
  const ref = useRef<HTMLDivElement>(null)
  const dbl = useDoubleClick()
  const { pack } = eng
  const b = pack.behaviour

  // Windows opened in this session animate in by the era's rule.
  useLayoutEffect(() => {
    const el = ref.current
    const layer = eng.screen.el
    if (!win || !el || !layer || win.createdAt < eng.since || eng.fx.reduced) return
    const to = { x: win.x, y: win.y, w: win.w, h: win.h }
    if (b.openAnimation === "zoom-rects") {
      const from = eng.openFrom ?? { x: to.x + to.w / 2, y: to.y + to.h / 2, w: 0, h: 0 }
      eng.openFrom = null
      el.style.visibility = "hidden"
      void zoomRects(layer, from, to).then(() => {
        el.style.visibility = ""
        // A hidden window can't take focus, so the focus effect below came
        // to nothing if this window opened active: take it now.
        if (eng.desk.getState().focusedId === id) takeFocus()
      })
    } else if (b.openAnimation === "scale") {
      el.animate([{ opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1 }], { duration: 180, easing: "cubic-bezier(0.22, 1, 0.36, 1)" })
    }
    // Mount only: re-running on later changes would replay the animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The active window holds keyboard focus.
  function takeFocus() {
    const el = ref.current
    const a = document.activeElement
    if (!el || el.contains(a) || a?.closest(".ydm-popup")) return
    focusTarget(el).focus({ preventScroll: true })
  }
  useEffect(() => {
    if (active) takeFocus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])
  // A window that opens active keeps focus through the press that opened it.
  useEffect(() => {
    if (eng.desk.getState().focusedId === id) keepFocusThroughPress()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // The app's code loads lazily, so its controls appear after the window
  // took focus. Move focus in once they exist, unless it went elsewhere.
  const contentReady = () => {
    const el = ref.current
    const a = document.activeElement
    if (!el || eng.desk.getState().focusedId !== id || (a !== el && a !== document.body && a !== null)) return
    focusTarget(el).focus({ preventScroll: true })
  }

  if (!win) return null
  const area = workArea(pack)
  const resizable = win.resizable ?? true
  const canResize = resizable && !win.maximized && !win.shaded
  const skin = pack.apps[win.app]
  const canMinimize = !win.dialog && !skin?.sheet && b.minimize !== "none"
  const canMaximize = !win.dialog && !skin?.sheet && b.maximize && resizable
  const App = appComponent(win.app)

  const titleDouble = () => {
    if (b.titleDoubleClick === "maximize" && canMaximize) eng.desk.getState().toggleMaximize(id)
    else if (b.titleDoubleClick === "shade" && !win.dialog) eng.desk.getState().toggleShade(id)
    else if (b.titleDoubleClick === "minimize" && canMinimize) void eng.minimizeWindow(id)
  }

  const startMove = (e: RPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return
    const t = e.target as Element
    if (t.closest("button, input, textarea, select, a, [data-no-drag], .ydm-bar")) return
    if (dbl(e, `title:${id}`)) {
      titleDouble()
      return
    }
    if (win.maximized) return
    e.preventDefault()
    const el = ref.current!
    const p0 = eng.toLocal(e.clientX, e.clientY)
    const ol = b.drag === "outline" ? outlineEl(eng) : null
    const h = win.shaded ? el.offsetHeight : win.h
    let moved = false
    let raf = 0
    let nx = win.x
    let ny = win.y
    const paint = () => {
      raf = 0
      if (ol) place(ol, { x: nx, y: ny, w: win.w, h })
      else el.style.transform = `translate3d(${nx}px, ${ny}px, 0)`
    }
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      const p = eng.toLocal(ev.clientX, ev.clientY)
      const dx = Math.round(p.x - p0.x)
      const dy = Math.round(p.y - p0.y)
      if (!moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return
      if (!moved) {
        moved = true
        el.dataset.dragging = ""
        if (ol) ol.hidden = false
      }
      const c = wm.clampPosition({ x: win.x + dx, y: win.y + dy, w: win.w, h: win.h }, area, 24, pack.metrics.titleBar)
      nx = c.x
      ny = c.y
      if (!raf) raf = requestAnimationFrame(paint)
    }
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", end)
      window.removeEventListener("pointercancel", end)
      if (raf) cancelAnimationFrame(raf)
      delete el.dataset.dragging
      if (ol) ol.hidden = true
      if (moved) eng.desk.getState().moveTo(id, nx, ny)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", end)
    window.addEventListener("pointercancel", end)
  }

  const startResize = (edge: ResizeEdge) => (e: RPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || !canResize) return
    e.preventDefault()
    e.stopPropagation()
    eng.desk.getState().focus(id)
    const el = ref.current!
    const p0 = eng.toLocal(e.clientX, e.clientY)
    const r0: Rect = { x: win.x, y: win.y, w: win.w, h: win.h }
    const ol = b.resize === "outline" ? outlineEl(eng) : null
    const { minW, minH } = pack.metrics
    let r = r0
    let raf = 0
    let moved = false
    const paint = () => {
      raf = 0
      place(ol ?? el, r)
    }
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      const p = eng.toLocal(ev.clientX, ev.clientY)
      const dx = Math.round(p.x - p0.x)
      const dy = Math.round(p.y - p0.y)
      if (!moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return
      if (!moved) {
        moved = true
        el.dataset.resizing = ""
        if (ol) ol.hidden = false
      }
      let { x, y, w, h } = r0
      if (edge.includes("e")) w = Math.max(minW, Math.min(r0.w + dx, area.x + area.w - r0.x))
      if (edge.includes("s")) h = Math.max(minH, Math.min(r0.h + dy, area.y + area.h - r0.y))
      if (edge.includes("w")) {
        x = Math.max(area.x, Math.min(r0.x + dx, r0.x + r0.w - minW))
        w = r0.w + (r0.x - x)
      }
      if (edge.includes("n")) {
        y = Math.max(area.y, Math.min(r0.y + dy, r0.y + r0.h - minH))
        h = r0.h + (r0.y - y)
      }
      r = { x, y, w, h }
      if (!raf) raf = requestAnimationFrame(paint)
    }
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", end)
      window.removeEventListener("pointercancel", end)
      if (raf) cancelAnimationFrame(raf)
      delete el.dataset.resizing
      if (ol) ol.hidden = true
      if (moved) eng.desk.getState().setRect(id, r)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", end)
    window.addEventListener("pointercancel", end)
  }

  const Frame = pack.components.WindowFrame
  const resizeHandle = (edge: ResizeEdge) => ({ onPointerDown: startResize(edge), "data-edge": edge, "aria-hidden": true })
  const title = win.title

  return (
    <div
      ref={ref}
      className="yd-win"
      data-win={id}
      data-app={win.app}
      data-active={active || undefined}
      data-dialog={win.dialog || undefined}
      data-maximized={win.maximized || undefined}
      data-shaded={win.shaded || undefined}
      data-dirty={win.props.dirty ? "" : undefined}
      role={win.dialog ? "alertdialog" : "dialog"}
      aria-modal={win.dialog ? true : undefined}
      aria-label={title || skin?.title || win.app}
      tabIndex={-1}
      style={{
        transform: `translate3d(${win.x}px, ${win.y}px, 0)`,
        width: win.w,
        height: win.shaded ? undefined : win.h,
        zIndex: win.z,
        display: win.minimized ? "none" : undefined,
      }}
      onFocusCapture={(e) => noteFocus(e.currentTarget, e.target)}
      onPointerDownCapture={() => {
        if (blocked) eng.sound.play("alert")
        if (!active || blocked) eng.desk.getState().focus(id)
      }}
      // Chrome (title bar, frame, grips) never takes focus from the window's
      // control, so typing still reaches Notepad after you drag its title.
      onMouseDown={(e) => {
        if (!(e.target as Element).closest(".yd-content, .ydm-bar")) e.preventDefault()
      }}
    >
      <div className="yd-win-body" inert={blocked || undefined}>
        <WinContext.Provider value={id}>
          <Frame
            win={win}
            active={active}
            title={title}
            icon={(win.props.icon as string | undefined) ?? skin?.icon}
            canMinimize={canMinimize}
            canMaximize={canMaximize}
            canResize={canResize}
            menubar={b.menus === "in-window" && menus?.length ? <MenuBar menus={menus} label={`${title} menus`} /> : undefined}
            onClose={() => void eng.closeWindow(id)}
            onMinimize={() => void eng.minimizeWindow(id)}
            onMaximize={() => eng.desk.getState().toggleMaximize(id)}
            onShade={() => eng.desk.getState().toggleShade(id)}
            dragHandle={{ onPointerDown: startMove, "data-ctx": `win:${id}` }}
            resizeHandle={resizeHandle}
          >
            <AppBoundary title={skin?.title ?? title}>
              <Suspense fallback={<div className="yd-loading" />}>
                <App />
                <Mounted run={contentReady} />
              </Suspense>
            </AppBoundary>
          </Frame>
          {canResize && b.resizeHandle === "edges" ? EDGES.map((edge) => <div key={edge} className="yd-grip" {...resizeHandle(edge)} />) : null}
        </WinContext.Provider>
      </div>
    </div>
  )
})
