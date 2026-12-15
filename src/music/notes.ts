/**
 * Note model: spelled notes (letter + accidental + octave), pitch helpers.
 *
 * Octaves use scientific pitch notation internally (C4 = middle C, A4 = 440 Hz).
 * The French UI shows the French convention (Do3 = middle C): see `frenchName`.
 */

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
export type Letter = (typeof LETTERS)[number];

/** -1 = flat, 0 = natural, 1 = sharp. */
export type Accidental = -1 | 0 | 1;

export interface Note {
  letter: Letter;
  accidental: Accidental;
  /** Scientific octave (C4 = middle C). */
  octave: number;
}

const LETTER_SEMITONES: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const FRENCH_LETTERS: Record<Letter, string> = {
  C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si',
};

export const A4_FREQUENCY = 440;
export const A4_MIDI = 69;

/** Diatonic step index: C0 = 0, D0 = 1, ..., C4 = 28. One unit = one staff position. */
export function diatonicIndex(note: Note): number {
  return note.octave * 7 + LETTERS.indexOf(note.letter);
}

/** Natural note at a diatonic index. */
export function noteFromDiatonic(index: number, accidental: Accidental = 0): Note {
  const octave = Math.floor(index / 7);
  const letter = LETTERS[index - octave * 7];
  return { letter, accidental, octave };
}

/** MIDI number (C4 = 60, A4 = 69). */
export function midi(note: Note): number {
  return (note.octave + 1) * 12 + LETTER_SEMITONES[note.letter] + note.accidental;
}

/** Equal temperament frequency, A4 = 440 Hz. */
export function midiToFrequency(m: number, a4 = A4_FREQUENCY): number {
  return a4 * Math.pow(2, (m - A4_MIDI) / 12);
}

export function frequency(note: Note): number {
  return midiToFrequency(midi(note));
}

/**
 * Default spelling of a MIDI pitch with at most one accidental.
 * `prefer` chooses sharps or flats for black keys.
 */
export function noteFromMidi(m: number, prefer: 'sharp' | 'flat' = 'sharp'): Note {
  const octave = Math.floor(m / 12) - 1;
  const pc = m - (octave + 1) * 12;
  const natural = LETTERS.find((l) => LETTER_SEMITONES[l] === pc);
  if (natural) return { letter: natural, accidental: 0, octave };
  if (prefer === 'sharp') {
    const letter = LETTERS.find((l) => LETTER_SEMITONES[l] === pc - 1)!;
    return { letter, accidental: 1, octave };
  }
  const letter = LETTERS.find((l) => LETTER_SEMITONES[l] === pc + 1)!;
  return { letter, accidental: -1, octave };
}

export function sameNote(a: Note, b: Note): boolean {
  return a.letter === b.letter && a.accidental === b.accidental && a.octave === b.octave;
}

/** Same sounding pitch (enharmonic equivalents count as equal). */
export function samePitch(a: Note, b: Note): boolean {
  return midi(a) === midi(b);
}

const ACC_SYMBOL: Record<Accidental, string> = { [-1]: '♭', 0: '', 1: '♯' };

/** French name, e.g. "Fa♯", optionally with French octave ("Fa♯3"; Do3 = middle C). */
export function frenchName(note: Note, withOctave = false): string {
  const base = FRENCH_LETTERS[note.letter] + ACC_SYMBOL[note.accidental];
  return withOctave ? base + (note.octave - 1) : base;
}

/** Parse scientific notation like "C4", "F#3", "Bb5". */
export function parseNote(s: string): Note {
  const m = /^([A-G])([#b]?)(-?\d+)$/.exec(s);
  if (!m) throw new Error(`Invalid note: ${s}`);
  const accidental: Accidental = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return { letter: m[1] as Letter, accidental, octave: Number(m[3]) };
}

export function noteToString(note: Note): string {
  return note.letter + (note.accidental === 1 ? '#' : note.accidental === -1 ? 'b' : '') + note.octave;
}
