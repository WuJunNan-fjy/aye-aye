// Aye adaptation: excludes catalogue entries and renderers outside Circle and Mochi.
import type { FamilyArt } from './art.js';

export const ROUND: FamilyArt<'round'> = {
  mochi: {
    body: 'M50 26C74 26 88 44 88 63C88 80 73 88 50 88C27 88 12 80 12 63C12 44 26 26 50 26Z',
    face: [50, 60],
  },
  circle: {
    body: 'M14 52A36 36 0 1 1 86 52A36 36 0 1 1 14 52Z',
    face: [50, 54],
  },
};
