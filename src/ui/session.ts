/** Exercise screen: listen, place two notes on the staff, check, next. */

import {
  type Accidental, type AnswerResult, type Note, type NoteVerdict, type Question,
  checkAnswer, diatonicIndex, noteToString, frenchName, frequency, generateNextQuestion, noteFromDiatonic, parseNote,
} from '../music';
import type { Synth } from '../audio/synth';
import { StaffView, type StaffNote } from '../staff/staff';
import type { Settings } from '../storage';
import { h } from './dom';
import { questionSettings } from './settings';

const REFERENCE = parseNote('A4');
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
  let answer: [Note | null, Note | null] = [null, null];
  let selected: 0 | 1 = 0;
  let checked: AnswerResult | null = null;

  const progress = h('span', { class: 'progress' });
  const score = h('span', { class: 'score' });
  const hint = h('p', { class: 'hint' });
  const staffBox = h('div', { class: 'staff-box' });
  const accBar = h('div', { class: 'acc-bar' });
  const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
  const actionBtn = h('button', { class: 'primary big' });

  const staff = new StaffView(staffBox, {
    low: diatonicIndex(qs.low),
    high: diatonicIndex(qs.high),
    onPlace: (column, d) => {
      const prev = answer[column];
      answer[column] = noteFromDiatonic(d, prev?.accidental ?? 0);
      selected = column;
      update();
    },
  });

  const playAll = () => synth.play([
    { frequency: frequency(REFERENCE), at: 0, duration: 1.0 },
    { frequency: frequency(question.first), at: 1.9, duration: NOTE_DURATION },
    { frequency: frequency(question.second), at: 1.9 + NOTE_DURATION + 0.2, duration: NOTE_DURATION },
  ]);
  const playRef = () => synth.play([{ frequency: frequency(REFERENCE), at: 0, duration: 1.2 }]);
  const playNotes = () => synth.play([
    { frequency: frequency(question.first), at: 0, duration: NOTE_DURATION },
    { frequency: frequency(question.second), at: NOTE_DURATION + 0.2, duration: NOTE_DURATION },
  ]);
  const playOne = (n: Note) => synth.play([{ frequency: frequency(n), at: 0, duration: NOTE_DURATION }]);

  function setAccidental(a: Accidental) {
    const n = answer[selected];
    if (!n || checked) return;
    answer[selected] = { ...n, accidental: a };
    update();
  }

  function validate() {
    checked = checkAnswer(question, answer[0], answer[1]);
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
    answer = [null, null];
    selected = 0;
    checked = null;
    update();
    void playAll();
  }

  function staffNotes(): StaffNote[] {
    const out: StaffNote[] = [];
    for (const c of [0, 1] as const) {
      const given = answer[c];
      const expected = c === 0 ? question.first : question.second;
      if (!checked) {
        if (given) out.push({ note: given, column: c, style: c === selected ? 'selected' : 'placed' });
        continue;
      }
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
    staff.setNotes(staffNotes());
    staff.setInteractive(!checked);

    const sel = answer[selected];
    hint.hidden = !!checked;
    hint.textContent = checked
      ? ''
      : !answer[0] && !answer[1]
        ? 'Touche la portée à gauche pour la 1re note, à droite pour la 2e. Glisse le doigt pour ajuster.'
        : `Altération de la ${selected === 0 ? '1re' : '2e'} note${sel ? ` (${frenchName(sel)})` : ''} :`;

    accBar.hidden = !!checked;
    const accs: [Accidental, string, string][] = [[-1, '♭', 'Bémol'], [0, '♮', 'Bécarre'], [1, '♯', 'Dièse']];
    accBar.replaceChildren(
      ...([0, 1] as const).map((c) => h('button', {
        class: `slot${selected === c ? ' on' : ''}`,
        disabled: !answer[c],
        onclick: () => { selected = c; update(); },
      }, `${c === 0 ? '1re' : '2e'} : ${answer[c] ? frenchName(answer[c]!) : '—'}`)),
      ...accs.map(([a, sym, label]) => h('button', {
        class: `acc${sel?.accidental === a ? ' on' : ''}`,
        'aria-label': label,
        disabled: !sel,
        onclick: () => setAccidental(a),
      }, sym)),
    );

    if (checked) {
      const ivName = `${question.interval.label.toLowerCase()} ${question.direction === 'up' ? 'ascendante' : 'descendante'}`;
      feedback.replaceChildren(
        h('p', { class: `verdict ${checked.correct ? 'ok' : 'ko'}` }, checked.correct ? 'Bravo !' : 'Pas tout à fait…'),
        h('ul', {},
          verdictText('1re note', question.first, answer[0], checked.first),
          verdictText('2e note', question.second, answer[1], checked.second)),
        h('p', { class: 'interval' }, `Intervalle : ${ivName}`),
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
      (actionBtn as HTMLButtonElement).disabled = !answer[0] || !answer[1];
      actionBtn.onclick = validate;
    }
  }

  root.replaceChildren(
    h('main', { class: 'screen session' },
      h('header', { class: 'topbar' },
        h('button', { class: 'link', onclick: () => { synth.stop(); cb.onQuit(); } }, '← Réglages'),
        progress, score,
        total === 0 ? h('button', { class: 'link', onclick: () => { synth.stop(); cb.onEnd(results); } }, 'Terminer') : null),
      h('div', { class: 'row listen' },
        h('button', { onclick: () => void playAll() }, '▶ Tout'),
        h('button', { onclick: () => void playRef() }, '▶ La 440'),
        h('button', { onclick: () => void playNotes() }, '▶ Les 2 notes')),
      hint,
      staffBox,
      accBar,
      feedback,
      actionBtn,
    ),
  );
  update();
  void playAll();
}
