# ear-trainer

Ear training web app (French UI): listen to a reference A (440 Hz), then two
notes, and place both notes on a treble-clef staff. Built for phones, runs in
the browser, nothing to install.

Live: https://cloclolerobot.github.io/ear-trainer/

## How it works

- **Settings**: range (lowest and highest note), level (preset interval sets or
  a custom selection among the 12 intervals up to the octave), direction
  (ascending, descending, both), number of questions (10, 20, unlimited).
- **Question**: the app plays La 440, then the two notes. Buttons replay
  everything, only the La, or only the two notes.
- **Answer**: touch the left half of the staff for note 1, the right half for
  note 2; slide the finger to adjust (a ghost note and its name follow the
  finger), lift to place. Accidental buttons (♭ ♮ ♯) apply to the selected note.
- **Check**: each note is right if it has the right pitch (an enharmonic
  spelling such as Sol♭ for Fa♯ is accepted, since the ear cannot tell them
  apart). Wrong notes are shown in red with the right one in blue, and the
  correct notes are played again.
- Settings and simple per-interval stats are kept in `localStorage`.

French octave numbering is used in the UI (Do3 = middle C, La3 = 440 Hz);
the code uses scientific numbering (C4 = middle C, A4 = 440 Hz).

## Code layout

- `src/music/`: pure music logic, no DOM (notes, MIDI, frequencies, intervals
  and their spelling, levels, question generation, answer checking), unit
  tested in `music.test.ts`.
- `src/audio/synth.ts`: Web Audio synthesizer (a few harmonics, soft envelope,
  equal temperament).
- `src/staff/`: custom SVG treble staff with tap/drag-to-place notes. Glyphs
  (clef, notehead, accidentals) come from the Bravura font (SIL OFL 1.1).
- `src/ui/`: screens in plain TypeScript (settings, session, summary).
- `scripts/screenshots.mjs`: drives the app in headless Chromium at a phone
  viewport (390×844) and saves screenshots.

## Development

```sh
npm install
npm run dev        # local server
npm test           # unit tests (Vitest)
npm run build      # type-check + production build in dist/
npx vite preview & node scripts/screenshots.mjs http://localhost:4173/ear-trainer/ /tmp/shots
```

Pushing to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## Ideas for later

Rhythm, melodies (more than two notes: the question/answer model already works
on note lists per column), singing recognition through the microphone.
