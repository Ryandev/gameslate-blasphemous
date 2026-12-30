import { isPinFindable, isValidAssetOutput, LocationMetaSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { UnityGame } from '../unity/game-files.js';
import { GATES } from './gates.js';
import { buildWorldMap, REGION_COLOURS, type WorldMap } from './map.js';
import { readWorld } from './world.js';
import { CELLS, door, fakeWorld, MILL_WEST, ROOMS, WEIR } from './world.fixtures.js';

const playing: GameState = {
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId: 'cvstodia',
    position: null,
    objectives: {},
    flags: {},
};
const world = () => readWorld(new UnityGame(fakeWorld().build()));
const built = buildWorldMap(world());
const layerOf = (map: WorldMap, id: string) => {
    const layer = map.location.map?.layers.find(l => l.id === id);
    if (!layer) throw new Error(`no layer ${id}`);
    return layer;
};
const pinsOf = (id: string) =>
    layerOf(built, id).landmarks.filter(p => p.kind !== 'calibration');
const pathsOf = (id: string, colour: string) =>
    built.drawings
        .find(d => d.id === id)
        ?.drawing.layers.find(l => l.fill === colour)?.paths ?? [];

/* a path's corners, in the map's own units (a screen is 20 by 11) */
function cornersOf(id: string, path: string): number[][] {
    const [sx, , dx, , sy, dy] = layerOf(built, id).affine;
    return path
        .split(/[MLZ]/)
        .filter(p => p !== '')
        .map(p => {
            const [u = NaN, v = NaN] = p.split(' ').map(Number);
            return [Math.round((u - dx) / sx), Math.round((v - dy) / sy)];
        });
}

describe('the maps', () => {
    it('are the whole world first, then each zone under the game’s name for it (BLAS-04)', () => {
        expect(built.location.map?.layers.map(l => [l.id, l.name, l.rooms])).toEqual([
            ['whole-map', 'Whole map', []],
            ['d32z04', 'Abbey', [3204]],
            ['d31z01', 'Windmill', [3101]],
        ]);
        /* the app shows the lowest first while it knows no place for the player */
        const { priority } = layerOf(built, 'whole-map');
        const others = built.location.map?.layers.filter(l => l.id !== 'whole-map') ?? [];
        expect(others.every(l => l.priority > priority)).toBe(true);
    });

    it('name each region over a cell of its own, the biggest first (BLAS-04)', () => {
        expect(layerOf(built, 'whole-map').placeNames).toEqual([
            { label: 'Abbey', world: [130, 0, 71.5], area: 'region_d32z04' },
            { label: 'Windmill', world: [110, 0, 104.5], area: 'region_d31z01' },
        ]);
    });

    it('are what the core takes', () => {
        expect(LocationMetaSchema.safeParse(built.location).success).toBe(true);
        expect(
            built.drawings.every(d => isValidAssetOutput({ kind: 'floorplan', ...d })),
        ).toBe(true);
        for (const layer of built.location.map?.layers ?? [])
            expect(built.drawings.map(d => `maps/${d.id}.svg`)).toContain(layer.svg);
    });
});

it('each path is in the cell it is held back with (BLAS-12)', () => {
    let paths = 0;
    for (const { id, drawing } of built.drawings)
        for (const layer of drawing.layers) {
            expect(layer.cells).toHaveLength(layer.paths.length);
            layer.paths.forEach((path, i) => {
                const [column = NaN, row = NaN] = (layer.cells?.[i] ?? '').slice(1).split('_').map(Number);
                /* a cell is 20 by 11, and drawn a little over its edge */
                const off = cornersOf(id, path).map(([x = NaN, y = NaN]) =>
                    Math.max(column * 20 - x, x - column * 20 - 20, row * 11 - y, y - row * 11 - 11),
                );
                expect(Math.max(...off), `${id} ${layer.fill} ${i}`).toBeLessThanOrEqual(1);
                paths++;
            });
        }
    expect(paths).toBeGreaterThan(2 * CELLS.length);
});

describe('a room', () => {
    it('is drawn from its colliders, cut to its screen (BLAS-02)', () => {
        const [floor = ''] = pathsOf('d31z01', REGION_COLOURS.solid);
        /* 60 units of floor, of which the room's screen shows 20; the switched-off wall isn't
         * there */
        expect(cornersOf('d31z01', floor).sort()).toEqual(
            [
                [100, 99],
                [100, 101],
                [120, 99],
                [120, 101],
            ].sort(),
        );
        const [platforms = ''] = pathsOf('d31z01', REGION_COLOURS.platform);
        /* the still one, and the one that moves where it starts */
        const lefts = platforms.split('Z').filter(p => p !== '');
        expect(lefts.map(p => cornersOf('d31z01', p)[0]?.[0])).toEqual([102, 114]);
        expect(pathsOf('d31z01', REGION_COLOURS.ladder)).toHaveLength(1);
        /* no gate */
        expect(floor.match(/M/g)).toHaveLength(1);
    });

    it('that is twice its cell is squeezed into it (BLAS-03)', () => {
        const slope = pathsOf('d31z01', REGION_COLOURS.solid)[1] ?? '';
        const xs = cornersOf('d31z01', slope).map(([x]) => x);
        /* 100 to 120 of a room from 100 to 140, in the cell from 120 to 140 */
        expect([Math.min(...xs.map(Number)), Math.max(...xs.map(Number))]).toEqual([120, 130]);
    });
});

describe('the pins', () => {
    const summary = (id: string) =>
        pinsOf(id).map(p => [p.id, p.label, p.category, p.world[0], p.world[2]]);

    it('are the things switched on in each room, where they stand (BLAS-05)', () => {
        expect(summary('d31z01')).toEqual([
            /* the way across the room from the first */
            [`exit_${MILL_WEST}_4`, 'To Abbey', 'exits', 119, 101],
            [`prie_dieu_${MILL_WEST}`, 'Prie Dieu', 'prie_dieus', 117, 101],
            ['RB91', 'Glass Bead', 'items', 105, 101],
            ['CO91', 'Left Shin', 'collectibles', 108, 101],
            /* in the cellar, at the door to it (BLAS-06) */
            ['QI91', 'Wet Rope', 'items', 110, 101],
            ['RE92', 'Old Coin', 'items', 114, 101],
            ['RE91', 'Tin Whistle', 'items', 135, 101],
            ['RE93', 'Bent Nail', 'items', 132.5, 101],
            /* past the room's edge, held at it */
            ['cherub_91', 'Child of Moonlight', 'cherubs', 140, 104],
            /* last, so its name is the first the app finds room for */
            [`exit_${MILL_WEST}_2`, 'To Abbey', 'exits', 101, 101],
        ]);
        expect(summary('d32z04')).toEqual([
            ['exit_D32Z04S01_0', 'To Windmill', 'exits', 110, 99],
        ]);
    });

    it('say what is in a chest, and what is behind a door', () => {
        const context = Object.fromEntries(pinsOf('d31z01').map(p => [p.id, p.context]));
        expect(context['RE91']).toBe('An item to pick up, in a chest.');
        expect(context['RE92']).toBe(
            'An item to pick up, in a chest. Through a door here, in a room the map doesn’t show.',
        );
        /* in the room with the chest, not in it */
        expect(context['RE93']).toBe('An item to pick up.');
        expect(context['RB91']).toBe('An item to pick up.');
        expect(context['CO91']).toBe('A bone for the Ossuary.');
    });

    it('never share a spot, so each can be tapped', () => {
        const spots = pinsOf('d31z01').map(p => p.world.join());
        expect(new Set(spots).size).toBe(spots.length);
    });

    it('are things to find, but for ways out and prie-dieus (BLAS-07)', () => {
        const findable = pinsOf('d31z01').filter(p => isPinFindable(p, [], playing));
        expect(findable.map(p => p.id)).toEqual(['RB91', 'CO91', 'QI91', 'RE92', 'RE91', 'RE93', 'cherub_91']);
        /* what the app does with one (hide it, mark it done by hand) is the core's to test */
    });

    it('leave the whole map to its names', () => {
        expect(pinsOf('whole-map')).toEqual([]);
    });

    it('never point at a place that can’t be shown (BLAS-06)', () => {
        /* the made-up game has the pack's own gates only in the rooms it cuts a picture from */
        const isMadeUp = (id: string) => !GATES.some(g => g.id === id);
        expect(world().unplaced.filter(isMadeUp)).toEqual(['QI93', 'QI92']);
        const pinned = [...pinsOf('d31z01'), ...pinsOf('d32z04')].map(p => p.id);
        expect(pinned.filter(id => ['QI92', 'QI93'].includes(id))).toEqual([]);
    });
});

it('fails loud on a door to a room the game does not have', () => {
    const [layout, logic] = ROOMS[WEIR] ?? [[], []];
    const more = [...logic, { at: [105, 2] as const, components: [door('X', 'D39Z01S01', 'Y')] }];
    const game = fakeWorld(CELLS, { ...ROOMS, [WEIR]: [layout, more] });
    expect(() => readWorld(new UnityGame(game.build()))).toThrow('a door to D39Z01S01');
});

it('fails loud on a thing standing clear of its room', () => {
    const [layout, logic] = ROOMS[MILL_WEST] ?? [[], []];
    const far = logic.map(t => (t.at?.[0] === 5 ? { ...t, at: [5, 60] as const } : t));
    const game = fakeWorld(CELLS, { ...ROOMS, [MILL_WEST]: [layout, far] });
    expect(() => buildWorldMap(readWorld(new UnityGame(game.build())))).toThrow(
        `RB91 stands outside ${MILL_WEST}'s cells`,
    );
});
