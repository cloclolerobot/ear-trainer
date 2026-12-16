/** End-of-session summary. */

import { INTERVALS } from '../music';
import { h } from './dom';
import type { SessionResult } from './session';

export function renderSummary(root: HTMLElement, results: SessionResult[], onAgain: () => void, onSettings: () => void): void {
  const good = results.filter((r) => r.correct).length;
  const rows = INTERVALS.flatMap((iv) => {
    const rs = results.filter((r) => r.question.interval?.id === iv.id);
    if (rs.length === 0) return [];
    const ok = rs.filter((r) => r.correct).length;
    return [h('tr', {}, h('td', {}, iv.label), h('td', {}, `${ok} / ${rs.length}`))];
  });
  root.replaceChildren(
    h('main', { class: 'screen summary' },
      h('h1', {}, 'Séance terminée'),
      h('p', { class: 'big-score' }, `${good} / ${results.length}`),
      rows.length ? h('table', {}, h('tbody', {}, ...rows)) : null,
      h('button', { class: 'primary big', onclick: onAgain }, 'Recommencer'),
      h('button', { class: 'big', onclick: onSettings }, 'Réglages')),
  );
}
