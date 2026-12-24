import { expect, it } from 'vitest';
import { FakeGame } from './game.fixtures.js';
import { UnityGame } from './game-files.js';
import { spriteOn, textureOf } from './sprite.fixtures.js';
import { Sprites } from './sprite.js';

/* four by three, each pixel its own number, the bottom row first */
const SHEET = Uint8Array.from({ length: 4 * 3 * 4 }, (_, i) => Math.floor(i / 4));

function read(rect: Parameters<typeof spriteOn>[1], atlas = 0) {
    const fake = new FakeGame();
    const sheet = fake.object(28, textureOf('sheet', 4, 3, SHEET));
    const id = fake.object(213, spriteOn(sheet, rect, atlas));
    const game = new UnityGame(fake.build());
    return new Sprites(game).read({ file: game.file('resources.assets'), id });
}

it('cuts a sprite from its sheet, top row first', () => {
    const { width, height, pixels } = read([1, 0, 2, 2]);
    expect([width, height]).toEqual([2, 2]);
    /* the sheet's second row from the bottom, then its bottom one */
    expect([...pixels].filter((_, i) => i % 4 === 0)).toEqual([5, 6, 1, 2]);
});

it.each([
    ['past the sheet’s edge', [3, 0, 2, 2]],
    ['past its top', [0, 2, 2, 2]],
    ['of no size', [0, 0, 0, 2]],
    ['part of the way into a pixel', [0.5, 0, 2, 2]],
] as const)('refuses one %s', (_, rect) => {
    expect(() => read(rect)).toThrow("isn't on its sheet");
});

it('refuses one packed into an atlas, whose place is another', () => {
    expect(() => read([0, 0, 2, 2], 1)).toThrow('in an atlas');
});
