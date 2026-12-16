import { describe, expect, it } from 'vitest';
import {
  INTERVALS, PRESET_LEVELS, canGenerate, checkAnswer, diatonicIndex, frenchName, frequency,
  checkRange, generateNextQuestion, generateQuestion, generateSingleNote, getInterval, referenceA, referenceFor, referenceLabel, midi, midiToFrequency, noteFromDiatonic, noteFromMidi,
  noteToString, parseNote, transpose, semitonesBetween, type QuestionSettings,
} from './index';

const n = parseNote;

/** Deterministic PRNG (mulberry32) for reproducible tests. */
function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('notes', () => {
  it('computes MIDI numbers', () => {
    expect(midi(n('C4'))).toBe(60);
    expect(midi(n('A4'))).toBe(69);
    expect(midi(n('C#4'))).toBe(61);
    expect(midi(n('Db4'))).toBe(61);
    expect(midi(n('Cb4'))).toBe(59);
    expect(midi(n('B#3'))).toBe(60);
  });

  it('uses equal temperament with A4 = 440 Hz', () => {
    expect(frequency(n('A4'))).toBe(440);
    expect(frequency(n('A5'))).toBeCloseTo(880);
    expect(frequency(n('C4'))).toBeCloseTo(261.626, 2);
    expect(midiToFrequency(70)).toBeCloseTo(466.164, 2);
  });

  it('round-trips diatonic indexes', () => {
    expect(diatonicIndex(n('C4'))).toBe(28);
    expect(diatonicIndex(n('E4'))).toBe(30);
    expect(noteFromDiatonic(30)).toEqual(n('E4'));
    expect(noteFromDiatonic(34, 1)).toEqual(n('B#4'));
  });

  it('spells MIDI pitches', () => {
    expect(noteToString(noteFromMidi(61))).toBe('C#4');
    expect(noteToString(noteFromMidi(61, 'flat'))).toBe('Db4');
    expect(noteToString(noteFromMidi(59))).toBe('B3');
    for (let m = 40; m < 90; m++) {
      expect(midi(noteFromMidi(m, 'sharp'))).toBe(m);
      expect(midi(noteFromMidi(m, 'flat'))).toBe(m);
    }
  });

  it('names notes in French (Do3 = middle C)', () => {
    expect(frenchName(n('C4'), true)).toBe('Do3');
    expect(frenchName(n('A4'), true)).toBe('La3');
    expect(frenchName(n('F#4'))).toBe('Fa♯');
    expect(frenchName(n('Bb3'))).toBe('Si♭');
  });

  it('rejects invalid notes', () => {
    expect(() => parseNote('H4')).toThrow();
  });
});

describe('intervals', () => {
  it('has 12 intervals with increasing semitones', () => {
    expect(INTERVALS.map((i) => i.semitones)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('transposes with correct spelling', () => {
    const t = (from: string, id: Parameters<typeof getInterval>[0], dir: 'up' | 'down') =>
      noteToString(transpose(n(from), getInterval(id), dir));
    expect(t('C4', 'M3', 'up')).toBe('E4');
    expect(t('D4', 'm3', 'up')).toBe('F4');
    expect(t('E4', 'm2', 'up')).toBe('F4');
    expect(t('F4', 'TT', 'up')).toBe('B4');
    expect(t('A4', 'P5', 'down')).toBe('D4');
    expect(t('Bb4', 'M2', 'up')).toBe('C5');
    expect(t('C#5', 'm3', 'down')).toBe('A#4');
    expect(t('G4', 'P8', 'down')).toBe('G3');
    expect(t('Eb4', 'm6', 'up')).toBe('Cb5');
  });

  it('falls back to a simple spelling instead of double accidentals', () => {
    // D# + M3 would be F## -> spelled G.
    expect(noteToString(transpose(n('D#4'), getInterval('M3'), 'up'))).toBe('G4');
    // Db - M3 would be Bbb -> spelled A.
    expect(noteToString(transpose(n('Db4'), getInterval('M3'), 'down'))).toBe('A3');
  });

  it('keeps the semitone distance for every interval and start note', () => {
    for (let m = 55; m < 80; m++) {
      for (const pref of ['sharp', 'flat'] as const) {
        const from = noteFromMidi(m, pref);
        for (const iv of INTERVALS) {
          for (const dir of ['up', 'down'] as const) {
            const to = transpose(from, iv, dir);
            expect(midi(to) - midi(from)).toBe(dir === 'up' ? iv.semitones : -iv.semitones);
            expect(Math.abs(to.accidental)).toBeLessThanOrEqual(1);
          }
        }
      }
    }
    expect(semitonesBetween(n('C4'), n('G4'))).toBe(7);
  });
});

describe('question generation', () => {
  const base: QuestionSettings = {
    low: n('C4'), high: n('C6'), intervals: ['M3', 'P5'], direction: 'both',
  };

  it('stays in range and uses only allowed intervals', () => {
    const random = seeded(42);
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const q = generateQuestion(base, random);
      expect(q.notes).toHaveLength(2);
      const [first, second] = q.notes;
      for (const note of q.notes) {
        expect(midi(note)).toBeGreaterThanOrEqual(60);
        expect(midi(note)).toBeLessThanOrEqual(84);
      }
      expect(['M3', 'P5']).toContain(q.interval!.id);
      const delta = midi(second) - midi(first);
      expect(Math.abs(delta)).toBe(q.interval!.semitones);
      expect(Math.sign(delta)).toBe(q.direction === 'up' ? 1 : -1);
      seen.add(`${q.interval!.id}:${q.direction}`);
      expect(['E#', 'B#', 'Cb', 'Fb']).not.toContain(noteToString(second).slice(0, 2));
    }
    expect(seen.size).toBe(4);
  });

  it('respects the direction setting', () => {
    const random = seeded(1);
    for (let i = 0; i < 200; i++) {
      expect(generateQuestion({ ...base, direction: 'up' }, random).direction).toBe('up');
      expect(generateQuestion({ ...base, direction: 'down' }, random).direction).toBe('down');
    }
  });

  it('covers the whole range', () => {
    const random = seeded(7);
    const firsts = new Set<number>();
    for (let i = 0; i < 3000; i++) firsts.add(midi(generateQuestion({ ...base, intervals: ['m2'] }, random).notes[0]));
    expect(firsts.size).toBe(25); // C4..C6, every pitch can start a m2 up or down
  });

  it('detects impossible settings', () => {
    const narrow = { ...base, low: n('C4'), high: n('E4') };
    expect(canGenerate({ ...narrow, intervals: ['P8'] })).toBe(false);
    expect(() => generateQuestion({ ...narrow, intervals: ['P8'] })).toThrow();
    expect(canGenerate({ ...narrow, intervals: ['M3'] })).toBe(true);
    expect(canGenerate({ ...base, intervals: [] })).toBe(false);
  });

  it('presets are all valid in a typical range', () => {
    for (const level of PRESET_LEVELS) {
      expect(canGenerate({ ...base, intervals: level.intervals })).toBe(true);
    }
  });
});

describe('one-note mode', () => {
  const single: QuestionSettings = { noteCount: 1, low: n('C4'), high: n('G4'), intervals: [], direction: 'both' };

  it('draws one note per question, anywhere in the range', () => {
    const random = seeded(3);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) {
      const q = generateNextQuestion(single, null, random);
      expect(q.notes).toHaveLength(1);
      expect(q.interval).toBeNull();
      expect(q.direction).toBeNull();
      const m = midi(q.notes[0]);
      expect(m).toBeGreaterThanOrEqual(60);
      expect(m).toBeLessThanOrEqual(67);
      seen.add(m);
    }
    expect(seen.size).toBe(8); // C4..G4, both ends included
  });

  it('ignores the intervals', () => {
    // No interval chosen and a range too small for any: still fine with one note.
    const narrow = { ...single, high: n('C#4'), intervals: ['P8'] as QuestionSettings['intervals'] };
    expect(checkRange(narrow)).toMatchObject({ ok: true });
    expect(checkRange({ ...single, intervals: [] })).toMatchObject({ ok: true });
    expect(generateSingleNote(narrow, seeded(1)).notes).toHaveLength(1);
  });

  it('still requires low < high', () => {
    expect(checkRange({ ...single, high: n('C4') })).toMatchObject({ ok: false, reason: 'order' });
    expect(checkRange({ ...single, low: n('G4'), high: n('C4') })).toMatchObject({ ok: false, reason: 'order' });
  });

  it('avoids repeating the same note twice in a row', () => {
    const random = seeded(9);
    let prev = generateNextQuestion(single, null, random);
    let repeats = 0;
    for (let i = 0; i < 500; i++) {
      const q = generateNextQuestion(single, prev, random);
      if (midi(q.notes[0]) === midi(prev.notes[0])) repeats++;
      prev = q;
    }
    expect(repeats).toBeLessThan(5);
  });

  it('defaults to two notes', () => {
    const q = generateNextQuestion({ low: n('C4'), high: n('C5'), intervals: ['M3'], direction: 'up' }, null, seeded(2));
    expect(q.notes).toHaveLength(2);
  });
});

describe('answer checking', () => {
  const q = { reference: n('A4'), refStep: null, notes: [n('F#4'), n('A4')], interval: getInterval('m3'), direction: 'up' as const };

  it('accepts exact answers', () => {
    expect(checkAnswer(q, [n('F#4'), n('A4')])).toEqual({ verdicts: ['exact', 'exact'], correct: true });
  });

  it('accepts enharmonic spellings', () => {
    expect(checkAnswer(q, [n('Gb4'), n('A4')])).toEqual({ verdicts: ['enharmonic', 'exact'], correct: true });
  });

  it('rejects wrong notes and octaves', () => {
    expect(checkAnswer(q, [n('F4'), n('A4')]).correct).toBe(false);
    expect(checkAnswer(q, [n('F#4'), n('A5')]).verdicts[1]).toBe('wrong');
    expect(checkAnswer(q, [null, n('A4')]).verdicts[0]).toBe('wrong');
  });

  it('checks one-note questions', () => {
    const single = { reference: n('A4'), refStep: null, notes: [n('C5')], interval: null, direction: null };
    expect(checkAnswer(single, [n('C5')])).toEqual({ verdicts: ['exact'], correct: true });
    expect(checkAnswer(single, [n('B#4')])).toEqual({ verdicts: ['enharmonic'], correct: true });
    expect(checkAnswer(single, [n('C4')]).correct).toBe(false);
    expect(checkAnswer(single, [null]).correct).toBe(false);
  });
});

describe('reference A', () => {
  const ref = (s: string) => noteToString(referenceA(n(s)));

  it('is A4 (440 Hz) for notes near it', () => {
    for (const s of ['E4', 'F4', 'A4', 'C5', 'D5']) expect(ref(s)).toBe('A4');
  });

  it('switches octave for far notes', () => {
    expect(ref('C4')).toBe('A3');
    expect(ref('D4')).toBe('A3');
    expect(ref('E5')).toBe('A5');
    expect(ref('G5')).toBe('A5');
    expect(ref('A2')).toBe('A2');
    expect(ref('F3')).toBe('A3');
  });

  it('takes the A above on a tritone tie', () => {
    expect(ref('Eb4')).toBe('A4');
    expect(ref('D#4')).toBe('A4');
    expect(ref('Eb5')).toBe('A5');
    expect(ref('D#3')).toBe('A3');
  });

  it('is always within a tritone and an A at 440 × 2^k', () => {
    for (let m = 40; m < 100; m++) {
      const a = referenceA(noteFromMidi(m));
      const d = m - midi(a);
      expect(d).toBeGreaterThanOrEqual(-6);
      expect(d).toBeLessThan(6);
      const k = Math.log2(frequency(a) / 440);
      expect(k).toBeCloseTo(Math.round(k), 10);
    }
  });

  it('is the fixed A4 = 440 Hz when the option is off', () => {
    for (const s of ['C4', 'Eb4', 'A4', 'G5', 'E3']) {
      expect(noteToString(referenceFor(n(s), false))).toBe('A4');
    }
    expect(noteToString(referenceFor(n('C4'), true))).toBe('A3');
    expect(noteToString(referenceFor(n('G5'), true))).toBe('A5');
  });

  it('labels with the frequency', () => {
    expect(referenceLabel(n('A4'))).toBe('La 440');
    expect(referenceLabel(n('A3'))).toBe('La 220');
    expect(referenceLabel(n('A5'))).toBe('La 880');
  });
});

describe('range check', () => {
  const s = (low: string, high: string, intervals: QuestionSettings['intervals']): QuestionSettings =>
    ({ low: n(low), high: n(high), intervals, direction: 'both' });

  it('rejects inverted or equal bounds', () => {
    expect(checkRange(s('G4', 'C4', ['M2']))).toMatchObject({ ok: false, reason: 'order' });
    expect(checkRange(s('F#4', 'Gb4', ['M2']))).toMatchObject({ ok: false, reason: 'order' });
  });

  it('requires at least one interval', () => {
    expect(checkRange(s('C4', 'C5', []))).toMatchObject({ ok: false, reason: 'no-intervals' });
  });

  it('requires a span of at least the smallest interval', () => {
    expect(checkRange(s('C4', 'D4', ['m3', 'P5']))).toMatchObject({ ok: false, reason: 'too-narrow', span: 2, minSpan: 3 });
    expect(checkRange(s('C4', 'Eb4', ['m3', 'P5']))).toEqual({ ok: true, span: 3, unusable: ['P5'], refUnusable: [] });
    expect(checkRange(s('C4', 'C5', ['m3', 'P5']))).toEqual({ ok: true, span: 12, unusable: [], refUnusable: [] });
  });

  it('agrees with canGenerate', () => {
    for (let hi = 61; hi < 80; hi++) {
      const q = { low: n('C4'), high: noteFromMidi(hi), intervals: ['M3', 'P8'] as QuestionSettings['intervals'], direction: 'up' as const };
      expect(checkRange(q).ok).toBe(canGenerate(q));
    }
  });
});

describe('intervals from the reference A', () => {
  const base: QuestionSettings = {
    noteCount: 1, low: n('C4'), high: n('C6'), intervals: [], direction: 'both',
    refIntervals: ['m3', 'P5'], refDirection: 'both',
  };

  it('puts the first note at an allowed interval from the A that is played', () => {
    const random = seeded(11);
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const q = generateQuestion(base, random);
      const first = q.notes[0];
      expect(q.reference.letter).toBe('A');
      expect(q.reference.accidental).toBe(0);
      expect(q.refStep).not.toBeNull();
      const d = midi(first) - midi(q.reference);
      expect(Math.abs(d)).toBe(q.refStep!.interval.semitones);
      expect(Math.sign(d)).toBe(q.refStep!.direction === 'up' ? 1 : -1);
      expect(['m3', 'P5']).toContain(q.refStep!.interval.id);
      expect(midi(first)).toBeGreaterThanOrEqual(60);
      expect(midi(first)).toBeLessThanOrEqual(84);
      seen.add(`${noteToString(q.reference)} ${noteToString(first)}`);
    }
    // A3: +m3 C4, +P5 E4 ; A4: ±m3 F#4 C5, ±P5 D4 E5 ; A5: -m3 F#5, -P5 D5, +m3 C6.
    expect([...seen].sort()).toEqual([
      'A3 C4', 'A3 E4', 'A4 C5', 'A4 D4', 'A4 E5', 'A4 F#4', 'A5 C6', 'A5 D5', 'A5 F#5',
    ]);
  });

  it('spells the first note from the A', () => {
    const q = generateQuestion({ ...base, refIntervals: ['m2'], refDirection: 'up', low: n('A4'), high: n('C5') }, seeded(1));
    expect(noteToString(q.notes[0])).toBe('Bb4');
    const q2 = generateQuestion({ ...base, refIntervals: ['TT'], refDirection: 'down', low: n('C4'), high: n('G4') }, seeded(1));
    expect(noteToString(q2.notes[0])).toBe('Eb4');
  });

  it('uses only A4 = 440 Hz when the nearest-A option is off', () => {
    const random = seeded(5);
    for (let i = 0; i < 300; i++) {
      const q = generateQuestion({ ...base, nearestReference: false }, random);
      expect(noteToString(q.reference)).toBe('A4');
    }
    // Range far from A4: reachable with other A's, not with A4 only.
    const far = { ...base, low: n('C6'), high: n('G6'), refIntervals: ['M3'] as QuestionSettings['intervals'] };
    expect(canGenerate(far)).toBe(true); // A5 + M3 = C#6
    expect(checkRange({ ...far, nearestReference: false })).toMatchObject({ ok: false, reason: 'ref-unreachable' });
  });

  it('combines with the interval to the second note', () => {
    const two: QuestionSettings = { ...base, noteCount: 2, intervals: ['M2'], direction: 'up', refIntervals: ['P4'], refDirection: 'up' };
    const random = seeded(8);
    for (let i = 0; i < 300; i++) {
      const q = generateQuestion(two, random);
      expect(midi(q.notes[0]) - midi(q.reference)).toBe(5);
      expect(midi(q.notes[1]) - midi(q.notes[0])).toBe(2);
      expect(midi(q.notes[1])).toBeLessThanOrEqual(84);
    }
    // First note D5 (A4 + P4) or D4 (A3 + P4): the second must fit too.
    const tight = { ...two, low: n('D5'), high: n('D5') };
    expect(checkRange(tight).ok).toBe(false);
  });

  it('reports settings that cannot work', () => {
    expect(checkRange({ ...base, refIntervals: [] })).toMatchObject({ ok: false, reason: 'no-ref-intervals' });
    // C4..D4 with a fifth above an A: A2 + P5 = E3, A3 + P5 = E4: nothing in range.
    expect(checkRange({ ...base, low: n('C4'), high: n('D4'), refIntervals: ['P5'], refDirection: 'up' })).toMatchObject({ ok: false, reason: 'ref-unreachable' });
    // Each constraint alone works, but not together: first note must be E4 (A3 + P5)
    // and a P8 up/down from it leaves the range.
    const both: QuestionSettings = { ...base, noteCount: 2, low: n('C4'), high: n('G4'), refIntervals: ['P5'], refDirection: 'up', intervals: ['m2'], direction: 'down' };
    expect(checkRange(both)).toMatchObject({ ok: true });
    expect(checkRange({ ...both, intervals: ['M3'], direction: 'up' })).toMatchObject({ ok: false, reason: 'no-question' });
  });

  it('warns about reference intervals that never fit', () => {
    const r = checkRange({ ...base, low: n('G4'), high: n('B4'), refIntervals: ['M2', 'P8'], nearestReference: false });
    expect(r).toMatchObject({ ok: true, refUnusable: ['P8'] });
  });

  it('without reference intervals, keeps the free first note and the nearest/fixed A', () => {
    const free = { ...base, refIntervals: null, low: n('C4'), high: n('D4') };
    for (let i = 0; i < 50; i++) {
      const q = generateQuestion(free, seeded(i));
      expect(q.refStep).toBeNull();
      expect(noteToString(q.reference)).toBe('A3');
      expect(noteToString(generateQuestion({ ...free, nearestReference: false }, seeded(i)).reference)).toBe('A4');
    }
  });
});
