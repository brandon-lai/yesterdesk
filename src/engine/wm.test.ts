import { describe, expect, it } from "vitest"
import type { WinState } from "./types"
import {
  activateFromShelf,
  add,
  cascade,
  clampPosition,
  close,
  focus,
  minimize,
  modalFor,
  normalizeZ,
  overlaps,
  restore,
  tile,
  toggleMaximize,
  type WmState,
} from "./wm"

let t = 0
const w = (id: string, extra: Partial<WinState> = {}): Omit<WinState, "z"> => ({
  id,
  app: "text",
  title: id,
  x: 10,
  y: 10,
  w: 200,
  h: 100,
  props: {},
  createdAt: ++t,
  ...extra,
})
const empty: WmState = { windows: [], focusedId: null, zTop: 0 }
const order = (s: WmState) => [...s.windows].sort((a, b) => a.z - b.z).map((x) => x.id)

describe("focus and z-order", () => {
  it("opens each new window on top, focused", () => {
    let s = add(empty, w("a"))
    s = add(s, w("b"))
    s = add(s, w("c"))
    expect(order(s)).toEqual(["a", "b", "c"])
    expect(s.focusedId).toBe("c")
  })

  it("raises a clicked window without disturbing the others' order", () => {
    let s = [w("a"), w("b"), w("c")].reduce(add, empty)
    s = focus(s, "a")
    expect(order(s)).toEqual(["b", "c", "a"])
    expect(s.focusedId).toBe("a")
  })

  it("is a no-op when the window is already focused and on top", () => {
    const s = [w("a"), w("b")].reduce(add, empty)
    expect(focus(s, "b")).toBe(s)
  })

  it("hands focus to a modal dialog and raises its owner with it", () => {
    let s = [w("a"), w("b")].reduce(add, empty)
    s = add(s, w("dlg", { parent: "a", dialog: true }))
    s = focus(s, "b")
    expect(s.focusedId).toBe("b") // a dialog blocks only its owner
    s = focus(s, "a")
    expect(s.focusedId).toBe("dlg")
    expect(order(s)).toEqual(["b", "a", "dlg"])
    expect(modalFor(s, "a")?.id).toBe("dlg")
  })

  it("focuses the desktop with null", () => {
    const s = focus(add(empty, w("a")), null)
    expect(s.focusedId).toBeNull()
  })

  it("normalizes runaway z values and keeps the order", () => {
    const s: WmState = {
      windows: [
        { ...w("a"), z: 20000 } as WinState,
        { ...w("b"), z: 15000 } as WinState,
      ],
      focusedId: "a",
      zTop: 20000,
    }
    const n = normalizeZ(s)
    expect(n.zTop).toBe(2)
    expect(order(n)).toEqual(["b", "a"])
  })
})

describe("close", () => {
  it("passes focus to the next window down", () => {
    let s = [w("a"), w("b"), w("c")].reduce(add, empty)
    s = focus(s, "a")
    s = close(s, "a")
    expect(s.focusedId).toBe("c")
  })

  it("returns focus to the owner when a dialog closes", () => {
    let s = [w("a"), w("b")].reduce(add, empty)
    s = add(s, w("dlg", { parent: "a", dialog: true }))
    s = close(s, "dlg")
    expect(s.focusedId).toBe("a")
  })

  it("closes a window's dialogs with it", () => {
    let s = add(empty, w("a"))
    s = add(s, w("dlg", { parent: "a", dialog: true }))
    s = close(s, "a")
    expect(s.windows).toHaveLength(0)
    expect(s.focusedId).toBeNull()
  })
})

describe("minimize and restore", () => {
  it("minimizing the active window focuses the next visible one", () => {
    let s = [w("a"), w("b"), w("c")].reduce(add, empty)
    s = minimize(s, "c")
    expect(s.focusedId).toBe("b")
    s = minimize(s, "b")
    expect(s.focusedId).toBe("a")
    s = minimize(s, "a")
    expect(s.focusedId).toBeNull()
  })

  it("restore brings the window back on top and focused", () => {
    let s = [w("a"), w("b")].reduce(add, empty)
    s = minimize(s, "a")
    s = restore(s, "a")
    expect(s.windows.find((x) => x.id === "a")?.minimized).toBe(false)
    expect(order(s)).toEqual(["b", "a"])
    expect(s.focusedId).toBe("a")
  })

  it("a taskbar button restores, raises, or minimizes the active window", () => {
    let s = [w("a"), w("b")].reduce(add, empty)
    s = activateFromShelf(s, "a") // behind: raise
    expect(s.focusedId).toBe("a")
    s = activateFromShelf(s, "a") // active: minimize
    expect(s.windows.find((x) => x.id === "a")?.minimized).toBe(true)
    expect(s.focusedId).toBe("b")
    s = activateFromShelf(s, "a") // minimized: restore
    expect(s.focusedId).toBe("a")
    expect(s.windows.find((x) => x.id === "a")?.minimized).toBe(false)
  })

  it("minimizing an owner takes its dialogs along", () => {
    let s = add(empty, w("a"))
    s = add(s, w("dlg", { parent: "a", dialog: true }))
    s = minimize(s, "a")
    expect(s.windows.every((x) => x.minimized)).toBe(true)
    s = restore(s, "a")
    expect(s.focusedId).toBe("dlg")
  })
})

describe("maximize", () => {
  it("fills the work area and restores the old frame", () => {
    const area = { x: 0, y: 0, w: 640, h: 452 }
    let s = add(empty, w("a", { x: 30, y: 40, w: 200, h: 120 }))
    s = toggleMaximize(s, "a", area)
    expect(s.windows[0]).toMatchObject({ maximized: true, x: 0, y: 0, w: 640, h: 452 })
    s = toggleMaximize(s, "a", area)
    expect(s.windows[0]).toMatchObject({ maximized: false, x: 30, y: 40, w: 200, h: 120 })
  })
})

describe("placement", () => {
  const area = { x: 0, y: 0, w: 640, h: 452 }
  it("cascades new windows and skips taken spots", () => {
    let s = empty
    const spots: string[] = []
    for (let i = 0; i < 4; i++) {
      const p = cascade(s, { w: 300, h: 200 }, area, 22)
      spots.push(`${p.x},${p.y}`)
      s = add(s, w(`w${i}`, { ...p }))
    }
    expect(new Set(spots).size).toBe(4)
  })

  it("keeps a title bar reachable", () => {
    expect(clampPosition({ x: -1000, y: -50, w: 200, h: 100 }, area)).toEqual({ x: -176, y: 0 })
    expect(clampPosition({ x: 9999, y: 9999, w: 200, h: 100 }, area)).toEqual({ x: 616, y: 434 })
  })
})

describe("the tiling rule (Windows 1.0)", () => {
  const area = { x: 0, y: 0, w: 640, h: 440 }
  it("never lets two windows overlap, at any count", () => {
    for (let n = 1; n <= 6; n++) {
      const wins = Array.from({ length: n }, (_, i) => ({ ...w(`t${i}`), z: i }) as WinState)
      const rects = [...tile(wins, area).values()]
      expect(rects).toHaveLength(n)
      for (let i = 0; i < rects.length; i++)
        for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i], rects[j])).toBe(false)
      const covered = rects.reduce((a, r) => a + r.w * r.h, 0)
      expect(covered).toBe(area.w * area.h)
    }
  })
  it("leaves minimized windows and dialogs out", () => {
    const wins = [
      { ...w("a"), z: 1 } as WinState,
      { ...w("b", { minimized: true }), z: 2 } as WinState,
      { ...w("c", { dialog: true }), z: 3 } as WinState,
    ]
    expect([...tile(wins, area).keys()]).toEqual(["a"])
  })
})
