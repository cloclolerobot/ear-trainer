/**
 * Choosing two notes on a staff: the staff widget plus a bar to select which
 * note is being edited and its accidental (♭ ♮ ♯). Used to answer questions
 * and to set the session range: the app never asks to type or pick a note name.
 */

import { type Accidental, type Note, frenchName, noteFromDiatonic } from '../music';
import { StaffView, type StaffNote } from '../staff/staff';
import { h } from './dom';

export type NotePair = [Note | null, Note | null];

export interface NotePickerOptions {
  /** Displayed range, as diatonic indexes. */
  low: number;
  high: number;
  columnLabels: [string, string];
  /** Short names for the selection buttons, e.g. ['1re', '2e']. */
  slotLabels: [string, string];
  values?: NotePair;
  onChange?: (values: NotePair) => void;
}

const ACCIDENTALS: [Accidental, string, string][] = [[-1, '♭', 'Bémol'], [0, '♮', 'Bécarre'], [1, '♯', 'Dièse']];

export class NotePicker {
  readonly el: HTMLElement;
  values: NotePair;
  selected: 0 | 1 = 0;
  private staff: StaffView;
  private bar: HTMLElement;
  private locked = false;

  constructor(private options: NotePickerOptions) {
    this.values = options.values ?? [null, null];
    const staffBox = h('div', { class: 'staff-box' });
    this.bar = h('div', { class: 'acc-bar' });
    this.el = h('div', { class: 'note-picker' }, staffBox, this.bar);
    this.staff = new StaffView(staffBox, {
      low: options.low,
      high: options.high,
      columnLabels: options.columnLabels,
      onPlace: (column, d) => {
        this.values[column] = noteFromDiatonic(d, this.values[column]?.accidental ?? 0);
        this.selected = column;
        this.changed();
      },
    });
    this.render();
  }

  /** Reset to new values (unlocks the picker). */
  reset(values: NotePair = [null, null]): void {
    this.values = values;
    this.selected = 0;
    this.locked = false;
    this.render();
  }

  /** Freeze the picker and show arbitrary notes (e.g. corrections). */
  lock(notes: StaffNote[]): void {
    this.locked = true;
    this.render();
    this.staff.setNotes(notes);
  }

  get complete(): boolean {
    return this.values[0] !== null && this.values[1] !== null;
  }

  private changed(): void {
    this.render();
    this.options.onChange?.(this.values);
  }

  private setAccidental(a: Accidental): void {
    const n = this.values[this.selected];
    if (!n || this.locked) return;
    this.values[this.selected] = { ...n, accidental: a };
    this.changed();
  }

  private render(): void {
    this.staff.setInteractive(!this.locked);
    this.bar.hidden = this.locked;
    if (this.locked) return;
    this.staff.setNotes(([0, 1] as const).flatMap((c) => {
      const note = this.values[c];
      return note ? [{ note, column: c, style: c === this.selected ? 'selected' : 'placed' } as StaffNote] : [];
    }));
    const sel = this.values[this.selected];
    this.bar.replaceChildren(
      ...([0, 1] as const).map((c) => h('button', {
        class: `slot${this.selected === c ? ' on' : ''}`,
        disabled: !this.values[c],
        'aria-label': `Sélectionner : ${this.options.columnLabels[c]}`,
        onclick: () => { this.selected = c; this.render(); },
      }, h('small', {}, this.options.slotLabels[c]), h('span', {}, this.values[c] ? frenchName(this.values[c]!) : '—'))),
      ...ACCIDENTALS.map(([a, sym, label]) => h('button', {
        class: `acc${sel?.accidental === a ? ' on' : ''}`,
        'aria-label': label,
        disabled: !sel,
        onclick: () => this.setAccidental(a),
      }, sym)),
    );
  }
}
