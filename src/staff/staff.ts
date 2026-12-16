/**
 * Custom SVG treble-clef staff with tap/drag-to-place notes.
 *
 * Positions are diatonic indexes (see music/notes.ts): E4 (bottom line) = 30,
 * F5 (top line) = 38. The staff has one column per note (1 or 2): touching
 * a column edits that note. While the finger is
 * down a ghost note follows it, with its name; lifting the finger places it.
 */

import { type Note, diatonicIndex, frenchName, noteFromDiatonic } from '../music/notes';
import * as glyphs from './glyphs';

const SVG_NS = 'http://www.w3.org/2000/svg';
const BOTTOM_LINE = 30; // E4
const TOP_LINE = 38; // F5

/** Staff space in viewBox units. */
const S = 26;
const STEP = S / 2;
const WIDTH = 360;
const CLEF_X = 8;
/** Left edge of the note area (the clef is on the left of it). */
const AREA_X = 95;
const PAD_TOP = 40;
const PAD_BOTTOM = 46;
const GLYPH_SCALE = S / glyphs.STAFF_SPACE_UNITS;
const NOTEHEAD_W = 425 * GLYPH_SCALE;

export type NoteStyle = 'placed' | 'selected' | 'correct' | 'wrong' | 'answer';

export interface StaffNote {
  note: Note;
  column: number;
  style: NoteStyle;
  /** Horizontal shift, to show a correction next to a wrong note. */
  dx?: number;
}

export interface StaffOptions {
  low: number;
  high: number;
  /** Number of note columns (1 or 2). Default 2. */
  columns?: 1 | 2;
  /** Labels under the columns. */
  columnLabels?: string[];
  /** Called when the user lifts the finger on a position. */
  onPlace?: (column: number, diatonic: number) => void;
}

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

export class StaffView {
  readonly svg: SVGSVGElement;
  private top = 0;
  private bottom = 0;
  private notesLayer: SVGGElement;
  private ghostLayer: SVGGElement;
  private notes: StaffNote[] = [];
  private interactive = true;
  private dragColumn: number | null = null;
  private dragPos: number | null = null;

  constructor(parent: HTMLElement, private options: StaffOptions) {
    this.svg = el('svg', { class: 'staff', role: 'img', 'aria-label': 'Portée en clé de sol' });
    this.notesLayer = el('g');
    this.ghostLayer = el('g', { class: 'ghost' });
    parent.appendChild(this.svg);
    this.svg.addEventListener('pointerdown', this.onDown);
    this.svg.addEventListener('pointermove', this.onMove);
    this.svg.addEventListener('pointerup', this.onUp);
    this.svg.addEventListener('pointercancel', this.onCancel);
    this.setRange(options.low, options.high);
  }

  /** Set the displayed range (diatonic indexes); the five lines are always shown. */
  setRange(low: number, high: number): void {
    this.bottom = Math.min(low - 1, BOTTOM_LINE - 1);
    this.top = Math.max(high + 1, TOP_LINE + 1);
    this.drawStatic();
    this.drawNotes();
  }

  setNotes(notes: StaffNote[]): void {
    this.notes = notes;
    this.drawNotes();
  }

  setInteractive(on: boolean): void {
    this.interactive = on;
    this.svg.classList.toggle('locked', !on);
    if (!on) this.clearGhost();
  }

  private get columns(): number {
    return this.options.columns ?? 2;
  }

  /** Horizontal bounds [x0, x1] of a column's touch area. */
  private bounds(c: number): [number, number] {
    const w = (WIDTH - AREA_X) / this.columns;
    return [AREA_X + c * w, AREA_X + (c + 1) * w];
  }

  /** Where a column's notes are drawn (a bit right of center, to leave room for accidentals). */
  private colX(c: number): number {
    const [x0, x1] = this.bounds(c);
    return (x0 + x1) / 2 + 5;
  }

  private y(d: number): number {
    return PAD_TOP + (this.top - d) * STEP;
  }

  private drawStatic(): void {
    const height = PAD_TOP + (this.top - this.bottom) * STEP + PAD_BOTTOM;
    this.svg.setAttribute('viewBox', `0 0 ${WIDTH} ${height}`);
    this.svg.dataset.top = String(this.top); // used by the screenshot script
    this.svg.replaceChildren();
    // Column backgrounds (touch areas), behind everything.
    for (let c = 0; c < this.columns; c++) {
      const [x0, x1] = this.bounds(c);
      this.svg.appendChild(el('rect', { class: `column column-${c}`, x: x0, y: 0, width: x1 - x0, height }));
      const label = el('text', { class: 'column-label', x: this.colX(c), y: height - 4, 'text-anchor': 'middle' });
      label.textContent = this.options.columnLabels?.[c] ?? '';
      this.svg.appendChild(label);
    }
    for (let d = BOTTOM_LINE; d <= TOP_LINE; d += 2) {
      this.svg.appendChild(el('line', { class: 'staff-line', x1: 4, x2: WIDTH - 4, y1: this.y(d), y2: this.y(d) }));
    }
    this.svg.appendChild(el('line', { class: 'staff-line', x1: WIDTH - 4, x2: WIDTH - 4, y1: this.y(TOP_LINE), y2: this.y(BOTTOM_LINE) }));
    // Treble clef: glyph origin is on the G4 line (diatonic 32).
    this.svg.appendChild(el('path', {
      class: 'clef', d: glyphs.gClef,
      transform: `translate(${CLEF_X} ${this.y(32)}) scale(${GLYPH_SCALE})`,
    }));
    this.svg.appendChild(this.notesLayer);
    this.svg.appendChild(this.ghostLayer);
  }

  private drawNoteGroup(note: Note, x: number, cls: string): SVGGElement {
    const g = el('g', { class: cls });
    const d = diatonicIndex(note);
    const y = this.y(d);
    // Ledger lines.
    const lw = NOTEHEAD_W * 0.85;
    for (let l = BOTTOM_LINE - 2; l >= d; l -= 2) {
      g.appendChild(el('line', { class: 'ledger', x1: x - lw, x2: x + lw, y1: this.y(l), y2: this.y(l) }));
    }
    for (let l = TOP_LINE + 2; l <= d; l += 2) {
      g.appendChild(el('line', { class: 'ledger', x1: x - lw, x2: x + lw, y1: this.y(l), y2: this.y(l) }));
    }
    g.appendChild(el('path', {
      class: 'notehead', d: glyphs.noteheadBlack,
      transform: `translate(${x - NOTEHEAD_W / 2} ${y}) scale(${GLYPH_SCALE})`,
    }));
    if (note.accidental !== 0) {
      const glyph = note.accidental === 1 ? glyphs.accidentalSharp : glyphs.accidentalFlat;
      const w = (note.accidental === 1 ? 359 : 325) * GLYPH_SCALE;
      g.appendChild(el('path', {
        class: 'accidental', d: glyph,
        transform: `translate(${x - NOTEHEAD_W / 2 - w - 5} ${y}) scale(${GLYPH_SCALE})`,
      }));
    }
    return g;
  }

  private drawNotes(): void {
    this.notesLayer.replaceChildren();
    for (const n of this.notes) {
      this.notesLayer.appendChild(this.drawNoteGroup(n.note, this.colX(n.column) + (n.dx ?? 0), `note ${n.style}`));
    }
  }

  private clearGhost(): void {
    this.ghostLayer.replaceChildren();
    this.dragColumn = null;
    this.dragPos = null;
  }

  private drawGhost(): void {
    this.ghostLayer.replaceChildren();
    if (this.dragColumn === null || this.dragPos === null) return;
    const c = this.dragColumn;
    const y = this.y(this.dragPos);
    const [x0, x1] = this.bounds(c);
    this.ghostLayer.appendChild(el('rect', { class: 'ghost-band', x: x0, y: y - STEP / 2, width: x1 - x0, height: STEP }));
    const existing = this.notes.find((n) => n.column === c);
    const ghostNote = noteFromDiatonic(this.dragPos, existing?.note.accidental ?? 0);
    this.ghostLayer.appendChild(this.drawNoteGroup(ghostNote, this.colX(c), 'note ghost-note'));
    const label = el('text', { class: 'ghost-label', x: this.colX(c), y: Math.max(22, Math.min(y - 22, this.y(this.top) + 14)), 'text-anchor': 'middle' });
    label.textContent = frenchName(ghostNote);
    this.ghostLayer.appendChild(label);
  }

  private toLocal(ev: PointerEvent): { x: number; y: number } {
    const pt = this.svg.createSVGPoint();
    pt.x = ev.clientX;
    pt.y = ev.clientY;
    const ctm = this.svg.getScreenCTM();
    const p = ctm ? pt.matrixTransform(ctm.inverse()) : pt;
    return { x: p.x, y: p.y };
  }

  private posAt(y: number): number {
    const d = Math.round(this.top - (y - PAD_TOP) / STEP);
    return Math.max(this.bottom, Math.min(this.top, d));
  }

  private onDown = (ev: PointerEvent): void => {
    if (!this.interactive) return;
    const p = this.toLocal(ev);
    if (p.x < AREA_X) return; // clef area
    ev.preventDefault();
    this.svg.setPointerCapture(ev.pointerId);
    this.dragColumn = Math.min(this.columns - 1, Math.floor(((p.x - AREA_X) / (WIDTH - AREA_X)) * this.columns));
    this.dragPos = this.posAt(p.y);
    this.drawGhost();
  };

  private onMove = (ev: PointerEvent): void => {
    if (this.dragColumn === null) return;
    const pos = this.posAt(this.toLocal(ev).y);
    if (pos !== this.dragPos) {
      this.dragPos = pos;
      this.drawGhost();
    }
  };

  private onUp = (): void => {
    if (this.dragColumn === null || this.dragPos === null) return;
    const c = this.dragColumn;
    const pos = this.dragPos;
    this.clearGhost();
    this.options.onPlace?.(c, pos);
  };

  private onCancel = (): void => this.clearGhost();
}
