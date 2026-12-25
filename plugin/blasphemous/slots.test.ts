import { describe, expect, it } from 'vitest';
import type { MapCell, Rect } from './cell-map.js';
import { onMap, placeOnMap, slotsByRoom } from './slots.js';

const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
const cell = (column: number, row: number, world: Rect, room = 'D31Z01S01'): MapCell => ({
    column,
    row,
    room,
    hasPrieDieu: false,
    world,
});
const slotsOf = (...cells: MapCell[]) => slotsByRoom(cells).get('D31Z01S01') ?? [];
const fromAt = (cells: MapCell[], column: number) =>
    slotsOf(...cells).find(s => s.cell.column === column)?.from;

describe('where a cell goes (BLAS-03)', () => {
    it('is its own place on the grid, one screen of it, wherever its room stands', () => {
        const [slot] = slotsOf(cell(3, 2, rect(500, -70, 20, 11)));
        expect(slot?.to).toEqual(rect(60, 22, 20, 11));
        expect(slot && onMap(slot, [505, -69])).toEqual([65, 23]);
    });

    it('squeezes a room bigger than its cell into it', () => {
        const [slot] = slotsOf(cell(0, 0, rect(100, 0, 40, 22)));
        expect(slot && onMap(slot, [120, 11])).toEqual([10, 5.5]);
    });

    it.each([
        ['the left', rect(0, 0, 10, 11), rect(10, 0, 20, 11)],
        ['the right', rect(20, 0, 10, 11), rect(0, 0, 20, 11)],
        ['the bottom', rect(0, 0, 30, 4), rect(0, 4, 30, 7)],
        ['the top', rect(0, 7, 30, 4), rect(0, 0, 30, 7)],
        /* not a whole side: what is left would be no rectangle */
        ['a corner', rect(0, 0, 10, 5), rect(0, 0, 30, 11)],
        ['nothing', rect(50, 0, 10, 5), rect(0, 0, 30, 11)],
    ])('leaves %s of a stretch two cells claim to the smaller', (_, small, left) => {
        expect(fromAt([cell(0, 0, rect(0, 0, 30, 11)), cell(1, 0, small)], 0)).toEqual(left);
        expect(fromAt([cell(0, 0, rect(0, 0, 30, 11)), cell(1, 0, small)], 1)).toEqual(small);
    });

    it('keeps the rooms apart, though their worlds overlap', () => {
        const slots = slotsByRoom([
            cell(0, 0, rect(0, 0, 20, 11)),
            cell(1, 0, rect(0, 0, 10, 11), 'D31Z01S02'),
        ]);
        expect(slots.get('D31Z01S01')?.[0]?.from).toEqual(rect(0, 0, 20, 11));
    });
});

describe('placeOnMap', () => {
    const slots = slotsOf(cell(0, 0, rect(0, 0, 20, 11)), cell(9, 0, rect(20, 0, 20, 11)));

    it('takes the cell a point is in', () => {
        expect(placeOnMap(slots, [25, 3])).toMatchObject({ at: [185, 3], off: 0 });
    });

    it('holds a point past the edge at it, and says how far off it was', () => {
        expect(placeOnMap(slots, [43, 15])).toMatchObject({ at: [200, 11], off: 5 });
    });
});
