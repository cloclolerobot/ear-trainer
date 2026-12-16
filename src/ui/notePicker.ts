/**
 * Choosing one or two notes on a staff: the staff widget plus a bar to select which
 * note is being edited and its accidental (♭ ♮ ♯). Used to answer questions
 * and to set the session range: the app never asks to type or pick a note name.
 */

import { type Accidental, type Note, frenchName, noteFromDiatonic } from '../music';
import { StaffView, type StaffNote } from '../staff/staff';
import { h } from './dom';

/** One entry per staff column; null = not placed yet. */
export type NoteValues = (Note | null)[];

export interface NotePickerOptions {
  /** Displayed range, as diatonic indexes. */
  low: number;
  high: number;
  /** One label per column (1 or 2 columns). */
  columnLabels: string[];
  /** Short names for the selection buttons, e.g. ['1re', '2e']. */
  slotLabels: string[];
  values?: NoteValues;
  onChange?: (values: NoteValues) => void;
}

const ACCIDENTALS: [Accidental, string, string][] = [[-1, '♭', 'Bémol'], [0, '♮', 'Bécarre'], [1, '♯', 'Dièse']];

export class NotePicker {
  readonly el: HTMLElement;
  values: NoteValues;
  selected = 0;
  private staff: StaffView;
  private bar: HTMLElement;
  private locked = false;

  constructor(private options: NotePickerOptions) {
    this.values = options.values ?? this.empty();
    const staffBox = h('div', { class: 'staff-box' });
    this.bar = h('div', { class: `acc-bar slots-${options.columnLabels.length}` });
    this.el = h('div', { class: 'note-picker' }, staffBox, this.bar);
    this.staff = new StaffView(staffBox, {
      low: options.low,
      high: options.high,
      columns: options.columnLabels.length as 1 | 2,
      columnLabels: options.columnLabels,
      onPlace: (column, d) => {
        this.values[column] = noteFromDiatonic(d, this.values[column]?.accidental ?? 0);
        this.selected = column;
        this.changed();
      },
    });
    this.render();
  }

  private empty(): NoteValues {
    return this.options.columnLabels.map(() => null);
  }

  /** Reset to new values (unlocks the picker). */
  reset(values?: NoteValues): void {
    this.values = values ?? this.empty();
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
    return this.values.every((v) => v !== null);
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
    const multi = this.values.length > 1;
    this.staff.setNotes(this.values.flatMap((note, c) =>
      note ? [{ note, column: c, style: multi && c === this.selected ? 'selected' : 'placed' } as StaffNote] : []));
    const sel = this.values[this.selected];
    this.bar.replaceChildren(
      ...this.values.map((_, c) => h('button', {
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
