import { expect, it } from 'vitest';
import { FakeGame } from './game.fixtures.js';
import { UnityGame } from './game-files.js';
import { spriteOn, textureOf } from './sprite.fixtures.js';
import { Sprites, trimmed } from './sprite.js';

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

it('finds a file’s sprites by name, every one of a name', () => {
    const fake = new FakeGame();
    const sheet = fake.object(28, textureOf('sheet', 4, 3, SHEET));
    const add = (name: string) => fake.object(213, spriteOn(sheet, [0, 0, 1, 1], 0, undefined, name));
    const [idle, other] = [add('idle'), add('idle'), add('walk')];
    const game = new UnityGame(fake.build());
    const found = new Sprites(game).named(game.file('resources.assets'), new Set(['idle', 'run']));
    expect([...found]).toEqual([['idle', [idle, other]]]);
});

it('trims the empty rows and columns around a picture', () => {
    const picture = { name: 'p', width: 4, height: 3, pixels: new Uint8Array(4 * 3 * 4) };
    const put = (x: number, y: number, shade: number) =>
        picture.pixels.fill(shade, (y * 4 + x) * 4, (y * 4 + x) * 4 + 4);
    expect(() => trimmed(picture)).toThrow('nothing on it');
    put(1, 1, 5);
    put(3, 2, 6);
    const { width, height, pixels } = trimmed(picture);
    expect([width, height]).toEqual([3, 2]);
    expect([...pixels].filter((_, i) => i % 4 === 0)).toEqual([5, 0, 0, 0, 0, 6]);
});
