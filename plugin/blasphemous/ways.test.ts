import { describe, expect, it } from 'vitest';
import type { GameCell } from './cell-map.js';
import { cellId } from './explored.js';
import { Ways } from './ways.js';

const [UP, DOWN, LEFT, RIGHT] = [0, 1, 2, 3];
const cell = (
    [column, row]: [number, number],
    room: string,
    { walls = [], doors = [] }: { walls?: number[]; doors?: number[] } = {},
): GameCell => ({
    column,
    row,
    room,
    hasPrieDieu: false,
    world: { x: 0, y: 0, w: 1, h: 1 },
    walls: [0, 1, 2, 3].map(side => walls.includes(side)),
    doors: [0, 1, 2, 3].map(side => doors.includes(side)),
});
const hiddenOf = (cells: GameCell[]) => {
    const ways = new Ways(cells);
    return cells.filter(c => ways.isHidden(c)).map(cellId);
};

describe('a hidden cell of the game’s map (BLAS-21)', () => {
    it.each<[string, Parameters<typeof cell>[2], Parameters<typeof cell>[2], boolean]>([
        ['a door on both sides', { doors: [RIGHT] }, { doors: [LEFT] }, false],
        ['a door on one side only', { doors: [RIGHT] }, {}, true],
        ['a door on the other only', {}, { doors: [LEFT] }, true],
        ['a wall', { walls: [RIGHT] }, { walls: [LEFT] }, true],
        ['nothing between two rooms', {}, {}, true],
        ['doors that don’t face each other', { doors: [UP] }, { doors: [UP] }, true],
    ])('between two rooms, by %s', (_, a, b, isHidden) => {
        const cells = [cell([0, 0], 'A'), cell([1, 0], 'A', a), cell([2, 0], 'B', b)];
        expect(hiddenOf(cells)).toEqual(isHidden ? ['c2_0'] : []);
    });

    it('is walled off inside its own room, up as down', () => {
        const under = (walls: number[], over: number[]) =>
            hiddenOf([
                cell([0, 1], 'A', { walls: over }),
                cell([1, 1], 'A'),
                cell([0, 0], 'A', { walls }),
            ]);
        expect(under([], [])).toEqual([]);
        expect(under([UP], [])).toEqual(['c0_0']);
        expect(under([], [DOWN])).toEqual(['c0_0']);
    });
});

describe('what shows that a way is there (BLAS-22)', () => {
    /* C over B, a floor between them, and a way round from one to the other through A */
    const cells = [
        cell([0, 1], 'A', { doors: [UP, RIGHT] }),
        cell([1, 1], 'B', { doors: [LEFT] }),
        cell([0, 2], 'C', { doors: [DOWN] }),
        cell([1, 2], 'C', { walls: [DOWN] }),
        cell([9, 9], 'Z'),
        cell([8, 9], 'Z', { walls: [RIGHT] }),
    ];
    const ways = new Ways(cells);
    const proof = (column: number, row: number, toRoom: string) =>
        ways.provenBy({ column, row }, toRoom).map(cells => cells.map(cellId));

    it('is nothing for a door open from the start', () => {
        expect(proof(0, 1, 'B')).toEqual([]);
    });

    it('is having been on the other side of a floor, though both rooms are open', () => {
        expect(hiddenOf(cells)).toEqual(['c9_9', 'c8_9']);
        expect(proof(1, 2, 'B')).toEqual([['c1_1']]);
    });

    it('is having been in a hidden room a bridge or a lift leads to, or leaves from', () => {
        /* any one cell of that room will do */
        expect(proof(0, 1, 'Z')).toEqual([['c9_9', 'c8_9']]);
        expect(proof(9, 9, 'A')).toEqual([['c9_9']]);
    });

    it('is nothing for a lift to a room that is open', () => {
        expect(proof(0, 2, 'B')).toEqual([]);
    });
});
