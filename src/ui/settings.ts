/** Settings screen: range, level (preset or custom intervals), direction, length. */

import {
  CUSTOM_LEVEL_ID, INTERVALS, PRESET_LEVELS, canGenerate, frenchName, midi, noteFromDiatonic, parseNote,
  noteToString, type DirectionSetting, type IntervalId, type QuestionSettings,
} from '../music';
import { type Settings, type Stats, saveSettings } from '../storage';
import { h } from './dom';

/** Natural notes offered for the range: E3 .. E6 (diatonic 23..44). */
const RANGE_NOTES = Array.from({ length: 22 }, (_, i) => noteFromDiatonic(23 + i));

function rangeLabel(s: string): string {
  const n = parseNote(s);
  const name = frenchName(n, true);
  return n.letter === 'C' && n.octave === 4 ? `${name} (do central)` : name;
}

export function questionSettings(s: Settings): QuestionSettings {
  const level = PRESET_LEVELS.find((l) => l.id === s.levelId);
  return {
    low: parseNote(s.low),
    high: parseNote(s.high),
    intervals: s.levelId === CUSTOM_LEVEL_ID || !level ? s.customIntervals : level.intervals,
    direction: s.direction,
  };
}

export function renderSettings(
  root: HTMLElement,
  initial: Settings,
  stats: Stats,
  onStart: (s: Settings) => void,
  onResetStats: () => void,
): void {
  const s: Settings = { ...initial, customIntervals: [...initial.customIntervals] };

  const select = (value: string, onChange: (v: string) => void) => {
    const sel = h('select', { onchange: (e: Event) => { onChange((e.target as HTMLSelectElement).value); update(); } });
    for (const n of RANGE_NOTES) {
      const v = noteToString(n);
      sel.append(h('option', { value: v, selected: v === value }, rangeLabel(v)));
    }
    return sel;
  };

  const levelList = h('div', { class: 'choices' });
  const customBox = h('div', { class: 'interval-grid' });
  const dirBox = h('div', { class: 'segmented' });
  const countBox = h('div', { class: 'segmented' });
  const message = h('p', { class: 'error', role: 'alert' });
  const startBtn = h('button', { class: 'primary big', onclick: () => { saveSettings(s); onStart(s); } }, 'Commencer');

  function update() {
    levelList.replaceChildren(
      ...[...PRESET_LEVELS, { id: CUSTOM_LEVEL_ID, label: 'Personnalisé…', intervals: [] }].map((l) =>
        h('button', {
          class: `choice${s.levelId === l.id ? ' on' : ''}`,
          'aria-pressed': s.levelId === l.id ? 'true' : 'false',
          onclick: () => { s.levelId = l.id; update(); },
        }, l.label),
      ),
    );
    customBox.hidden = s.levelId !== CUSTOM_LEVEL_ID;
    customBox.replaceChildren(
      ...INTERVALS.map((iv) => {
        const on = s.customIntervals.includes(iv.id);
        return h('button', {
          class: `chip${on ? ' on' : ''}`, 'aria-pressed': on ? 'true' : 'false', title: iv.label,
          onclick: () => {
            s.customIntervals = on
              ? s.customIntervals.filter((x) => x !== iv.id)
              : INTERVALS.map((i) => i.id).filter((id): id is IntervalId => id === iv.id || s.customIntervals.includes(id));
            update();
          },
        }, h('strong', {}, iv.short), h('small', {}, iv.label));
      }),
    );
    const dirs: [DirectionSetting, string][] = [['up', 'Montant'], ['down', 'Descendant'], ['both', 'Les deux']];
    dirBox.replaceChildren(...dirs.map(([v, label]) =>
      h('button', { class: s.direction === v ? 'on' : '', onclick: () => { s.direction = v; update(); } }, label)));
    const counts: [number, string][] = [[10, '10'], [20, '20'], [0, 'Illimité']];
    countBox.replaceChildren(...counts.map(([v, label]) =>
      h('button', { class: s.questionCount === v ? 'on' : '', onclick: () => { s.questionCount = v; update(); } }, label)));

    let error = '';
    const qs = questionSettings(s);
    if (midi(qs.low) >= midi(qs.high)) error = 'La note la plus grave doit être plus basse que la plus aiguë.';
    else if (qs.intervals.length === 0) error = 'Choisis au moins un intervalle.';
    else if (!canGenerate(qs)) error = 'Aucun de ces intervalles ne tient dans cette tessiture : élargis-la.';
    message.textContent = error;
    (startBtn as HTMLButtonElement).disabled = error !== '';
  }

  const statsLine = stats.questions > 0
    ? h('p', { class: 'stats' },
      `Depuis le début : ${stats.questions} questions, ${Math.round((100 * stats.correct) / stats.questions)} % de réussite. `,
      h('button', { class: 'link', onclick: () => { if (confirm('Effacer les statistiques ?')) onResetStats(); } }, 'Effacer'))
    : null;

  root.replaceChildren(
    h('main', { class: 'screen settings' },
      h('h1', {}, 'Oreille musicale'),
      h('p', { class: 'intro' }, 'Écoute le La de référence puis deux notes, et place-les sur la portée.'),
      h('section', {},
        h('h2', {}, 'Tessiture'),
        h('div', { class: 'range' },
          h('label', {}, 'De ', select(s.low, (v) => { s.low = v; })),
          h('label', {}, 'à ', select(s.high, (v) => { s.high = v; })))),
      h('section', {}, h('h2', {}, 'Niveau'), levelList, customBox),
      h('section', {}, h('h2', {}, 'Sens des intervalles'), dirBox),
      h('section', {}, h('h2', {}, 'Nombre de questions'), countBox),
      message,
      startBtn,
      statsLine,
    ),
  );
  update();
}
