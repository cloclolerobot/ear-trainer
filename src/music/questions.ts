/**
 * Question generation: one note inside a range, or a pair of notes inside a
 * range separated by an allowed interval.
 */

import { type Direction, type Interval, type IntervalId, getInterval, transpose } from './intervals';
import { type Note, midi, noteFromMidi } from './notes';

export type DirectionSetting = 'up' | 'down' | 'both';

export interface QuestionSettings {
  /** How many notes to find: 1 (a single note) or 2 (two notes an allowed interval apart). Default 2. */
  noteCount?: 1 | 2;
  /** Lowest allowed note (inclusive). */
  low: Note;
  /** Highest allowed note (inclusive). */
  high: Note;
  /** Allowed intervals and direction (two-note mode only). */
  intervals: IntervalId[];
  direction: DirectionSetting;
}

/**
 * The notes to find, in playing order. With two notes, `interval` and
 * `direction` describe the step from the first to the second; with one note
 * they are null.
 */
export interface Question {
  notes: Note[];
  interval: Interval | null;
  direction: Direction | null;
}

export type Random = () => number;

function pick<T>(items: readonly T[], random: Random): T {
  return items[Math.floor(random() * items.length)];
}

interface Candidate {
  firstMidi: number;
  interval: Interval;
  direction: Direction;
}

/** All (first pitch, interval, direction) combinations that keep both notes in range. */
export function candidates(settings: QuestionSettings): Candidate[] {
  const lo = midi(settings.low);
  const hi = midi(settings.high);
  const dirs: Direction[] = settings.direction === 'both' ? ['up', 'down'] : [settings.direction];
  const out: Candidate[] = [];
  for (const id of settings.intervals) {
    const interval = getInterval(id);
    for (const direction of dirs) {
      const delta = direction === 'up' ? interval.semitones : -interval.semitones;
      for (let m = lo; m <= hi; m++) {
        if (m + delta >= lo && m + delta <= hi) out.push({ firstMidi: m, interval, direction });
      }
    }
  }
  return out;
}

/** True if at least one question can be generated with these settings. */
export function canGenerate(settings: QuestionSettings): boolean {
  return candidates(settings).length > 0;
}

/**
 * Generate a question. The interval and direction are drawn first (uniformly
 * among those that fit in the range), then the first note uniformly among the
 * pitches that keep the second note in range. Black keys are spelled with a
 * sharp or a flat at random; the second note is spelled from the interval.
 */
export function generateQuestion(settings: QuestionSettings, random: Random = Math.random): Question {
  const all = candidates(settings);
  if (all.length === 0) throw new Error('No interval fits in this range');
  const kinds = [...new Set(all.map((c) => `${c.interval.id}:${c.direction}`))];
  const kind = pick(kinds, random);
  const options = all.filter((c) => `${c.interval.id}:${c.direction}` === kind);
  const chosen = pick(options, random);
  const first = noteFromMidi(chosen.firstMidi, random() < 0.5 ? 'sharp' : 'flat');
  const second = simplify(transpose(first, chosen.interval, chosen.direction), chosen.direction);
  return { notes: [first, second], interval: chosen.interval, direction: chosen.direction };
}

/** One-note question: a pitch drawn uniformly in the range (intervals do not apply). */
export function generateSingleNote(settings: Pick<QuestionSettings, 'low' | 'high'>, random: Random = Math.random): Question {
  const lo = midi(settings.low);
  const hi = midi(settings.high);
  if (hi < lo) throw new Error('Empty range');
  const m = lo + Math.floor(random() * (hi - lo + 1));
  return { notes: [noteFromMidi(m, random() < 0.5 ? 'sharp' : 'flat')], interval: null, direction: null };
}

const samePitches = (a: Question, b: Question) =>
  a.notes.length === b.notes.length && a.notes.every((n, i) => midi(n) === midi(b.notes[i]));

/** E#, B#, Cb and Fb are correct but unusual for a player: respell them as naturals. */
export function simplify(note: Note, direction: Direction): Note {
  const odd = (note.accidental === 1 && (note.letter === 'E' || note.letter === 'B'))
    || (note.accidental === -1 && (note.letter === 'C' || note.letter === 'F'));
  return odd ? noteFromMidi(midi(note), direction === 'up' ? 'sharp' : 'flat') : note;
}

/** Avoid asking the exact same question twice in a row (up to a few retries). */
export function generateNextQuestion(
  settings: QuestionSettings,
  previous: Question | null,
  random: Random = Math.random,
): Question {
  const gen = () => (settings.noteCount === 1 ? generateSingleNote(settings, random) : generateQuestion(settings, random));
  let q = gen();
  for (let i = 0; i < 5 && previous && samePitches(q, previous); i++) q = gen();
  return q;
}

export type RangeCheck =
  | { ok: true; span: number; unusable: IntervalId[] }
  | { ok: false; reason: 'order' | 'no-intervals' | 'too-narrow'; span: number; minSpan: number };

/**
 * Validate a range against the chosen intervals. The span (in semitones) must
 * be at least the smallest chosen interval; larger intervals that do not fit
 * are reported in `unusable` (they will simply never be asked).
 */
export function checkRange(settings: QuestionSettings): RangeCheck {
  const span = midi(settings.high) - midi(settings.low);
  if (settings.noteCount === 1) {
    // One note: only the range matters.
    return span > 0 ? { ok: true, span, unusable: [] } : { ok: false, reason: 'order', span, minSpan: 1 };
  }
  const sizes = settings.intervals.map((id) => getInterval(id).semitones);
  const minSpan = sizes.length ? Math.min(...sizes) : 0;
  if (span <= 0) return { ok: false, reason: 'order', span, minSpan };
  if (sizes.length === 0) return { ok: false, reason: 'no-intervals', span, minSpan };
  if (span < minSpan) return { ok: false, reason: 'too-narrow', span, minSpan };
  return { ok: true, span, unusable: settings.intervals.filter((id) => getInterval(id).semitones > span) };
}
