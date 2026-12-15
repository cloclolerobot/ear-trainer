/** Intervals between two notes, up to the octave. */

import { type Accidental, type Note, diatonicIndex, midi, noteFromDiatonic, noteFromMidi } from './notes';

export type IntervalId =
  | 'm2' | 'M2' | 'm3' | 'M3' | 'P4' | 'TT' | 'P5' | 'm6' | 'M6' | 'm7' | 'M7' | 'P8';

export interface Interval {
  id: IntervalId;
  /** French label shown in the UI. */
  label: string;
  /** Short French label. */
  short: string;
  semitones: number;
  /** Diatonic steps between the two letters (2nd = 1, octave = 7). */
  steps: number;
}

export const INTERVALS: readonly Interval[] = [
  { id: 'm2', label: 'Seconde mineure', short: '2m', semitones: 1, steps: 1 },
  { id: 'M2', label: 'Seconde majeure', short: '2M', semitones: 2, steps: 1 },
  { id: 'm3', label: 'Tierce mineure', short: '3m', semitones: 3, steps: 2 },
  { id: 'M3', label: 'Tierce majeure', short: '3M', semitones: 4, steps: 2 },
  { id: 'P4', label: 'Quarte juste', short: '4J', semitones: 5, steps: 3 },
  { id: 'TT', label: 'Triton', short: '4A', semitones: 6, steps: 3 },
  { id: 'P5', label: 'Quinte juste', short: '5J', semitones: 7, steps: 4 },
  { id: 'm6', label: 'Sixte mineure', short: '6m', semitones: 8, steps: 5 },
  { id: 'M6', label: 'Sixte majeure', short: '6M', semitones: 9, steps: 5 },
  { id: 'm7', label: 'Septième mineure', short: '7m', semitones: 10, steps: 6 },
  { id: 'M7', label: 'Septième majeure', short: '7M', semitones: 11, steps: 6 },
  { id: 'P8', label: 'Octave', short: '8', semitones: 12, steps: 7 },
];

export function getInterval(id: IntervalId): Interval {
  const iv = INTERVALS.find((i) => i.id === id);
  if (!iv) throw new Error(`Unknown interval ${id}`);
  return iv;
}

export type Direction = 'up' | 'down';

/**
 * Spell the note at `interval` above or below `from`, using the interval's
 * letter distance (e.g. a minor third above D is F, not E#). If that spelling
 * would need a double accidental, fall back to the simplest enharmonic spelling.
 */
export function transpose(from: Note, interval: Interval, direction: Direction): Note {
  const sign = direction === 'up' ? 1 : -1;
  const targetMidi = midi(from) + sign * interval.semitones;
  const natural = noteFromDiatonic(diatonicIndex(from) + sign * interval.steps);
  const acc = targetMidi - midi(natural);
  if (acc >= -1 && acc <= 1) return { ...natural, accidental: acc as Accidental };
  return noteFromMidi(targetMidi, direction === 'up' ? 'sharp' : 'flat');
}

/** Absolute semitone distance between two notes. */
export function semitonesBetween(a: Note, b: Note): number {
  return Math.abs(midi(b) - midi(a));
}
