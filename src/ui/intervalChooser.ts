/**
 * Interval chooser: preset levels or a custom set of intervals, plus a
 * direction. Used twice in the settings: from the reference A to the first
 * note, and from the first note to the second.
 */

import { CUSTOM_LEVEL_ID, INTERVALS, PRESET_LEVELS, type DirectionSetting, type IntervalId } from '../music';
import { h } from './dom';

export interface IntervalChoice {
  levelId: string;
  custom: IntervalId[];
  direction: DirectionSetting;
}

export interface IntervalChooserOptions {
  get: () => IntervalChoice;
  set: (patch: Partial<IntervalChoice>) => void;
  /** Optional extra first choice (e.g. "no constraint"): hides the rest when selected. */
  none?: { id: string; label: string };
  /** Labels for up / down / both. */
  directionLabels: [string, string, string];
  directionTitle: string;
}

/** Intervals of a choice (preset or custom). */
export function intervalsOf(choice: IntervalChoice): IntervalId[] {
  const level = PRESET_LEVELS.find((l) => l.id === choice.levelId);
  return choice.levelId === CUSTOM_LEVEL_ID || !level ? choice.custom : level.intervals;
}

export function intervalChooser(opts: IntervalChooserOptions): { el: HTMLElement; render: () => void } {
  const levelList = h('div', { class: 'choices' });
  const customBox = h('div', { class: 'interval-grid' });
  const dirBox = h('div', { class: 'segmented' });
  const dirTitle = h('h3', {}, opts.directionTitle);
  const el = h('div', { class: 'interval-chooser' }, levelList, customBox, dirTitle, dirBox);

  function render() {
    const c = opts.get();
    const levels = [
      ...(opts.none ? [opts.none] : []),
      ...PRESET_LEVELS,
      { id: CUSTOM_LEVEL_ID, label: 'Personnalisé…' },
    ];
    levelList.replaceChildren(...levels.map((l) =>
      h('button', {
        class: `choice${c.levelId === l.id ? ' on' : ''}`,
        'aria-pressed': c.levelId === l.id ? 'true' : 'false',
        onclick: () => opts.set({ levelId: l.id }),
      }, l.label)));
    customBox.hidden = c.levelId !== CUSTOM_LEVEL_ID;
    customBox.replaceChildren(...INTERVALS.map((iv) => {
      const on = c.custom.includes(iv.id);
      return h('button', {
        class: `chip${on ? ' on' : ''}`, 'aria-pressed': on ? 'true' : 'false', title: iv.label,
        onclick: () => opts.set({
          custom: on
            ? c.custom.filter((x) => x !== iv.id)
            : INTERVALS.map((i) => i.id).filter((id) => id === iv.id || c.custom.includes(id)),
        }),
      }, h('strong', {}, iv.short), h('small', {}, iv.label));
    }));
    const off = opts.none !== undefined && c.levelId === opts.none.id;
    dirTitle.hidden = off;
    dirBox.hidden = off;
    const dirs: DirectionSetting[] = ['up', 'down', 'both'];
    dirBox.replaceChildren(...dirs.map((v, i) =>
      h('button', {
        class: c.direction === v ? 'on' : '', 'aria-pressed': c.direction === v ? 'true' : 'false',
        onclick: () => opts.set({ direction: v }),
      }, opts.directionLabels[i])));
  }

  return { el, render };
}
