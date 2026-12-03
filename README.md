# Yesterdesk

> "Desktops is one website where you can step into the most important desktop operating systems from 1981 to the 2000s."
> (the PRD's one sentence; Desktops was its placeholder name)

Yesterdesk rebuilds the desktops people remember in HTML, CSS and TypeScript, from original drawings, sounds and code, and each one is your own desk again when you come back. It is a personal experiment, not a product. The bar is the PRD's: it feels right, from the look and the sounds to the way windows behave.

- **Live:** https://yesterdesk.vercel.app
- **Design of the site's own surfaces:** [DESIGN.md](DESIGN.md). Inside each era the PRD pins the look, and the era wins.
- **Credits and licences:** [CREDITS.md](CREDITS.md).

Yesterdesk is an unofficial recreation. It isn't affiliated with or endorsed by Apple, Microsoft, NeXT or any other company that made these systems. Their names only label the eras.

## Status

| Phase | What | State |
| --- | --- | --- |
| 1 | Engine and Windows 95 | Done. Gate passed in a real Chrome quit and relaunch (`tests/e2e/gate1.mjs`). |
| 2 | Mac System 1 and Mac OS X Aqua | Done. Aqua's own commit (08b4e63) touches only `src/packs/aqua/`; see [The Aqua gate](#the-aqua-gate). |
| 3 | Shared files across eras | |
| 4 | Timeline landing, boots, shutdowns, sounds | |
| 5 | NeXTSTEP, Windows 3.1, Windows XP | |
| 6 | Export and import as .zip; published snapshots (behind a flag) | |
| 7 | Tier 2 and Tier 3 | |

## Eras

| Era | Route | Screen | Apps |
| --- | --- | --- | --- |
| Mac System 1 (1984) | `/system1` | 512×342 | Finder, Note Pad, MacPaint, Puzzle, Control Panel, About |
| Windows 95 (1995) | `/win95` | 640×480 | Explorer, Notepad, Paint, Minesweeper, Display Properties, About |
| Mac OS X (2001) | `/macosx` | 1024×768 | Finder, TextEdit, Paint, Puzzle, System Preferences, About |

Each era gets one desk per browser: `/win95` opens yours, `/win95?fresh` starts a clean one.

## Decisions

Every decision the PRD left open, with the reason.

### The name: Yesterdesk

*PRD open question: "Name. 'Desktops' is a placeholder."*

Yesterdesk is yesterday's desktops, and each one is your own desk again when you come back. That's the product in one word.

Names rejected, from a search on 3 December:

- **Bootdisk:** bootdisk.com was a well-known retro-PC site for boot disks, now kept on the Internet Archive. Same category.
- **Sneakernet:** sneakernet.eu is an offline file-sharing project, and sneakernet.vercel.app is taken.
- **Desktops** (the placeholder), **Diskette**, **Retrodesk**, **Deskdrawer**, **Panes** and **Coldboot:** their vercel.app addresses are taken.
- **Windowsill:** it contains a Microsoft trademark, and its address is taken.

No product named Yesterdesk turned up in a web search. github.com/brandon-lai/yesterdesk and yesterdesk.vercel.app were free (checked again before the Vercel project was created). A formal trademark search is left for the lawyer review.

### Stack

- **Vite, React 19, TypeScript and Zustand,** as the PRD fixes. Static hosting on Vercel, deployed only by pushing `main`.
- **Base UI (`@base-ui/react`) as the behaviour layer,** the primitives shadcn/ui is built on: menus, context menus, menu bars, dialogs and tooltips. They bring Escape, focus return, typeahead and roving focus for free. Each theme pack reskins them completely; no stock shadcn look appears anywhere.
- **The engine owns what a primitive can't do:** outline dragging, System 1's press-drag-release menus, zoom rectangles and the genie. Keyboard access stays.
- **Tailwind 4 only on the site's own surfaces** (the landing, the bar above the screen, settings). Eras are plain CSS scoped under each pack's root class, so no era's styles leak into another.
- **Window chrome and menus are DOM and CSS,** so text stays sharp and selectable. Paint, the games and effects use canvas.
- **Fonts:** three bitmap fonts drawn for this project (`scripts/fonts/glyphs.mjs`, built into `src/fonts/*.woff`) for the pixel eras; Open Sans (OFL) for Mac OS X; Libre Franklin and Archivo (both OFL) for the site's own surfaces. No system font from any real OS ships.

### Screens and scaling

- **Each era is a fixed screen at its own resolution:** System 1 512×342; Windows 3.1 and Windows 95 640×480; Windows XP and Mac OS X 1024×768; NeXTSTEP 1120×832 (the MegaPixel display).
- **It scales by whole device pixels** when it fits, with `image-rendering: pixelated`, and letterboxes the rest. When even 1× doesn't fit (a phone), it scales down to fit.
- **A Fill toggle** in the Desk menu above the screen trades whole pixels for a bigger picture. It's remembered per browser (`yesterdesk.fill`).

### Your own desk, and `?fresh`

- **One desk per era per browser,** created the first time you open that era, with a random ID. Its state lives in IndexedDB; its files live on the shared volume.
- **`?fresh` starts a clean desk with a new ID.** The old desk isn't deleted: it moves to a one-slot archive for that era, and "Restore previous desk" in the Desk menu brings it back (swapping the two). A second `?fresh` replaces the archive.
- **`?fresh` never touches the shared files.** They belong to every era, so a clean Windows 95 still sees the note System 1 wrote. Only the desk's own state starts over: wallpaper, icon positions, open windows, settings and scores.
- **The address drops `?fresh` once the new desk exists,** so a reload doesn't make another one. A fresh desk plays the full boot.

### Persistence

- **Files and folders on the browser's private file storage (OPFS).** Desk state (wallpaper, icon positions, open windows and their positions, settings, high scores) in IndexedDB.
- **Autosave 500 ms after a change** (at most 2 s while changes keep coming), and at once when the tab hides or the page goes away.
- **Every save starts in the task that asks for it** and commits its IndexedDB transaction explicitly. A save made while the page is hiding gets no later task to run in, so chaining it behind an earlier save lost it on a fast reload. IndexedDB still orders read-write transactions by creation, so an older state can't land after a newer one.
- **An interrupted save leaves nothing broken.** Files are written before the desk state that points at them. A new file is written under a temporary name and moved into place; an overwrite goes through `createWritable`, which swaps in whole on close. Desk state is one IndexedDB transaction, sanitized on load: a window whose file is gone opens empty with the file's name, rather than failing. Web Locks keep two tabs from writing the same desk at once.
- **Without OPFS** (some private windows, older Safari without `createWritable`), files go into IndexedDB instead, one transaction per write. The choice is made once per browser and remembered, so files never split across two stores.
- **`navigator.storage.persist()`** is asked from the first gesture. When the browser says no, the About box says the browser may clear the files when it runs short of space, and points at Export.

### Sound, and visiting an era directly

- **Sound starts only after a gesture.** Clicking an era on the timeline counts.
- **A direct visit to `/win95` with sound on shows a power screen** ("Turn on Windows 95"). Its button is the gesture, so the startup sound can play. With sound off, the desk boots straight away.
- **The first boot of a desk plays in full,** with no skip. Every later boot is a quick version you can click or press a key to skip.
- **Every era has a mute control** (the speaker in the tray or menu bar, and the bar above the screen), remembered per desk.

### Keyboard and operability

Where period accuracy and operability pulled apart, operability won in these places:

- **Every control has an accessible name;** every menu works by keyboard (Alt and the underlined letters in Windows); Escape closes menus and dialogs.
- **Focus is visible in each era's own idiom:** Windows' dotted focus rectangle, and on the Macs a 1 px dotted marquee 2 px outside the control. The early Macs showed no keyboard focus at all, so the marquee borrows the era's selection idiom.
- **Menus open by click as well as by press-drag-release,** and stay open until you pick or press Escape. F10 reaches the menu bar in every era; ⌘ shortcuts work on the Macs.
- **The browser's own shortcuts stay the browser's.** Yesterdesk never takes Ctrl or ⌘ with W, N, T, Q or Tab, and avoids Ctrl+Shift+N, Ctrl+L and Ctrl+E. Windows-style keys that are safe: Ctrl+Esc opens Start, Alt+Space the window menu, Alt+F4 closes, Shift+F10 opens the context menu, F5 inserts the time and date in Notepad.
- **Minesweeper can be played by keyboard** (arrows, Space to open, F or the menu key to flag), and on a phone with Flag Mode or a long press.
- **Paint's tools and colours work as radio groups by keyboard,** a colour can be set as background with Shift+Enter, Shift+click or right-click, and tooltips also show on keyboard focus. Drawing itself needs a pointer.
- **The About box lists storage in use and whether the browser promised to keep it,** where the period box listed memory free.

### Mac System 1

- **One menu bar at the top of the screen, and it changes with the active app** (`menus: "global-bar"`): the Finder's File, Edit, View and Special; File and Edit for Note Pad and MacPaint; Game for Puzzle. The first menu is Yesterdesk's own, marked with a rising sun of our own drawing: the Apple logo is a mark, so it doesn't appear.
- **Press-drag-release menus, owned by the engine.** Press a title, drag to an item, let go. Base UI has this gesture, but it reads the right-click layer's context straight from React and treats every menu under it as a context menu, so the engine arms the gesture on a left press and fires it on the release.
- **Windows drag and resize as dotted outlines,** resize from the grow box in the corner, and open with zoom rectangles. There's no minimize and no maximize, as in 1984.
- **Scroll bars are always shown,** a gray track with a white box. The box is proportional to the view (the era's wasn't), because it tells you how much there is.
- **Shut Down is in Special.** System 1 had none (you ejected the disk and switched the Mac off). Ours ends the session with a "You may now switch off" box, after later Systems, without the Macintosh name.
- **New Folder is in the File menu.** System 1 had you duplicate an Empty Folder; the command is easier to find. The speaker at the right end of the menu bar is the mute control.
- **MacPaint fills the screen and doesn't resize.** Its page is 576×720, MacPaint's own size. The scroll bars move the page instead of the hand tool, and the page border and status line are hidden.
- **Note Pad is an app on the disk,** not a desk accessory, so it opens text files like every other era's editor: shared files need that.
- **The Control Panel sets only the desktop pattern** (32 of our own). The real one also set the clock, speaker volume, keyboard repeat and mouse speed, and none of those mean anything inside a browser tab.
- **Default buttons sit on the right on the Macs and NeXT,** with the heavy outline, and the Tab order follows what you see.
- **Puzzle,** the 15-puzzle, is the game on the Macs. It was one of System 1's desk accessories.

### Mac OS X (Aqua)

- **One menu bar at the top, as on System 1, plus the bold application menu** after the system menu: Hide, Hide Others, Show All and Quit. The Finder's adds Empty Trash. The system menu is Yesterdesk's own (About, System Preferences, Recent Items, Shut Down), marked with the same rising sun: the Apple logo is a mark.
- **Menus route through one rule set** (`routeMenus` in `src/engine/menu-model.ts`), shared by every global-bar era:
  - A window with no menus of its own (Puzzle's preferences, a desk accessory) keeps the desktop's menus, as System 1's desk accessories did. An app can claim the bar instead (`ownsBar`): System Preferences shows only its application menu, as the real one did.
  - Under a dialog, the bar shows the owning window's menus with every item dimmed, and no shortcut fires. In Aqua the system menu stays live, since it belonged to the system; System 1 dims its whole bar, as its modal dialogs did.
- **Sheets:** Open and Save slide down from the title bar of their window, with the name first and the default button at the right. A close with unsaved changes puts Don't Save at the far left. The sheet's window keeps its active look. Two differences from the period: a sheet doesn't follow its window if you move it, and the window under it doesn't take clicks while it's up (the engine makes a dialog's parent inert).
- **The Dock:** magnify follows the pointer: 48 px icons grow to 80 px on a raised cosine of their distance from it, reaching 135 px (about two and a half icons) each side, a launching app bounces, running apps get a triangle, and minimized windows join the right side as live thumbnails. The Trash lives only in the Dock, takes drops and shows when it holds something. Each tile has a context menu (Open, its windows, Hide and Quit for an app; Empty Trash for the Trash). The labels sit on a translucent pill so they read over any wallpaper.
- **Ctrl+F3 focuses the Dock,** the period's own key for it (Full Keyboard Access). Arrows, Home and End move; Enter opens; Escape goes back to the window.
- **The genie, owned by the pack:** the window is copied into 24 strips, and each strip is mapped with `matrix3d` onto a funnel that bends toward its Dock tile, then the window slides down it. With effects off (a weak device, or the toggle) Aqua minimizes with a plain scale instead.
- **The default button pulses** (a 1.8 s breathing blue) while its window is in front, and stops under reduced motion along with magnify, the genie and the bounce.
- **Hide is an instant minimize** that leaves no Dock thumbnail; Show All brings hidden windows back.
- **No ⌘H, ⌘Q, ⌘1 or ⌘2, and no Go-menu shortcuts:** the browser keeps ⌘Q and ⌘H, and ⌘1/⌘2 switch browser tabs. Menus still show ⌘ as the period did, and Ctrl works for every shortcut shown.
- **Folders open spatially,** one window per folder, as in System 1 and the 10.0 Finder's "open in new window" mode. The toolbar and the column view are cut.
- **Zoom fills the work area above the Dock** rather than "best fit": a window's content has no natural size here.
- **Paint and Puzzle:** Mac OS X had no bundled paint program, so the shared paint app appears under a generic name, "Paint", in Aqua's skin. Puzzle is shared with System 1, which the PRD allows where the period did the same: a sliding-tile game came back in Mac OS X 10.4's Dashboard. Chess, the game Mac OS X did bundle, is cut: a chess engine is a project of its own.
- **Colours:** the menu highlight and selection blues are a step darker than the period's, so white text on them passes 4.5:1.
- **Focus** is a 3 px blue ring, Aqua's own idiom. Panels such as the About box have no title bar.
- **Open Sans replaces Lucida Grande,** whose licence doesn't allow redistribution.

### Touch

- **The fixed screen scales down with letterboxing,** and taps map to clicks.
- **One finger is the mouse; two fingers zoom and pan the page.** A 1024-wide era such as Mac OS X scales to about 0.38 on a 390-wide phone held upright, too small to read, so the screen allows pinch-zoom (`touch-action: pinch-zoom`). Title bars, the Dock, the paint canvases and the game boards keep `touch-action: none`, so a drag that starts on them never becomes a page pan. Double-tap zoom stays off, since a double-tap is a double-click. Measured at 390×844 with touch emulation: a pinch took the page from 1.00 to 2.50, a one-finger icon drag still moved the icon, a one-finger drag on the desktop still drew a selection band, and a double-tap still opened an icon in System 1, Windows 95 and Mac OS X. iOS Safari isn't verified; it's on the real-device list.
- **A double-tap is a double-click:** two taps within the era's double-click time (at least 400 ms on touch) and 24 px of each other.
- **A long press opens the context menu.** Nothing works only by press-and-hold: every command it reaches is also in a menu.

### Reduced motion, effects and weak devices

- **Reduced motion keeps an opacity cross-fade** for the timeline zoom and window opening; zoom rectangles, the genie and the Dock's magnify are off. Boots still play (they're sequences, not movement), and a key or click skips them.
- **Optional effects** (CRT glow, the genie, glass blur) sit behind a toggle, on by default only on a capable device.
- **A device counts as weak** when it reports 4 GB of memory or less, 4 cores or fewer, Save-Data, or WebGL that's software or missing (SwiftShader, llvmpipe). The browser's own report decides, so it needs no benchmark at load.

## The theme-pack interface

"One shared engine, so adding a new OS is mostly a theme pack, not a rewrite." A pack is `src/packs/<era>/`: a manifest (name, year, maker, route, screen size and a swatch, plus a lazy loader) and a `ThemePack` (`src/engine/types.ts`):

- **Data:** the screen and its work area; metrics (title bar, minimum window, cascade, menu offsets); vocabulary (Trash or Recycle Bin, "Shut Down…"); behaviour rules; per-app skins and options (`src/engine/app-options.ts`); icons as SVG drawn on the era's pixel grid; the file-kind icons; sounds as Web Audio recipes; wallpapers; special desktop icons; the paint palette and dither.
- **Behaviour rules,** each a setting the engine supports: where menus live (`in-window`, `global-bar` or `vertical-column`), the dialect (`win`, `mac`, `next`), `overlap` or `tiled` layout, `outline` or `live` drag and resize, edge or grow-box resizing, where minimize goes (taskbar, Dock, icon, shade or none), the title-bar double-click, the double-click time, the open and minimize animations, press-drag-release menus, the icon grid, how extensions show (`hide-known`, `show`, `8.3`), and whether shutting down asks first.
- **A few components:** `WindowFrame`, an optional `TopBar` (a global menu bar), an optional `Shelf` (a taskbar or Dock), `Boot` and `Shutdown`. Plus the system menu (Start, or the Apple-menu slot), the desktop's own menus for a global bar, the clock format, and optional minimize and restore animations.

Apps (`src/apps/*`) and packs only talk to the engine (`src/engine/engine.ts`), so a new era never touches another era's code.

### The Aqua gate

Phase 2 is done when "adding Aqua needed no changes to the window manager itself, only to the theme pack interface". Three commits carry it, and `git show --stat` shows each:

| Commit | What | Files |
| --- | --- | --- |
| 0b059b7 | Widen the theme-pack interface before the pack: app options, the vocabulary a Finder needs | 5 files, +31 −14: `types.ts`, `app-options.ts`, `react.tsx`, `Desk.tsx` (one line), the shared file browser |
| b0d8d24 | Fix menu routing found while rendering Aqua: a dialog's bar shows its window's menus dimmed; a menu-less app can own the bar | 7 files, +126 −19: `menu-model.ts` and its tests, `types.ts`, two call sites, System 1's top bar |
| 08b4e63 | The Aqua pack | 13 files, +3841, all under `src/packs/aqua/` |

The window manager (`wm.ts`) and the window store (`store.ts`) didn't change for Aqua. Packs are found by a glob, so adding the folder is all it takes for `/macosx` to exist.

## Cuts

- **Paint:** free-form select, the magnifier, curve and polygon tools, Flip/Rotate, Stretch/Skew, Edit Colors, the text toolbar's font choice, Copy To and Paste From. Attributes is one "W x H" prompt instead of the period dialog's fields and units.
- **Minesweeper:** Custom... board sizes.
- **Start menu:** Find and Run (no programs to find or run).
- **MacPaint:** 13 of the original 20 tools (no lasso, hand, filled rounded rectangle, freehand shapes or polygons), FatBits, and the Goodies, Font, FontSize and Style menus.
- **System 1's Control Panel:** everything except the desktop pattern.
- **Mac OS X:** the Finder toolbar and column view, the Go menu's shortcuts, sheets that follow their window, Chess, and System Preferences beyond the desktop picture.

## Development

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # unit tests (vitest)
npm run build      # type-check and build into dist/
node tests/e2e/gate1.mjs   # phase 1's gate against a running dev server (BASE=...)
node tests/e2e/aqua.mjs    # Mac OS X behaviour: Dock, genie, sheets, menus, Hide, Trash
```
