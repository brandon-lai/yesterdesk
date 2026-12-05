// Program Manager: Windows 3.1's shell. Program groups are small windows
// inside its own, each holding icons that start the era's apps; a minimized
// group waits as an icon along the bottom. Only Windows 3.1 runs it, but it
// is an app like the others: the pack gives it its groups and its look.
//
// The groups keep the era's behaviour: outline dragging and sizing, Cascade
// and Tile, Auto Arrange, Minimize on Use, and closing Program Manager ends
// the session. Beyond the era, for operability: each group is one Tab stop
// whose icons move with the arrow keys, and a right-click opens the menu of
// whatever is under it (Windows 3.1 had no right-click menus).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { Icon, useActive, useCtx, useDoubleClick, useEngine, useWinId, useWinProps, useWindowMenus } from "../../engine/react"
import type { ProgramItem, ProgramsOptions } from "../../engine/app-options"
import type { MenuDef, MenuEntry, ResizeEdge, WinState } from "../../engine/types"
import { cascade, initialGroups, MIN_H, MIN_W, tile, TITLE, type Box, type GroupState } from "./layout"

type Props = { groups?: Record<string, GroupState>; active?: string; picked?: Record<string, string>; auto?: boolean; minOnUse?: boolean }
type Group = NonNullable<ProgramsOptions["groups"]>[number]

const EDGES: ResizeEdge[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"]
const gridCols = (el: Element | null) => (el ? Math.max(1, getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length) : 1)

export default function ProgramManager() {
  const eng = useEngine()
  const id = useWinId()
  const winActive = useActive()
  const [p, set] = useWinProps<Props>()
  const o = useMemo(() => (eng.pack.apps.programs?.options ?? {}) as ProgramsOptions, [eng])
  const appTitle = eng.pack.apps.programs?.title ?? "Program Manager"
  const groups: Group[] = useMemo(() => o.groups ?? [], [o])
  const state = useMemo(() => ({ ...initialGroups(o), ...p.groups }), [o, p.groups])
  const auto = p.auto ?? true
  const minOnUse = p.minOnUse ?? false
  const restored = groups.filter((g) => !state[g.id]?.min)
  const minimized = groups.filter((g) => state[g.id]?.min)
  const top = [...restored].sort((a, b) => state[b.id].z - state[a.id].z)[0]
  const active = p.active && groups.some((g) => g.id === p.active) ? p.active : top?.id
  const maxed = restored.find((g) => state[g.id].max)
  const picked = (g: Group) => g.items.find((it) => it.id === p.picked?.[g.id]) ?? g.items[0]

  const wsRef = useRef<HTMLDivElement>(null)
  const [ws, setWs] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = wsRef.current
    if (!el) return
    const measure = () => setWs((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const [outline, setOutline] = useState<Box | null>(null)
  const dbl = useDoubleClick()

  // First run: write the starting layout, so it's saved like any later one.
  useEffect(() => {
    if (!p.groups) set({ groups: initialGroups(o) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const title = maxed ? `${appTitle} - [${maxed.title}]` : appTitle
  useEffect(() => {
    eng.desk.getState().setTitle(id, title)
  }, [eng, id, title])

  // Closing Program Manager ends the session, as it did: Exit Windows asks first.
  useEffect(() => {
    eng.closeGuards.set(id, async () => {
      eng.shutDown()
      return false
    })
    return () => {
      eng.closeGuards.delete(id)
    }
  }, [eng, id])

  const live = useRef({ state, ws, picked: p.picked })
  live.current = { state, ws, picked: p.picked }
  const patch = (next: Record<string, Partial<GroupState>>, extra: Partial<Props> = {}) => {
    const cur = live.current.state
    const out = { ...cur }
    for (const [k, v] of Object.entries(next)) out[k] = { ...cur[k], ...v }
    set({ groups: out, ...extra })
  }
  const pick = (gid: string, item: string) => set({ picked: { ...live.current.picked, [gid]: item } })
  const listEl = (gid: string) => wsRef.current?.querySelector<HTMLElement>(`[data-group="${gid}"] [role="listbox"]`) ?? null
  const focusGroup = (gid: string) => requestAnimationFrame(() => listEl(gid)?.focus({ preventScroll: true }))
  const zTop = () => Math.max(0, ...Object.values(live.current.state).map((g) => g.z))

  const restore = (gid: string) => {
    patch({ [gid]: { min: false, z: zTop() + 1 } }, { active: gid })
    eng.sound.play("restore")
    focusGroup(gid)
  }
  const activate = (gid: string, focus = true) => {
    const g = live.current.state[gid]
    if (!g) return
    if (g.min) return restore(gid)
    if (active !== gid || g.z !== zTop()) patch({ [gid]: { z: zTop() + 1 } }, { active: gid })
    if (focus) focusGroup(gid)
  }
  const minimize = (gid: string) => {
    const next = restored.filter((g) => g.id !== gid).sort((a, b) => state[b.id].z - state[a.id].z)[0]
    patch({ [gid]: { min: true, max: false } }, { active: next?.id ?? gid })
    eng.sound.play("minimize")
    requestAnimationFrame(() => (next ? listEl(next.id) : wsRef.current?.querySelector<HTMLElement>(`[data-icon-group="${gid}"]`))?.focus({ preventScroll: true }))
  }
  const toggleMax = (gid: string) => {
    patch({ [gid]: { max: !state[gid].max, min: false, z: zTop() + 1 } }, { active: gid })
    focusGroup(gid)
  }
  const launch = (it: ProgramItem) => {
    const reuse = it.single ? (w: WinState) => w.props.pm === it.id : undefined
    eng.launch(it.app, { ...it.props, pm: it.id }, { reuse })
    if (minOnUse) void eng.minimizeWindow(id)
  }
  const cycle = (from: string) => {
    const i = groups.findIndex((g) => g.id === from)
    const next = groups[(i + 1) % groups.length]
    if (next && next.id !== from) activate(next.id)
  }

  /** Outline dragging and sizing, as the era's windows did: only a rectangle moves until you let go. */
  const track = (e: PointerEvent<HTMLElement>, gid: string, edge: ResizeEdge | null) => {
    if (e.button !== 0) return
    const g = state[gid]
    if (!g || g.max) return
    e.preventDefault()
    e.stopPropagation()
    activate(gid)
    const el = e.currentTarget
    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      // A pointer the browser no longer tracks; the drag still works without capture.
    }
    const s = eng.screen.scale || 1
    const sx = e.clientX
    const sy = e.clientY
    let box: Box = { x: g.x, y: g.y, w: g.w, h: g.h }
    let moved = false
    const W = live.current.ws.w
    const H = live.current.ws.h
    const onMove = (ev: globalThis.PointerEvent) => {
      const dx = Math.round((ev.clientX - sx) / s)
      const dy = Math.round((ev.clientY - sy) / s)
      if (!moved && Math.abs(dx) + Math.abs(dy) < 2) return
      moved = true
      if (!edge) {
        box = { ...box, x: Math.min(W - 32, Math.max(32 - g.w, g.x + dx)), y: Math.min(H - TITLE, Math.max(0, g.y + dy)) }
      } else {
        let { x, y, w, h } = g
        if (edge.includes("e")) w = Math.max(MIN_W, g.w + dx)
        if (edge.includes("s")) h = Math.max(MIN_H, g.h + dy)
        if (edge.includes("w")) {
          w = Math.max(MIN_W, g.w - dx)
          x = g.x + g.w - w
        }
        if (edge.includes("n")) {
          h = Math.max(MIN_H, g.h - dy)
          y = Math.max(0, g.y + g.h - h)
          h = g.y + g.h - y
        }
        box = { x, y, w, h }
      }
      setOutline(box)
    }
    const onUp = () => {
      el.removeEventListener("pointermove", onMove)
      el.removeEventListener("pointerup", onUp)
      el.removeEventListener("pointercancel", onUp)
      setOutline(null)
      if (moved) patch({ [gid]: box })
    }
    el.addEventListener("pointermove", onMove)
    el.addEventListener("pointerup", onUp)
    el.addEventListener("pointercancel", onUp)
  }

  const doCascade = () => {
    const order = [...restored].sort((a, b) => state[a.id].z - state[b.id].z).map((g) => g.id)
    const boxes = cascade(order, ws)
    patch(Object.fromEntries(order.map((gid, i) => [gid, { ...boxes[gid], max: false, z: i + 1 }])))
  }
  const doTile = () => {
    const order = restored.map((g) => g.id)
    const boxes = tile(order, ws, minimized.length ? 64 : 0)
    patch(Object.fromEntries(order.map((gid) => [gid, { ...boxes[gid], max: false }])))
  }
  // With Auto Arrange off, each group keeps the columns its icons have now.
  const arrange = () => {
    if (!active || auto) return
    patch({ [active]: { cols: undefined } })
    requestAnimationFrame(() => patch({ [active]: { cols: gridCols(listEl(active)) } }))
  }
  const toggleAuto = () => {
    if (auto) patch(Object.fromEntries(restored.map((g) => [g.id, { cols: gridCols(listEl(g.id)) }])), { auto: false })
    else set({ auto: true })
  }

  const activeGroup = groups.find((x) => x.id === active)
  const activeItem = activeGroup && !state[activeGroup.id]?.min ? picked(activeGroup) : undefined
  const menus: MenuDef[] = useMemo(
    () => [
      {
        id: "file",
        label: "&File",
        items: [
          { id: "open", label: "&Open", disabled: !activeItem, onSelect: () => activeItem && launch(activeItem) },
          { kind: "separator" },
          { id: "exit", label: "E&xit Windows...", onSelect: () => eng.shutDown() },
        ],
      },
      {
        id: "options",
        label: "&Options",
        items: [
          { id: "auto", label: "&Auto Arrange", checked: auto, onSelect: toggleAuto },
          { id: "minuse", label: "&Minimize on Use", checked: minOnUse, onSelect: () => set({ minOnUse: !minOnUse }) },
        ],
      },
      {
        id: "window",
        label: "&Window",
        items: [
          { id: "cascade", label: "&Cascade", shortcut: { key: "F5", shift: true }, disabled: !restored.length, onSelect: doCascade },
          { id: "tile", label: "&Tile", shortcut: { key: "F4", shift: true }, disabled: !restored.length, onSelect: doTile },
          { id: "arrange", label: "&Arrange Icons", disabled: auto || !activeItem, onSelect: arrange },
          { kind: "separator" },
          ...groups.map((x, i): MenuEntry => ({ id: `group-${x.id}`, label: `&${i + 1} ${x.title}`, checked: x.id === active, radio: true, onSelect: () => activate(x.id) })),
        ],
      },
      { id: "help", label: "&Help", items: [{ id: "about", label: `&About ${appTitle}...`, onSelect: () => eng.about() }] },
    ],
    // The handlers close over this render's state, and the menus change with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [groups, state, active, auto, minOnUse, p.picked, ws, appTitle],
  )
  useWindowMenus(menus)

  // A group's control menu: from its control box, Alt+Hyphen, or a right-click.
  const groupMenu = (gid: string): MenuEntry[] => {
    const g = state[gid]
    return [
      { id: "restore", label: "&Restore", disabled: !g.min && !g.max, onSelect: () => (g.min ? restore(gid) : toggleMax(gid)) },
      { id: "minimize", label: "Mi&nimize", disabled: !!g.min, onSelect: () => minimize(gid) },
      { id: "maximize", label: "Ma&ximize", disabled: !!g.max, onSelect: () => toggleMax(gid) },
      { kind: "separator" },
      { id: "close", label: "&Close", shortcut: { key: "F4", mod: true }, disabled: !!g.min, onSelect: () => minimize(gid) },
      { kind: "separator" },
      { id: "next", label: "Nex&t", shortcut: { key: "F6", mod: true }, disabled: groups.length < 2, onSelect: () => cycle(gid) },
    ]
  }
  useCtx(`pm:${id}`, (_at, target) => {
    const gid = target.closest<HTMLElement>("[data-group]")?.dataset.group ?? target.closest<HTMLElement>("[data-icon-group]")?.dataset.iconGroup
    if (!gid) return null
    const onTitle = !!target.closest(".yd-pgroup-title")
    const itemId = target.closest<HTMLElement>("[data-item]")?.dataset.item ?? (target.matches('[role="listbox"]') ? live.current.picked?.[gid] : undefined)
    const it = !onTitle && itemId ? groups.find((x) => x.id === gid)?.items.find((x) => x.id === itemId) : undefined
    if (it) return [{ id: "open", label: "&Open", default: true, onSelect: () => launch(it) }]
    return groupMenu(gid)
  })
  const openControl = (el: HTMLElement | null | undefined) => {
    if (!el?.isConnected) return
    const r = el.getBoundingClientRect()
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left, clientY: r.bottom, button: 2 }))
  }

  const onListKey = (e: KeyboardEvent<HTMLElement>, g: Group) => {
    const items = g.items
    const cur = Math.max(0, items.indexOf(picked(g)))
    const cols = gridCols(e.currentTarget)
    const go = (i: number) => {
      const it = items[Math.max(0, Math.min(items.length - 1, i))]
      if (it) pick(g.id, it.id)
    }
    if (e.key === "Enter" && !e.altKey) {
      const it = items[cur]
      if (it) launch(it)
    } else if (e.key === "ArrowRight") go(cur + 1)
    else if (e.key === "ArrowLeft") go(cur - 1)
    else if (e.key === "ArrowDown") go(cur + cols)
    else if (e.key === "ArrowUp") go(cur - cols)
    else if (e.key === "Home") go(0)
    else if (e.key === "End") go(items.length - 1)
    else if (e.key === "-" && e.altKey) openControl(e.currentTarget.closest("[data-group]")?.querySelector<HTMLElement>(".yd-pgroup-sys"))
    else if (e.key === "F6" && e.ctrlKey) cycle(g.id)
    else if (e.key === "F4" && e.ctrlKey) minimize(g.id)
    else if (e.key.length === 1 && /\w/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // A letter jumps to the next icon whose name starts with it.
      const k = e.key.toLowerCase()
      const hit = [...items.slice(cur + 1), ...items.slice(0, cur + 1)].find((it) => it.label.toLowerCase().startsWith(k))
      if (hit) pick(g.id, hit.id)
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault()
  return (
    <div ref={wsRef} className="yd-content yd-programs" data-ctx={`pm:${id}`}>
      {restored.map((g) => {
        const st = state[g.id]
        const isActive = g.id === active
        const pk = picked(g)
        const box = st.max ? { x: 0, y: 0, w: ws.w, h: ws.h } : st
        return (
          <section
            key={g.id}
            className="yd-pgroup"
            data-group={g.id}
            data-active={isActive || undefined}
            data-lit={(isActive && winActive) || undefined}
            data-max={st.max || undefined}
            aria-label={g.title}
            style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h, zIndex: st.z }}
            onPointerDown={() => activate(g.id)}
          >
            <div
              className="yd-pgroup-title"
              onMouseDown={keepFocus}
              onPointerDown={(e) => {
                if (e.button !== 0 || (e.target as Element).closest("button")) return
                if (dbl(e, `title:${g.id}`)) {
                  e.stopPropagation()
                  toggleMax(g.id)
                  return
                }
                track(e, g.id, null)
              }}
            >
              <button type="button" className="yd-pgroup-sys" tabIndex={-1} aria-label={`${g.title} control menu`} aria-haspopup="menu" onMouseDown={keepFocus} onClick={(e) => openControl(e.currentTarget)} />
              <span className="yd-pgroup-text">{g.title}</span>
              <button type="button" className="yd-pgroup-cap" data-cap="min" tabIndex={-1} aria-label={`Minimize ${g.title}`} onMouseDown={keepFocus} onClick={() => minimize(g.id)} />
              <button
                type="button"
                className="yd-pgroup-cap"
                data-cap={st.max ? "restore" : "max"}
                tabIndex={-1}
                aria-label={`${st.max ? "Restore" : "Maximize"} ${g.title}`}
                onMouseDown={keepFocus}
                onClick={() => toggleMax(g.id)}
              />
            </div>
            <div
              className="yd-pgroup-items yd-scroll"
              role="listbox"
              aria-label={g.title}
              tabIndex={0}
              aria-activedescendant={pk ? `${id}-${g.id}-${pk.id}` : undefined}
              // Focus makes a group the active one, as in Program Manager, so a
              // Tab into it lights its selection and title bar.
              onFocus={(e) => {
                if (e.target === e.currentTarget) activate(g.id, false)
              }}
              style={!auto && st.cols ? { gridTemplateColumns: `repeat(${st.cols}, var(--pm-cell, 75px))` } : undefined}
              onKeyDown={(e) => onListKey(e, g)}
            >
              {g.items.map((it) => (
                <div
                  key={it.id}
                  id={`${id}-${g.id}-${it.id}`}
                  className="yd-picon"
                  role="option"
                  aria-selected={it.id === pk?.id}
                  data-item={it.id}
                  data-selected={it.id === pk?.id || undefined}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return
                    pick(g.id, it.id)
                    if (dbl(e, `${g.id}:${it.id}`)) launch(it)
                  }}
                >
                  <Icon id={it.icon} />
                  <span className="yd-picon-label">{it.label}</span>
                </div>
              ))}
            </div>
            {st.max ? null : EDGES.map((edge) => <span key={edge} className="yd-grip" data-edge={edge} aria-hidden="true" onPointerDown={(e) => track(e, g.id, edge)} />)}
          </section>
        )
      })}
      {minimized.length ? (
        <div className="yd-pgroup-icons">
          {minimized.map((g) => (
            <button
              key={g.id}
              type="button"
              className="yd-pgroup-icon"
              data-icon-group={g.id}
              data-selected={g.id === p.active || undefined}
              aria-label={`${g.title}, minimized group`}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                set({ active: g.id })
                if (dbl(e, `icon:${g.id}`)) restore(g.id)
              }}
              onFocus={() => {
                if (p.active !== g.id) set({ active: g.id })
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return
                e.preventDefault()
                restore(g.id)
              }}
            >
              <Icon id={o.groupIcon ?? "folder"} />
              <span>{g.title}</span>
            </button>
          ))}
        </div>
      ) : null}
      {outline ? <div className="yd-outline yd-pgroup-outline" style={{ transform: `translate(${outline.x}px, ${outline.y}px)`, width: outline.w, height: outline.h }} aria-hidden="true" /> : null}
    </div>
  )
}
