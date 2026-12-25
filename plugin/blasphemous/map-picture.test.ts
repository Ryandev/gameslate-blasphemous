import { describe, expect, it } from 'vitest';
import { ByteWriter } from '../unity/archive.fixtures.js';
import { materialOf, meshOf } from '../unity/flat-mesh.fixtures.js';
import { drawing, FakeGame, script, surface, type FakeSprite, type FakeThing } from '../unity/game.fixtures.js';
import { UnityGame } from '../unity/game-files.js';
import { spriteOn, textureOf } from '../unity/sprite.fixtures.js';
import { drawMap } from './map-picture.js';
import { buildWorldMap } from './map.js';
import { CELLS, fakeWorld, MILL_EAST, MILL_WEST, ROOMS, WEIR, type FakeCell } from './world.fixtures.js';
import { readWorld } from './world.js';

/*
 * The made-up world's rooms painted in plain bright colours, so that a pixel says what was drawn
 * there. Bright, so that no region is dark enough to be lifted.
 */
const COLOURS = {
    red: [250, 0, 0, 255],
    green: [0, 250, 0, 255],
    blue: [0, 0, 250, 255],
    dim: [100, 0, 0, 255],
    dark: [20, 0, 0, 255],
} as const;
type Colour = keyof typeof COLOURS;
const NAMES: readonly Colour[] = ['red', 'green', 'blue', 'dim', 'dark'];

type Painted = Partial<Record<string, readonly FakeThing[]>>;
interface Paint {
    /** a picture of one colour, a unit square held by its middle */
    readonly of: (colour: Colour, look?: FakeSprite) => ReturnType<typeof drawing>;
    readonly wall: ReturnType<typeof surface>;
    readonly parallax: (layer: number, speed: number, at: readonly [number, number]) => FakeThing;
}

/* `paint` gives each room's DECO things, and its LOGIC's own; the paints are made first, as every
 * scene names them by their number */
function world(paint: (p: Paint) => { deco: Painted; logic?: Painted }, cells: readonly FakeCell[] = CELLS) {
    const bare = new FakeGame();
    const sheet = bare.object(28, textureOf('sheet', NAMES.length, 1, Uint8Array.from(NAMES.flatMap(n => [...COLOURS[n]]))));
    const sprites = NAMES.map((_, n) => bare.object(213, spriteOn(sheet, [n, 0, 1, 1], 0, [1, 0.5, 0.5])));
    const mesh = bare.object(43, meshOf([[-50, -50], [50, -50], [50, 50], [-50, 50]], [0, 1, 2, 0, 2, 3]));
    const material = bare.object(21, materialOf([1, 1, 0, 1]));
    const { deco, logic = {} } = paint({
        of: (colour, look) => drawing(sprites[NAMES.indexOf(colour)] ?? 0, look),
        wall: surface(mesh, material),
        parallax: (layer, speed, at) => ({
            at,
            components: [
                script(
                    'Gameplay.GameControllers.Environment.ParallaxController',
                    new ByteWriter().ref(0, 0).i32(10).i32(1).ref(0, layer).f32(speed).f32(1, 0),
                ),
            ],
        }),
    });
    const rooms: typeof ROOMS = Object.fromEntries(
        Object.entries(ROOMS).map(([room, [layout, own]]) => [
            room,
            [layout, [...own, ...(logic[room] ?? [])], [...(deco[room] ?? [])]],
        ]),
    );
    const input = fakeWorld(cells, rooms, undefined, bare).build();
    const game = new UnityGame(input);
    const read = readWorld(game);
    return { game, regions: read.regions, location: buildWorldMap(read).location };
}

/* what is drawn at a point of the map, as the app would show it: through the layer's own place */
function look(made: ReturnType<typeof world>, zone: string) {
    const layer = made.location.map?.layers.find(l => l.id === zone.toLowerCase());
    if (!layer) throw new Error(`no layer ${zone}`);
    const [sx, , dx, , sy, dy] = layer.affine;
    const picture = drawMap(made.game, made.regions.filter(r => r.zone === zone));
    return (column: number, row: number, x: number, y: number) => {
        const [u, v] = [(column * 20 + x) * sx + dx, (row * 11 + y) * sy + dy];
        const [px, py] = [u, v].map(n => Math.floor((n * picture.width) / 1000));
        const at = ((py ?? 0) * picture.width + (px ?? 0)) * 4;
        return [...picture.pixels.subarray(at, at + 4)];
    };
}
const fill = (size: readonly [number, number]) => ({ mode: 1, size });
const BLACK = [0, 0, 0, 255];
const YELLOW = [255, 255, 0, 255];
const MILL = 'D31Z01';
const ABBEY = 'D32Z04';

describe('a map’s picture', () => {
    it('has each room’s own art where the map’s drawing has the room (BLAS-24)', () => {
        const made = world(({ of }) => ({
            deco: {
                [MILL_WEST]: [{ at: [10, 5.5], components: [of('red', fill([20, 11]))] }],
                /* the lower left corner of the room next to it, which is drawn half as wide */
                [MILL_EAST]: [{ at: [105, 1], components: [of('green', fill([10, 2]))] }],
            },
        }));
        const at = look(made, MILL);
        expect(at(5, 9, 0.2, 0.2)).toEqual(COLOURS.red);
        expect(at(5, 9, 19.8, 10.8)).toEqual(COLOURS.red);
        expect(at(6, 9, 0.2, 0.2)).toEqual(COLOURS.green);
        expect(at(6, 9, 4.8, 1.8)).toEqual(COLOURS.green);
        expect(at(6, 9, 5.2, 1.8)).toEqual(BLACK);
        /* beside every room there is nothing at all */
        expect(at(5, 9, 10, 12)).toEqual([0, 0, 0, 0]);
    });

    it('draws by the game’s layers, then by order, then the furthest first (BLAS-24)', () => {
        const all = fill([20, 11]);
        const made = world(({ of }) => ({
            deco: {
                [MILL_WEST]: [
                    { at: [10, 5.5], components: [of('blue', { ...all, order: [1, 0] })] },
                    { at: [10, 5.5], depth: -9, components: [of('red', { ...all, order: [0, 5] })] },
                ],
                [MILL_EAST]: [
                    { at: [120, 5.5], depth: 1, components: [of('green', fill([40, 11]))] },
                    { at: [120, 5.5], depth: 2, components: [of('red', fill([40, 11]))] },
                ],
            },
        }));
        const at = look(made, MILL);
        expect(at(5, 9, 10, 5)).toEqual(COLOURS.blue);
        expect(at(6, 9, 10, 5)).toEqual(COLOURS.green);
    });

    it('hides what stands behind a solid surface, whatever its layer (BLAS-24)', () => {
        const made = world(({ of, wall }) => ({
            deco: {
                [MILL_WEST]: [
                    { at: [5, 5], depth: 9, components: [of('red', { ...fill([4, 4]), order: [7, 0] })] },
                    { at: [15, 5], depth: 1, components: [of('blue', { ...fill([4, 4]), order: [-7, 0] })] },
                    { at: [10, 5], depth: 5, components: wall },
                ],
            },
        }));
        const at = look(made, MILL);
        expect(at(5, 9, 5, 5)).toEqual(YELLOW);
        expect(at(5, 9, 15, 5)).toEqual(COLOURS.blue);
    });

    it('leaves out what the room’s things are drawn as, but for what covers a hidden place', () => {
        const made = world(({ of }) => ({
            deco: {},
            logic: {
                [MILL_WEST]: [
                    { at: [5, 5], components: [of('red', fill([4, 4]))] },
                    {
                        at: [15, 5],
                        components: [script('Tools.Level.Actionables.BreakableWall')],
                        children: [{ components: [of('blue', fill([4, 4]))] }],
                    },
                ],
            },
        }));
        const at = look(made, MILL);
        expect(at(5, 9, 5, 5)).toEqual(BLACK);
        expect(at(5, 9, 15, 5)).toEqual(COLOURS.blue);
    });

    it('draws a hidden place without its cover: it shows only once found (BLAS-25)', () => {
        const RIGHT = 3;
        const cells = CELLS.map(c => (c.column === 6 && c.row === 6 ? { ...c, walls: [RIGHT] } : c));
        const cover = (x: number, of: Paint['of']): FakeThing => ({
            at: [x, -17],
            components: [script('Tools.Level.Actionables.BreakableWall'), of('blue', fill([4, 4]))],
        });
        const made = world(
            ({ of }) => ({
                deco: { [WEIR]: [{ at: [130, -17], components: [of('red', fill([60, 11]))] }] },
                logic: { [WEIR]: [cover(130, of), cover(150, of)] },
            }),
            cells,
        );
        const at = look(made, ABBEY);
        expect(at(6, 6, 10, 5)).toEqual(COLOURS.blue);
        /* the walled-off end of the room */
        expect(at(7, 6, 10, 5)).toEqual(COLOURS.red);
    });
});

it('a hidden place doesn’t say how dark its region is (BLAS-25, BLAS-26)', () => {
    const RIGHT = 3;
    const cells = CELLS.map(c => (c.column === 6 && c.row === 6 ? { ...c, walls: [RIGHT] } : c));
    const made = world(
        ({ of }) => ({
            deco: {
                [WEIR]: [
                    { at: [120, -5], components: [of('dim', fill([90, 60]))] },
                    { at: [150, -16.5], depth: -1, components: [of('dark', fill([20, 11]))] },
                ],
            },
        }),
        cells,
    );
    expect(look(made, ABBEY)(5, 7, 10, 5)).toEqual(COLOURS.dim);
});

describe('a background that moves with the camera (BLAS-24)', () => {
    /* two screens wide, seen from the middle of each cell; the controller stands in the first */
    const wide: readonly FakeCell[] = [
        { column: 5, row: 9, room: MILL_WEST, world: [0, 0, 20, 11] },
        { column: 6, row: 9, room: MILL_WEST, world: [20, 0, 20, 11] },
    ];
    /* what is at the start, the middle and the end of each cell: `r` for the layer, `b` for a thing on it */
    const seen = (speed: number, layer: readonly [from: number, to: number], isOn = true) => {
        const made = world(
            ({ of, parallax }) => ({
                deco: {
                    [MILL_WEST]: [
                        /* the layer is the scene's first object */
                        {
                            at: [0, 0],
                            children: [
                                {
                                    at: [(layer[0] + layer[1]) / 2, 5.5],
                                    components: [of('red', fill([layer[1] - layer[0], 11]))],
                                },
                                { at: [20, 5.5], depth: -1, components: [of('blue', fill([6, 11]))] },
                            ],
                        },
                        { ...parallax(1, speed, [10, 5.5]), off: !isOn },
                    ],
                },
            }),
            wide,
        );
        const at = look(made, MILL);
        return [5, 6]
            .map(column =>
                [2, 10, 18]
                    .map(x => at(column, 9, x, 5))
                    .map(([red, , blue]) => (red ? 'r' : blue ? 'b' : '.'))
                    .join(''),
            )
            .join(' ');
    };

    it('is, when far and short, where the camera of each cell has it', () => {
        expect(seen(1, [8, 23])).toBe('.rb .rb');
    });

    it('is, when near, where it stands, and fills what that leaves empty at the room’s end', () => {
        /* seen from the second cell, all of it is 8 further on */
        expect(seen(0.4, [8, 23])).toBe('.rb bb.');
    });

    it('is where it stands when it is as long as the room, or its mover is switched off', () => {
        expect(seen(1, [-20, 60])).toBe('rrb brr');
        expect(seen(1, [8, 23], false)).toBe('.rb b..');
    });
});

it('the whole map’s picture has every region (BLAS-24)', () => {
    const made = world(({ of }) => ({
        deco: {
            [MILL_WEST]: [{ at: [10, 5.5], components: [of('red', fill([20, 11]))] }],
            [WEIR]: [{ at: [130, -5], components: [of('green', fill([80, 40]))] }],
        },
    }));
    const { pixels, width, height } = drawMap(made.game, made.regions);
    expect(width).toBe(height);
    expect(width).toBeLessThanOrEqual(4096);
    const colours = new Set<string>();
    for (let i = 0; i < pixels.length; i += 4 * 97) colours.add([...pixels.subarray(i, i + 4)].join());
    expect([...colours]).toEqual(expect.arrayContaining([COLOURS.red.join(), COLOURS.green.join()]));
});
