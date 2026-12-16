/** Persistence in localStorage: last settings and simple per-interval stats. */

import type { IntervalId } from './music/intervals';
import type { DirectionSetting } from './music/questions';

export interface Settings {
  /** Notes to find per question: 1 (single note, intervals unused) or 2. */
  noteCount: 1 | 2;
  /** Range bounds: spelled pitches in scientific notation, e.g. "C4", "F#3". */
  low: string;
  high: string;
  levelId: string;
  customIntervals: IntervalId[];
  direction: DirectionSetting;
  /** 0 = unlimited. */
  questionCount: number;
  /**
   * Intervals from the reference A to the first note: a preset level id,
   * 'custom', or NO_REF_LEVEL (no constraint: first note free in the range).
   */
  refLevelId: string;
  refCustomIntervals: IntervalId[];
  /** First note above ('up'), below ('down') the A, or both. */
  refDirection: DirectionSetting;
  /** Reference A: nearest A / any A that fits (true) or always A4 = 440 Hz (false). */
  nearestReference: boolean;
}

/** `refLevelId` value meaning "no constraint between the A and the first note". */
export const NO_REF_LEVEL = 'none';

export const DEFAULT_SETTINGS: Settings = {
  noteCount: 2,
  low: 'C4',
  high: 'G5',
  levelId: 'seconds-thirds',
  customIntervals: ['M2', 'M3', 'P5'],
  direction: 'both',
  questionCount: 10,
  refLevelId: NO_REF_LEVEL,
  refCustomIntervals: ['M2', 'm3', 'M3'],
  refDirection: 'both',
  nearestReference: true,
};

export interface IntervalStat { asked: number; correct: number }
export interface Stats {
  sessions: number;
  /** All questions, both modes. */
  questions: number;
  correct: number;
  /** One-note questions (also counted in `questions`/`correct`). */
  single?: IntervalStat;
  byInterval: Partial<Record<IntervalId, IntervalStat>>;
}

const SETTINGS_KEY = 'ear-trainer.settings.v1';
const STATS_KEY = 'ear-trainer.stats.v1';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode, quota... */ }
}

/** Range bounds are stored as spelled pitches in scientific notation ("C4", "F#3"). */
const PITCH = /^[A-G][#b]?-?\d+$/;

export function loadSettings(): Settings {
  const s = read(SETTINGS_KEY, DEFAULT_SETTINGS);
  if (s.noteCount !== 1 && s.noteCount !== 2) s.noteCount = DEFAULT_SETTINGS.noteCount;
  if (!PITCH.test(s.low) || !PITCH.test(s.high)) return { ...s, low: DEFAULT_SETTINGS.low, high: DEFAULT_SETTINGS.high };
  return s;
}
export const saveSettings = (s: Settings): void => write(SETTINGS_KEY, s);

export const emptyStats = (): Stats => ({ sessions: 0, questions: 0, correct: 0, byInterval: {} });
export const loadStats = (): Stats => read(STATS_KEY, emptyStats());
export const saveStats = (s: Stats): void => write(STATS_KEY, s);

const bump = (st: IntervalStat | undefined, correct: boolean): IntervalStat =>
  ({ asked: (st?.asked ?? 0) + 1, correct: (st?.correct ?? 0) + (correct ? 1 : 0) });

/** `interval` is null for one-note questions. */
export function recordAnswer(stats: Stats, interval: IntervalId | null, correct: boolean): Stats {
  const next = { ...stats, questions: stats.questions + 1, correct: stats.correct + (correct ? 1 : 0) };
  if (interval === null) return { ...next, single: bump(stats.single, correct) };
  return { ...next, byInterval: { ...stats.byInterval, [interval]: bump(stats.byInterval[interval], correct) } };
}
