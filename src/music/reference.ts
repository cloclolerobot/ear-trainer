/** Reference note: the A (440 Hz × 2^k) closest to a given note. */

import { A4_MIDI, type Note, midi, midiToFrequency, noteFromMidi } from './notes';

/**
 * The A nearest in pitch to `note`. A note exactly a tritone away from two A's
 * (D#/Eb) is at equal distance from both: we then take the A ABOVE (e.g. Eb4
 * gets A4, D#5 gets A5), so the tie rule is deterministic.
 */
export function referenceA(note: Note): Note {
  const k = Math.floor((midi(note) - A4_MIDI + 6) / 12);
  return noteFromMidi(A4_MIDI + 12 * k);
}

/** Frequency label for an A, e.g. "La 220". */
export function referenceLabel(a: Note): string {
  return `La ${Math.round(midiToFrequency(midi(a)))}`;
}
