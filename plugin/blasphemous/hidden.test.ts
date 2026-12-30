import { evaluate, type GameState, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { box, script } from '../unity/game.fixtures.js';
import { UnityGame } from '../unity/game-files.js';
import { COVERED_SET, coveredSet } from './covered.js';
import { cellId, EXPLORED_SET, exploredSet, type Place } from './explored.js';
import { buildWorldMap, REGION_COLOURS } from './map.js';
import { CELLS, door, fakeWorld, item, MILL_EAST, MILL_WEST, PLATFORM, ROOMS, SOLID, WEIR } from './world.fixtures.js';
import { readWorld } from './world.js';

/*
 * The made-up world with secrets in it: the last cell of the weir is walled off, with the only way
 * to a region of one room, the crypt, and a closet in the weir stands behind a wall to break.
 */

const CRYPT = 'D33Z01S01';
const WALLED: Place = { column: 7, row: 6 };
const IN_CRYPT: Place = { column: 8, row: 6 };
const RIGHT = 3;

const cells = [
    ...CELLS.map(c => (c.column === 6 && c.row === 6 ? { ...c, walls: [RIGHT] } : c)),
    { ...IN_CRYPT, room: CRYPT, world: [0, 0, 20, 11] as const },
];
const closetWall = {
    components: [script('Tools.Level.Actionables.BreakableWall')],
    children: [
        {
            components: [script('Tools.Level.Actionables.HiddenArea')],
            children: [{ at: [115.5, -5.5] as const, layer: SOLID, components: [box([1, 5])] }],
        },
    ],
};
const rooms = {
    ...ROOMS,
    [WEIR]: [
        [
            { at: [105, 1], layer: SOLID, components: [box([10, 2])] },
            /* the closet's roof and floor; the edge of the room is its back */
            { at: [117.5, -2.5], layer: SOLID, components: [box([5, 1])] },
            { at: [117.5, -8.5], layer: SOLID, components: [box([5, 1])] },
        ],
        [
            closetWall,
            { at: [110, 13], components: [door('N', MILL_WEST, 'ToWeir')] },
            { at: [118, -7], components: [item(4, 'CO05')] },
            { at: [118, -4.5], layer: PLATFORM, components: [box([2, 0.5])] },
            { at: [107, -4.5], layer: PLATFORM, components: [box([2, 0.5])] },
            { at: [105, -7], components: [item(4, 'CO06')] },
            { at: [150, -20], components: [item(4, 'CO07')] },
            { at: [161, -20], components: [door('E', CRYPT, 'W')] },
        ],
    ],
    [CRYPT]: [
        [{ at: [10, 1], layer: SOLID, components: [box([20, 2])] }],
        [
            { at: [10, 3], components: [item(4, 'CO08')] },
            { at: [-1, 3], components: [door('W', WEIR, 'E')] },
        ],
    ],
} satisfies typeof ROOMS;

const built = buildWorldMap(readWorld(new UnityGame(fakeWorld(cells, rooms).build())));
const layers = built.location.map?.layers ?? [];
const allPins = layers.flatMap(l => l.landmarks);

const playing = (explored: Place[], found: string[]): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId: 'cvstodia',
    position: null,
    objectives: {},
    flags: {},
    flagSets: {
        [COVERED_SET]: coveredSet(explored, found),
        [EXPLORED_SET]: exploredSet(explored),
    },
});
const isThere = ({ hiddenWhen }: MapLandmark, state: GameState) =>
    hiddenWhen === undefined || evaluate(hiddenWhen, state) !== 'met';
const pinsThen = (explored: Place[], found: string[] = []) =>
    allPins
        .filter(p => /^CO0|^exit_D3[23]/.test(p.id) && isThere(p, playing(explored, found)))
        .map(p => p.id)
        .sort();

const EVERY_OPEN_CELL = CELLS.filter(c => cellId(c) !== cellId(WALLED));

describe('a hidden place', () => {
    it('is not drawn, on any map (BLAS-21)', () => {
        for (const { id, drawing } of built.drawings) {
            const drawn = drawing.layers.flatMap(l => (l.fill ? (l.cells ?? []) : []));
            expect(drawn, id).not.toContain(cellId(WALLED));
            expect(drawn, id).not.toContain(cellId(IN_CRYPT));
        }
        /* nor does the fog say it is there: its shape is one nobody sees */
        const weirLayers = built.drawings.find(d => d.id === 'd32z04')?.drawing.layers ?? [];
        const unseen = weirLayers.filter(l => l.cells?.includes(cellId(WALLED)));
        expect(unseen.map(l => [l.fill, l.stroke])).toEqual([[undefined, undefined]]);
        /* the rest of its room is */
        expect(weirLayers[0]?.cells).toEqual(['c5_8', 'c5_7', 'c5_6', 'c6_6']);
    });

    it('is known by its cell of the game’s map (BLAS-21)', () => {
        const when = layers.find(l => l.id === 'd32z04')?.exploredWhen?.[cellId(WALLED)];
        if (!when) throw new Error('nothing holds it back');
        expect(evaluate(when, playing(EVERY_OPEN_CELL, []))).toBe('unmet');
        expect(evaluate(when, playing([WALLED], []))).toBe('met');
    });

    it('has no name on the whole map when it is all of a region (BLAS-22)', () => {
        const names = layers.find(l => l.id === 'whole-map')?.placeNames?.map(n => n.label);
        expect(names).toEqual(['Abbey', 'Windmill']);
    });

    it('has no pin, nor the way to it, until it has been to (BLAS-22)', () => {
        const open = ['CO06', `exit_${WEIR}_0`];
        expect(pinsThen(EVERY_OPEN_CELL)).toEqual(open);
        expect(pinsThen([...EVERY_OPEN_CELL, WALLED])).toEqual([...open, 'CO07'].sort());
        expect(pinsThen([WALLED, IN_CRYPT])).toEqual(
            [...open, 'CO07', 'CO08', `exit_${WEIR}_1`, `exit_${CRYPT}_0`].sort(),
        );
    });
});

describe('a hidden place inside a room', () => {
    /* the corners of the weir's rock in the cell the closet is in, in the room's world */
    const boxes = (fill: string) => {
        const { affine } = layers.find(l => l.id === 'd32z04') ?? { affine: [] };
        const [sx = 1, , dx = 0, , sy = 1, dy = 0] = affine;
        const rock = built.drawings
            .find(d => d.id === 'd32z04')
            ?.drawing.layers.find(l => l.fill === fill);
        const path = rock?.paths[rock.cells?.indexOf('c5_7') ?? -1] ?? '';
        return path.split('Z').filter(Boolean).map(shape => {
            const points = shape.slice(1).split('L').map(p => p.split(' ').map(Number));
            const xs = points.map(([u = NaN]) => (u - dx) / sx);
            const ys = points.map(([, v = NaN]) => (v - dy) / sy - 77 - 11);
            return [xs, ys].map(all => [Math.min(...all), Math.max(...all)]);
        });
    };
    const isRock = (x: number, y: number) =>
        boxes(REGION_COLOURS.solid).some(
            ([[x0 = 0, x1 = 0] = [], [y0 = 0, y1 = 0] = []]) => x > x0 && x < x1 && y > y0 && y < y1,
        );

    it('is drawn as the rock round it, and so is what covers it (BLAS-21)', () => {
        /* the made-up closet, the wall before it, then the open room */
        expect([isRock(118, -5.5), isRock(115.5, -5.5), isRock(110, -5.5)]).toEqual([true, true, false]);
    });

    it('shows no ledge through the rock (BLAS-21)', () => {
        const ledges = boxes(REGION_COLOURS.platform);
        expect(ledges).toHaveLength(1);
        expect(ledges[0]?.[0]?.[0]).toBeCloseTo(106, 1);
    });

    it('has no pin until what is in it is found (BLAS-22)', () => {
        expect(pinsThen(EVERY_OPEN_CELL)).not.toContain('CO05');
        expect(pinsThen(EVERY_OPEN_CELL, ['CO05'])).toContain('CO05');
    });
});

/*
 * The mill's west room again, with a floor to break over a way down to the weir, a wall to break
 * into another room of Abbey, and a lift from next door to the crypt. The weir is open the other way round.
 */
describe('a way to open in a room that is open', () => {
    const NAVE = 'D32Z04S02';
    const [DOWN, LEFT] = [1, 2];
    const opened = [
        { column: 5, row: 9, room: MILL_WEST, world: [0, 0, 20, 11], walls: [DOWN, LEFT] },
        { column: 6, row: 9, room: MILL_EAST, world: [100, 0, 20, 11] },
        { column: 5, row: 8, room: WEIR, world: [100, 0, 20, 11] },
        { column: 6, row: 8, room: WEIR, world: [120, 0, 20, 11] },
        { column: 4, row: 9, room: NAVE, world: [0, 0, 20, 11] },
        { column: 20, row: 20, room: CRYPT, world: [0, 0, 20, 11] },
        { column: 21, row: 20, room: CRYPT, world: [20, 0, 20, 11] },
    ] as const;
    const floor = {
        components: [script('Tools.Level.Actionables.BreakableWall')],
        children: [{ at: [10, 4] as const, layer: SOLID, components: [box([20, 1])] }],
    };
    const made = fakeWorld(opened, {
        [MILL_WEST]: [
            [],
            [
                floor,
                { at: [10, 2], components: [item(4, 'CO05')] },
                { at: [10, 7], components: [item(4, 'CO06')] },
                { at: [21, 7], components: [door('E', MILL_EAST, 'W')] },
                { at: [6, 0], components: [door('Down', WEIR, 'Up')] },
                { at: [1, 1], components: [door('W', NAVE, 'E')] },
            ],
        ],
        [MILL_EAST]: [
            [],
            [
                { at: [99, 7], components: [door('W', MILL_WEST, 'E')] },
                { at: [110, 0], components: [door('Down', WEIR, 'Up2')] },
                { at: [110, 5], components: [door('Lift', CRYPT, 'Lift')] },
            ],
        ],
        [WEIR]: [[], []],
        [NAVE]: [[], []],
        [CRYPT]: [[], []],
    });
    const map = buildWorldMap(readWorld(new UnityGame(made.build()))).location.map;
    const pins = map?.layers.flatMap(l => l.landmarks) ?? [];
    const there = (columns: number[], found: string[] = []) => {
        const been = opened.filter(c => columns.includes(c.column));
        return pins.filter(p => isThere(p, playing(been, found))).map(p => p.id);
    };

    it('leads nobody into what its cover closes: that is hidden until found (BLAS-21, BLAS-22)', () => {
        expect(there([])).toContain('CO06');
        expect(there([])).not.toContain('CO05');
        expect(there([], ['CO05'])).toContain('CO05');
    });

    it('is pinned by what shows it, though another way to the same region is beside it (BLAS-22)', () => {
        const [down, side] = [`exit_${MILL_WEST}_1`, `exit_${MILL_WEST}_2`];
        const ways = (columns: number[]) => there(columns).filter(id => id === down || id === side);
        expect(ways([])).toEqual([]);
        expect(ways([5]).sort()).toEqual([down]);
        expect(ways([4])).toEqual([side]);
    });

    it('is pinned once any part of the hidden room it leads to has been to (BLAS-22)', () => {
        const lift = `exit_${MILL_EAST}_2`;
        expect(there([5, 6])).not.toContain(lift);
        expect(there([20])).toContain(lift);
        expect(there([21])).toContain(lift);
    });
});
