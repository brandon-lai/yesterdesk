import { describe, expect, it } from "vitest"
import type { MenuDef } from "./types"
import { findMnemonicMenu, findShortcut, matches, parseMnemonic, routeMenus, shortcutLabel } from "./menu-model"

const noop = () => {}
const key = (k: string, m: Partial<{ ctrl: boolean; meta: boolean; shift: boolean; alt: boolean }> = {}) => ({
  key: k,
  ctrlKey: !!m.ctrl,
  metaKey: !!m.meta,
  shiftKey: !!m.shift,
  altKey: !!m.alt,
})

const fileMenu: MenuDef = {
  id: "file",
  label: "&File",
  items: [
    { id: "new", label: "&New", shortcut: { key: "N", mod: true }, onSelect: noop },
    { id: "save", label: "&Save", shortcut: { key: "S", mod: true }, onSelect: noop },
    { id: "saveas", label: "Save &As...", shortcut: { key: "S", mod: true, shift: true }, onSelect: noop },
    { kind: "separator" },
    { id: "gone", label: "Gone", shortcut: { key: "G", mod: true }, disabled: true, onSelect: noop },
    {
      kind: "submenu",
      id: "more",
      label: "More",
      items: [{ id: "deep", label: "Deep", shortcut: { key: "F2" }, onSelect: noop }],
    },
  ],
}
const editMenu: MenuDef = { id: "edit", label: "&Edit", items: [] }

describe("menu routing under each behaviour rule", () => {
  const byWindow = { a: [fileMenu], b: [editMenu] }
  const desktop: MenuDef[] = [{ id: "desk", label: "Desk", items: [] }]

  it("in-window: each window keeps its own menus and there is no screen bar", () => {
    const r = routeMenus("in-window", "a", byWindow, desktop)
    expect(r.bar).toBeNull()
    expect(r.inWindow).toEqual(byWindow)
  })

  it("global-bar: the bar follows the active window", () => {
    expect(routeMenus("global-bar", "a", byWindow, desktop)).toMatchObject({ bar: [fileMenu], barOwner: "a", inWindow: {} })
    expect(routeMenus("global-bar", "b", byWindow, desktop).bar).toEqual([editMenu])
  })

  it("global-bar: the desktop's menus show when nothing is active", () => {
    expect(routeMenus("global-bar", null, byWindow, desktop)).toMatchObject({ bar: desktop, barOwner: null })
  })

  it("vertical-column routes like the global bar", () => {
    expect(routeMenus("vertical-column", "b", byWindow, desktop).bar).toEqual([editMenu])
    expect(routeMenus("vertical-column", "zzz", byWindow, desktop).bar).toEqual(desktop)
  })
})

describe("shortcuts", () => {
  it("Windows uses Ctrl only", () => {
    expect(matches({ key: "S", mod: true }, key("s", { ctrl: true }), "win")).toBe(true)
    expect(matches({ key: "S", mod: true }, key("s", { meta: true }), "win")).toBe(false)
  })

  it("the Macs and NeXT take Command or Ctrl", () => {
    expect(matches({ key: "S", mod: true }, key("s", { meta: true }), "mac")).toBe(true)
    expect(matches({ key: "S", mod: true }, key("s", { ctrl: true }), "next")).toBe(true)
  })

  it("Shift must match exactly", () => {
    expect(findShortcut([fileMenu], key("s", { ctrl: true }), "win")?.id).toBe("save")
    expect(findShortcut([fileMenu], key("S", { ctrl: true, shift: true }), "win")?.id).toBe("saveas")
  })

  it("skips disabled items and finds items in submenus", () => {
    expect(findShortcut([fileMenu], key("g", { ctrl: true }), "win")).toBeNull()
    expect(findShortcut([fileMenu], key("F2"), "win")?.id).toBe("deep")
  })

  it("writes shortcuts in each dialect", () => {
    expect(shortcutLabel({ key: "S", mod: true, shift: true }, "win")).toBe("Ctrl+Shift+S")
    expect(shortcutLabel({ key: "S", mod: true, shift: true }, "mac")).toBe("\u21E7\u2318S")
  })
})

describe("mnemonics", () => {
  it("parses the marked letter", () => {
    expect(parseMnemonic("E&xit")).toEqual({ text: "Exit", key: "x", index: 1 })
    expect(parseMnemonic("Save && Quit")).toEqual({ text: "Save & Quit", key: null, index: -1 })
  })
  it("finds the menu Alt+letter opens", () => {
    expect(findMnemonicMenu([fileMenu, editMenu], "E")?.id).toBe("edit")
    expect(findMnemonicMenu([fileMenu, editMenu], "q")).toBeNull()
  })
})
