import { guard, type Condition } from '@gameslate/sdk';
import type { MapCell } from './cell-map.js';

/*
 * The cells the game's own map shows, as one bit for each place on its grid: the running game sets
 * them (running.ts), and the map draws a cell by its bit at the spoiler levels that hold back.
 */

export const EXPLORED_SET = 'explored';
/* the grid is 90 by 60 or so; a bit a place, in the state's 8 KB a set */
const COLUMNS = 128;
const ROWS = 128;
export const EXPLORED_BYTES = (COLUMNS * ROWS) / 8;

type Place = Pick<MapCell, 'column' | 'row'>;

export const isOnGrid = ({ column, row }: Place): boolean =>
    Number.isInteger(column) &&
    Number.isInteger(row) &&
    column >= 0 &&
    column < COLUMNS &&
    row >= 0 &&
    row < ROWS;

function bitOf(place: Place): { index: number; mask: number } {
    guard(isOnGrid(place), () => `a cell at ${place.column},${place.row}, off the grid`);
    const bit = place.row * COLUMNS + place.column;
    return { index: bit >> 3, mask: 1 << (bit & 7) };
}

export const cellId = ({ column, row }: Place): string => `c${column}_${row}`;

export const isExplored = (place: Place): Condition => ({
    bit: { set: EXPLORED_SET, ...bitOf(place) },
});

export function exploredSet(places: Iterable<Place>): number[] {
    const bytes = new Array<number>(EXPLORED_BYTES).fill(0);
    for (const place of places) {
        const { index, mask } = bitOf(place);
        bytes[index] = (bytes[index] ?? 0) | mask;
    }
    return bytes;
}
