/** Checking the user's answer. */

import { type Note, samePitch, sameNote } from './notes';
import type { Question } from './questions';

export type NoteVerdict = 'exact' | 'enharmonic' | 'wrong';

export interface AnswerResult {
  first: NoteVerdict;
  second: NoteVerdict;
  /** Both notes have the right pitch (exact or enharmonic spelling). */
  correct: boolean;
}

/**
 * A note is right if it has the right pitch: by ear, F# and Gb cannot be told
 * apart, so an enharmonic spelling is accepted (and reported as such).
 */
export function checkNote(expected: Note, given: Note | null): NoteVerdict {
  if (!given) return 'wrong';
  if (sameNote(expected, given)) return 'exact';
  if (samePitch(expected, given)) return 'enharmonic';
  return 'wrong';
}

export function checkAnswer(question: Question, first: Note | null, second: Note | null): AnswerResult {
  const v1 = checkNote(question.first, first);
  const v2 = checkNote(question.second, second);
  return { first: v1, second: v2, correct: v1 !== 'wrong' && v2 !== 'wrong' };
}
