import { guard, type Condition } from '@mabelguide/sdk';
import type { MapCell } from './cell-map.js';

/*
 * The cells the game's own map shows, as one bit for each place on its grid: the running game sets
 * them (running.ts), and the map draws a cell by its bit at the spoiler levels that hold back.
 */

export const EXPLORED_SET = 'explored';
/* the grid is 90 by 60 or so; a bit a place, in the state's 8 KB a set */
const COLUMNS = 128;
const ROWS = 128;
/** How many places the grid has. */
export const PLACES = COLUMNS * ROWS;

/** A place on the game's grid. */
export type Place = Pick<MapCell, 'column' | 'row'>;

export const isOnGrid = ({ column, row }: Place): boolean =>
    Number.isInteger(column) &&
    Number.isInteger(row) &&
    column >= 0 &&
    column < COLUMNS &&
    row >= 0 &&
    row < ROWS;

export function bitOf(place: Place): number {
    guard(isOnGrid(place), () => `a cell at ${place.column},${place.row}, off the grid`);
    return place.row * COLUMNS + place.column;
}

export const cellId = ({ column, row }: Place): string => `c${column}_${row}`;

export function isExplored(place: Place): Condition {
    const bit = bitOf(place);
    return { bit: { set: EXPLORED_SET, index: bit >> 3, mask: 1 << (bit & 7) } };
}

/** As many bytes as `bits` take, with these ones set. */
export function setBits(bits: number, on: Iterable<number>): number[] {
    const bytes = new Array<number>(Math.ceil(bits / 8)).fill(0);
    for (const bit of on) bytes[bit >> 3] = (bytes[bit >> 3] ?? 0) | (1 << (bit & 7));
    return bytes;
}

export const exploredSet = (places: readonly Place[]): number[] =>
    setBits(PLACES, places.map(bitOf));
