# Changelog

## Unreleased

### Changed

- Redesigned the landing page around the animated Stow walkthrough. The demo can be paused, and
  the screenshot walkthrough follows scrolling on desktop and stays static with reduced motion.
  The page uses warm paper and graphite with Stow’s orange accent, and the demo has a larger
  responsive frame. Refreshed the extension screenshots and updated the demo to show the
  current toolbar popup, library search, and restore controls. The demo uses captures from the
  built extension and the updated Stow icon.

## 0.2.0 — 2026-11-29

### Changed

- The landing page dropped its second accent and its all-caps labels. Orange is now the only accent
  in the chrome; the violet survives as the text-selection colour. Dark surfaces are warm graphite
  instead of neutral grey, headings are weight 500, small labels are sentence case at normal
  tracking, and the hero carries one trust line instead of a badge and two meta rows.
- The landing page's `Privacy` and `Why switch` sections were removed, along with their `#privacy`
  and `#switch` anchors, their nav and footer links, and the `.privacy-*` styles. The page is now
  hero, benefits, how, features, questions, closing. The header nav points at `questions` in their
  place.
- The Library reads as a card catalogue rather than a terminal: prompt glyphs, uppercase tracked
  labels, the `~/library` status path and the `esc` key hint are gone, headings and buttons use
  weight 500, and labels are sentence case in the interface font.
- Every list header shows its colour as a 3px spine, so saved lists are scannable by colour the
  way tabs are in the browser.
- One neutral surface ramp replaces the separate sheet and raised tints; menus, dialogs, toasts
  and the palette no longer stack black drop shadows.
- Icons use one 16px size and 1.5 stroke (list and tab actions, menus, popup). `.rail-label` and
  status text now sit at the 12.5/13.5 steps instead of ad-hoc sizes.
- An empty library shows a real saved list instead of a description, and the first-run copy is
  shorter.
- The repeated "Local only" labels are gone from the sidebar, first-run panel, and popup footer.
  The privacy statement stays once, in Settings, where it explains what is stored.
- The shell uses `100dvh`, so mobile browser chrome no longer clips the status bar.

## 0.1.2 — 2026-11-28

### Added

- Full-fidelity backup format v2: exports and scheduled backups now carry settings, list pin/lock/
  collapse/color state, tab order, pinned-tab state, timestamps, and captured favicons. Version 1
  files still import as tabs-only. Imported settings apply only after confirmation.
- Interrupted restores are recorded as durable operations and can be resumed from the Library; a
  resume opens only the saved tabs that were not opened before the worker died.
- Firefox builds capture favicons at stow time, since Firefox has no `_favicon/` endpoint.
- A Firefox smoke suite (`pnpm test:firefox`) installs the built extension, stows real tabs,
  checks captured icons, restores, applies settings, and fails on extension console errors. CI runs
  it in a separate `firefox-smoke` job.
- `pnpm screenshots` generates the five 1280×800 store screenshots from the built extension, and
  `docs/RELEASE_RUNBOOK.md` records the release, store submission, rollback, and review-response
  process.

### Changed

- Stow plans are computed inside the write transaction, so dedupe and locked-stack decisions cannot
  be based on a stale read.
- Existing backup alarms are preserved across service-worker boots; the alarm is recreated only
  when the schedule setting changes.
- CI builds and uploads both Chrome and Firefox MV3 bundles; `pnpm verify` now covers the release
  guards, token/network checks, coverage, builds, landing checks, and E2E. The README, build notes,
  privacy policy, and store listing now describe captured Firefox favicons and the current
  download names.

### Fixed

- Markdown import now unescapes titles and parses URLs with balanced parentheses, so every Markdown
  export Stow writes can be imported back without changing the URL.
- A titled OneTab export is detected as OneTab instead of Markdown.
### Changed

- Rebuilt the landing page's privacy section without its screenshot or its ledger. Only the three
  promises remain on the left (each numbered, each carrying two mono chips naming the mechanism —
  `IndexedDB in your own profile`, `Zero outbound requests`, …); the "What Stow stores" table, its
  `local only` pill, and its uninstall footnote are gone, because four rows that all answered `No`
  restated the promises in table form, and the FAQ still answers the uninstall question. The
  tradeoff — `One device at a time.` — moves into the right column as the fourth numbered item in a
  sheet card, carrying an aria-hidden mono route, `this device → export.json → that device`, that
  drops its boxes below 480 px to stay on one line. `scripts/capture-landing.mjs` no longer shoots
  the settings page, and `privacy-dark.webp` / `privacy-light.webp` are gone from the repository and
  the asset check.

### Fixed

- Removed the Vercel ignored-build command that kept production on the first deployment. It exited 0
  when `git diff` failed, and it always failed in Vercel's shallow checkout because `HEAD^` does not
  resolve there, so every Git-triggered deployment was cancelled as an ignored build — including the
  merges that added the icon, which is why the site kept the old mark. The step is gone rather than
  guarded: it saved a few seconds on a site that builds in four. An extension-only commit now
  deploys the unchanged landing directory.

### Changed

- Replaced the mark on every surface with the glossy archive-box render (`assets/icon-glossy.png`):
  the five manifest sizes in `public/icon/`, the landing header at 24 px, the footer at 20 px, and
  the favicon and apple-touch-icon. The render arrives lit against a near-black backdrop rather than
  cut out, so `scripts/gen-icons.ts` keys that backdrop out by flood-filling from the eight frame
  edges, erodes the mask two pixels so the rim stays inside the subject, feathers the alpha, and
  insets the result to 96% of the tile; the output is 1.0 KB at 16 px, 2.6 KB at 32 px, and 22.9 KB
  at 128 px. The flat master stays in the repository as `assets/icon.png` and nothing renders from it;
  `docs/BRAND.md` documents the keying and the palette.
- Dropped the 1 px border and sheet fill from the landing page's `.brand-tile`. The old mark was a
  card that needed a frame to sit in; the render brings its own silhouette, so the framed tile read
  as a box inside a box next to the wordmark.
- Rebuilt the hero demo to the animation review's storyboard. It now runs 12s instead of 18s and
  tells the story forwards: forty crowded tabs while the camera pushes into the strip and a counter
  climbs 12 → 24 → 40, one click on the Stow icon, the tabs draining into it and the counter falling
  to 0 (`Stowed 40 tabs · 3 lists`), a hard cut into the library, `flights` finding two matches in
  two lists, and Trip `Restore all` putting eleven tabs back. Roughly half the old loop was static;
  every beat now moves, and the opening frame reappears at 11–11.8s for a clean seam. A stage HUD
  carries the narration (counter plus one caption per beat) so the demo reads at half size, where
  the old 11.5px tab titles were illegible. The content is everyday — a Google Flights result page
  and Chrome's new-tab page replace the Chrome-extensions docs, the lists are Trip, Work, and
  Shopping, and the fake `chrome-extension://` URL and `indexeddb` query are gone. Type and contrast
  were raised across the library (`--sd-ink-2` and `--sd-ink-3` in both themes, rows 14.5px, titles
  15px, search 16px). The no-JS fallback is now the demo's own opening frame
  (`landing/assets/hero-mess-*.webp`, captured by the new `scripts/capture-hero-poster.mjs`) instead
  of an extension screenshot, so the poster and the first second of the loop show the same frame.
  `landing/demo.html` follows the new duration, and `landing/HERO-DEMO.md` and `docs/LANDING.md`
  document the new beats, camera keys, and posters.
- Rewrote the landing page copy to lead with the problem and the outcome instead of the demo's
  mechanics: the H1 is now `Close every tab.` / `Keep every page.`, the lede opens on `Forty tabs
  open, three you're actually using`, and a new three-cell benefits band (only the tabs you're
  using / a lighter browser / nothing lost) sits between the hero demo and how-it-works. The
  keyword title, meta description, and JSON-LD are unchanged. `scripts/check-landing.mjs` now
  asserts the new H1.
- De-duplicated the features grid. It was six cards whose first three (Capture / Search / Restore)
  repeated the three steps directly above them; it now covers Organize, Chrome tab groups, Undo,
  Import / export, Exceptions, and Keyboard, under the H2 `The parts you only miss once you rely on
  it.`
- Rewrote the hero's small print and secondary action: the kicker is `Free · private tab manager`
  instead of `A local-first tab manager`, the compatibility row reads `Free · Open source · Also on
  Firefox · Works offline`, and the second button is `See how it works ↓` instead of `View source ↗`,
  which was competing with the install button.
- Fixed three accuracy and clarity problems the review caught: step 03 advertised `Alt Shift L`
  beside Restore although that shortcut opens the library (step 02 owns it now, and step 03 shows
  `Enter`), the privacy lede pointed at a `ledger below` that sits to the right on desktop, and
  `stop using memory` now says it frees up RAM.
- Removed the step kickers (`Stow` / `Find` / `Restore`, which repeated the headings) and the
  `.shot-bar` labels above each screenshot (`popup.html`, `library.html`, `quick capture`), all
  developer decoration about the mock rather than the product. Added a plain caption under the hero
  demo, which carries the before/after in words instead of resizing the animation.
- Raised `--ink-3` contrast (`#8a8a8a` → `#9b9b9b` dark, `#5c5851` → `#55514b` light) and set step
  and hero captions in `--ink-2`, because the smallest mono text was the least legible on black.
- Replaced the icon mark with the new master (`assets/icon.png`): a white, dark-outlined card
  holding the layered archive on a solid orange base, on a transparent surround. `pnpm icons` now
  trims the master to its ink and centres it in each square export, and it writes the two landing
  copies (`landing/assets/icon.png`, `landing/assets/favicon.png`) alongside the five manifest
  sizes, so one command updates the toolbar, the in-app brand, and the site header.
- Added the 64 px icon. The manifest family is now 16/32/48/64/128 in both `icons` and
  `action.default_icon`, covering the 32/64/128 set the store submission asks for.
- Regenerated `landing/assets/og.svg` and `og.png` from the new mark (the card embeds a 96 px
  copy), and rewrote the hero lede to `Save your tabs. Clear the clutter. Pick up right where you
  left off…`.
- Renamed the public noun for a saved set of tabs from "stacks" to "lists" in every
  user-facing string (`src/ui/i18n.ts`), the landing page, the copy deck, and the store
  description. `Stack` remains the term in code, tests, routes (`#/stack/<id>`), and the data
  model, so nothing in the domain layer moved.
- Rewrote the landing hero to state the function: `Close 100 tabs.` / `Keep every one.` The old
  H1 named a mood, not an action.
- Rebuilt the landing page as a product tour: the real Library capture under the hero, then a
  seven-tile feature bento covering stow, zero network requests, search, save-before-close,
  import/export, tab groups, and keyboard control. Install moved to section 03.
- Replaced the hero terminal demo with a static `stow --window` receipt, and dropped the separate
  proof row and export section now that the bento says each thing once.
- Redesigned the landing navbar: an outlined brand tile, numbered section links with a scrollspy
  underline, a live `local-only` status, and a full-height mobile menu carrying the install CTA.
- Authored the feature stills with Stageshow and added compact recompositions for phones below
  640px instead of scaling desktop stills down.
- Rebuilt the Library topbar: the search grows and anchors to the reading column's vertical rule
  (the scrollbar gutter is published as `--main-gutter`), the stow action is a 40px amber button,
  and the bar is 60px at standard density and 54px compact.
- Replaced the `stack-prompt` mark with the layered-archive icon across the rail, popup, toolbar
  sizes, favicon, Open Graph image, and landing page. `scripts/gen-icons.ts` now rasterises the
  1254px `assets/icon.png` master with ImageMagick, and `docs/BRAND.md` documents the new source.

### Added

- Sixteen dark/light feature stills in `landing/assets/`, with the copy deck, still provenance,
  and responsive rules updated in `docs/LANDING.md`.
- A closing call to action after the privacy section (`Start with the window you have open.`) with
  one store button and the trust line, so a visitor who reads to the bottom does not have to scroll
  back up to install.
- A fourth privacy promise, `One device at a time.`, which states the limitation the other three
  imply: Stow does not sync between devices, and the export/import pair is the workaround.

### Fixed

- Light theme: site icons cached for a dark page are legible on the cream canvas again. `img.favicon`
  takes a light-only ink halo and full opacity, lifting the worst pale mark from 1.8:1 to 9.6:1
  against the row background; dark mode keeps the existing rendering.

## 0.1.0 — 2026-11-22

### Changed

- Replaced the Paper/Sheet visual layer with an OpenCode-derived console system: dark-first
  palette, monospace type, lavender accent, square corners, 1px rules, and dense 30/34px rows.
- Set the dark canvas to `#0C0C0C` and removed the raised reading-pane background, so stacks
  and tab rows sit directly on the canvas; regenerated the library captures and Open Graph image
  to match.
- Added a full-width command bar, prompt-style search, and a persistent status line with view
  path, live counts, and keyboard hints.
- Settings, Trash, welcome, popup, menus, dialogs, and toasts now share the same flat console
  language.
- Native `window.confirm` prompts for empty-trash and reset are now in-product confirm dialogs.
- Increased the type scale throughout. **Comfortable** now uses 14px tab titles with 38px rows;
  **Compact** uses 13px titles with 32px rows. Both scale controls, rail, settings, popup, and
  status text.
- Renamed the setting to **Text size and density** and documented the trade-off inline.
- Added a two-font system: self-hosted Inter for interface text, monospace for paths, counts,
  domains, shortcuts, and status hints. No remote font requests.
- Replaced the legacy green icon with the console `stack-prompt` mark: charcoal tile, lavender
  prompt rail, three stacked bars. Added a size/toolbar preview at
  `docs/brand/icon-preview.html`.
- Added `docs/BRAND.md` (generative prompt workflow, icon geometry, QA) and `docs/LANDING.md`
  (page structure, copy deck, design system, accessibility, and performance spec).

### Added

- Static landing page in `landing/`: console status strip, terminal demo, product proof, real
  light/dark library captures, privacy ledger, import/export formats, and install steps.
- Generated Open Graph image (`landing/assets/og.png`, 1200×630) from
  `landing/assets/og.svg`, plus a Playwright + axe check (`pnpm check:landing`) covering 320,
  375, 640, 768, and 1440 px in both color schemes.

### Project

- Open-sourced under the MIT license.
- Added contributor, security, and community guides, issue forms, a pull request template, a
  tag-driven release workflow, and landing-page CI coverage.

### Fixed

- All-tabs counts now exclude trashed tabs.
- Accessibility contrast for status-bar key hints in both light and dark themes.
- The Library no longer renders Settings twice.

## 0.0.1 — 2026-11-22

Pre-release development cut of Stow.

### Added

- MV3 extension on WXT + React + Dexie with no host permissions and a self-only CSP.
- Stow pipeline: resolve scope → classify → dedupe → plan → one read/write transaction →
  read-back verification → window-survival check → batched close → badge refresh → change bus.
- Restore pipeline: scheme allowlist → batches of 8 → native group recreation → remove restored
  rows only after opening succeeds.
- Library with virtualized stacks, search (`domain:` included), keyboard tree navigation,
  selection and bulk actions, command palette, inline rename, pin/lock/collapse, move dialog,
  dedupe, copy as Markdown/text, and JSON/HTML/Markdown/OneTab import.
- Trash with Undo, retention purge alarm, delete forever, and empty trash.
- Popup with eligible count, recent stacks, and Library handoff.
- Settings for theme, density, toolbar click, startup, badge, ignored sites, incognito, groups,
  restore behavior, retention, backups, import/export, storage usage, and shortcuts.
- Optional runtime `downloads` permission with scheduled daily/weekly JSON backups.
- English catalog, light/dark tokens, comfortable/compact metrics, reduced-motion and
  forced-colors styles.

### Verification

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (70 tests), `pnpm build`, and `pnpm e2e` (5
  Chromium tests, including an axe serious/critical scan) pass locally.
- Core coverage at the last run: 88.53% statements, 94.82% lines, 90.05% functions.
- Production build: about 823 KB on disk, 43 KB CSS; gzipped initial library JS about 162 KB,
  popup under 3 KB, background about 65 KB.
- No-network and token greps pass (`pnpm check:network`, `pnpm check:tokens`).

### Known gaps

- Pointer drag-and-drop is replaced by the Move dialog (see `docs/DECISIONS.md`).
- Landing assets use relative OG paths until a production URL exists; `canonical`, `sitemap.xml`,
  and hosted OG URLs are deployment tasks.
- Store screenshots, promo art, AMO source bundle, and external dogfooding remain release tasks.
