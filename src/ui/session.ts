/** Exercise screen: listen, place two notes on the staff, check, next. */

import {
  type AnswerResult, type Note, type NoteVerdict, type Question,
  checkAnswer, diatonicIndex, noteToString, frenchName, frequency, generateNextQuestion, referenceFor, referenceLabel,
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
  const total = settings.questionCount;
  const results: SessionResult[] = [];
  let question: Question = generateNextQuestion(qs, null);
  let checked: AnswerResult | null = null;

  const progress = h('span', { class: 'progress' });
  const score = h('span', { class: 'score' });
  const hint = h('p', { class: 'hint' });
  const listen = h('div', { class: 'listen' });
  const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
  const actionBtn = h('button', { class: 'primary big' });

  const picker = new NotePicker({
    low: diatonicIndex(qs.low),
    high: diatonicIndex(qs.high),
    columnLabels: ['1re note', '2e note'],
    slotLabels: ['1re', '2e'],
    onChange: () => update(),
  });

  const ref = () => referenceFor(question.first, settings.nearestReference);
  const tone = (n: Note, at: number, duration = NOTE_DURATION) => ({ frequency: frequency(n), at, duration });
  const playAll = () => synth.play([
    tone(ref(), 0, 1.0),
    tone(question.first, 1.9),
    tone(question.second, 1.9 + NOTE_DURATION + 0.2),
  ]);
  const playRef = () => synth.play([tone(ref(), 0, 1.2)]);
  const playNotes = () => synth.play([tone(question.first, 0), tone(question.second, NOTE_DURATION + 0.2)]);
  const playOne = (n: Note) => synth.play([tone(n, 0)]);

  function validate() {
    checked = checkAnswer(question, picker.values[0], picker.values[1]);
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
    const out: StaffNote[] = [];
    for (const c of [0, 1] as const) {
      const given = picker.values[c];
      const expected = c === 0 ? question.first : question.second;
      if (!checked) continue;
      const v = c === 0 ? checked.first : checked.second;
      if (v !== 'wrong') out.push({ note: given!, column: c, style: 'correct' });
      else {
        if (given) out.push({ note: given, column: c, style: 'wrong', dx: -34 });
        out.push({ note: expected, column: c, style: 'answer', dx: given ? 30 : 0 });
      }
    }
    return out;
  }

  function update() {
    // Test hook for scripts/screenshots.mjs (only with ?e2e in the URL).
    if (location.search.includes('e2e')) root.dataset.answer = `${noteToString(question.first)} ${noteToString(question.second)}`;
    const n = results.length + (checked ? 0 : 1);
    progress.textContent = total > 0 ? `Question ${Math.min(n, total)} / ${total}` : `Question ${n}`;
    const good = results.filter((r) => r.correct).length;
    score.textContent = `Score : ${good} / ${results.length}`;
    if (checked) picker.lock(staffNotes());
    const answer = picker.values;
    const sel = answer[picker.selected];
    hint.hidden = !!checked;
    hint.textContent = !answer[0] && !answer[1]
      ? 'Touche la portée à gauche pour la 1re note, à droite pour la 2e. Glisse le doigt pour ajuster.'
      : `Altération de la ${picker.selected === 0 ? '1re' : '2e'} note${sel ? ` (${frenchName(sel)})` : ''} :`;

    const playBtn = (label: string, aria: string, fn: () => void) =>
      h('button', { 'aria-label': aria, onclick: fn }, h('span', { class: 'play-icon' }, '▶'), label);
    listen.replaceChildren(
      playBtn('Tout', 'Tout réécouter', () => void playAll()),
      playBtn(referenceLabel(ref()), `Écouter le ${referenceLabel(ref())}`, () => void playRef()),
      playBtn('1re', 'Écouter la 1re note', () => void playOne(question.first)),
      playBtn('2e', 'Écouter la 2e note', () => void playOne(question.second)),
      playBtn('1+2', 'Écouter les 2 notes', () => void playNotes()),
    );

    if (checked) {
      const ivName = `${question.interval.label.toLowerCase()} ${question.direction === 'up' ? 'ascendante' : 'descendante'}`;
      feedback.replaceChildren(
        h('p', { class: `verdict ${checked.correct ? 'ok' : 'ko'}` }, checked.correct ? 'Bravo !' : 'Pas tout à fait…'),
        h('ul', {},
          verdictText('1re note', question.first, answer[0], checked.first),
          verdictText('2e note', question.second, answer[1], checked.second)),
        h('p', { class: 'interval' }, `Intervalle : ${ivName} · référence : ${referenceLabel(ref())}`),
        h('div', { class: 'row' },
          h('button', { onclick: () => void playOne(question.first) }, `▶ ${frenchName(question.first)}`),
          h('button', { onclick: () => void playOne(question.second) }, `▶ ${frenchName(question.second)}`),
          answer[0] && checked.first === 'wrong' ? h('button', { class: 'ko', onclick: () => void playOne(answer[0]!) }, `▶ ta 1re (${frenchName(answer[0]!)})`) : null,
          answer[1] && checked.second === 'wrong' ? h('button', { class: 'ko', onclick: () => void playOne(answer[1]!) }, `▶ ta 2e (${frenchName(answer[1]!)})`) : null),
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
