# ear-trainer

Ear-training web app for a musician (Maël), used on an Android phone browser.
Code, comments and docs in English; UI in French.

Decisions:
- Plain TypeScript + Vite, no UI framework (small app; `src/ui/dom.ts` helper).
- Music logic in `src/music/` is pure and unit tested; keep DOM/audio out of it.
- Custom SVG staff (not VexFlow) for easy tap/drag placement; Bravura glyph
  outlines (OFL) in `src/staff/glyphs.ts`.
- Notes are always chosen on a staff (`src/ui/notePicker.ts`), never from a
  written note name (owner's request): this includes the session range.
- Reference A: option `nearestReference` (default on): nearest A to the first
  note, tie (tritone) -> the A above; off -> always A4 = 440 Hz.
- Optional intervals from the reference A to the first note (issue #1,
  settings `refLevelId`/`refCustomIntervals`/`refDirection`, default 'none' =
  free first note). When set, the generator picks the A too (any octave if
  `nearestReference`, else A4 only): `Question.reference` and `refStep`.
- `src/ui/intervalChooser.ts` is the shared levels/custom/direction picker.
- Settings are saved to localStorage on every change.
- Game modes: setting `noteCount` 1 or 2 (default 2). A `Question` holds
  `notes: Note[]`; `interval`/`direction` are null for one-note questions.
  The staff and NotePicker take 1 or 2 columns.
- No sound when placing a note in answer mode (on purpose).
- One direction setting for all intervals, also in custom mode.
- PWA: hand-written `public/sw.js` (no plugin), relative paths so it works
  under the Pages base path. Bump `CACHE` in it if non-hashed files change.
- Answers are judged by pitch: enharmonic spellings are accepted.
- Generated second notes avoid E#/B#/Cb/Fb spellings.
- UI uses French octave numbers (Do3 = middle C); code uses scientific (C4).
- Deployed to GitHub Pages by `.github/workflows/deploy.yml` on push to main
  (Vite `base: '/ear-trainer/'`). Pushing directly to main is allowed in this repo.

Local headless browser: Playwright's Chromium needs system libs missing on this
box; reuse `~/dev/perfboard-planner/tools/playwright/sysroot` via
`LD_LIBRARY_PATH` and its `fonts.conf` via `FONTCONFIG_FILE`.
