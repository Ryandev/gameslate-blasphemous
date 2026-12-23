import { describe, expect, it } from 'vitest';
import type { Point } from '../unity/scene.js';
import { pinAtDoors } from './off-map.js';
import type { RoomContents, RoomShape, RoomThing, ShapeKind } from './rooms.js';
import { corners } from './shapes.js';

const door = (name: string, at: Point, toRoom = '', toDoor = '') => ({ name, at, toRoom, toDoor });
const thing = (id: string, x: number): RoomThing => ({ kind: 'cherub', id, at: [x, 0] });
const post = (kind: ShapeKind, x: number): RoomShape => ({
    kind,
    points: corners({ x, y: 0, w: 1, h: 9 }),
});

/* a cellar from 0 to 100, a door at each end, each from another room of the map */
const OUTSIDE = new Map<string, RoomContents>([
    ['West', { things: [], doors: [door('d', [7, 7], 'Cellar', 'A')] }],
    ['East', { things: [], doors: [door('d', [8, 8], 'Cellar', 'B')] }],
]);
const DOORS = [door('A', [0, 0]), door('B', [100, 0])];

const placed = (things: RoomThing[], shapes: RoomShape[]) => {
    const room = { name: 'Cellar', contents: { things, doors: DOORS }, shapes };
    const { behindDoors, unplaced } = pinAtDoors(room, OUTSIDE);
    return {
        at: behindDoors.map(b => [b.thing.id, b.room, b.thing.at]),
        unplaced: unplaced.map(t => t.id),
    };
};

describe('a thing in a room off the map (BLAS-06)', () => {
    it('is pinned at the nearer of the doors that lead to it', () => {
        expect(placed([thing('near A', 20), thing('near B', 80)], [])).toEqual({
            at: [
                ['near A', 'West', [7, 7]],
                ['near B', 'East', [8, 8]],
            ],
            unplaced: [],
        });
    });

    it('is pinned at the further door when a wall shuts off the nearer', () => {
        expect(placed([thing('x', 20)], [post('solid', 10)]).at).toEqual([['x', 'East', [8, 8]]]);
    });

    it('has no certain place with a wall on either side', () => {
        const walls = [post('solid', 10), post('solid', 50)];
        expect(placed([thing('x', 20)], walls)).toEqual({ at: [], unplaced: ['x'] });
    });

    it('is reached past a platform or a ladder, which stop nobody', () => {
        const open = [post('platform', 10), post('ladder', 12)];
        expect(placed([thing('x', 20)], open).at).toEqual([['x', 'West', [7, 7]]]);
    });
});
