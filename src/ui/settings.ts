/** Settings screen: range, level (preset or custom intervals), direction, length. */

import {
  CUSTOM_LEVEL_ID, INTERVALS, PRESET_LEVELS, checkRange, frenchName, getInterval, midi, parseNote,
  noteToString, type DirectionSetting, type IntervalId, type QuestionSettings,
} from '../music';
import { type Settings, type Stats, saveSettings } from '../storage';
import { h } from './dom';
import { NotePicker } from './notePicker';

/** Staff area offered for the range: E3 .. E6 (diatonic indexes), plus one step each side. */
const RANGE_STAFF_LOW = 23;
const RANGE_STAFF_HIGH = 44;

export function questionSettings(s: Settings): QuestionSettings {
  const level = PRESET_LEVELS.find((l) => l.id === s.levelId);
  return {
    noteCount: s.noteCount,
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

  const picker = new NotePicker({
    low: RANGE_STAFF_LOW,
    high: RANGE_STAFF_HIGH,
    columnLabels: ['Plus grave', 'Plus aiguë'],
    slotLabels: ['Grave', 'Aiguë'],
    values: [parseNote(s.low), parseNote(s.high)],
    onChange: ([low, high]) => {
        if (low) s.low = noteToString(low);
        if (high) s.high = noteToString(high);
        update();
      },
  });
  const rangeInfo = h('p', { class: 'range-info' });
  const warning = h('p', { class: 'warning' });

  const levelList = h('div', { class: 'choices' });
  const customBox = h('div', { class: 'interval-grid' });
  const dirBox = h('div', { class: 'segmented' });
  const countBox = h('div', { class: 'segmented' });
  const modeBox = h('div', { class: 'segmented' });
  const modeHint = h('p', { class: 'hint' });
  const levelSection = h('section', {});
  const dirSection = h('section', {});
  const refToggle = h('input', {
    type: 'checkbox', role: 'switch', id: 'nearest-ref',
    onchange: (e: Event) => { s.nearestReference = (e.target as HTMLInputElement).checked; update(); },
  });
  const refHint = h('p', { class: 'hint' });
  const message = h('p', { class: 'error', role: 'alert' });
  const rangeError = h('p', { class: 'error' });
  const startBtn = h('button', { class: 'primary big', onclick: () => { saveSettings(s); onStart(s); } }, 'Commencer');

  function update() {
    saveSettings(s); // keep every change, even without starting a session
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
    const modes: [1 | 2, string][] = [[1, '1 note'], [2, '2 notes']];
    modeBox.replaceChildren(...modes.map(([v, label]) =>
      h('button', { class: s.noteCount === v ? 'on' : '', 'aria-pressed': s.noteCount === v ? 'true' : 'false', onclick: () => { s.noteCount = v; update(); } }, label)));
    modeHint.textContent = s.noteCount === 1
      ? 'Après le La, une seule note est jouée : place-la sur la portée. Les intervalles ne servent pas dans ce mode.'
      : 'Après le La, deux notes sont jouées, séparées par un des intervalles choisis.';
    levelSection.hidden = s.noteCount === 1;
    dirSection.hidden = s.noteCount === 1;
    refToggle.checked = s.nearestReference;
    refHint.textContent = s.nearestReference
      ? 'Le La joué est celui (La 220, La 440, La 880…) qui est le plus proche de la (1re) note.'
      : 'Le La joué est toujours le La 440.';
    const counts: [number, string][] = [[10, '10'], [20, '20'], [0, 'Illimité']];
    countBox.replaceChildren(...counts.map(([v, label]) =>
      h('button', { class: s.questionCount === v ? 'on' : '', onclick: () => { s.questionCount = v; update(); } }, label)));

    const qs = questionSettings(s);
    const check = checkRange(qs);
    const span = midi(qs.high) - midi(qs.low);
    rangeInfo.textContent = `${frenchName(qs.low, true)} → ${frenchName(qs.high, true)}`
      + (span > 0 ? ` · ${span} demi-ton${span > 1 ? 's' : ''}` : '');
    let error = '';
    let warn = '';
    if (!check.ok) {
      if (check.reason === 'order') {
        error = 'La note grave (à gauche) doit être plus basse que la note aiguë (à droite).';
      } else if (check.reason === 'no-intervals') {
        error = 'Choisis au moins un intervalle.';
      } else {
        const smallest = INTERVALS.find((i) => i.semitones === check.minSpan)!;
        error = `Tessiture trop étroite : elle fait ${check.span} demi-ton${check.span > 1 ? 's' : ''}, `
          + `il en faut au moins ${check.minSpan} pour le plus petit intervalle choisi (${smallest.label.toLowerCase()}).`;
      }
    } else if (check.unusable.length) {
      warn = `Trop grands pour cette tessiture, ces intervalles ne seront pas posés : `
        + `${check.unusable.map((id) => getInterval(id).label.toLowerCase()).join(', ')}.`;
    }
    message.textContent = error;
    // Range problems are also shown right under the range staff.
    rangeError.textContent = !check.ok && check.reason !== 'no-intervals' ? error : '';
    warning.textContent = warn;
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
      h('p', { class: 'intro' }, 'Écoute un La de référence, puis une ou deux notes, et place-les sur la portée.'),
      h('section', {}, h('h2', {}, 'Nombre de notes à trouver'), modeBox, modeHint),
      h('section', {},
        h('h2', {}, 'Tessiture'),
        h('p', { class: 'hint' }, 'Place la note la plus grave à gauche et la plus aiguë à droite.'),
        picker.el,
        rangeInfo,
        rangeError,
        warning),
      (levelSection.append(h('h2', {}, 'Niveau'), levelList, customBox), levelSection),
      (dirSection.append(h('h2', {}, 'Sens des intervalles'), dirBox), dirSection),
      h('section', {}, h('h2', {}, 'Nombre de questions'), countBox),
      h('section', {},
        h('h2', {}, 'Note de référence'),
        h('label', { class: 'switch', for: 'nearest-ref' }, refToggle, h('span', { class: 'track' }), 'La de référence le plus proche'),
        refHint),
      message,
      startBtn,
      statsLine,
    ),
  );
  update();
}
