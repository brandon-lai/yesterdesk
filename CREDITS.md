# Credits and licences

Every picture, sound, icon, wallpaper and bitmap font inside the eras was drawn or composed for Yesterdesk, in code. Nothing is taken from a real operating system or from period software:

- no disk images, ROMs or screenshots;
- no icons or cursors extracted or traced;
- no system fonts;
- no startup or shutdown sounds, recorded or transcribed;
- no logos, and no wallpapers.

Yesterdesk is an unofficial recreation. It isn't affiliated with or endorsed by Apple, Microsoft, NeXT or any other company that made these systems.

## Made for Yesterdesk

These ship under the repository's own terms, with the code.

| Asset | Where | How it was made |
| --- | --- | --- |
| Bitmap fonts: Yesterdesk Pixel, Pixel Bold and Pixel Mono | `scripts/fonts/glyphs.mjs`, built by `scripts/fonts/build.mjs` into `src/fonts/*.woff` | Each glyph typed as rows of pixels, then outlined with opentype.js. Used by System 1, Windows 3.1, Windows 95, and NeXTSTEP's Edit. |
| Icons | `src/packs/*/icons.ts` | SVG drawn on each era's grid: 1-bit for System 1, NeXTSTEP's four greys, the 16-colour VGA palette for Windows 3.1 and 95, gradients for Mac OS X and Windows XP. |
| Window chrome glyphs | each pack's `index.tsx` | Close boxes, arrows, grow boxes, checkmarks and the title-bar stripes, drawn in code and injected as CSS images. |
| The system-menu mark | `src/packs/*/icons.ts` | A rising sun drawn for Yesterdesk, in the slot where a company's logo sat. |
| Wallpapers and desktop patterns | `src/packs/*/wallpapers.ts`, `src/engine/procedural.ts` | Procedural: noise clouds, rolling hills, ribbons of light and 8×8 patterns, generated in the browser. |
| Sounds | `src/packs/*/sounds.ts`, `src/engine/sound.ts` | Web Audio recipes (oscillators, envelopes, filtered noise) composed in each era's character. None reproduces a real system sound's melody. |
| Boot and shutdown screens | each pack's `components.tsx` | Drawn in CSS and SVG: a smiling computer of our own, clouds, a grey screen with a spinner, a DOS prompt and a splash of three stacked windows, console text and a log-in panel bearing our sun over a desk, the same sun over a desk with a marching bar. No company logo or wordmark. |
| Favicon and apple-touch-icon | `public/favicon.svg`, rendered by `scripts/make-icons.mjs` | Drawn for Yesterdesk. |
| Timeline posters | `src/packs/*/poster.png` and `poster.webp`, made by `scripts/posters.mjs` | Renders of this site's own fresh desks, with the clock fixed at 10:24. |
| Social image | `public/og.png`, from `scripts/og.html` by `scripts/make-icons.mjs` | The wall, the wordmark and three of our own posters, composed for Yesterdesk. |

## Open fonts

| Font | Authors | Licence | Used for |
| --- | --- | --- | --- |
| Open Sans | The Open Sans Project Authors | SIL OFL 1.1 (`src/packs/aqua/fonts/OFL.txt`) | Mac OS X's interface, in place of Lucida Grande, whose licence doesn't allow redistribution |
| Libre Franklin | The Libre Franklin Project Authors | SIL OFL 1.1, via `@fontsource-variable/libre-franklin` | The site's own text: the landing, the bar above each screen, settings |
| Archivo | The Archivo Project Authors (Omnibus-Type) | SIL OFL 1.1, via `@fontsource-variable/archivo` | The site's own display lines |
| Arimo | The Arimo Project Authors | SIL OFL 1.1 (`src/packs/nextstep/fonts/OFL.txt`) | NeXTSTEP's interface, in place of Helvetica |
| Fira Sans | The Mozilla Foundation and Telefonica S.A. | SIL OFL 1.1 (`src/packs/winxp/fonts/OFL-FiraSans.txt`) | Windows XP's interface, in place of Tahoma |
| Fira Mono | The Mozilla Corporation and Telefonica S.A. | SIL OFL 1.1 (`src/packs/winxp/fonts/OFL-FiraMono.txt`) | Windows XP's Notepad, in place of Lucida Console |
| Libre Franklin Italic | The Libre Franklin Project Authors | SIL OFL 1.1 (`src/packs/winxp/fonts/OFL-LibreFranklin.txt`) | Windows XP's "start", "welcome" and About banner |

## Consulted for measurements, not reused

| Project | Licence | What we took |
| --- | --- | --- |
| [98.css](https://github.com/jdan/98.css) by Jordan Scales | MIT | Checked Windows 95's bevel order and sizes against it. No code, font or image from it ships. |
| [System.css](https://github.com/sakofchit/system.css) by Sakun Acharige | MIT | Checked System 1's title-bar stripes, the double-bordered alert and the rounded buttons against it. No code, font or image from it ships. |
| [XP.css](https://github.com/botoxparty/XP.css) by Adam Hammad | MIT | Checked Windows XP's title-bar height, caption buttons and rounded top corners against it. No code, font or image from it ships. |

Their bundled fonts and images were never copied: a permissive licence on the CSS doesn't cover them.

## Software

Shipped in the site's bundle:

| Package | Licence |
| --- | --- |
| React, React DOM | MIT |
| Zustand | MIT |
| Base UI (`@base-ui/react`) | MIT |
| Tailwind CSS, shadcn's `tailwind.css` and `cn` | MIT |
| tw-animate-css | MIT |
| class-variance-authority | Apache-2.0 |
| lucide-react (icons on the site's own surfaces only, never inside an era) | ISC |
| fflate (the .zip export and import, loaded only when used) | MIT |

Run on the server, only when publishing is switched on: postgres.js (`postgres`, Unlicense), and fflate again to read a snapshot.

Used only to build and test: Vite, Vitest, `@vitejs/plugin-react` and oxlint (MIT); TypeScript (Apache-2.0); culori (MIT, colour ramps); opentype.js and ttf2woff (MIT, the bitmap font build).

## Real names, for the lawyer review

Real names label the eras and their apps, because that's how a visitor recognises them. Each is the property of its owner. None is used as Yesterdesk's own name or mark, and no logo appears.

| Name | Owner | Where it appears |
| --- | --- | --- |
| Apple | Apple Inc. | The maker of two eras, on the landing; the not-affiliated notice |
| Macintosh | Apple Inc. | The welcome note ("the 1984 Macintosh") |
| Mac System 1, System | Apple Inc. | An era's label |
| Mac OS X, Aqua | Apple Inc. | An era's label; the route `/macosx` |
| Finder | Apple Inc. | The file browser's name on the Macs |
| MacPaint | Apple Inc. | The paint app's name in System 1 |
| Note Pad | Apple Inc. | The text editor's name in System 1 |
| Puzzle | Apple Inc. (the desk accessory) | The game's name on the Macs and in NeXTSTEP |
| Control Panel | Apple Inc.; Microsoft (its own Control Panel) | System 1's settings; Windows 3.1's and XP's settings folders |
| TextEdit | Apple Inc. | The text editor's name in Mac OS X |
| System Preferences | Apple Inc. | Mac OS X's settings |
| Dock, Trash | Apple Inc. | Parts of the Mac OS X and System 1 desktops; the Dock also in NeXTSTEP |
| NeXTSTEP, Workspace, File Viewer, Edit, Recycler, Preferences, Info, Log Out, MegaPixel Display | NeXT, now Apple Inc. | An era's label, the route `/nextstep`, and its apps' and commands' names |
| Microsoft | Microsoft Corporation | The maker of Windows 3.1, 95 and XP, on the landing; the notice |
| Windows, Windows 3.1, Windows 95, Windows XP | Microsoft Corporation | Eras' labels; the routes `/win31`, `/win95` and `/winxp` |
| Program Manager, File Manager, Paintbrush, Task List, Exit Windows | Microsoft Corporation | Windows 3.1's shell, apps and commands |
| Windows Explorer, My Computer, My Documents, My Pictures, My Recent Documents, Help and Support, Turn Off Computer, All Programs | Microsoft Corporation | Windows XP's file browser, Start menu and desktop |
| Explorer | Microsoft Corporation | The file browser's name in Windows 95 and XP |
| Notepad | Microsoft Corporation | The text editor's name in Windows 3.1, 95 and XP |
| Paint | Microsoft Corporation (Paint); also generic | The paint app's name in Windows 95 and XP, and in Mac OS X and NeXTSTEP as a generic name |
| Minesweeper | Microsoft Corporation | The game's name in Windows 3.1, 95 and XP |
| Start, Recycle Bin, Display Properties | Microsoft Corporation | Parts of the Windows 95 and XP desktops |
| "It's now safe to turn off your computer." | Microsoft Corporation (period text) | Windows 95's shutdown screen |
| NeXT | NeXT, now Apple Inc. | The maker of NeXTSTEP, on the landing; the not-affiliated notice |
| Infinite Mac, v86 | Their authors (open-source projects) | The "run the real thing" links out, never embedded |

Yesterdesk's own names: Yesterdesk, and Yesterdisk (the shared disk). No product named Yesterdesk turned up in a web search on 3 December. A formal trademark search is part of the review.
