import { describe, expect, it } from "vitest"
import type { MenuDef, MenuEntry } from "./types"
import { findMnemonicMenu, findShortcut, matches, parseMnemonic, routeMenus, shortcutLabel, type RouteWin } from "./menu-model"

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
  const desktop: MenuDef[] = [{ id: "desk", label: "Desk", items: [{ id: "nf", label: "New Folder", shortcut: { key: "N", mod: true }, onSelect: noop }] }]
  const win = (id: string, more: Partial<RouteWin> = {}): RouteWin => ({ id, app: "text", ...more })
  const allDisabled = (menus: MenuDef[]) => {
    const walk = (items: MenuEntry[]): boolean =>
      items.every((it) => it.kind === "separator" || (it.kind === "submenu" ? walk(it.items) : it.disabled === true))
    return menus.every((m) => walk(m.items))
  }

  it("in-window: each window keeps its own menus and there is no screen bar", () => {
    const r = routeMenus("in-window", win("a"), byWindow, desktop)
    expect(r.bar).toBeNull()
    expect(r.inWindow).toEqual(byWindow)
  })

  it("global-bar: the bar follows the active window", () => {
    expect(routeMenus("global-bar", win("a"), byWindow, desktop)).toMatchObject({ bar: [fileMenu], barOwner: "a", inWindow: {} })
    expect(routeMenus("global-bar", win("b"), byWindow, desktop).bar).toEqual([editMenu])
  })

  it("global-bar: the desktop's menus show when nothing is active", () => {
    expect(routeMenus("global-bar", null, byWindow, desktop)).toMatchObject({ bar: desktop, barOwner: null })
  })

  it("vertical-column routes like the global bar", () => {
    expect(routeMenus("vertical-column", win("b"), byWindow, desktop).bar).toEqual([editMenu])
    expect(routeMenus("vertical-column", win("zzz"), byWindow, desktop).bar).toEqual(desktop)
  })

  it("a window with no menus leaves the desktop's up, like a desk accessory", () => {
    expect(routeMenus("global-bar", win("da", { app: "display" }), byWindow, desktop)).toMatchObject({ bar: desktop, barOwner: null })
  })

  it("an app that owns the bar takes it even with no menus of its own", () => {
    const ownsBar = (app: string) => app === "display"
    expect(routeMenus("global-bar", win("prefs", { app: "display" }), byWindow, desktop, { ownsBar })).toMatchObject({ bar: [], barOwner: "prefs" })
    // Apps with menus are unaffected, and so are apps that don't own the bar.
    expect(routeMenus("global-bar", win("a"), byWindow, desktop, { ownsBar }).bar).toEqual([fileMenu])
    expect(routeMenus("global-bar", win("da", { app: "about" }), byWindow, desktop, { ownsBar }).bar).toEqual(desktop)
  })

  it("a dialog shows its window's menus with every item dimmed, and shortcuts stop", () => {
    const windows = [win("a"), win("dlg", { app: "dialog", dialog: true, parent: "a" })]
    const r = routeMenus("global-bar", windows[1], byWindow, desktop, { windows })
    expect(r).toMatchObject({ barOwner: "a", modal: true })
    expect(r.bar!.map((m) => m.id)).toEqual(["file"])
    expect(allDisabled(r.bar!)).toBe(true)
    expect(findShortcut(r.bar!, key("s", { meta: true }), "mac")).toBeNull()
    expect(findShortcut(r.bar!, key("F2"), "mac")).toBeNull()
    // The menus the window registered are left as they were.
    expect(allDisabled([fileMenu])).toBe(false)
  })

  it("a dialog with no window of its own dims the desktop's menus", () => {
    const shut = win("shut", { app: "dialog", dialog: true })
    const r = routeMenus("global-bar", shut, byWindow, desktop, { windows: [shut] })
    expect(r).toMatchObject({ barOwner: null, modal: true })
    expect(r.bar!.map((m) => m.id)).toEqual(["desk"])
    expect(findShortcut(r.bar!, key("n", { meta: true }), "mac")).toBeNull()
    expect(findShortcut(desktop, key("n", { meta: true }), "mac")?.id).toBe("nf")
  })

  it("nested dialogs route to the window at the bottom of the chain", () => {
    const windows = [win("b"), win("save", { app: "dialog", dialog: true, parent: "b" }), win("alert", { app: "dialog", dialog: true, parent: "save" })]
    const r = routeMenus("global-bar", windows[2], byWindow, desktop, { windows })
    expect(r).toMatchObject({ barOwner: "b", modal: true })
    expect(r.bar!.map((m) => m.id)).toEqual(["edit"])
  })

  it("a dialog whose window has gone falls back to the desktop's menus, dimmed", () => {
    const orphan = win("dlg", { app: "dialog", dialog: true, parent: "closed" })
    const r = routeMenus("vertical-column", orphan, byWindow, desktop, { windows: [orphan] })
    expect(r).toMatchObject({ barOwner: null, modal: true })
    expect(allDisabled(r.bar!)).toBe(true)
  })

  it("a dialog dims the commands in NeXT's column too", () => {
    const hide = { id: "hide", label: "Hide", items: [], onSelect: () => {} }
    const windows = [win("dlg", { app: "dialog", dialog: true })]
    const r = routeMenus("vertical-column", windows[0], byWindow, [...desktop, hide], { windows })
    expect(r.bar!.find((m) => m.id === "hide")?.disabled).toBe(true)
    expect(hide).not.toHaveProperty("disabled")
  })

  it("in-window menus are untouched by a dialog", () => {
    const windows = [win("a"), win("dlg", { app: "dialog", dialog: true, parent: "a" })]
    expect(routeMenus("in-window", windows[1], byWindow, desktop, { windows })).toEqual({ bar: null, barOwner: null, inWindow: byWindow })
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
    // NeXT writes the bare key equivalent: lowercase, uppercase with Shift.
    expect(shortcutLabel({ key: "S", mod: true }, "next")).toBe("s")
    expect(shortcutLabel({ key: "s", mod: true, shift: true }, "next")).toBe("S")
    // XP's Go To menu spells the arrows out; the Macs draw them.
    expect(shortcutLabel({ key: "ArrowLeft", alt: true }, "win")).toBe("Alt+Left Arrow")
    expect(shortcutLabel({ key: "ArrowUp", mod: true }, "mac")).toBe("\u2318\u2191")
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
