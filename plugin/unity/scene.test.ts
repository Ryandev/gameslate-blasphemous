import { describe, expect, it } from 'vitest';
import { box, FakeGame, polygon, script, type FakeThing } from './game.fixtures.js';
import { UnityGame } from './game-files.js';
import { Scene } from './scene.js';

const WALL = 8;
const open = (...things: FakeThing[]) => {
    const game = new UnityGame(new FakeGame().scene('a.unity', things).build());
    return { game, scene: new Scene(game.scene(0)) };
};
const collidersOf = (...things: FakeThing[]) =>
    open(...things)
        .scene.colliders(new Set([WALL]))
        .map(c => c.points.map(p => p.map(v => Math.round(v * 100) / 100)));

describe('colliders', () => {
    it('stand where their parents put them: moved, scaled and turned (BLAS-02)', () => {
        const child = { at: [1, 0], layer: WALL, components: [box([2, 4])] } as const;
        const turned = collidersOf({ at: [10, 20], scale: [2, 1], turn: 90, children: [child] });
        /* the child stands 2 to the right of its parent, which a quarter turn makes 2 up */
        expect(turned).toEqual([
            [
                [12, 20],
                [12, 24],
                [8, 24],
                [8, 20],
            ],
        ]);
    });

    it('take a box by its offset, and a polygon by its path', () => {
        expect(
            collidersOf(
                { layer: WALL, components: [box([2, 2], [5, 5])] },
                { at: [1, 1], layer: WALL, components: [polygon([[0, 0], [4, 0], [0, 3]])] },
            ),
        ).toEqual([
            [[4, 4], [6, 4], [6, 6], [4, 6]],
            [[1, 1], [5, 1], [1, 4]],
        ]);
    });

    it('take every path of a polygon, by its offset', () => {
        const path = [[0, 0], [1, 0], [0, 1]] as const;
        const shape = polygon(path, [10, 20], [[[5, 5], [6, 5], [5, 6]]]);
        expect(collidersOf({ layer: WALL, components: [shape] })).toEqual([
            [[10, 20], [11, 20], [10, 21]],
            [[15, 25], [16, 25], [15, 26]],
        ]);
    });

    it('are mirrored with an object turned round', () => {
        const slope = polygon([[0, 0], [4, 0], [0, 3]]);
        expect(
            collidersOf({ at: [10, 0], mirrored: true, layer: WALL, components: [slope] }),
        ).toEqual([[[10, 0], [6, 0], [10, 3]]]);
    });

    it.each<[string, FakeThing]>([
        ['on another layer', { layer: 9, components: [box([1, 1])] }],
        ['switched off', { layer: WALL, components: [box([1, 1], [0, 0], false)] }],
        ['on an object switched off', { layer: WALL, off: true, components: [box([1, 1])] }],
        [
            'under a parent switched off',
            { off: true, children: [{ layer: WALL, components: [box([1, 1])] }] },
        ],
    ])('leave out one %s', (_, thing) => {
        expect(collidersOf(thing)).toEqual([]);
    });
});

describe('scripts', () => {
    it('are found by class, with their place, past deleted ones', () => {
        const { game, scene } = open(
            { at: [3, 4], components: [script(null), script('Game.Door')] },
            { off: true, components: [script('Game.Door')] },
            { components: [script('Door')] },
        );
        const found = scene.scripts(game, new Set(['Game.Door']));
        expect(found.map(({ at, on }) => ({ at, on }))).toEqual([
            { at: [3, 4], on: true },
            { at: [0, 0], on: false },
        ]);
    });
});
