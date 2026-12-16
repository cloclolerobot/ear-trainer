/** Exercise screen: listen, place one or two notes on the staff, check, next. */

import {
  type AnswerResult, type Note, type NoteVerdict, type Question,
  checkAnswer, diatonicIndex, noteToString, frenchName, frequency, generateNextQuestion, referenceLabel, type Direction, type Interval,
} from '../music';
import type { Synth } from '../audio/synth';
import type { StaffNote } from '../staff/staff';
import { NotePicker } from './notePicker';
import type { Settings } from '../storage';
import { h } from './dom';
import { questionSettings } from './settings';

const NOTE_DURATION = 0.9;

export interface SessionResult {
  question: Question;
  correct: boolean;
}

export interface SessionCallbacks {
  onAnswer: (q: Question, correct: boolean) => void;
  onEnd: (results: SessionResult[]) => void;
  onQuit: () => void;
}

/** French phrase like "tierce mineure ascendante" (triton is masculine). */
function intervalPhrase(iv: Interval, dir: Direction): string {
  const masc = iv.id === 'TT';
  const adj = dir === 'up' ? (masc ? 'ascendant' : 'ascendante') : (masc ? 'descendant' : 'descendante');
  return `${iv.label.toLowerCase()} ${adj}`;
}

function verdictText(label: string, expected: Note, given: Note | null, v: NoteVerdict): HTMLElement {
  if (v === 'exact') return h('li', { class: 'ok' }, `✓ ${label} : ${frenchName(expected, true)}`);
  if (v === 'enharmonic') {
    return h('li', { class: 'ok' }, `✓ ${label} : ${frenchName(given!, true)} (ici écrit ${frenchName(expected, true)})`);
  }
  return h('li', { class: 'ko' }, `✗ ${label} : c’était ${frenchName(expected, true)}`,
    given ? ` (tu as mis ${frenchName(given, true)})` : '');
}

export function renderSession(root: HTMLElement, settings: Settings, synth: Synth, cb: SessionCallbacks): void {
  const qs = questionSettings(settings);
  const single = settings.noteCount === 1;
  const total = settings.questionCount;
  const results: SessionResult[] = [];
  let question: Question = generateNextQuestion(qs, null);
  let checked: AnswerResult | null = null;

  /** Labels per note: ["la note"] or ["1re", "2e"]. */
  const longLabels = single ? ['La note'] : ['1re note', '2e note'];
  const shortLabels = single ? ['Note'] : ['1re', '2e'];

  const progress = h('span', { class: 'progress' });
  const score = h('span', { class: 'score' });
  const hint = h('p', { class: 'hint' });
  const listen = h('div', { class: `listen listen-${single ? 1 : 2}` });
  const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
  const actionBtn = h('button', { class: 'primary big' });

  const picker = new NotePicker({
    low: diatonicIndex(qs.low),
    high: diatonicIndex(qs.high),
    columnLabels: longLabels,
    slotLabels: shortLabels,
    onChange: () => update(),
  });

  const ref = () => question.reference;
  const tone = (n: Note, at: number, duration = NOTE_DURATION) => ({ frequency: frequency(n), at, duration });
  /** The question's notes, one after the other, starting at `start`. */
  const sequence = (start: number) => question.notes.map((n, i) => tone(n, start + i * (NOTE_DURATION + 0.2)));
  const playAll = () => synth.play([tone(ref(), 0, 1.0), ...sequence(1.9)]);
  const playRef = () => synth.play([tone(ref(), 0, 1.2)]);
  const playNotes = () => synth.play(sequence(0));
  const playOne = (n: Note) => synth.play([tone(n, 0)]);

  function validate() {
    checked = checkAnswer(question, picker.values);
    results.push({ question, correct: checked.correct });
    cb.onAnswer(question, checked.correct);
    void playNotes();
    update();
  }

  function next() {
    if (total > 0 && results.length >= total) {
      synth.stop();
      cb.onEnd(results);
      return;
    }
    question = generateNextQuestion(qs, question);
    checked = null;
    picker.reset();
    update();
    void playAll();
  }

  function staffNotes(): StaffNote[] {
    if (!checked) return [];
    const verdicts = checked.verdicts;
    return question.notes.flatMap((expected, c) => {
      const given = picker.values[c];
      if (verdicts[c] !== 'wrong') return [{ note: given!, column: c, style: 'correct' } as StaffNote];
      const out: StaffNote[] = [];
      if (given) out.push({ note: given, column: c, style: 'wrong', dx: -34 });
      out.push({ note: expected, column: c, style: 'answer', dx: given ? 30 : 0 });
      return out;
    });
  }

  function update() {
    // Test hook for scripts/screenshots.mjs (only with ?e2e in the URL).
    if (location.search.includes('e2e')) {
      root.dataset.answer = question.notes.map(noteToString).join(' ');
      root.dataset.reference = noteToString(question.reference);
    }
    const n = results.length + (checked ? 0 : 1);
    progress.textContent = total > 0 ? `Question ${Math.min(n, total)} / ${total}` : `Question ${n}`;
    const good = results.filter((r) => r.correct).length;
    score.textContent = `Score : ${good} / ${results.length}`;
    if (checked) picker.lock(staffNotes());
    const answer = picker.values;
    const sel = answer[picker.selected];
    hint.hidden = !!checked;
    hint.textContent = answer.every((a) => !a)
      ? (single
        ? 'Touche la portée pour placer la note. Glisse le doigt pour ajuster.'
        : 'Touche la portée à gauche pour la 1re note, à droite pour la 2e. Glisse le doigt pour ajuster.')
      : `Altération de ${single ? 'la note' : `la ${shortLabels[picker.selected]} note`}${sel ? ` (${frenchName(sel)})` : ''} :`;

    const playBtn = (label: string, aria: string, fn: () => void) =>
      h('button', { 'aria-label': aria, onclick: fn }, h('span', { class: 'play-icon' }, '▶'), label);
    const refName = referenceLabel(ref());
    listen.replaceChildren(...(single
      ? [
        playBtn('Tout', 'Tout réécouter', () => void playAll()),
        playBtn(refName, `Écouter le ${refName}`, () => void playRef()),
        playBtn('La note', 'Écouter la note', () => void playNotes()),
      ]
      : [
        playBtn('Tout', 'Tout réécouter', () => void playAll()),
        playBtn(refName, `Écouter le ${refName}`, () => void playRef()),
        playBtn('1re', 'Écouter la 1re note', () => void playOne(question.notes[0])),
        playBtn('2e', 'Écouter la 2e note', () => void playOne(question.notes[1])),
        playBtn('1+2', 'Écouter les 2 notes', () => void playNotes()),
      ]));

    if (checked) {
      const verdicts = checked.verdicts;
      const lines = [
        question.refStep
          ? `Du ${refName} à la ${single ? '' : '1re '}note : ${intervalPhrase(question.refStep.interval, question.refStep.direction)}`
          : `Référence : ${refName}`,
      ];
      if (question.interval && question.direction) {
        lines.push(`De la 1re à la 2e note : ${intervalPhrase(question.interval, question.direction)}`);
      }
      feedback.replaceChildren(
        h('p', { class: `verdict ${checked.correct ? 'ok' : 'ko'}` }, checked.correct ? 'Bravo !' : 'Pas tout à fait…'),
        h('ul', {}, ...question.notes.map((note, i) => verdictText(longLabels[i], note, answer[i], verdicts[i]))),
        ...lines.map((l) => h('p', { class: 'interval' }, l)),
        h('div', { class: 'row' },
          ...question.notes.map((note) => h('button', { onclick: () => void playOne(note) }, `▶ ${frenchName(note)}`)),
          ...answer.map((a, i) => (a && verdicts[i] === 'wrong'
            ? h('button', { class: 'ko', onclick: () => void playOne(a) }, `▶ ${single ? 'ta note' : `ta ${shortLabels[i]}`} (${frenchName(a)})`)
            : null))),
      );
      actionBtn.textContent = total > 0 && results.length >= total ? 'Voir le résultat' : 'Question suivante';
      (actionBtn as HTMLButtonElement).disabled = false;
      actionBtn.onclick = next;
    } else {
      feedback.replaceChildren();
      actionBtn.textContent = 'Valider';
      (actionBtn as HTMLButtonElement).disabled = !picker.complete;
      actionBtn.onclick = validate;
    }
  }

  root.replaceChildren(
    h('main', { class: 'screen session' },
      h('header', { class: 'topbar' },
        h('button', { class: 'link', onclick: () => { synth.stop(); cb.onQuit(); } }, '← Réglages'),
        progress, score,
        total === 0 ? h('button', { class: 'link', onclick: () => { synth.stop(); cb.onEnd(results); } }, 'Terminer') : null),
      listen,
      hint,
      picker.el,
      feedback,
      actionBtn,
    ),
  );
  update();
  void playAll();
}
