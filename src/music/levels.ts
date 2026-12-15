/** Preset difficulty levels: each one is a set of allowed intervals. */

import type { IntervalId } from './intervals';

export interface Level {
  id: string;
  label: string;
  intervals: IntervalId[];
}

export const PRESET_LEVELS: readonly Level[] = [
  { id: 'seconds', label: 'Secondes (2m, 2M)', intervals: ['m2', 'M2'] },
  { id: 'thirds', label: 'Tierces (3m, 3M)', intervals: ['m3', 'M3'] },
  { id: 'seconds-thirds', label: 'Secondes et tierces', intervals: ['m2', 'M2', 'm3', 'M3'] },
  { id: 'fourth-fifth', label: 'Quarte et quinte justes', intervals: ['P4', 'P5'] },
  { id: 'fifth-octave', label: 'Quinte juste et octave', intervals: ['P5', 'P8'] },
  { id: 'sixths-sevenths', label: 'Sixtes et septièmes', intervals: ['m6', 'M6', 'm7', 'M7'] },
  {
    id: 'all',
    label: 'Tous les intervalles',
    intervals: ['m2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'],
  },
];

export const CUSTOM_LEVEL_ID = 'custom';
