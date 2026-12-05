// One era's session: load the pack and your desk, boot, run, shut down.
// Only this desk is mounted; every other era sits saved in storage.
import "./engine.css"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useStore } from "zustand"
import { EngineContext, iconUrl, useClock, useCtx, useDesk, useEngine, useUi } from "./react"
import { Screen } from "./Screen"
import { ContextLayer, MenuBar, SingleMenu } from "./Menus"
import { Desktop } from "./Desktop"
import { WindowLayer } from "./WindowView"
import { installKeys } from "./keys"
import { createEngine, type Engine } from "./engine"
import { createDeskStore, createUiStore, snapshot, workArea } from "./store"
import { SoundPlayer, hasGesture, unlockAudio } from "./sound"
import { createAutosave, type Autosave } from "./autosave"
import { effectsOn, prefersReducedMotion } from "./effects"
import { routeMenus } from "./menu-model"
import { preloadApp } from "./registry"
import * as wm from "./wm"
import { memoryVolume, volume, type Volume } from "../fs/volume"
import { archiveAndReplace, blankDesk, loadDesk, referencedPaths, sanitize, saveDesk } from "../fs/desks"
import { resumeImport } from "../fs/importing"
import { seedVolume } from "../fs/seed"
import { requestPersist, type PersistState } from "../fs/persist"
import { basename } from "../fs/names"
import type { AppId, DeskState, MenuEntry, PackManifest, Rect, ShelfItem, SystemMenuApi, ThemePack, TopBarProps } from "./types"

export interface Loaded {
  pack: ThemePack
  vol: Volume
  state: DeskState
}

/** Load an era: its pack, the shared volume and your desk (a new one the first time, or with ?fresh). */
export async function loadEra(manifest: PackManifest, opts: { fresh?: boolean; readOnly?: boolean } = {}): Promise<Loaded> {
  // An import a closed tab cut short is finished before anything is read.
  const [mod, vol] = await Promise.all([manifest.load(), resumeImport().then(volume)])
  const pack = mod.default
  if (!opts.readOnly) await seedVolume(vol)
  let state = opts.fresh ? undefined : await loadDesk(manifest.id)
  if (!state) {
    state = blankDesk(manifest.id, pack.defaultWallpaper)
    if (!opts.readOnly) {
      if (opts.fresh) await archiveAndReplace(manifest.id, state)
      else await saveDesk(state)
    }
  }
  // A desk never points at a file another era deleted.
  const exist = new Set<string>()
  await Promise.all(referencedPaths(state).map(async (p) => void ((await vol.exists(p)) && exist.add(p))))
  state = sanitize(state, (p) => exist.has(p), pack.defaultWallpaper)
  return { pack, vol, state }
}

/** A desk someone published: its state and the files that went with it. */
export interface SharedDesk {
  state: DeskState
  folders: string[]
  files: { path: string; bytes: Uint8Array }[]
}

export const SHARED_READ_ONLY = "This is someone's shared desk, so nothing on it can be changed. Copy it into your desktop to make it yours."

/** Open a shared desk on its own read-only volume. Nothing in this browser's storage is read or written. */
export async function loadShared(manifest: PackManifest, shared: SharedDesk): Promise<Loaded> {
  const pack = (await manifest.load()).default
  const vol = memoryVolume(shared.folders, shared.files, SHARED_READ_ONLY)
  const exist = new Set<string>()
  await Promise.all(referencedPaths(shared.state).map(async (p) => void ((await vol.exists(p)) && exist.add(p))))
  return { pack, vol, state: sanitize(shared.state, (p) => exist.has(p), pack.defaultWallpaper) }
}

export interface DeskHandle {
  eng: Engine
  flush(): Promise<void>
  shutDown(): void
}

declare global {
  interface Window {
    __yd?: {
      eng: Engine
      autosave: Autosave<DeskState> | null
      savedAt: number
      readyAt: number
      persist: PersistState | null
      /** Test hook: a point on the era's screen, in page coordinates. */
      toClient(x: number, y: number): { x: number; y: number }
    }
  }
}

const defaultClock = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })

// Desks still mounted, and the last saves of desks being unmounted. Swapping
// a desk out (?fresh, Restore previous desk) waits for both, so a closing
// desk's final save can never land on top of the one replacing it.
let liveSessions = 0
const lastSaves = new Set<Promise<void>>()

export async function desksSettled(): Promise<void> {
  for (let i = 0; liveSessions > 0 && i < 120; i++) await new Promise((r) => requestAnimationFrame(r))
  await Promise.all([...lastSaves])
}

export function Desk({
  manifest,
  fresh = false,
  fill = false,
  preview = false,
  shared,
  onReady,
  onExit,
  onPersist,
  onError,
}: {
  manifest: PackManifest
  fresh?: boolean
  fill?: boolean
  /** A small read-only render for the timeline: no boot, no sound, no saving, no input. */
  preview?: boolean
  /** Someone's published desk: it runs, and nothing on it is saved anywhere. */
  shared?: SharedDesk
  onReady?: (h: DeskHandle | null) => void
  onExit?: () => void
  onPersist?: (s: PersistState) => void
  onError?: (e: Error) => void
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const freshAtMount = useRef(fresh).current
  const errRef = useRef(onError)
  errRef.current = onError
  useEffect(() => {
    let live = true
    // A preview opened just after leaving its era waits for that desk's last save.
    ;(preview ? desksSettled() : Promise.resolve())
      .then(() => (shared ? loadShared(manifest, shared) : loadEra(manifest, { fresh: freshAtMount, readOnly: preview })))
      .then(
      (l) => live && setLoaded(l),
      (e: Error) => live && errRef.current?.(e),
    )
    return () => {
      live = false
    }
  }, [manifest, freshAtMount, preview, shared])
  if (!loaded) return <div className="yd-stage" style={{ background: manifest.swatch.chrome }} data-loading="" aria-busy="true" />
  return <Session key={loaded.state.id} loaded={loaded} manifest={manifest} fill={fill} preview={preview} shared={!!shared} onReady={onReady} onExit={onExit} onPersist={onPersist} />
}

/** The CRT glow's defaults; a pack may tune them, and its glow is its desktop's colour. */
const CRT = { bloom: 0.3, lines: 0.14 }

function Session({
  loaded,
  manifest,
  fill,
  preview,
  shared,
  onReady,
  onExit,
  onPersist,
}: {
  loaded: Loaded
  manifest: PackManifest
  fill: boolean
  preview: boolean
  shared: boolean
  onReady?: (h: DeskHandle | null) => void
  onExit?: () => void
  onPersist?: (s: PersistState) => void
}) {
  const { pack, vol, state } = loaded
  const [eng] = useState(() => {
    const desk = createDeskStore(state, pack)
    const ui = createUiStore("off")
    const sound = new SoundPlayer(pack.sounds, preview || !state.settings.sound)
    return createEngine({ pack, manifest, desk, ui, vol, sound, fx: { effects: !preview && effectsOn(state.settings.effects), reduced: preview || prefersReducedMotion() } })
  })
  const phase = useStore(eng.ui, (s) => s.phase)
  const effects = useStore(eng.desk, (s) => s.settings.effects)
  const crt = !preview && effectsOn(effects) ? { ...CRT, glow: manifest.swatch.desktop, ...pack.crt } : null
  const [bootMode, setBootMode] = useState<"full" | "quick">("quick")
  const [shutMode, setShutMode] = useState<"shutdown" | "restart">("shutdown")
  const exitRef = useRef(onExit)
  exitRef.current = onExit
  const autoRef = useRef<Autosave<DeskState> | null>(null)

  const finishBoot = () => {
    eng.desk.getState().bumpBoots()
    eng.ui.getState().setPhase("desk")
    // The era's shell opens quietly, under the startup sound.
    for (const s of pack.startup ?? []) if (!eng.desk.getState().windows.some((w) => w.app === s.app)) eng.desk.getState().open(s.app, s.props ?? {}, { at: s.at, size: s.size })
    requestAnimationFrame(() => {
      if (window.__yd?.eng === eng) window.__yd.readyAt = performance.now()
    })
    // Once the desk takes input, fetch the era's apps in idle time, so the
    // first Notepad or Paint opens whole instead of behind a loading pane.
    const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 300))
    idle(() => (Object.keys(pack.apps) as AppId[]).forEach(preloadApp), { timeout: 3000 })
  }
  const startBoot = (mode?: "full" | "quick") => {
    unlockAudio()
    const s = eng.desk.getState()
    eng.sound.prepare("startup", "shutdown")
    if (s.settings.skipBoot && !mode) {
      void eng.sound.play("startup")
      finishBoot()
      return
    }
    setBootMode(mode ?? (s.boots === 0 ? "full" : "quick"))
    eng.ui.getState().setPhase("boot")
  }

  // Autosave: about 500 ms after any change, at once when the tab is hidden.
  useEffect(() => {
    if (preview) {
      eng.ui.getState().setPhase("desk")
      // Shown once the desk has painted, so the timeline can fade it in.
      const raf = requestAnimationFrame(() => onReadyRef.current?.({ eng, flush: async () => {}, shutDown: () => {} }))
      return () => cancelAnimationFrame(raf)
    }
    // Every era's alerts, Shut Down and Open/Save live in the dialog app.
    // Fetch it during the boot, so a dialog never opens empty and drops the
    // first key pressed in it.
    preloadApp("dialog")
    // A shared desk saves nothing: it isn't this visitor's to keep.
    if (!shared) liveSessions++
    const auto = shared
      ? null
      : createAutosave<DeskState>((s) => saveDesk(s), {
          onSaved: (at) => {
            if (window.__yd) window.__yd.savedAt = at
          },
        })
    autoRef.current = auto
    const unsub = eng.desk.subscribe((s, prev) => {
      if (s !== prev) auto?.schedule(snapshot(s))
    })
    const flush = () => auto?.flush() ?? Promise.resolve()
    const hidden = () => {
      if (document.visibilityState === "hidden") void flush()
    }
    const pagehide = () => void flush()
    document.addEventListener("visibilitychange", hidden)
    window.addEventListener("pagehide", pagehide)
    window.__yd = {
      eng,
      autosave: auto,
      savedAt: 0,
      readyAt: 0,
      persist: null,
      toClient: (x, y) => {
        const r = eng.screen.el!.getBoundingClientRect()
        return { x: r.left + x * eng.screen.scale, y: r.top + y * eng.screen.scale }
      },
    }

    // Settings that live in the desk: mute and effects.
    const unsubSettings = eng.desk.subscribe((s, prev) => {
      if (s.settings === prev.settings) return
      eng.sound.muted = !s.settings.sound
      eng.fx.effects = effectsOn(s.settings.effects)
    })
    const mq = matchMedia("(prefers-reduced-motion: reduce)")
    const onMq = () => (eng.fx.reduced = mq.matches)
    mq.addEventListener("change", onMq)

    // Ask to keep storage on the first gesture inside the desk.
    const ask = () => {
      window.removeEventListener("pointerdown", ask, true)
      window.removeEventListener("keydown", ask, true)
      void requestPersist().then((r) => {
        if (window.__yd?.eng === eng) window.__yd.persist = r
        onPersistRef.current?.(r)
      })
    }
    if (!shared) {
      window.addEventListener("pointerdown", ask, true)
      window.addEventListener("keydown", ask, true)
    }

    eng.onShutDown = (mode) => {
      void flush().then(() => {
        setShutMode(mode)
        eng.ui.getState().setPhase("shutdown")
      })
    }
    onReadyRef.current?.({ eng, flush, shutDown: () => eng.shutDown() })

    // A visit with sound on but no gesture yet waits at the power button.
    if (eng.desk.getState().settings.sound && !hasGesture()) eng.ui.getState().setPhase("off")
    else startBoot()

    return () => {
      unsub()
      unsubSettings()
      document.removeEventListener("visibilitychange", hidden)
      window.removeEventListener("pagehide", pagehide)
      window.removeEventListener("pointerdown", ask, true)
      window.removeEventListener("keydown", ask, true)
      mq.removeEventListener("change", onMq)
      if (auto) {
        const last: Promise<void> = auto.flush().finally(() => {
          auto.dispose()
          lastSaves.delete(last)
        })
        lastSaves.add(last)
        liveSessions--
      }
      if (window.__yd?.eng === eng) window.__yd = undefined
      onReadyRef.current?.(null)
    }
    // One session per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady
  const onPersistRef = useRef(onPersist)
  onPersistRef.current = onPersist

  const { Boot, Shutdown } = pack.components
  const reduced = eng.fx.reduced
  return (
    <EngineContext.Provider value={eng}>
      <Screen
        width={pack.screen.width}
        height={pack.screen.height}
        className={pack.className}
        pixelated={pack.screen.pixelated && !preview}
        letterbox={pack.screen.letterbox}
        fill={fill}
        crt={crt}
        label={`${manifest.name} desktop`}
        onScreen={(el, k) => {
          eng.screen.el = el
          eng.screen.scale = k
        }}
      >
        <div className="yd-phase" data-phase={phase} inert={preview || undefined}>
          {phase === "desk" || phase === "shutdown" ? <DeskView preview={preview} /> : null}
          {phase === "boot" ? <Boot mode={bootMode} reducedMotion={reduced} playSound={(e) => void eng.sound.play(e)} onDone={finishBoot} /> : null}
          {phase === "shutdown" ? (
            <div className="yd-overlay">
              <Shutdown
                reducedMotion={reduced}
                playSound={(e) => void eng.sound.play(e)}
                onDone={() => {
                  if (shutMode === "restart") startBoot("quick")
                  else exitRef.current?.()
                }}
              />
            </div>
          ) : null}
          {phase === "off" ? <PowerScreen name={manifest.name} onPress={() => startBoot()} /> : null}
        </div>
      </Screen>
    </EngineContext.Provider>
  )
}

/** The monitor before the visitor turns it on: one button, which is also the gesture sound needs. */
function PowerScreen({ name, onPress }: { name: string; onPress: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => ref.current?.focus({ preventScroll: true }), [])
  return (
    <div className="yd-power">
      <button ref={ref} type="button" className="yd-power-btn" onClick={onPress} aria-label={`Turn on ${name}`}>
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
          <path d="M12 3v8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M6.3 6.6a8 8 0 1 0 11.4 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
      <p className="yd-power-label">Turn on {name}</p>
    </div>
  )
}

function DeskView({ preview }: { preview: boolean }) {
  const eng = useEngine()
  const { pack } = eng
  useEffect(() => {
    for (const w of eng.desk.getState().windows) preloadApp(w.app)
    if (preview) return
    return installKeys(eng)
  }, [eng, preview])
  useWindowMenu()
  useTextFieldMenu()
  return (
    <ContextLayer>
      <Desktop />
      <WindowLayer />
      {pack.components.TopBar ? <TopBarHost /> : null}
      {pack.components.Shelf ? <ShelfHost /> : null}
    </ContextLayer>
  )
}

function useSystemMenuApi(): SystemMenuApi {
  const eng = useEngine()
  const recent = useDesk((s) => s.recent)
  return useMemo(
    () => ({
      launch: (app, props) => void eng.launch(app, props ?? {}),
      shutDown: () => eng.shutDown(),
      openPath: (p) => void eng.openPath(p),
      about: () => eng.about(),
      recent: (recent ?? []).map((p) => ({ path: p, name: eng.label({ name: basename(p), path: p }) })),
    }),
    [eng, recent],
  )
}

function useSoundToggle(): [boolean, () => void] {
  const eng = useEngine()
  const sound = useDesk((s) => s.settings.sound)
  return [
    sound,
    () => {
      unlockAudio()
      eng.desk.getState().setSetting("sound", !eng.desk.getState().settings.sound)
    },
  ]
}

function TopBarHost() {
  const eng = useEngine()
  const { pack } = eng
  const TopBar = pack.components.TopBar!
  const focusedId = useDesk((s) => s.focusedId)
  const windows = useDesk((s) => s.windows)
  const menus = useUi((s) => s.menus)
  const desktopMenus = useUi((s) => s.desktopMenus)
  const api = useSystemMenuApi()
  const systemMenu = useMemo(() => pack.systemMenu(api), [pack, api])
  const clock = useClock(pack.clock ?? defaultClock)
  const [sound, toggle] = useSoundToggle()
  const focused = focusedId ? windows.find((w) => w.id === focusedId) : undefined
  const route = routeMenus(pack.behaviour.menus, focused, menus, desktopMenus, { windows, ownsBar: (app) => !!pack.apps[app]?.ownsBar })
  const owner = route.barOwner ? windows.find((w) => w.id === route.barOwner) : undefined
  const appName = owner ? (pack.apps[owner.app]?.title ?? owner.title) : pack.vocab.desktopApp
  const renderMenubar: TopBarProps["renderMenubar"] = (m, o) => <MenuBar menus={m} orientation={o?.orientation} className={o?.className} label={`${appName} menus`} />
  return <TopBar menus={route.bar ?? []} systemMenu={systemMenu} appName={appName} modal={route.modal} renderMenubar={renderMenubar} clock={clock} sound={sound} onToggleSound={toggle} />
}

function ShelfHost() {
  const eng = useEngine()
  const { pack } = eng
  const Shelf = pack.components.Shelf!
  const windows = useDesk((s) => s.windows)
  const focusedId = useDesk((s) => s.focusedId)
  const api = useSystemMenuApi()
  const systemMenu = useMemo(() => pack.systemMenu(api), [pack, api])
  const clock = useClock(pack.clock ?? defaultClock)
  const [sound, toggle] = useSoundToggle()
  const items: ShelfItem[] = useMemo(
    () =>
      windows
        .filter((w) => !w.dialog)
        .sort((a, b) => a.createdAt - b.createdAt)
        .map((w) => ({ id: w.id, app: w.app, title: w.title, icon: (w.props.icon as string | undefined) ?? pack.apps[w.app]?.icon ?? "", active: w.id === focusedId && !w.minimized, minimized: !!w.minimized })),
    [windows, focusedId, pack],
  )
  return (
    <Shelf
      items={items}
      onActivate={(id) => eng.activateWindow(id)}
      onLaunch={(app, props) => void eng.launch(app, props ?? {})}
      renderMenu={(menu, trigger, opts) => <SingleMenu menu={menu} trigger={trigger} side={opts?.side ?? "top"} />}
      systemMenu={systemMenu}
      clock={clock}
      sound={sound}
      onToggleSound={toggle}
      icon={(id) => {
        const spec = eng.icon(id)
        return spec ? iconUrl(spec.svg) : ""
      }}
      registerTarget={(id, el) => {
        if (el) eng.targets.set(id, el)
        else eng.targets.delete(id)
      }}
    />
  )
}

/**
 * Move or size a window without dragging (the Windows window menu's Move and
 * Size): the pointer or the arrow keys move it, a click or Enter puts it
 * down, Escape puts it back.
 */
function moveMode(eng: Engine, id: string, mode: "move" | "size") {
  const s0 = eng.desk.getState()
  const w = s0.windows.find((x) => x.id === id)
  const el = eng.winEl(id)
  if (!w || !el) return
  const area = workArea(eng.pack)
  const r0: Rect = { x: w.x, y: w.y, w: w.w, h: w.h }
  let r = { ...r0 }
  let anchor: { x: number; y: number } | null = null
  const apply = () => {
    if (mode === "move") {
      const c = wm.clampPosition(r, area, 24, eng.pack.metrics.titleBar)
      r = { ...r, ...c }
    } else {
      r.w = Math.max(eng.pack.metrics.minW, Math.min(r.w, area.x + area.w - r.x))
      r.h = Math.max(eng.pack.metrics.minH, Math.min(r.h, area.y + area.h - r.y))
    }
    el.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`
    el.style.width = `${r.w}px`
    el.style.height = `${r.h}px`
  }
  const done = (commit: boolean) => {
    window.removeEventListener("keydown", key, true)
    window.removeEventListener("pointermove", move, true)
    window.removeEventListener("pointerdown", click, true)
    delete el.dataset.moving
    if (commit) eng.desk.getState().setRect(id, r)
    else {
      r = r0
      apply()
    }
  }
  const key = (e: KeyboardEvent) => {
    const step = e.ctrlKey ? 1 : 8
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    e.preventDefault()
    e.stopPropagation()
    if (d) {
      if (mode === "move") {
        r.x += d[0]
        r.y += d[1]
      } else {
        r.w += d[0]
        r.h += d[1]
      }
      apply()
    } else if (e.key === "Enter") done(true)
    else if (e.key === "Escape") done(false)
  }
  const move = (e: PointerEvent) => {
    const p = eng.toLocal(e.clientX, e.clientY)
    if (!anchor) anchor = p
    const dx = p.x - anchor.x
    const dy = p.y - anchor.y
    if (mode === "move") {
      r.x = Math.round(r0.x + dx)
      r.y = Math.round(r0.y + dy)
    } else {
      r.w = Math.round(r0.w + dx)
      r.h = Math.round(r0.h + dy)
    }
    apply()
  }
  const click = (e: PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    done(true)
  }
  el.dataset.moving = mode
  // Let the menu that started this close first.
  setTimeout(() => {
    window.addEventListener("keydown", key, true)
    window.addEventListener("pointermove", move, true)
    window.addEventListener("pointerdown", click, true)
  }, 0)
}

/** The window menu: right-click a title bar, or Alt+Space. */
function useWindowMenu() {
  const eng = useEngine()
  const b = eng.pack.behaviour
  useCtx("win", (_at, target) => {
    const id = target.closest<HTMLElement>("[data-win]")?.dataset.win
    const w = id ? eng.desk.getState().windows.find((x) => x.id === id) : undefined
    if (!w) return null
    eng.desk.getState().focus(w.id)
    const resizable = w.resizable ?? true
    const sheet = !!eng.pack.apps[w.app]?.sheet
    const canMax = !w.dialog && !sheet && b.maximize && resizable
    const canMin = !w.dialog && !sheet && b.minimize !== "none"
    if (b.dialect === "win" && (sheet || w.dialog))
      return [
        { id: "move", label: "&Move", onSelect: () => moveMode(eng, w.id, "move") },
        { kind: "separator" },
        { id: "close", label: "&Close", shortcut: { key: "F4", alt: true }, default: true, onSelect: () => void eng.closeWindow(w.id) },
      ] satisfies MenuEntry[]
    if (b.dialect !== "win") {
      const out: MenuEntry[] = []
      if (canMax) out.push({ id: "zoom", label: "Zoom", onSelect: () => eng.desk.getState().toggleMaximize(w.id) })
      if (canMin) out.push({ id: "minimize", label: b.minimize === "dock" ? "Minimize" : b.minimize === "shade" ? "Collapse" : "Miniaturize", onSelect: () => void eng.minimizeWindow(w.id) })
      if (out.length) out.push({ kind: "separator" })
      out.push({ id: "close", label: "Close", onSelect: () => void eng.closeWindow(w.id) })
      return out
    }
    return [
      { id: "restore", label: "&Restore", disabled: !w.maximized, onSelect: () => eng.desk.getState().toggleMaximize(w.id) },
      { id: "move", label: "&Move", disabled: !!w.maximized, onSelect: () => moveMode(eng, w.id, "move") },
      { id: "size", label: "&Size", disabled: !!w.maximized || !resizable || !!w.shaded, onSelect: () => moveMode(eng, w.id, "size") },
      { id: "minimize", label: "Mi&nimize", disabled: !canMin, onSelect: () => void eng.minimizeWindow(w.id) },
      { id: "maximize", label: "Ma&ximize", disabled: !canMax || !!w.maximized, onSelect: () => eng.desk.getState().toggleMaximize(w.id) },
      { kind: "separator" },
      { id: "close", label: "&Close", shortcut: { key: "F4", alt: true }, default: true, onSelect: () => void eng.closeWindow(w.id) },
    ] satisfies MenuEntry[]
  })
}

/** Text fields get the era's own Edit menu on right-click. */
function useTextFieldMenu() {
  const eng = useEngine()
  const win = eng.pack.behaviour.dialect === "win"
  useCtx("text", (_at, target) => {
    const el = target.closest<HTMLTextAreaElement | HTMLInputElement>("textarea, input")
    if (!el) return null
    el.focus({ preventScroll: true })
    const has = (el.selectionStart ?? 0) !== (el.selectionEnd ?? 0)
    const ro = el.readOnly || el.disabled
    const run = (cmd: string) => () => {
      el.focus({ preventScroll: true })
      document.execCommand(cmd)
    }
    return [
      { id: "undo", label: win ? "&Undo" : "Undo", disabled: ro, onSelect: run("undo") },
      { kind: "separator" },
      { id: "cut", label: win ? "Cu&t" : "Cut", disabled: !has || ro, onSelect: run("cut") },
      { id: "copy", label: win ? "&Copy" : "Copy", disabled: !has, onSelect: run("copy") },
      {
        id: "paste",
        label: win ? "&Paste" : "Paste",
        disabled: ro || !navigator.clipboard?.readText,
        onSelect: () =>
          void navigator.clipboard.readText().then(
            (t) => {
              el.focus({ preventScroll: true })
              document.execCommand("insertText", false, t)
            },
            () => {},
          ),
      },
      { id: "delete", label: win ? "&Delete" : "Clear", disabled: !has || ro, onSelect: run("delete") },
      { kind: "separator" },
      { id: "select-all", label: win ? "Select &All" : "Select All", onSelect: run("selectAll") },
    ] satisfies MenuEntry[]
  })
}
