/** Checking the user's answer. */

import { type Note, samePitch, sameNote } from './notes';
import type { Question } from './questions';

export type NoteVerdict = 'exact' | 'enharmonic' | 'wrong';

export interface AnswerResult {
  /** One verdict per note of the question, in order. */
  verdicts: NoteVerdict[];
  /** Every note has the right pitch (exact or enharmonic spelling). */
  correct: boolean;
}

/**
 * A note is right if it has the right pitch: by ear, F# and Gb cannot be told
 * apart, so an enharmonic spelling is accepted (and reported as such).
 */
export function checkNote(expected: Note, given: Note | null | undefined): NoteVerdict {
  if (!given) return 'wrong';
  if (sameNote(expected, given)) return 'exact';
  if (samePitch(expected, given)) return 'enharmonic';
  return 'wrong';
}

/** `given[i]` is the user's answer for `question.notes[i]` (null if not placed). */
export function checkAnswer(question: Question, given: readonly (Note | null)[]): AnswerResult {
  const verdicts = question.notes.map((n, i) => checkNote(n, given[i]));
  return { verdicts, correct: verdicts.every((v) => v !== 'wrong') };
}
