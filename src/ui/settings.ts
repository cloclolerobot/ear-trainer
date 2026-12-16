/**
 * Settings screen: number of notes, range (on a staff), intervals from the
 * reference A to the first note, intervals between the two notes, length,
 * reference A option.
 */

import {
  INTERVALS, checkRange, frenchName, getInterval, midi, parseNote, noteToString,
  type IntervalId, type QuestionSettings,
} from '../music';
import { NO_REF_LEVEL, type Settings, type Stats, saveSettings } from '../storage';
import { h } from './dom';
import { intervalChooser, intervalsOf } from './intervalChooser';
import { NotePicker } from './notePicker';

/** Staff area offered for the range: E3 .. E6 (diatonic indexes), plus one step each side. */
const RANGE_STAFF_LOW = 23;
const RANGE_STAFF_HIGH = 44;

export function questionSettings(s: Settings): QuestionSettings {
  return {
    noteCount: s.noteCount,
    low: parseNote(s.low),
    high: parseNote(s.high),
    intervals: intervalsOf({ levelId: s.levelId, custom: s.customIntervals, direction: s.direction }),
    direction: s.direction,
    refIntervals: s.refLevelId === NO_REF_LEVEL
      ? null
      : intervalsOf({ levelId: s.refLevelId, custom: s.refCustomIntervals, direction: s.refDirection }),
    refDirection: s.refDirection,
    nearestReference: s.nearestReference,
  };
}

const names = (ids: IntervalId[]) => ids.map((id) => getInterval(id).label.toLowerCase()).join(', ');

export function renderSettings(
  root: HTMLElement,
  initial: Settings,
  stats: Stats,
  onStart: (s: Settings) => void,
  onResetStats: () => void,
): void {
  const s: Settings = {
    ...initial,
    customIntervals: [...initial.customIntervals],
    refCustomIntervals: [...initial.refCustomIntervals],
  };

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
  const rangeError = h('p', { class: 'error' });

  const refChooser = intervalChooser({
    get: () => ({ levelId: s.refLevelId, custom: s.refCustomIntervals, direction: s.refDirection }),
    set: (p) => {
      if (p.levelId !== undefined) s.refLevelId = p.levelId;
      if (p.custom !== undefined) s.refCustomIntervals = p.custom;
      if (p.direction !== undefined) s.refDirection = p.direction;
      update();
    },
    none: { id: NO_REF_LEVEL, label: 'Aucune contrainte (note au hasard dans la tessiture)' },
    directionTitle: 'Position par rapport au La',
    directionLabels: ['Au-dessus', 'En dessous', 'Les deux'],
  });
  const refTitle = h('h2', {});
  const refHintTop = h('p', { class: 'hint' });
  const refError = h('p', { class: 'error' });
  const refWarning = h('p', { class: 'warning' });

  const pairChooser = intervalChooser({
    get: () => ({ levelId: s.levelId, custom: s.customIntervals, direction: s.direction }),
    set: (p) => {
      if (p.levelId !== undefined) s.levelId = p.levelId;
      if (p.custom !== undefined) s.customIntervals = p.custom;
      if (p.direction !== undefined) s.direction = p.direction;
      update();
    },
    directionTitle: 'Sens des intervalles',
    directionLabels: ['Montant', 'Descendant', 'Les deux'],
  });
  const pairSection = h('section', {});
  const pairError = h('p', { class: 'error' });
  const pairWarning = h('p', { class: 'warning' });

  const countBox = h('div', { class: 'segmented' });
  const modeBox = h('div', { class: 'segmented' });
  const modeHint = h('p', { class: 'hint' });
  const refToggle = h('input', {
    type: 'checkbox', role: 'switch', id: 'nearest-ref',
    onchange: (e: Event) => { s.nearestReference = (e.target as HTMLInputElement).checked; update(); },
  });
  const refHint = h('p', { class: 'hint' });
  const message = h('p', { class: 'error', role: 'alert' });
  const startBtn = h('button', { class: 'primary big', onclick: () => { saveSettings(s); onStart(s); } }, 'Commencer');

  function update() {
    saveSettings(s); // keep every change, even without starting a session
    const single = s.noteCount === 1;
    const constrained = s.refLevelId !== NO_REF_LEVEL;

    const modes: [1 | 2, string][] = [[1, '1 note'], [2, '2 notes']];
    modeBox.replaceChildren(...modes.map(([v, label]) =>
      h('button', { class: s.noteCount === v ? 'on' : '', 'aria-pressed': s.noteCount === v ? 'true' : 'false', onclick: () => { s.noteCount = v; update(); } }, label)));
    modeHint.textContent = single
      ? 'Après le La, une seule note est jouée : place-la sur la portée.'
      : 'Après le La, deux notes sont jouées : place-les sur la portée.';

    refTitle.textContent = single ? 'Du La à la note' : 'Du La à la 1re note';
    refHintTop.textContent = `Intervalles possibles entre le La de référence et la ${single ? '' : '1re '}note à trouver.`;
    refChooser.render();
    pairSection.hidden = single;
    pairChooser.render();

    refToggle.checked = s.nearestReference;
    refHint.textContent = !s.nearestReference
      ? 'Le La joué est toujours le La 440.'
      : constrained
        ? 'Le La joué (La 220, La 440, La 880…) est choisi pour que la note tombe dans ta tessiture.'
        : 'Le La joué est celui (La 220, La 440, La 880…) qui est le plus proche de la (1re) note.';
    const counts: [number, string][] = [[10, '10'], [20, '20'], [0, 'Illimité']];
    countBox.replaceChildren(...counts.map(([v, label]) =>
      h('button', { class: s.questionCount === v ? 'on' : '', onclick: () => { s.questionCount = v; update(); } }, label)));

    const qs = questionSettings(s);
    const check = checkRange(qs);
    const span = midi(qs.high) - midi(qs.low);
    rangeInfo.textContent = `${frenchName(qs.low, true)} → ${frenchName(qs.high, true)}`
      + (span > 0 ? ` · ${span} demi-ton${span > 1 ? 's' : ''}` : '');

    let error = '';
    let where: 'range' | 'ref' | 'pair' = 'range';
    let refWarn = '';
    let pairWarn = '';
    if (!check.ok) {
      switch (check.reason) {
        case 'order':
          error = 'La note grave (à gauche) doit être plus basse que la note aiguë (à droite).';
          break;
        case 'too-narrow': {
          const smallest = INTERVALS.find((i) => i.semitones === check.minSpan)!;
          error = `Tessiture trop étroite : elle fait ${check.span} demi-ton${check.span > 1 ? 's' : ''}, `
            + `il en faut au moins ${check.minSpan} pour le plus petit intervalle choisi entre les deux notes (${smallest.label.toLowerCase()}).`;
          break;
        }
        case 'no-intervals':
          error = 'Choisis au moins un intervalle entre les deux notes.';
          where = 'pair';
          break;
        case 'no-ref-intervals':
          error = 'Choisis au moins un intervalle depuis le La.';
          where = 'ref';
          break;
        case 'ref-unreachable':
          error = s.nearestReference
            ? 'Aucun des intervalles choisis depuis le La ne tombe dans la tessiture, quel que soit le La (220, 440, 880…). Élargis la tessiture ou change les intervalles.'
            : 'Avec le La 440, aucun des intervalles choisis depuis le La ne tombe dans la tessiture. Active « La de référence le plus proche », élargis la tessiture ou change les intervalles.';
          where = 'ref';
          break;
        case 'no-question':
          error = 'Ces réglages ne vont pas ensemble : depuis les 1res notes possibles (à la bonne distance du La), aucun intervalle choisi ne mène à une 2e note dans la tessiture. Élargis la tessiture ou change les intervalles.';
          where = 'ref';
          break;
      }
    } else {
      if (check.refUnusable.length) {
        refWarn = `Ces intervalles depuis le La ne tombent jamais dans la tessiture et ne seront pas posés : ${names(check.refUnusable)}.`;
      }
      if (check.unusable.length) {
        pairWarn = `Ces intervalles ne tiennent pas dans la tessiture (avec ces réglages) et ne seront pas posés : ${names(check.unusable)}.`;
      }
    }
    message.textContent = error;
    rangeError.textContent = where === 'range' ? error : '';
    refError.textContent = where === 'ref' ? error : '';
    pairError.textContent = where === 'pair' ? error : '';
    refWarning.textContent = refWarn;
    pairWarning.textContent = pairWarn;
    (startBtn as HTMLButtonElement).disabled = error !== '';
  }

  const statsLine = stats.questions > 0
    ? h('p', { class: 'stats' },
      `Depuis le début : ${stats.questions} questions, ${Math.round((100 * stats.correct) / stats.questions)} % de réussite. `,
      h('button', { class: 'link', onclick: () => { if (confirm('Effacer les statistiques ?')) onResetStats(); } }, 'Effacer'))
    : null;

  pairSection.append(h('h2', {}, 'Entre la 1re et la 2e note'), pairChooser.el, pairError, pairWarning);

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
        rangeError),
      h('section', { class: 'ref-section' }, refTitle, refHintTop, refChooser.el, refError, refWarning),
      pairSection,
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
