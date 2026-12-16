# ear-trainer

Ear training web app (French UI): listen to a reference A, then one or two
notes, and place them on a treble-clef staff. Built for phones, runs in
the browser, nothing to install.

Live: https://cloclolerobot.github.io/ear-trainer/

## How it works

- **Settings**: number of notes to find ("1 note" or "2 notes"; in one-note
  mode a single note is drawn anywhere in the range, and the interval settings
  are hidden since they do not apply), range, intervals from the reference A to
  the first note ("Du La à la 1re note": no constraint by default, or a preset
  level / custom set, above, below or both; applies in both modes), set by placing the lowest and highest note on a staff
  (same gesture as answering; never a typed or listed note name), level (preset interval sets or
  a custom selection among the 12 intervals up to the octave), direction
  (ascending, descending, both), number of questions (10, 20, unlimited).
- **Question**: the app plays a reference A, then the note(s). Which A:
  - "La de référence le plus proche" off: always A4 = 440 Hz;
  - on (default), no A→first-note constraint: the A (440 Hz × 2^k) nearest to
    the first note; on a tie (first note a tritone from two A's, i.e. D♯/E♭)
    the A above;
  - on, with A→first-note intervals: any A (440 Hz × 2^k) for which a chosen
    interval lands in the range; the question generator picks the A, the
    interval and the first note together (each interval kind equally likely).
  Settings that cannot produce a question are explained in French and block
  "Commencer"; intervals that can never fit are listed as a warning. Buttons replay
  everything, the A (labelled with its frequency, e.g. "La 220"), and the
  note(s): 1st, 2nd or both in two-note mode, "La note" in one-note mode.
- **Answer**: touch the staff (with two notes: left half for note 1, right
  half for note 2); slide the finger to adjust (a ghost note and its name follow the
  finger), lift to place. Accidental buttons (♭ ♮ ♯) apply to the selected note.
- **Check**: each note is right if it has the right pitch (an enharmonic
  spelling such as Sol♭ for Fa♯ is accepted, since the ear cannot tell them
  apart). Wrong notes are shown in red with the right one in blue, and the
  correct notes are played again.
- Settings are saved on every change (range stored as spelled pitches like "C4", "F#3") and simple
  per-interval stats are kept in `localStorage`.
- Installable (PWA): web manifest, icons, `display: standalone`, and a service
  worker (`public/sw.js`) that caches the app shell for offline use. Pages are
  network-first, so new deploys are picked up when online. On Android Chrome:
  menu ⋮ → "Ajouter à l'écran d'accueil" / "Installer l'application".

French octave numbering is used in the UI (Do3 = middle C, La3 = 440 Hz);
the code uses scientific numbering (C4 = middle C, A4 = 440 Hz).

## Code layout

- `src/music/`: pure music logic, no DOM (notes, MIDI, frequencies, intervals
  and their spelling, levels, question generation, answer checking), unit
  tested in `music.test.ts`. A question is a list of notes (`notes: Note[]`,
  one or two today) plus the interval for two-note questions, so longer
  melodies can be added later.
- `src/audio/synth.ts`: Web Audio synthesizer (a few harmonics, soft envelope,
  equal temperament).
- `src/staff/`: custom SVG treble staff with tap/drag-to-place notes. Glyphs
  (clef, notehead, accidentals) come from the Bravura font (SIL OFL 1.1).
- `src/ui/`: screens in plain TypeScript (settings, session, summary) and
  `notePicker.ts`, the staff + accidental bar used wherever a note is chosen.
- `scripts/screenshots.mjs`: drives the app in headless Chromium at a phone
  viewport (390×844), answers questions, tests the range errors and an
  offline reload, and saves screenshots. `scripts/make-icons.mjs` renders the
  PWA icons.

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
