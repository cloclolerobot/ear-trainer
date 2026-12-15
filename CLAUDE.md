# ear-trainer

Ear-training web app for a musician (Maël), used on an Android phone browser.
Code, comments and docs in English; UI in French.

Decisions:
- Plain TypeScript + Vite, no UI framework (small app; `src/ui/dom.ts` helper).
- Music logic in `src/music/` is pure and unit tested; keep DOM/audio out of it.
- Custom SVG staff (not VexFlow) for easy tap/drag placement; Bravura glyph
  outlines (OFL) in `src/staff/glyphs.ts`.
- Answers are judged by pitch: enharmonic spellings are accepted.
- Generated second notes avoid E#/B#/Cb/Fb spellings.
- UI uses French octave numbers (Do3 = middle C); code uses scientific (C4).
- Deployed to GitHub Pages by `.github/workflows/deploy.yml` on push to main
  (Vite `base: '/ear-trainer/'`). Pushing directly to main is allowed in this repo.

Local headless browser: Playwright's Chromium needs system libs missing on this
box; reuse `~/dev/perfboard-planner/tools/playwright/sysroot` via
`LD_LIBRARY_PATH` and its `fonts.conf` via `FONTCONFIG_FILE`.
