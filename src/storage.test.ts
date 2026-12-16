import { describe, expect, it } from 'vitest';
import { emptyStats, recordAnswer } from './storage';

describe('stats', () => {
  it('records two-note answers per interval and one-note answers apart', () => {
    let s = emptyStats();
    s = recordAnswer(s, 'M3', true);
    s = recordAnswer(s, 'M3', false);
    s = recordAnswer(s, null, true);
    expect(s.questions).toBe(3);
    expect(s.correct).toBe(2);
    expect(s.byInterval.M3).toEqual({ asked: 2, correct: 1 });
    expect(s.single).toEqual({ asked: 1, correct: 1 });
  });
});
