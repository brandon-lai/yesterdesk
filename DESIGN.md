---
version: alpha
name: Yesterdesk — the gallery wall
description: >
  The site's own surface (timeline landing, shell strip, settings, export and
  import, 404) is a darkened gallery: an oxblood wall, paper placards, a brass
  year rail. The eras themselves are pinned by the PRD and ignore these tokens.
colors:
  oxblood-50: "oklch(0.975 0.012 22)"
  oxblood-100: "oklch(0.945 0.025 22)"
  oxblood-200: "oklch(0.89 0.045 22)"
  oxblood-300: "oklch(0.82 0.070 22)"
  oxblood-400: "oklch(0.72 0.100 22)"
  oxblood-500: "oklch(0.62 0.130 22)"
  oxblood-600: "oklch(0.52 0.140 22)"
  oxblood-700: "oklch(0.43 0.130 22)"
  oxblood-800: "oklch(0.35 0.110 22)"
  oxblood-900: "oklch(0.27 0.085 22)"
  oxblood-950: "oklch(0.19 0.055 22)"
  brass-100: "oklch(0.945 0.040 82)"
  brass-200: "oklch(0.89 0.070 82)"
  brass-300: "oklch(0.82 0.100 82)"
  brass-400: "oklch(0.72 0.120 82)"
  brass-700: "oklch(0.43 0.089 82)"
  stone-50: "oklch(0.975 0.006 40)"
  stone-100: "oklch(0.945 0.008 40)"
  stone-200: "oklch(0.89 0.010 40)"
  stone-300: "oklch(0.82 0.012 40)"
  stone-400: "oklch(0.72 0.014 40)"
  stone-700: "oklch(0.43 0.016 40)"
  stone-900: "oklch(0.27 0.020 40)"
  stone-950: "oklch(0.19 0.020 40)"
  wall: "{colors.oxblood-800}"
  wall-deep: "{colors.oxblood-900}"
  room: "{colors.stone-950}"
  on-wall: "{colors.stone-50}"
  on-wall-muted: "{colors.stone-300}"
  paper: "{colors.stone-50}"
  paper-sunk: "{colors.stone-100}"
  ink: "{colors.stone-900}"
  ink-muted: "{colors.stone-700}"
  primary: "{colors.brass-300}"
  primary-hover: "{colors.brass-200}"
  primary-foreground: "{colors.oxblood-950}"
  primary-on-paper: "{colors.brass-700}"
  rail: "{colors.brass-400}"
  danger-on-paper: "{colors.oxblood-700}"
typography:
  wordmark:
    fontFamily: Archivo Variable
    fontSize: 20px
    fontWeight: 760
    lineHeight: 1
    letterSpacing: 0.01em
    fontVariation: "'wdth' 125"
  display:
    fontFamily: Archivo Variable
    fontSize: 44px
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: -0.01em
    fontVariation: "'wdth' 118"
  year:
    fontFamily: Archivo Variable
    fontSize: 40px
    fontWeight: 650
    lineHeight: 1
    fontFeature: "'tnum' 1, 'lnum' 1"
    fontVariation: "'wdth' 125"
  era-name:
    fontFamily: Archivo Variable
    fontSize: 21px
    fontWeight: 650
    lineHeight: 1.15
    fontVariation: "'wdth' 112"
  body:
    fontFamily: Libre Franklin Variable
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: Libre Franklin Variable
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: Libre Franklin Variable
    fontSize: 13px
    fontWeight: 560
    lineHeight: 1.3
    letterSpacing: 0.01em
rounded:
  none: 0px
  sm: 3px
  md: 6px
  screen: 2px
spacing:
  hair: 4px
  xs: 8px
  sm: 12px
  md: 16px
  lg: 24px
  xl: 40px
  xxl: 64px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.sm}"
    padding: 12px
    height: 44px
    typography: "{typography.label}"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-quiet:
    backgroundColor: "{colors.wall}"
    textColor: "{colors.on-wall}"
    rounded: "{rounded.sm}"
    height: 44px
  placard:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: 16px
  dialog:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: 24px
  shell-strip:
    backgroundColor: "{colors.room}"
    textColor: "{colors.on-wall-muted}"
    height: 40px
---

# Yesterdesk design

Two kinds of surface live in this site, and they follow different rules.

1. **The eras** (System 1, Windows 95, Aqua and the rest). The PRD pins their
   look: each one is drawn in its own period's metrics, palette and behaviour,
   and nothing in this file applies inside an era's screen. Each theme pack
   owns its own tokens (`src/packs/<era>/`).
2. **The site's own surface**: the timeline landing, the thin shell strip
   above an era's screen, the settings, export and import dialogs, the snapshot
   banner, About and the 404 page. This file is about that surface.

## Overview

**Modes.** The landing is *Experience* with one *Persuade* job: the artifacts
(the eras' screens) lead and the interface recedes, but the way in (click an
era) is visible on the first screen at every width. The shell strip and
dialogs are *Operate*: quiet, precise, out of the way of the screen.

**Scene.** Someone who grew up on one of these machines (or never saw one)
opens a link in the evening, on a laptop on the sofa or at a desk under a
lamp, for ten minutes of curiosity. The screens are bright (teal, white,
Aqua blue); the room around them should be dim so the screens are the light
sources, the way a CRT lit a dark den. That decides a dark, coloured surface
for functional reasons, not by category.

**Mechanism in one sentence.** A timeline of desktops; hover one and it wakes
up showing your own desk, click and you're inside it.

**The rut this category ships.** Black with phosphor green and scanlines; or
vaporwave pink and purple with grey Windows bevels used as costume; or a
white grid of screenshot cards. All three are refused.

**The world.** Considered from the audience's own world, across materials:
the computer-store demo table (laminate, shelf-talker cards), the school
computer lab (beige plastic, dust covers), the software-box shelf (cardboard,
shrink-wrap), magazine timeline spreads (glossy print), the family den
(wood-grain TV console) and the museum gallery (painted wall, track lights,
paper placards, brass rail). **The gallery wins** because it carries the
mechanism exactly: a timeline is a wall of dated exhibits, a hovered exhibit is
lit, and stepping into one is walking up to it as the room dims.

**Signature.** A sleeping screen on the wall wakes when you hover it and shows
your own desk as you left it; click, and the wall dims to the room as the
screen grows to fill your view and the machine boots.

**Mirror test.** A neighbouring "retro OS in the browser" PRD lands on black
and green or on grey bevels everywhere. This lands on an oxblood wall with
brass and paper and an expanded grotesque. The one decision changed after the
test: placards are set in a Franklin-style grotesque, not a serif, so paper
plus type never reads as the cream-and-serif stock look.

## Colors

**Posture: committed.** One wall colour covers the landing; brass is the one
accent; paper is the one light surface. Every neutral is tinted (hue 40, the
warm side of the wall), and there is no pure white or black anywhere.

- **Wall (oxblood-800):** the landing background, lit from above by a soft
  falloff to wall-deep (oxblood-900) at the floor. Deep, warm and coloured;
  it sits opposite the teal and blue of the screens, so they glow against it.
- **Room (stone-950):** the darkened room around an era's screen (the
  letterbox and shell strip). Warm near-black, so it recedes completely.
- **Paper (stone-50) and ink (stone-900):** placards, dialogs and the 404
  card. 14.1:1.
- **Brass (brass-300) = `primary`:** the year rail's numerals, the primary
  button fill (with oxblood-950 text, 10.6:1), focus rings on the wall.
  brass-700 is the link and focus colour on paper (7.6:1).
- **Rail (brass-400):** the timeline rule itself, a non-text graphic (4.8:1
  on the wall).
- **Status.** Only errors render (a failed import). They use oxblood-700 on
  paper (8.0:1) with an icon and the word "Couldn't", never colour alone.

Measured pairs (WCAG 2): on-wall-muted on wall 6.8:1 is the lowest text pair
on the wall; ink-muted on paper 7.6:1; on-wall-muted on room 10.6:1.

Final measurement, on the production build: `contrast.mjs` on `/`, the 404
page and a shared-desk card at 1440 and 390 wide found zero failing pairs;
the lowest pair it could composite was ink-muted on paper (#584d49 on
#fbf5f4, 7.56:1). The landing's text over the wall gradient is outside what
the script can composite, so it was computed at each gradient stop by hand:
the lowest is **on-wall-muted on the glow-lit top of the wall (#782523),
5.75:1**, the lowest text pair anywhere on the site's own surfaces.

Inside the eras the PRD pins the colours, so period chrome is measured and
reported in the README rather than redesigned: a period pair that fails stays
as the default and switches to a passing pair on the same hue under
`prefers-contrast: more`.

## Typography

- **Archivo (variable, width axis)** for the wordmark, headings, era names and
  the year numerals. Set expanded (wdth 112–125): the wide, square grotesque
  of 1980s and 90s computer print (boxes, manuals, magazine timelines)
  without quoting any company's wordmark. Year numerals use tabular lining
  figures so the rail reads as a ruler.
- **Libre Franklin (variable)** for body, placard text and controls: a
  Franklin Gothic revival, the face of American print in the same years.
- Sizes: body 16px; placard text 14px; labels 13px. The display line is
  fluid between 30px and 44px (`clamp(30px, 4.2vw, 44px)`), and year numerals
  between 28px and 40px; the front matter records the maxima.
- `text-wrap: balance` on headings, `pretty` on body; `hanging-punctuation`
  on placards.
- **Punctuation.** The site's own words (landing, shell strip, dialogs, the
  backup and publishing errors) use typographic apostrophes and quotes (’ “ ”).
  Words shown inside an era (its alerts, the seeded note, file-system errors)
  stay plain ASCII, because the period interfaces used it and the bitmap and
  period-style faces are drawn for ASCII only.

Inside eras, type belongs to the pack: Yesterdesk Pixel (our own bitmap
font, drawn for this project) for System 1, Windows 3.1 and 95; open fonts
for the vector eras (see CREDITS.md).

## Layout

- The landing is one wall: header (wordmark left, About right), one
  sentence, the timeline, then a footer with the privacy line, Export and
  Import, and the notice. The timeline is a single horizontal
  track that scrolls sideways with scroll snap; at 390px it is still a
  sideways track, one exhibit per view, with the year rail staying visible.
- Exhibits sit on the rail in date order with space proportional to nothing
  but legibility (equal steps), because the gaps between eras are uneven and
  proportional spacing would strand 1984 alone at one end.
- The era page is the screen, centred in the room, scaled by whole device
  pixels where possible, with a 40px shell strip above it.

## Elevation & Depth

Depth on the wall is light, not shadow. A sleeping exhibit's screen is dimmed
(`brightness(.62) saturate(.85)`); the lit one has no filter, and a soft pool
of track light (a radial lightening of the wall, `--track-light-pool`) wakes
on the wall behind it over 200ms. Paper surfaces float with a ring and a low
shadow over a transparent 1px border, never a visible border plus a shadow.
Screens on the wall have a 2px radius and a 1px inner hairline in room
colour, like a bezel's edge.

## Shapes

Small, printed radii: 3px on buttons, inputs and placards, 6px on dialogs and
menus, 2px on screens. Nothing is pill-shaped.

## Components

- **Buttons.** Primary on the wall: brass fill, oxblood-950 text, 44px tall.
  None is needed yet, because every action on the wall is quiet (About,
  Export, Import). Primary on paper, the dialogs' action: oxblood fill,
  the wall's own colour, with on-wall text. Brass-300 sits too close to
  paper's lightness to read as the action there, so on paper brass is kept
  for focus rings and links. Quiet: wall fill, on-wall text, a brass ring
  on hover. Press scales to 0.96 over 150ms under `motion-safe`, never when
  disabled.
- **Placard.** Paper card under each exhibit: era name, maker and year, one
  line on why it matters, and a status ("Your desk, last used 3 days ago",
  "New desk").
- **Shell strip.** Room colour, 40px: "Timeline" link, the era's name, and a
  Desk menu (sound, effects, export, import, archived desk, About).
- **Dialogs and menus.** shadcn on Base UI, reskinned to paper and ink.
  Escape closes, focus returns, typeahead works.
- **Focus.** A 2px brass-200 ring with 2px offset on the wall and room;
  brass-700 on paper. It appears instantly.

## Motion

- Easing: `cubic-bezier(0.23, 1, 0.32, 1)` for UI (ease-out family only).
- Durations: 150ms press and hover, 200ms menus (exit 150ms), 300ms dialogs.
- **The one authored moment** is the zoom into an era: 520ms. It is
  deliberately longer than the 300ms UI ceiling because it is a change of
  place, not a control responding; it runs once per visit and the boot
  follows it. Under reduced motion it becomes a 200ms cross-fade.
- **The zoom runs both ways.** Into an era, the exhibit's screen grows into
  the era's screen while the wall dims to the room. Out of it (Timeline, or
  the end of a shutdown), the era's screen shrinks back onto its exhibit,
  which wakes lit and keeps focus. It is a View Transition between the two
  screens; while it runs the page is frozen (`.yd-zooming`), so nothing
  under it reflows or takes a click. Without View Transitions the page
  simply changes.
- Exhibits wake on hover with a 200ms fade of the track light; nothing else
  moves on the landing.
- Every duration on the site's own surfaces is a token in `src/index.css`:
  `--dur-press` 150ms, `--dur-menu` 200ms, `--dur-exit` 150ms,
  `--dur-dialog` 300ms, `--dur-zoom` 520ms, `--dur-fade` 200ms.
- **The eras keep their own clocks.** Pack CSS moves at period speed rather
  than on these tokens: hover changes on XP's and Aqua's buttons snap,
  because the real systems swapped bitmaps; Windows 3.1's caret blinks at
  530ms, the Windows default; Aqua's default button pulses and its progress
  bars stripe at their own rates; XP's boot bar marches. These are part of
  what each era is, so the motion scan's "hover without transition" and
  "hard-coded duration" findings in `src/packs/` are kept on purpose.
- **Motion-scan false positives** (`transitions-agent` 0.11.2): it reports the
  shell's dialogs and menus as popping with no transition, but they animate
  through `.yd-dialog`, `.yd-pop` and `.yd-scrim` in `src/index.css`, which it
  doesn't trace from the component files. It reports Aqua's sheet the same
  way; the sheet slides out of its title bar with the Web Animations API in
  `src/packs/aqua/components.tsx`.

## Do's and Don'ts

- Do keep every colour and family in tokens; nothing literal after `:root`.
- Do keep the eras out of this system and this system out of the eras.
- Don't use scanlines, phosphor green, neon, gradients on text, or grey
  Windows bevels as decoration on the site's own surface.
- Don't use cards inside cards or a grid of same-size tiles for the timeline.
- Don't animate anything a visitor triggers by keyboard many times a minute.

### Known sloplint false positives

Lint the shell with its components in scope
(`sloplint.mjs src/shell src/components src/index.css --scope page`);
linted alone, the dialogs report 26b because their `:active` and
`:disabled` states live in `components/ui/button.tsx`.

- Gate 20 ("no Hallmark stamp") is hallmark bookkeeping.
- Gate 62 on `[data-starting-style]`/`[data-ending-style]` selectors: Base UI
  adds them only while animating.
- Gate 54 on the landing's header ("About" before `<main>`): the static
  parser can't see inside `<Wordmark />`, so it reads the header as the
  lone word "About". On the page the header reads "Yesterdesk … About", and
  About is a button that opens the About dialog (the not-affiliated notice
  and the credits). The gate's own deletion test fails: removing it loses a
  destination, not a label.
