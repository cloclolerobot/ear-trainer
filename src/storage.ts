/** Persistence in localStorage: last settings and simple per-interval stats. */

import type { IntervalId } from './music/intervals';
import type { DirectionSetting } from './music/questions';

export interface Settings {
  /** Range bounds: spelled pitches in scientific notation, e.g. "C4", "F#3". */
  low: string;
  high: string;
  levelId: string;
  customIntervals: IntervalId[];
  direction: DirectionSetting;
  /** 0 = unlimited. */
  questionCount: number;
  /** Reference A: nearest A to the first note (true) or always A4 = 440 Hz (false). */
  nearestReference: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  low: 'C4',
  high: 'G5',
  levelId: 'seconds-thirds',
  customIntervals: ['M2', 'M3', 'P5'],
  direction: 'both',
  questionCount: 10,
  nearestReference: true,
};

export interface IntervalStat { asked: number; correct: number }
export interface Stats {
  sessions: number;
  questions: number;
  correct: number;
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
  if (!PITCH.test(s.low) || !PITCH.test(s.high)) return { ...s, low: DEFAULT_SETTINGS.low, high: DEFAULT_SETTINGS.high };
  return s;
}
export const saveSettings = (s: Settings): void => write(SETTINGS_KEY, s);

export const emptyStats = (): Stats => ({ sessions: 0, questions: 0, correct: 0, byInterval: {} });
export const loadStats = (): Stats => read(STATS_KEY, emptyStats());
export const saveStats = (s: Stats): void => write(STATS_KEY, s);

export function recordAnswer(stats: Stats, interval: IntervalId, correct: boolean): Stats {
  const prev = stats.byInterval[interval] ?? { asked: 0, correct: 0 };
  return {
    ...stats,
    questions: stats.questions + 1,
    correct: stats.correct + (correct ? 1 : 0),
    byInterval: { ...stats.byInterval, [interval]: { asked: prev.asked + 1, correct: prev.correct + (correct ? 1 : 0) } },
  };
}
