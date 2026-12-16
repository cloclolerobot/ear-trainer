/**
 * Question generation.
 *
 * A question is a reference A followed by one or two notes to find, all
 * inside the session range:
 * - optionally, the first note is constrained to be one of the allowed
 *   "reference intervals" above/below the reference A (`refIntervals`);
 *   otherwise it is drawn freely in the range;
 * - with two notes, the second note is one of the allowed `intervals` away
 *   from the first.
 */

import { type Direction, type Interval, type IntervalId, getInterval, transpose } from './intervals';
import { A4_MIDI, type Note, midi, noteFromMidi } from './notes';
import { referenceFor } from './reference';

export type DirectionSetting = 'up' | 'down' | 'both';

export interface QuestionSettings {
  /** How many notes to find: 1 (a single note) or 2. Default 2. */
  noteCount?: 1 | 2;
  /** Lowest allowed note (inclusive). */
  low: Note;
  /** Highest allowed note (inclusive). */
  high: Note;
  /** Allowed intervals from the first to the second note, and their direction (two-note mode only). */
  intervals: IntervalId[];
  direction: DirectionSetting;
  /**
   * Allowed intervals from the reference A to the first note. `null` or
   * undefined: no constraint, the first note is drawn freely in the range.
   */
  refIntervals?: IntervalId[] | null;
  /** Direction of the first note relative to the A (with `refIntervals`). Default 'both'. */
  refDirection?: DirectionSetting;
  /**
   * Which A is the reference. true (default): without reference intervals, the
   * A nearest to the first note; with reference intervals, any A (440 × 2^k)
   * that puts the first note in the range. false: always A4 = 440 Hz.
   */
  nearestReference?: boolean;
}

/** One step: an interval and its direction. */
export interface Step {
  interval: Interval;
  direction: Direction;
}

/**
 * The notes to find, in playing order, and the reference A played before them.
 * `refStep` (reference A -> first note) is set when reference intervals are used.
 * `interval`/`direction` (first -> second note) are null with one note.
 */
export interface Question {
  reference: Note;
  refStep: Step | null;
  notes: Note[];
  interval: Interval | null;
  direction: Direction | null;
}

export type Random = () => number;

function pick<T>(items: readonly T[], random: Random): T {
  return items[Math.floor(random() * items.length)];
}

function steps(ids: readonly IntervalId[], direction: DirectionSetting): Step[] {
  const dirs: Direction[] = direction === 'both' ? ['up', 'down'] : [direction];
  return ids.flatMap((id) => dirs.map((d) => ({ interval: getInterval(id), direction: d })));
}

const delta = (s: Step) => (s.direction === 'up' ? s.interval.semitones : -s.interval.semitones);
const key = (s: Step | null) => (s ? `${s.interval.id}:${s.direction}` : '-');

/** A candidate question, before spelling. */
interface Combo {
  aMidi: number | null;
  refStep: Step | null;
  firstMidi: number;
  step: Step | null;
}

/** MIDI numbers of the A's that may be used as a constrained reference. */
function anchors(settings: QuestionSettings): number[] {
  if (settings.nearestReference === false) return [A4_MIDI];
  const out: number[] = [];
  for (let m = A4_MIDI - 12 * 5; m <= A4_MIDI + 12 * 4; m += 12) out.push(m);
  return out;
}

const constrained = (s: QuestionSettings) => s.refIntervals !== null && s.refIntervals !== undefined;

/** Every possible question (pitches only) for these settings. */
export function combos(settings: QuestionSettings): Combo[] {
  const lo = midi(settings.low);
  const hi = midi(settings.high);
  const inRange = (m: number) => m >= lo && m <= hi;
  const firsts: Pick<Combo, 'aMidi' | 'refStep' | 'firstMidi'>[] = [];
  if (constrained(settings)) {
    for (const a of anchors(settings)) {
      for (const rs of steps(settings.refIntervals!, settings.refDirection ?? 'both')) {
        if (inRange(a + delta(rs))) firsts.push({ aMidi: a, refStep: rs, firstMidi: a + delta(rs) });
      }
    }
  } else {
    for (let m = lo; m <= hi; m++) firsts.push({ aMidi: null, refStep: null, firstMidi: m });
  }
  if (settings.noteCount === 1) return firsts.map((f) => ({ ...f, step: null }));
  const pairSteps = steps(settings.intervals, settings.direction);
  return firsts.flatMap((f) =>
    pairSteps.filter((s) => inRange(f.firstMidi + delta(s))).map((s) => ({ ...f, step: s })));
}

/** True if at least one question can be generated with these settings. */
export function canGenerate(settings: QuestionSettings): boolean {
  return combos(settings).length > 0;
}

/** E#, B#, Cb and Fb are correct but unusual for a player: respell them as naturals. */
export function simplify(note: Note, direction: Direction): Note {
  const odd = (note.accidental === 1 && (note.letter === 'E' || note.letter === 'B'))
    || (note.accidental === -1 && (note.letter === 'C' || note.letter === 'F'));
  return odd ? noteFromMidi(midi(note), direction === 'up' ? 'sharp' : 'flat') : note;
}

/**
 * Generate a question. Each interval kind (interval + direction) is equally
 * likely: first the reference step (if constrained), then the step to the
 * second note (two notes), then the pitches uniformly among what remains.
 * Notes reached by an interval are spelled from it (A + m3 = C, not B#);
 * a free first note's black key is spelled with a sharp or a flat at random.
 */
export function generateQuestion(settings: QuestionSettings, random: Random = Math.random): Question {
  let options = combos(settings);
  if (options.length === 0) throw new Error('No question fits these settings');
  const refKind = pick([...new Set(options.map((c) => key(c.refStep)))], random);
  options = options.filter((c) => key(c.refStep) === refKind);
  const stepKind = pick([...new Set(options.map((c) => key(c.step)))], random);
  options = options.filter((c) => key(c.step) === stepKind);
  const c = pick(options, random);

  let first: Note;
  let reference: Note;
  if (c.refStep && c.aMidi !== null) {
    reference = noteFromMidi(c.aMidi);
    first = simplify(transpose(reference, c.refStep.interval, c.refStep.direction), c.refStep.direction);
  } else {
    first = noteFromMidi(c.firstMidi, random() < 0.5 ? 'sharp' : 'flat');
    reference = referenceFor(first, settings.nearestReference !== false);
  }
  const notes = [first];
  if (c.step) notes.push(simplify(transpose(first, c.step.interval, c.step.direction), c.step.direction));
  return {
    reference,
    refStep: c.refStep,
    notes,
    interval: c.step?.interval ?? null,
    direction: c.step?.direction ?? null,
  };
}

/** One-note question with a free first note (kept for convenience). */
export function generateSingleNote(settings: Omit<QuestionSettings, 'noteCount'>, random: Random = Math.random): Question {
  return generateQuestion({ ...settings, noteCount: 1 }, random);
}

const samePitches = (a: Question, b: Question) =>
  a.notes.length === b.notes.length && a.notes.every((n, i) => midi(n) === midi(b.notes[i]));

/** Avoid asking the exact same question twice in a row (up to a few retries). */
export function generateNextQuestion(
  settings: QuestionSettings,
  previous: Question | null,
  random: Random = Math.random,
): Question {
  let q = generateQuestion(settings, random);
  for (let i = 0; i < 5 && previous && samePitches(q, previous); i++) q = generateQuestion(settings, random);
  return q;
}

export type RangeProblem = 'order' | 'no-intervals' | 'too-narrow' | 'no-ref-intervals' | 'ref-unreachable' | 'no-question';

export type RangeCheck =
  | { ok: true; span: number; unusable: IntervalId[]; refUnusable: IntervalId[] }
  | { ok: false; reason: RangeProblem; span: number; minSpan: number };

/**
 * Validate the settings. Errors (nothing can be asked):
 * - 'order': the low note is not below the high note;
 * - 'no-intervals' / 'too-narrow' (two notes): no first->second interval, or
 *   the range is smaller than the smallest one (`minSpan`);
 * - 'no-ref-intervals': reference intervals are on but none is chosen;
 * - 'ref-unreachable': no chosen reference interval lands in the range;
 * - 'no-question': each constraint can be met, but not together.
 * Warnings: intervals that can never be used (`unusable`, `refUnusable`).
 */
export function checkRange(settings: QuestionSettings): RangeCheck {
  const span = midi(settings.high) - midi(settings.low);
  const two = settings.noteCount !== 1;
  const sizes = settings.intervals.map((id) => getInterval(id).semitones);
  const minSpan = two ? (sizes.length ? Math.min(...sizes) : 0) : 1;
  const fail = (reason: RangeProblem): RangeCheck => ({ ok: false, reason, span, minSpan });
  if (span <= 0) return fail('order');
  if (two && sizes.length === 0) return fail('no-intervals');
  if (two && span < minSpan) return fail('too-narrow');
  let refUnusable: IntervalId[] = [];
  if (constrained(settings)) {
    if (settings.refIntervals!.length === 0) return fail('no-ref-intervals');
    const reachable = new Set(combos({ ...settings, noteCount: 1 }).map((c) => c.refStep!.interval.id));
    if (reachable.size === 0) return fail('ref-unreachable');
    refUnusable = settings.refIntervals!.filter((id) => !reachable.has(id));
  }
  const all = combos(settings);
  if (all.length === 0) return fail('no-question');
  const used = new Set(all.map((c) => c.step?.interval.id));
  return {
    ok: true,
    span,
    unusable: two ? settings.intervals.filter((id) => !used.has(id)) : [],
    refUnusable,
  };
}

