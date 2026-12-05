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
| 3 | Shared files across eras | Done. `tests/e2e/gate3.mjs`, 12 checks with real input: a note written in System 1's Note Pad opens in Windows 95 Notepad and in Mac OS X TextEdit, each in its own face; a MacPaint drawing opens in Windows 95 Paint pixel for pixel, gains red there, and comes back to MacPaint as black and white, with a question before a save drops the red. |
| 4 | Timeline landing, boots, shutdowns, sounds | Done. `tests/e2e/landing.mjs`, 11 checks against the production build at 1440, 768 and 390 wide, and again with reduced motion and with no View Transitions. Hovering an exhibit lights it and fetches its era's code. A click zooms into the era, which boots with sound. Timeline and Shut Down zoom back to the exhibit, which now shows your desk live. `tests/e2e/boots.mjs` runs 42 checks, with and without reduced motion: each era's full boot plays once, later boots are quick and skippable, each shutdown returns to the wall, the startup sound plays once, and mute is remembered. |
| 5 | NeXTSTEP, Windows 3.1, Windows XP | Done. Windows 3.1 (50b41f3) and NeXTSTEP (884811d) came after two commits that widened the theme-pack interface (ee17e41, 3335cbb); Windows XP (6a5a4f9) touches nothing outside its own pack and the tests. `boots.mjs` walks all six eras, and `gate3.mjs` opens the System 1 note in every era's editor and the painting in Windows 95 and XP Paint (19 checks). |
| 6 | Export and import as .zip; published snapshots (behind a flag) | Export and import done: `tests/e2e/zip.mjs` runs 23 checks in Chrome, from an export that matches storage byte for byte, through a clear and an import through the real file chooser, to an import cut off midway and finished by the next load, and a second tab that freezes and reloads. `src/fs/backup-format.test.ts` has 14 unit tests for the format's rules. Publishing is built and tested, and switched off on the live site, which has no server storage; see [Publishing a read-only copy](#publishing-a-read-only-copy). `tests/e2e/publish.mjs` runs 39 checks in three Chrome profiles against a local Postgres: publish, the read-only shared view, copy into a desk, publish again, and take down. The live API refuses every request with `503` and says why. |
| 7 | Tier 2 and Tier 3 | Cut for time, breadth before depth: see [Cuts](#cuts). |

## Eras

| Era | Route | Screen | Apps |
| --- | --- | --- | --- |
| Mac System 1 (1984) | `/system1` | 512×342 | Finder, Note Pad, MacPaint, Puzzle, Control Panel, About |
| NeXTSTEP (1989) | `/nextstep` | 1120×832 | Workspace (File Viewer), Edit, Paint, Puzzle, Preferences, Info |
| Windows 3.1 (1992) | `/win31` | 640×480 | Program Manager, File Manager, Notepad, Paintbrush, Minesweeper, Control Panel (Desktop), About |
| Windows 95 (1995) | `/win95` | 640×480 | Explorer, Notepad, Paint, Minesweeper, Display Properties, About |
| Mac OS X (2001) | `/macosx` | 1024×768 | Finder, TextEdit, Paint, Puzzle, System Preferences, About |
| Windows XP (2001) | `/winxp` | 1024×768 | Windows Explorer, Notepad, Paint, Minesweeper, Display Properties, About |

Each era gets one desk per browser: `/win95` opens yours, `/win95?fresh` starts a clean one.

## Budgets

The PRD's targets are "proposed starting points; adjust after the first build". None needed adjusting. This Mac (an M3 Pro) is faster than a mid-range laptop, so a 4× CPU throttle stands in for one. That's a proxy, not a measurement on real hardware; real devices are on Brandon's list.

| Measure | Target | Measured | How |
| --- | --- | --- | --- |
| Landing first paint | Under 1 s | Median 208 ms at 1440×900 (max 240) and 396 ms at 390×844. First contentful paint: median 504 ms at 1440. | Production, cold: a fresh Chrome profile, cache disabled, 4× CPU, 20 Mbps and 40 ms; five runs per width. |
| Click an era to a usable desk, boot skipped | Under 1.5 s | Medians of 419–520 ms on the first open (the pack is fetched, 116–167 KB over the wire) and 394–481 ms on a repeat (cached). Slowest single run: 618 ms, Mac OS X's first open. | Production at 1440×900 with the same throttling, five runs per era each way, from the click's `pointerdown` on the timeline to the first frame where the desk takes input (`__yd.readyAt`). |
| One era's pack, gzipped, without wallpapers | Under 300 KB | System 1 13.0 KB; Windows 3.1 15.7; Windows 95 17.6; NeXTSTEP 39.3; Mac OS X 62.5; Windows XP 119.3, of which 96 KB is its fonts. With the shared engine (87.5 KB) the largest is XP's, at 206.7 KB. | Each era's own chunks (JS, CSS, fonts and the drawing helpers only packs use) from `vite build --manifest`, gzipped as Vite reports. Wallpapers are drawn at runtime, so there are no wallpaper files to leave out. Apps load per window, 1–12 KB each. |
| Window drag and resize | 60 fps | 60 fps in all six eras at 1440×900 and at 390×844, and in Mac OS X with effects both on and off: p50 16.7 ms and p95 16.7–16.8 ms for both drag and resize. | `GPU=1` (the real GPU through ANGLE Metal) against a local production build of the live commit, a scripted CDP mouse drag of 150 moves across the screen, and frame times from `requestAnimationFrame`. Long frames: NeXTSTEP's resize at 1440 dropped one (33 ms), the first frame after the press. System 1 at 390 had one 117 ms frame that three re-runs didn't repeat, and Windows 95 at 1440 one 100 ms frame in a trial run that two re-runs didn't repeat. With the CRT glow on at a device pixel ratio of 2, the Retina case where its filter costs most: still 60 fps in all six eras, p50 16.7 ms and p95 16.7–16.8 ms, with no dropped frames except one 117 ms frame on the session's first drag (Windows 95), which two re-runs didn't repeat. This Mac's GPU is shared with another agent's render job, and that run was on battery. |

## Open questions

The PRD's six, each with the answer that shipped.

### The name

*"Name. 'Desktops' is a placeholder."*

**Yesterdesk:** yesterday's desktops, and each one is your own desk again when you come back. That's the product in one word.

Names rejected, from a search on 3 December:

- **Bootdisk:** bootdisk.com was a well-known retro-PC site for boot disks, now kept on the Internet Archive. Same category.
- **Sneakernet:** sneakernet.eu is an offline file-sharing project, and sneakernet.vercel.app is taken.
- **Desktops** (the placeholder), **Diskette**, **Retrodesk**, **Deskdrawer**, **Panes** and **Coldboot:** their vercel.app addresses are taken.
- **Windowsill:** it contains a Microsoft trademark, and its address is taken.

No product named Yesterdesk turned up in a web search. github.com/brandon-lai/yesterdesk and yesterdesk.vercel.app were free (checked again before the Vercel project was created). A formal trademark search is left for the lawyer review.

### How far forward?

*"Stop at Windows 7, or include modern macOS and Windows 11 so the timeline reaches today?"*

**Stop at Windows 7,** the PRD's last row (Vista/7 Aero, 2007).

- The one sentence says "from 1981 to the 2000s", and the name says yesterday.
- Every visitor is already sitting at today's desktop. macOS 15 or Windows 11 inside a browser on macOS 15 or Windows 11 shows them nothing they haven't seen.
- Current products' look is trade dress their makers actively defend. The old ones are lower risk, and the lawyer review stays smaller.
- Nothing in the engine stops there: a later era is one more pack, if Brandon ever wants the timeline to reach today.

### Shared files or separate worlds?

*"Files moving across eras is the proposed signature feature. Separate desktops per era are simpler."*

**Shared.** It's the signature ("a note written in Mac System 1 appears in Windows XP") and phase 3's gate, and separate worlds would leave nothing that only this site does. One file system holds every file. Each era keeps its own desk: wallpaper, icon positions, open windows, settings and high scores. How a file looks in each era is under [Shared files across eras](#shared-files-across-eras).

### A period web browser?

*"Internet Explorer in Windows 95 could load Wayback Machine snapshots from that year. Many sites block being shown in an iframe, so this needs a quick test."*

**The test passes** (run 3 December):

- **Headers:** curl on Yahoo's and Apple's 1996 snapshots, following redirects, in both the replay form and the raw `id_` form. No response carries `X-Frame-Options`, and the `Content-Security-Policy` has no `frame-ancestors`. Its `default-src` governs what the snapshot loads, not who may frame it.
- **In Chrome:** both snapshots render inside an iframe on Yesterdesk's origin. The console logs no framing refusal, and the top page stays ours, so neither page busts out of the frame.
- **The form to frame** is Wayback's `if_`, which keeps links inside the archive and shows no toolbar.

So it can be built, but it isn't: it's cut for time. The PRD puts it after Tier 1 and export and import, and the hours after those went to verifying the six eras against the whole per-era bar, which ranks higher. When it's built, it gets a generic name rather than a real product's, frames Wayback's `if_` form of a snapshot from the era's year, and needs nothing from the engine that a window doesn't already have.

### A "Run the real thing" button?

*"Each recreation could link out to the real OS on Infinite Mac or copy.sh/v86 for people who want to compare."*

**Yes, as a link out only.** The Desk menu above the screen has "Run the real thing at Infinite Mac" (System 1, NeXTSTEP, Mac OS X) or "at v86" (Windows 3.1, Windows 95). It opens their site in a new tab, and nothing of theirs is embedded, fetched or bundled. Every link was checked in Chrome to start the emulator rather than fall back to a home page. v86 has no Windows XP profile, so XP gets no link. The links are on the lawyer-review list, since those sites run the companies' real software.

### How much mobile support?

*"Usable on phones, or desktop browsers only?"*

**Usable on phones, built for desktop browsers,** as the PRD's own line puts it: "Usable, not the main target". The screen scales down with letterboxing, one finger is the mouse, a double-tap is a double-click, a long press is a right-click, and two fingers zoom into a screen too small to read. The details are under [Touch](#touch). Phones get no layout of their own: each era is still its fixed screen.

## Decisions

Every decision the PRD left open, with the reason.

### Stack

- **Vite, React 19, TypeScript and Zustand,** as the PRD fixes. Static hosting on Vercel, deployed only by pushing `main`.
- **Base UI (`@base-ui/react`) as the behaviour layer,** the primitives shadcn/ui is built on: menus, context menus, menu bars, dialogs and tooltips. They bring Escape, focus return, typeahead and roving focus for free. Each theme pack reskins them completely; no stock shadcn look appears anywhere.
- **The engine owns what a primitive can't do:** outline dragging, System 1's press-drag-release menus, zoom rectangles and the genie. Keyboard access stays.
- **Tailwind 4 only on the site's own surfaces** (the landing, the bar above the screen, settings). Eras are plain CSS scoped under each pack's root class, so no era's styles leak into another.
- **Window chrome and menus are DOM and CSS,** so text stays sharp and selectable. Paint and the games use canvas. The two effects need neither WebGL nor canvas: the CRT glow is CSS and one SVG filter, and the genie is the window copied into strips and bent with CSS transforms.
- **Fonts:** three bitmap fonts drawn for this project (`scripts/fonts/glyphs.mjs`, built into `src/fonts/*.woff`) for System 1, Windows 3.1, Windows 95 and NeXTSTEP's Edit; Arimo (OFL) for NeXTSTEP's interface; Open Sans (OFL) for Mac OS X; Fira Sans, Fira Mono and Libre Franklin Italic (all OFL) for Windows XP; Libre Franklin and Archivo (both OFL) for the site's own surfaces. No system font from any real OS ships. [CREDITS.md](CREDITS.md) says which font stands in for which. The bitmap fonts are CFF outlines, and the build labels their WOFF files that way; ttf2woff had labelled them TrueType, which Safari refuses, so until the WebKit check caught it every bitmap-font era fell back to a system monospace there.

### Screens and scaling

- **Each era is a fixed screen at its own resolution:** System 1 512×342; Windows 3.1 and Windows 95 640×480; Windows XP and Mac OS X 1024×768; NeXTSTEP 1120×832 (the MegaPixel display).
- **It scales by whole device pixels** when it fits, with `image-rendering: pixelated`, and letterboxes the rest. When even 1× doesn't fit (a phone), it scales down to fit.
- **Where a screen pixel can't cover a whole number of device pixels** (a phone, Fill, or 1× on a 125% display), sampling turns smooth. Nearest-neighbour there makes pixels uneven: the 390-wide captures, at one device pixel per CSS pixel, showed System 1's grey dither turning into blocky moiré, and with smoothing it reads as an even grey texture.
- **A Fill toggle** in the Desk menu above the screen trades whole pixels for a bigger picture. It's remembered per browser (`yesterdesk.fill`).

### Your own desk, and `?fresh`

- **One desk per era per browser,** created the first time you open that era, with a random ID. Its state lives in IndexedDB; its files live on the shared volume.
- **`?fresh` starts a clean desk with a new ID.** The old desk isn't deleted: it moves to a one-slot archive for that era, and "Restore previous desk" in the Desk menu brings it back (swapping the two). A second `?fresh` replaces the archive.
- **`?fresh` never touches the shared files.** They belong to every era, so a clean Windows 95 still sees the note System 1 wrote. Only the desk's own state starts over: wallpaper, icon positions, open windows, settings and scores.
- **The address drops `?fresh` once the new desk exists,** so a reload doesn't make another one. A fresh desk plays the full boot. `tests/e2e/autosave.mjs` checks all of this, Restore previous desk included.

### Persistence

- **Files and folders on the browser's private file storage (OPFS).** Desk state (wallpaper, icon positions, open windows and their positions, settings, high scores) in IndexedDB.
- **Autosave 500 ms after a change** (at most 2 s while changes keep coming), and at once when the tab hides or the page goes away. Measured in Chrome by `tests/e2e/autosave.mjs`: a change reaches IndexedDB 505 to 510 ms later (ten samples), a change every 100 ms first saves at 2010 ms, and hiding the tab saves within 5 ms.
- **Every save starts in the task that asks for it** and commits its IndexedDB transaction explicitly. A save made while the page is hiding gets no later task to run in, so chaining it behind an earlier save lost it on a fast reload. IndexedDB still orders read-write transactions by creation, so an older state can't land after a newer one.
- **An interrupted save leaves nothing broken.** Files are written before the desk state that points at them. A new file is written under a temporary name and moved into place; an overwrite goes through `createWritable`, which swaps in whole on close. Desk state is one IndexedDB transaction, sanitized on load. A document window whose file is gone keeps its unsaved changes as an untitled draft, and closes if it had none. A folder window whose folder is gone closes. A Web Lock per path keeps two tabs from writing the same file at once. Two tabs open on one desk both save it, and the later save wins. `tests/e2e/autosave.mjs` kills Chrome at eleven points from 0 to 700 ms into one save: a 2 MB overwrite, a new 1 MB file, and the window that opens it. After every kill, each file comes back whole or not at all, and no temporary file is left. The desk never shows a window on a missing file. The script also deletes two open documents and kills Chrome before the desk saves again.
- **Without OPFS** (some private windows, older Safari without `createWritable`), files go into IndexedDB instead, one transaction per write. The choice is made once per browser and remembered, so files never split across two stores.
- **WebKit and Firefox pass the same gates.** `tests/e2e/browsers.mjs` drives Playwright's WebKit 27.2 and Firefox 159.0 with real input, then quits the browser and relaunches it on the same profile directory. Windows 95 gets a typed note, a moved window and icon, and a new wallpaper; System 1 gets a note saved from Note Pad. After the relaunch, all ten checks pass in both: the same desk, the note's text, the Notepad window where it was left, the icons, the wallpaper, and the System 1 note opened in Windows 95 Notepad. Both keep files in OPFS, and neither grants `persist()` to an automated browser. Playwright's WebKit keeps OPFS outside the profile directory, so the script empties it before the first launch.
- **A page left open across a deploy** asks for files the new build renamed. Whatever part fails says so ("Part of Yesterdesk didn't load") rather than blaming storage; the open desk finishes its save and the page reloads once to pick up the new build. A one-minute guard stops a loop when the part still can't load, and an offline page never reloads, because a full load can only fail there. Once a fetch has failed, links load the next page in full instead of in-page. `tests/e2e/skew.mjs` drives all four ways in. Vercel's skew protection would keep the old files alive instead, but it's only on Pro and Enterprise plans, and this project is on Hobby.
- **`navigator.storage.persist()`** is asked from the first gesture. When the browser says no, the About box says the browser may clear the files when it runs short of space, and points at Export.

### Export and import

- **"Export everything as .zip" and "Import from a .zip…"** sit in the Desk menu above every era, and at the foot of the landing.
- **Export downloads `yesterdesk-YYYY-MM-DD.zip`.** It saves the open desk first, so a change autosave hasn't reached yet still goes in.
- **The zip is readable without Yesterdesk.** `files/` holds the shared volume as ordinary files and folders. `desks/<era>.json` holds each era's desk, `archive/<era>.json` the desk `?fresh` set aside, and `trash.json` where each thing in the Trash came from. `yesterdesk.json` names the format and version.
- **Export takes everything kept in IndexedDB and OPFS, and nothing in localStorage.** The landing's Fill setting, the storage choice and the answer to `persist()` belong to this browser, not to the desk.
- **Import replaces, it doesn't merge.** The PRD's use is restore, "so nothing is lost if the browser clears it". A merge would need rules for two desks of one era and two files at one path, and any rule would lose something without saying so. The confirm dialog names the file, what it holds and when it was exported, and says that everything here will be replaced.
- **Import checks the whole file before it changes anything.** It checks the format and version, the shape of every desk, and every path, with no `..`, no empty names and none over 255 characters. It caps a zip at 10,000 entries and 256 MB unpacked, counted while unpacking, so a zip bomb stops early. A zip that fails says why and changes nothing. A zip re-made by Finder or Windows is still read, and a desk for an era this site doesn't have is left out.
- **An import cut off midway finishes on the next load.** The zip is written to IndexedDB first, as a journal. Applying it empties the volume, makes the folders shallowest first, writes the files, then writes every desk in one transaction that also deletes the journal. If the tab closes partway, the next page to open, an era or the landing, runs it again from the start, which is safe to repeat.
- **Other tabs stand still during an import.** A BroadcastChannel tells them. They stop saving their desk, and a file write fails with "Another tab is importing a backup", so nothing old lands on the new files. They reload when the import is done. A Web Lock lets only one tab import at a time, and whoever holds it may finish an import whose own tab closed partway.
- **Imported files are dated by the import.** The zip keeps every file's date, but OPFS has no way to set one.
- **The zip library is fflate 0.8.3 (MIT),** chosen for size: the export and import code, fflate included, is a 9.2 KB gzipped chunk that loads only on export, import, or an import left to finish. Images, fonts and zips are stored as they are; everything else is deflated.
- **On a phone, the result of an export, import or copy hangs under the bar above the screen** for its 10 seconds, over the letterbox, and taps pass through it. On wider screens it sits in the bar. Hiding it on phones, as the bar first did, left a phone with no word on whether an import had worked.

### Publishing a read-only copy

**Built and tested, and switched off on the live site.** Publishing needs storage on a server, and this site has none. Supabase's free tier is full (two active projects, both live products), and switching on anonymous public uploads, with the storage they need, is Brandon's call. So the whole feature sits behind one flag, `hasBackend()`, true only when `SNAPSHOT_DATABASE_URL` is set.

- **Switched off, it refuses loudly and never pretends.** Every API entry point answers `503` with `{"error":"publishing-off"}` and this sentence, and touches no database: "Publishing isn't switched on for this site yet, so no desk can be shared or opened from a link. Your own desks are unaffected: they live in your browser." Desk › Publish a read-only copy… opens a dialog that shows it, and `/s/<id>` shows it in place of a desk.
- **What goes is shown before anything goes:** the era's desk, and only the files it shows. That's everything on its desktop, the document in each open window, what each open folder window lists, and the wallpaper picture. Everything else in the browser stays private, the Trash included. Text not yet saved goes too, as the window's draft, because the copy is of what you see.
- **One link per era.** Publishing again puts the new copy up, then takes the old one down. A takedown that didn't get through is tried again the next time the dialog opens. Take it down stops the link at once. The link, and the token that takes it down, stay in this browser's IndexedDB.
- **A snapshot gets its own random ID** (8 bytes, 11 characters), never the desk's, so two snapshots can't be tied to one browser.
- **`/s/<id>` runs the desk read-only, inside the page.** Its files live in memory, and nothing reads or writes the visitor's storage until they choose Copy into my desktop. Windows open, menus work and the games play, but a save is refused in the era's own alert. A shared desk takes the visitor's sound setting, kept apart from their own desks', and their device decides the effects. The quick boot plays, since the full one belongs to a first visit to your own desk.
- **Copy into my desktop** works like `?fresh`. The shared desk takes this era's place, and yours is set aside, where Restore previous desk brings it back. Its files land beside yours, never over them. A file you already have, byte for byte, is left as it is, and a name taken by something else lands as "Name (2).ext", with the desk rewritten to point at it. Your settings, high scores and boot count stay yours.
- **Limits, all enforced on the server:**
  - 1 MB as uploaded, and 4 MB and 500 entries unpacked;
  - 5 publishes an hour from one place;
  - 100 new snapshots a day across the site, and 250 MB stored in all.

  Each limit answers with its own status (413, 429 or 507) and a sentence that says which. A place is counted by a salted hash of its address, and the hash changes every day. Raw addresses are never stored, and a test checks every column for one.
- **Takedown:** the publisher's token, kept in their browser, or the site's admin token. A shared desk's menu has Report this desk, which opens a GitHub issue with the link filled in. That needs a GitHub account, acceptable for a personal experiment with no accounts of its own. The admin then takes the desk down with one `curl` (below).
- **Storage is Postgres,** through postgres.js (Unlicense). It loads only when the flag is on, along with the snapshot rules. Two tables in a `yesterdesk` schema are made on first use: `snapshots` (the ID, the era, the zip, its size, a hash of its token, and when it went up) and `hits` (the rate-limit counts). Row-level security is on for both, with no policies, so only the server's own connection reaches them. A zip of at most 1 MB sits in its row, which keeps one service to set up instead of two. `prepare: false` lets it run through a transaction pooler.
- **The browser and the server read a snapshot by the same rules** (`src/fs/snapshot-format.ts`). They're checked by 16 unit tests, 12 integration tests against a real Postgres (`tests/api/snapshots.test.ts`), and 39 checks in Chrome (`tests/e2e/publish.mjs`). The Chrome run uses three profiles: one publishes, one opens the link, and one copies it. The functions `vercel build` produces were also called against a local database: status, publish, fetch, a refused upload and an admin takedown.

**Switching it on:**

1. **Make a Postgres database.** On Supabase, that's a new project. Its free tier allows two active projects per person, and both are in use, so this needs a paid plan or a pause, which is Brandon's call. Use the transaction pooler's URL (port 6543), taken from the project's pooler settings or the API, not built by hand. Neon, or any Postgres, works the same.
2. **Give the Vercel project three secrets,** for production:
   ```bash
   vercel env add SNAPSHOT_DATABASE_URL production   # paste the pooler URL
   printf '%s' "$(openssl rand -hex 32)" | vercel env add SNAPSHOT_SALT production
   printf '%s' "$(openssl rand -hex 32)" | vercel env add SNAPSHOT_ADMIN_TOKEN production
   ```
   `SNAPSHOT_PER_HOUR`, `SNAPSHOT_PER_DAY` and `SNAPSHOT_MAX_TOTAL_MB` change the limits. An admin token shorter than 32 characters is ignored.
3. **Deploy by pushing:** `git commit --allow-empty -m "Switch publishing on" && git push`. The tables are made on the first request.
4. **Check it:** `curl https://yesterdesk.vercel.app/api/snapshots` answers `200` with `"enabled":true`.
5. **Take a desk down:** `curl -X DELETE -H "authorization: Bearer $SNAPSHOT_ADMIN_TOKEN" https://yesterdesk.vercel.app/api/snapshots/<id>` answers `204`.

Removing `SNAPSHOT_DATABASE_URL` and pushing switches it off again. Every link then shows the refusal, and the snapshots stay in the database until they're deleted there.

### Shared files across eras

Every era reads and writes one volume, because the PRD's signature is a note written in one era opening in another (see [Shared files or separate worlds?](#shared-files-or-separate-worlds)). A file is stored once, under a canonical name that keeps its extension: text as UTF-8 with LF line ends, pictures as full-depth PNG. Each era decides only how the file looks. The rules live in `src/fs/names.ts` and its tests.

| Stored as | System 1, Mac OS X | Windows 95, XP | Windows 3.1 | NeXTSTEP |
| --- | --- | --- | --- | --- |
| `A note from 1984.txt` | A note from 1984 | A note from 1984 | anotef~1.txt | A note from 1984.txt |
| `A note from 1985.txt` | A note from 1985 | A note from 1985 | anotef~2.txt | A note from 1985.txt |
| `Q3: plans.txt` | Q3- plans | Q3_ plans | q3plan~1.txt | Q3: plans.txt |
| `Read me` (no extension) | Read me | Read me | readme~1 | Read me |

- **Names:**
  - The Macs, Windows 95 and XP hide `.txt` and `.png`, as they hid known extensions. NeXTSTEP shows every extension.
  - Windows 3.1 shows 8.3 aliases in File Manager's lower case. A long name gets `~1`, `~2` by the sorted order of the names that share its stem, so an alias doesn't change between visits.
  - A character an era can't hold is shown, not stored, differently: Windows shows `_`, System 1 shows `:` as `-`. The stored name never changes.
- **New names:** each era checks what you type by its own rules. Windows refuses `\ / : * ? " < > |`, the Macs refuse `:`, and Windows 3.1 wants 8.3. When you give no extension, the era adds the kind's own (Notepad visibly, the Macs silently, then hide it), so the file opens in every era.
- **Files with no extension,** a Mac habit, are sniffed: a PNG signature is a picture, valid UTF-8 is text. Anything else opens as an unknown document.
- **Each era draws its own icon for each kind** (text, picture, folder, unknown), so the same file wears System 1's 1-bit page in 1984 and Aqua's in 2001.
- **Text opens in the era's own editor, in the era's own face:** Note Pad in System 1's pixel face, Notepad in Windows 95's pixel mono, TextEdit in Aqua's sans.
- **Pictures keep their colours.** An era with fewer colours shows a view, and the file is untouched until you save there:
  - System 1 dithers to black and white (Atkinson);
  - Windows 3.1 and 95 map to the 16 VGA colours with an ordered dither;
  - Mac OS X and XP show the picture as it is.
- **Saving where colours would be lost asks first:** "Shared sketch has colours MacPaint can't show. Saving it here keeps only the colours you see." No keeps the file's colours. A 1-bit painting needs no question in Windows 95 Paint, since black and white are among its 16, so it opens there pixel for pixel and comes back the same.
- **Each era shows a disk of its own day,** not the browser's quota, which can run to hundreds of gigabytes. Each pack lists the disk sizes of its time, smallest first: System 1's 400K floppy, then 800K and a 20 MB hard disk; 40 MB to 500 MB for Windows 3.1; 540 MB to 4.3 GB for Windows 95; 10 GB to 80 GB for Mac OS X; 20 GB to 160 GB for XP. The era shows the first one that holds your files with a quarter to spare, so a desk that grows moves up to a larger disk. The era's own system and apps count as used, so a new desk's disk isn't empty: about 200K for System 1's System, Finder and MacPaint, 13 MB for MS-DOS and Windows 3.1, 75 MB for Windows 95, and 1.5 GB for Mac OS X and for XP. These are round estimates of each install, not copied figures. Free space never claims more than the browser will really store. NeXTSTEP shows no disk figures, as its File Viewer didn't. The rule is `eraDisk` in `src/apps/files/disk.ts`, with its tests.

### The timeline landing

- **One wall, one track.** The eras hang in date order on a track that scrolls sideways with snap points. Each exhibit is a screen above its year on a brass rail, with a paper placard. The steps are equal, not proportional to the years: the gaps between eras are uneven, and proportional spacing would strand 1984 at one end. At 390 wide it shows one exhibit per view, and the arrows step one exhibit at a time.
- **Posters, not screenshots.** A sleeping exhibit shows a poster, our own render of that era's fresh desk with the clock at 10:24, made from this site by `scripts/posters.mjs`. System 1 and Windows 95 are PNGs under 4 KB, inlined; Mac OS X is a 42 KB WebP.
- **Which exhibit is lit:** the one under the pointer, else the one with keyboard focus, else, on touch, the one centred in the track. A sleeping exhibit is dimmed. A lit one gets a pool of track light on the wall behind it.
- **The live preview is your own desk.**
  - When you have a desk in that era, lighting its exhibit swaps the poster for a small live render of your desk. It's read-only and silent, and it never saves.
  - It mounts 120 ms after the exhibit lights, so sweeping the pointer across the wall doesn't mount every era. Only one is mounted at a time, after the PRD's "only the active desktop is mounted".
  - The era you just left wakes at once.
  - With no desk yet, the poster stays and the placard says a desk will be made the first time you open it.
- **Lighting an exhibit starts fetching its era:** the era page, the engine, and the pack's code and styles. Once a desk is ready, its apps load in idle time, so the first app you open doesn't wait on the network. The network log from the production build is the evidence.
- **Clicking zooms in.** The exhibit's screen grows into the era's screen as the wall dims to the room (a View Transition, 520 ms), and the era boots. The click counts as the gesture, so the boot plays with sound.
- **Leaving zooms out.** Timeline, or finishing a shutdown, shrinks the screen back onto its exhibit. The exhibit keeps focus, so a keyboard user lands where they left.
- **Reduced motion** turns both zooms into a 200 ms cross-fade. **Without View Transitions** the page simply changes. A click during the zoom (under a second) is absorbed by the transition's overlay, which is how View Transitions work.
- **Nothing needs hover.** On a phone, tapping an exhibit opens its era.

### Boots, shutdowns and sound

- **A desk's first boot plays in full, once.** Every later boot is a quick version that a click or any key skips. A fresh desk plays the full boot again. "Skip the startup screens" in the Desk menu goes straight to the desk and still plays the startup sound.
- **Each era's sequence evokes its period** without a company's logo, wordmark or sound:

  | Era | Full boot | Quick boot | Shut Down |
  | --- | --- | --- | --- |
  | System 1 | A blank screen for 0.7 s, our smiling computer until 2.3 s, then "Welcome to Yesterdesk." until 4.1 s. The chime plays at power-on. | The smiling computer, 1.2 s | No confirmation, since System 1 had no Shut Down. After 1.4 s, "You may now switch off your computer safely." for 3.6 s |
  | Windows 95 | A start-up line of text for 0.9 s, then our cloud splash until 4.3 s. The startup sound plays as the desktop appears. | The splash, 1.3 s | A confirmation, where Enter means Yes. "Please wait while your computer shuts down." for 2.4 s, then "It's now safe to turn off your computer." for 3.6 s |
  | Mac OS X | Grey for 0.6 s, our face with a spinner until 2 s, then the welcome panel until 4 s. The chord plays at power-on. | The welcome panel, 1.2 s | A confirmation. A spinner for 1.4 s, then the screen goes dark. |

  Every shutdown screen can be skipped. Shutting down saves the desk and returns to its exhibit on the timeline.
- **Sounds are composed in code** with Web Audio, in each era's character: System 1's are square waves through a small speaker's band; Windows 95's are a slow pad and short synth notes; Mac OS X's are glassy tones, air and paper. None reproduces a real system sound's melody. Each one is rendered once, on first use, with an `OfflineAudioContext`.
- **Sound starts only after a gesture.** Clicking an era on the timeline counts, so that era boots with its sound.
- **A direct visit to an era's address with sound on waits at a power screen** ("Turn on Windows 95"). Its button takes focus, and Enter or a click is the gesture the startup sound needs. With sound off, the desk boots straight away.
- **Every era has a mute control,** remembered per desk: the speaker in the tray or menu bar, and Sound in the Desk menu above the screen.
- **The same sound asked twice within 80 ms plays once,** so a double render, or two windows closing together, never doubles it.
- **A dialog that's about to appear is loaded ahead,** so Windows 95's Shut Down dialog shows with its window, and Enter works as soon as it's there.

### Keyboard and operability

Where period accuracy and operability pulled apart, operability won in these places:

- **Every control has an accessible name;** every menu works by keyboard (Alt and the underlined letters in Windows); Escape closes menus and dialogs.
- **Focus is visible in each era's own idiom:** Windows' dotted focus rectangle in 3.1, 95 and XP; on System 1 a 1 px dotted marquee 2 px outside the control; Aqua's blue ring; on NeXTSTEP a 2 px black rule, white where the surface under it is black. System 1 and NeXTSTEP showed no keyboard focus at all, so the marquee borrows System 1's selection idiom and the rule takes the weight of NeXT's key-window title bar. On System 1's grey desktop pattern a dotted line disappears, so a focused icon's name sits on a band of paper with the marquee drawn on it. Windows 3.1's dots are pale yellow on the navy of a selected name and black anywhere else. Tabbing into a Program Manager group makes it the active group, so its title bar and selection light as a click would.
- **Menus open by click as well as by press-drag-release,** and stay open until you pick or press Escape. F10 reaches the menu bar in every era; ⌘ shortcuts work on the Macs.
- **The browser's own shortcuts stay the browser's.** Yesterdesk never takes Ctrl or ⌘ with W, N, T, Q or Tab, and avoids Ctrl+Shift+N, Ctrl+L and Ctrl+E. Windows-style keys that are safe: Ctrl+Esc opens Start, Alt+Space the window menu, Alt+F4 closes, Shift+F10 opens the context menu, F5 inserts the time and date in Notepad.
- **Minesweeper can be played by keyboard** (arrows, Space to open, F or the menu key to flag), and on a phone with Flag Mode or a long press.
- **Paint's tools and colours work as radio groups by keyboard,** a colour can be set as background with Shift+Enter, Shift+click or right-click, and tooltips also show on keyboard focus. Drawing itself needs a pointer.
- **The About box lists storage in use and whether the browser promised to keep it,** where the period box listed memory free.

### Contrast

- **The site's own surfaces pass everywhere.** `contrast.mjs` on the landing, the 404 page and a shared-desk card at 1440 and 390 wide found no failing pair. The landing's text over the wall gradient is beyond what the script composites, so it was computed by hand at each gradient stop. The lowest pair on the site is the muted text on the glow-lit top of the wall, at 5.75:1 ([DESIGN.md](DESIGN.md#colors)).
- **Every era's chrome was measured too,** with an active window in front of an inactive one so both title bars count. Text over gradients (Aqua's pinstripes, Luna's title bars and taskbar) was computed at each stop under the text. Disabled menu items are exempt under WCAG and weren't counted.
- **System 1, Windows 3.1, NeXTSTEP and Mac OS X pass.** Aqua's lowest is the inactive title, #6a6a6a on the pinstripe, at 4.58:1. Aqua's menu highlight and selection blue are a step darker than the period's, so white text on them passes.
- **XP's folder window is a step darker than the period where the period fails:** the second line under each tile is #6f6f6f, since XP's #808080 measures 3.95:1 on white, and the task pane's links are #215dc6, 4.57:1 on the pane, the lowest pair in any era's chrome. XP lightened a link on hover, to a blue that fails, so ours underlines it instead.
- **Five period pairs fail, and they stay as the default:**

  | Era | Text | Pair | Ratio | Under `prefers-contrast: more` |
  | --- | --- | --- | --- | --- |
  | Windows 95 | Inactive title | #c0c0c0 on #808080 | 2.17:1 | White on #6b6b6b, 5.3:1 |
  | Windows XP | Inactive title | #e8eefb on Luna's pale blue | 2.3:1 | #0a1f5c on the same gradient, 5.6:1 |
  | Windows XP | Clock in the tray | White on #11a3ef–#0f8fe3 | 2.8–3.5:1 | White on #0d6fc8, 5.1:1 |
  | Windows XP | Turn Off Computer, at the foot of Start | White on #418ae3 | 3.5:1 | White on #2a62c4, 5.8:1 |
  | Windows XP | Unpressed taskbar buttons | White on #3c81f3–#3779ee | About 4.0:1 | White on #2a5fd0, 5.8:1 |

  The dim inactive title is how these systems show which window has the keyboard, and the faded caption is the look a visitor recognises in the first five seconds. The same window's name is always readable elsewhere at full contrast: on its taskbar button (11:1 in Windows 95) or in its title bar once it's active. So the period pair stays, and anyone who asks their system for more contrast gets a pair on the same hue that passes.
- **Unmeasured, and checked by eye in the captures:** text drawn on canvas (Puzzle's tile numbers, Minesweeper's counters and numbers, whatever a visitor types into Paint) and text over pictures (the boot screens' wordmarks over clouds and hills). All of it reads clearly at 1440.

### Mac System 1

- **One menu bar at the top of the screen, and it changes with the active app** (`menus: "global-bar"`): the Finder's File, Edit, View and Special; File and Edit for Note Pad and MacPaint; Game for Puzzle. The first menu is Yesterdesk's own, marked with a rising sun of our own drawing: the Apple logo is a mark, so it doesn't appear.
- **Press-drag-release menus, owned by the engine.** Press a title, drag to an item, let go. Base UI has this gesture, but it reads the right-click layer's context straight from React and treats every menu under it as a context menu, so the engine arms the gesture on a left press and fires it on the release.
- **Windows drag and resize as dotted outlines,** resize from the grow box in the corner, and open with zoom rectangles. There's no minimize and no maximize, as in 1984.
- **Scroll bars are always shown,** a gray track with a white box. The box is proportional to the view (the era's wasn't), because it tells you how much there is. Note Pad wraps its lines, so it draws only the vertical bar.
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

### NeXTSTEP

- **The active app's main menu is a column at the top left** (`menus: "vertical-column"`), and it changes with the active app. Submenus open to its right with their own title bar, as NeXT's did. The column ends in commands that run on a click instead of opening a submenu: Hide and Quit for an app, Log Out in the Workspace's.
- **Menus open by a click as well as by press-drag-release,** as on the Macs. Shortcuts read as NeXT wrote them: the bare key in lower case for Command, upper case with Shift. Command is ⌘ on a Mac and Ctrl elsewhere.
- **The key window wears a black title bar** and the others grey. Every window resizes from the bar along its bottom, with no grips on its edges, and moves live. A double-click on a title bar makes a miniwindow, and miniwindows wait along the bottom of the screen.
- **The Dock runs down the right edge.** Hide takes an app's windows off the screen without miniwindows; a double-click on its Dock tile brings them back.
- **The Workspace's File Viewer opens at every boot** in its column browser: one column per level, a shelf of top-level folders, and the path in the title, rooted at `/me`. Icon and Listing views are there too.
- **The workspace is bare,** as it was: files live in the File Viewer, and a right-click on the background opens the main menu.
- **Every extension shows,** as NeXT showed them.
- **Move to Recycler instead of Destroy:** the era's Destroy deleted at once. Ours goes through the Recycler, so one click never loses a file.
- **Paint and Puzzle:** no paint program came with the system, so the shared paint app takes the plain name Paint, with the display's four greys as its palette. Puzzle is shared with the Macs so the era has a game. We couldn't confirm that NeXTSTEP shipped a sliding-tile puzzle, so it's our choice, not a period claim.
- **The screen is 1120×832,** the MegaPixel Display's size, in its four greys: black, dark grey, light grey and white.
- **Boot and Log Out:** our own console text, a starting panel and a log-in panel, both marked with Yesterdesk's sun over a desk drawn in the four greys. NeXT's cube is a mark, and a smiling computer would say Macintosh. Log Out asks first, prints a few lines and says you can switch off. You logged out of NeXTSTEP rather than shutting it down, so Log Out ends the session.
- **The face is Arimo (OFL)** in place of Helvetica.

### Windows 3.1

- **Program Manager is the desk.** Its Main, Accessories, Games and StartUp groups live inside it, and minimized groups wait along its bottom. It opens at every boot, and closing it asks whether to exit Windows, as it did. Its group windows drag and size as outlines, and it has Cascade, Tile, Arrange Icons, Auto Arrange and Minimize on Use, with the period's keys (Ctrl+F6, Ctrl+F4, Shift+F4, Shift+F5, Alt+Hyphen).
- **Menus inside each window, and no taskbar:** windows minimize to icons on the desktop. A double-click on the desktop, or Ctrl+Esc, opens the Task List.
- **Outline dragging and sizing,** as in Windows 95.
- **File Manager is the shared file browser** with a drive bar and a status bar of free space and totals. It opens in its Name view, small icons in columns, since it had no large-icon view, and View offers Name and All File Details. Names follow 8.3 in File Manager's lower case: a long name shows as `anotef~1.txt`.
- **Open and Save As are 3.1's own dialog:** File Name over the files, Directories as a path over a folder tree, then List Files of Type and Drives, with OK and Cancel down the right. Typing a pattern such as `*.*` and pressing OK filters the list, as it did. Alt+N, Alt+D, Alt+T and Alt+V reach each part. There's no Help button and no Read Only box, since nothing here would answer them.
- **Control Panel holds the Desktop applet,** which sets the wallpaper, tiled or centred.
- **Notepad, Paintbrush and Minesweeper.** Minesweeper is shared with Windows 95, where it came from: it first shipped with 3.1.
- **Boot:** a Yesterdesk DOS prompt types `win`, then a splash of our own: three stacked windows, the Yesterdesk wordmark and the not-affiliated line. No Microsoft logo or wordmark. Exit Windows asks first, then drops back to the prompt.
- **Chrome:** the default colour scheme (navy active title, white inactive, black frames, double-line group frames), our own bold pixel face in the System font's place, and dotted focus rectangles.
- **The desktop is bare,** as it was: files live in File Manager.

### Windows XP

- **Menus inside each window, a taskbar, and a two-column Start menu:** programs in the white left column, your places and Control Panel in the blue right one, Turn Off Computer at the foot. Help and Support opens the About box.
- **Windows move and resize live.** XP showed a window's contents while dragging by default, where 95 and 3.1 drew outlines.
- **Title bars are 30 px of blue with rounded top corners,** and the red close button stands apart from minimize and maximize. Inactive windows fade to a paler blue.
- **Turn Off Computer asks first,** in a dark-blue panel while the rest of the screen turns grey, offering Turn Off and Restart.
- **Boot and shutdown:** a black screen with our own sun-over-desk mark, "Yesterdesk 2001" and a marching bar, then the welcome screen. Shutting down shows "Saving your settings…" on the same blue, then black.
- **The wallpaper is a hillside of our own,** drawn in the browser under procedural clouds. Bliss is a licensed photograph, so it isn't used or traced.
- **Minesweeper keeps its grey,** as XP's did. Paint's 28-colour palette is our own choice, laid out as the period's was.
- **Folders open in the same window,** XP's default, in XP's folder window:
  - **A toolbar** of Back, Forward and Up, the Folders button and the Views menu, with Alt+Left and Alt+Right for Back and Forward (in the View menu's Go To, labelled as XP labelled them). Back never leaves the desk for the browser's own history.
  - **The Address bar** takes what XP's took: a full path (`C:\Documents\Recipes`), a name in the folder you're in, `..`, or a place (`My Computer`, `Recycle Bin`, `Control Panel`). A file's path opens the file. A path that doesn't exist gets XP's "cannot find" box, and the text stays for correcting. Its list drops the width of the field and steps the way down from My Computer, with the folder you're in selected.
  - **The task pane** down the left: the tasks for what's open (File and Folder Tasks, System Tasks, Recycle Bin Tasks), Other Places, and a Details box, each folding away by its header. The Folders button swaps it for the folder tree. In a window too narrow for both, the pane hides, as XP's web view did.
  - **Tiles is the first view,** with the type and size under each name, then Icons, List and Details.
- **Faces:** Fira Sans for the interface and Fira Mono for Notepad, in place of Tahoma and Lucida Console, and Libre Franklin's italic for "start", "welcome" and the About banner. All are OFL.
- **No "run the real thing" link.** We found no in-browser emulator that runs XP without the visitor supplying their own disk image, and v86 has no XP profile.

### Touch

- **The fixed screen scales down with letterboxing,** and taps map to clicks.
- **One finger is the mouse; two fingers zoom and pan the page.** A 1024-wide era such as Mac OS X scales to about 0.38 on a 390-wide phone held upright, too small to read, so the screen allows pinch-zoom (`touch-action: pinch-zoom`). Title bars, the Dock, the paint canvases and the game boards keep `touch-action: none`, so a drag that starts on them never becomes a page pan. Double-tap zoom stays off, since a double-tap is a double-click. Measured at 390×844 with touch emulation: a pinch took the page from 1.00 to 2.50, a one-finger icon drag still moved the icon, a one-finger drag on the desktop still drew a selection band, and a double-tap still opened an icon in System 1, Windows 95 and Mac OS X. iOS Safari isn't verified; it's on the real-device list.
- **A double-tap is a double-click:** two taps within the era's double-click time (at least 400 ms on touch) and 24 px of each other.
- **A long press opens the context menu.** Nothing works only by press-and-hold: every command it reaches is also in a menu.

### Reduced motion, effects and weak devices

- **Reduced motion keeps an opacity cross-fade** for the timeline zoom (200 ms) and window opening; zoom rectangles, the genie, the Dock's magnify, and Aqua's spinning boot spinner and moving progress bar are off. Boots and shutdowns still play at their usual length, since they're sequences rather than movement, and a key or click skips them.
- **Optional effects** sit behind a toggle in the Desk menu, on by default only on a capable device:
  - **The CRT glow,** in every era: bright pixels bloom into the dark beside them, scan lines show wherever a screen row covers two device pixels or more, the tube's corners darken, and the screen throws its desktop colour into the room. The bloom filters the screen, menus included; the lines and corners sit outside the filter so they stay crisp. It's still, so reduced motion leaves it alone. A visitor who asks for more contrast, or uses forced colours, gets the plain screen.
  - **The genie,** in Mac OS X. With effects off, Aqua minimizes with a plain scale and fade toward the Dock instead.
  - Aero glass blur belongs to Windows Vista and 7, which aren't built (see [Cuts](#cuts)).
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

- **Tier 2 and Tier 3 eras** (phase 7, "as time allows"): Windows 1.0, the Amiga, GEM, OS/2 and the rest. The brief says to cut breadth before depth, and every hour after phase 6 went to holding the six Tier 1 eras to the whole per-era bar and measuring them. Each one is a new pack. Windows 1.0's rule, windows that tile and can't overlap, is a declared behaviour setting (`layout: "tiled"`) with a tested tiling function (`tile()` in `wm.ts`), but no shipped era tiles, so nothing applies it yet.
- **Aero glass blur,** the PRD's third optional effect: it's Windows Vista's and 7's, and neither era is built.
- **The period scroll bars in Firefox.** Firefox lets a page colour a scroll bar but not draw one, and where the system overlays its scroll bars (macOS, Windows 11) it shows them only while you scroll. So Firefox gets each era's colours, flat, and no arrows, boxes or bevels; Chrome, Edge and Safari draw them all. Drawing our own bars would put a second scrolling model under every scrolled surface, for one browser.
- **The period web browser:** the framing test passes (see [A period web browser?](#a-period-web-browser)), but it's cut for time.
- **Paint:** free-form select, the magnifier, curve and polygon tools, Flip/Rotate, Stretch/Skew, Edit Colors, the text toolbar's font choice, Copy To and Paste From. Attributes is one "W x H" prompt instead of the period dialog's fields and units.
- **Minesweeper:** Custom... board sizes.
- **Start menu:** Find and Run (no programs to find or run).
- **MacPaint:** 13 of the original 20 tools (no lasso, hand, filled rounded rectangle, freehand shapes or polygons), FatBits, and the Goodies, Font, FontSize and Style menus.
- **System 1's Control Panel:** everything except the desktop pattern.
- **Mac OS X:** the Finder toolbar and column view, the Go menu's shortcuts, sheets that follow their window, Chess, and System Preferences beyond the desktop picture.
- **NeXTSTEP:** every app beyond the File Viewer, Edit, Paint, Puzzle and Preferences (Mail, the demos, the developer tools); Destroy, which deleted at once; and services, which needed other apps to serve.
- **Windows 3.1:** every Program Manager item except File Manager, Control Panel, Notepad, Paintbrush and Minesweeper (Write, Cardfile, Calculator, Clock, Solitaire and the rest); Program Manager's New, Move, Copy, Delete, Properties and Run; Save Settings on Exit (settings always save); and every Control Panel applet except Desktop.
- **Windows XP:** Stand By (it means nothing inside a tab) and Log Off (one person per desk); All Programs lists only the shared apps. In the folder window: Search, the history lists on Back and Forward, the Favorites and Tools menus, the Thumbnails view, and the Address bar's autocomplete.

## What's left for Brandon

- **Switching publishing on.** It's built and tested, but anonymous public uploads, and the storage they need, are your call. Snapshots would live in a Postgres database, each as a zip of at most 1 MB in its own row. The limits are 4 MB and 500 entries unpacked; 5 publishes an hour from one place; and 100 new snapshots a day, 250 MB in all, across the site. Takedown is the publisher's token, or your admin token after a Report this desk issue on GitHub. The five steps are under [Publishing a read-only copy](#publishing-a-read-only-copy). Supabase's free tier is full (attn and samelight), so it needs a paid plan, a pause, or another Postgres such as Neon.
- **Real devices.** Everything here was measured on one fast Mac, with a 4× CPU throttle as the proxy for a mid-range laptop. Playwright's WebKit and Firefox pass the persistence and cross-era gates on this Mac, but no real Safari or Firefox has run the site. On a mid-range laptop and a phone, in Chrome, Safari and Firefox, check:
  - an era opens in under 1.5 s, and windows drag at 60 fps;
  - a desk survives quitting the browser, not just a reload, including a Safari private window, which falls back to IndexedDB;
  - a note crosses eras, and an export imports back exactly;
  - sound starts after a tap (an iPhone's silent switch mutes Web Audio);
  - touch: a double-tap opens, a long press is a right-click, and pinch-zoom works;
  - bitmap fonts and 1-bit art stay sharp at 2× and 3× pixel density.
- **The lawyer review:**
  - every real name the site uses, in the table in [CREDITS.md](CREDITS.md#real-names-for-the-lawyer-review);
  - a trademark search on "Yesterdesk";
  - the not-affiliated notice, on the landing page and in every era's About box;
  - the links out to Infinite Mac and v86, which run the companies' real software;
  - how close each era's look may come to its maker's trade dress, Aqua above all, since its descendants are still on sale.
- **Your decisions:**
  - Tier 2 and Tier 3 eras, and the period web browser: both are cut for time, and the browser's framing test passes;
  - Vercel Pro, whose skew protection would keep a page open across a deploy working without a reload (see [Persistence](#persistence));
  - Report this desk needs a GitHub account; a form or an email address is the alternative;
  - a custom domain, if the experiment outgrows yesterdesk.vercel.app.

## Development

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # unit tests (vitest)
npm run build      # type-check and build into dist/
node tests/e2e/gate1.mjs   # phase 1's gate; every e2e script drives the dev server on :5173 unless BASE= says otherwise
STORAGE=no-opfs node tests/e2e/gate1.mjs   # the same gate with no OPFS (no-writable: no createWritable); files fall back to IndexedDB
node tests/e2e/aqua.mjs    # Mac OS X behaviour: Dock, genie, sheets, menus, Hide, Trash
node tests/e2e/gate3.mjs   # phase 3's gate: a System 1 note and painting, opened in every era
node tests/e2e/boots.mjs   # every era's boot, shutdown, quick boot, mute and sound (ERAS=win95,winxp to narrow)
node tests/e2e/zip.mjs     # export, clear, import; an import cut off midway; a second tab during an import
node tests/e2e/keys.mjs    # the keyboard in every era: F10, Alt, Alt+letter, Ctrl+Esc, arrows, Escape out of menus, dialogs and alerts, Shift+F10
node tests/e2e/autosave.mjs   # autosave timing, a hidden tab, ?fresh and Restore, Chrome killed mid-save (ONLY=timing,hide,fresh,interrupt)
node tests/e2e/browsers.mjs   # gates 1 and 3 in WebKit and Firefox across a real quit; first: npm i --no-save playwright@1.65.2 && npx playwright install webkit firefox
node tests/e2e/publish.mjs # publishing, off and on: starts its own local Postgres database and a second dev server
node tests/e2e/skew.mjs    # a page open across a deploy: against the production build (npm run build && npm run preview -- --port 4173)
ERA=/winxp node tests/e2e/tour.mjs   # screenshots of one era's boot, menus, apps, dialogs and shutdown
ERA=win95 OUT=/tmp/rec node tests/e2e/record.mjs   # an MP4 of timeline, boot, work and shutdown, with the era's own sound (needs ffmpeg)
node scripts/posters.mjs   # re-render the timeline posters from fresh desks
```
