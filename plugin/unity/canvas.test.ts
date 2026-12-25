import { describe, expect, it } from 'vitest';
import { Canvas, copySmaller, reachOfSprite, type Drawn } from './canvas.js';
import type { SheetPicture } from './sprite.js';

/* two by two, one pixel a unit, held by its bottom left: 1 2 over 3 4 */
const BYTES = [1, 2, 3, 4].flatMap(n => [n * 10, 0, 0, 255]);
const picture = (over: Partial<SheetPicture> = {}): SheetPicture => ({
    name: 'p',
    sheet: { name: 's', width: 2, height: 2, pixels: Uint8Array.from(BYTES) },
    x: 0,
    top: 0,
    width: 2,
    height: 2,
    perUnit: 1,
    pivot: [0, 0],
    ...over,
});
const STANDING = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const sprite = (over: Partial<Drawn> = {}): Drawn => ({
    at: STANDING,
    tint: [1, 1, 1, 1],
    flipX: false,
    flipY: false,
    mode: 'whole',
    size: [2, 2],
    ...over,
});
const WINDOW = { left: 0, top: 4, acrossUnit: 1, upUnit: 1 };

/* the red of every pixel in tens, a row a line; '.' is nothing */
const rows = ({ width, pixels }: Canvas) =>
    Array.from({ length: pixels.length / 4 / width }, (_, y) =>
        Array.from({ length: width }, (_, x) => {
            const at = (y * width + x) * 4;
            return pixels[at + 3] === 0 ? '.' : String((pixels[at] ?? 0) / 10);
        }).join(''),
    );
const drawn = (over: Partial<Drawn> = {}, look: Partial<SheetPicture> = {}) => {
    const canvas = new Canvas(4, 4);
    canvas.draw(picture(look), sprite(over), WINDOW);
    return rows(canvas);
};

describe('a sprite is drawn (BLAS-24)', () => {
    it.each<[string, Partial<Drawn>, string[]]>([
        ['where it stands, the world’s up being up', {}, ['....', '....', '12..', '34..']],
        ['moved', { at: { ...STANDING, e: 1, f: 2 } }, ['.12.', '.34.', '....', '....']],
        ['past the edges', { at: { ...STANDING, e: 3, f: -1 } }, ['....', '....', '....', '...1']],
        ['twice as large', { at: { ...STANDING, a: 2, d: 2 } }, ['1122', '1122', '3344', '3344']],
        ['mirrored about where it stands', { flipX: true, at: { ...STANDING, e: 2 } }, ['....', '....', '21..', '43..']],
        ['upside down', { flipY: true, at: { ...STANDING, f: 2 } }, ['....', '....', '34..', '12..']],
        ['turned a quarter', { at: { a: 0, b: -1, c: 1, d: 0, e: 2, f: 0 } }, ['....', '....', '24..', '13..']],
        ['stretched over its size', { mode: 'stretched', size: [4, 2] }, ['....', '....', '1122', '3344']],
        ['repeated over its size, from its bottom left', { mode: 'tiled', size: [3, 4] }, ['121.', '343.', '121.', '343.']],
    ])('%s', (_, over, expected) => {
        expect(drawn(over)).toEqual(expected);
    });

    it('from its own place on the sheet, by the point it is held by', () => {
        const right = { x: 1, width: 1, pivot: [0.5, 0.5] as const };
        expect(drawn({ at: { ...STANDING, e: 1.5, f: 1 } }, right)).toEqual(['....', '....', '.2..', '.4..']);
    });

    it('tinted, and see-through by its tint', () => {
        const canvas = new Canvas(1, 1);
        const on = { left: 0, top: 2, acrossUnit: 1, upUnit: 1 };
        canvas.draw(picture(), sprite(), on);
        canvas.draw(picture(), sprite({ tint: [2, 1, 1, 0.5] }), on);
        /* half of twice 10, over half of 10 */
        expect([...canvas.pixels]).toEqual([15, 0, 0, 255]);
    });

    it('not at all when it has no width', () => {
        expect(drawn({ at: { ...STANDING, a: 0 } })).toEqual(['....', '....', '....', '....']);
    });

    it('and says how far it reaches', () => {
        const turned = sprite({ at: { a: 0, b: -1, c: 1, d: 0, e: 2, f: 0 }, mode: 'tiled', size: [3, 1] });
        expect(reachOfSprite(picture(), turned)).toEqual({ left: 1, right: 2, bottom: 0, top: 3 });
    });
});

it('a surface fills the pixels whose middles it covers', () => {
    const canvas = new Canvas(4, 4);
    canvas.fill([[[0, 0], [4, 0], [0, 4]]], [20 / 255, 0, 0], WINDOW);
    expect(rows(canvas)).toEqual(['....', '2...', '22..', '222.']);
});

it('what is behind shows through the gaps, and black behind that', () => {
    const [front, back] = [new Canvas(4, 4), new Canvas(4, 4)];
    front.draw(picture(), sprite(), WINDOW);
    expect(front.hasGaps()).toBe(true);
    back.draw(picture(), sprite({ at: { ...STANDING, e: 1 } }), WINDOW);
    front.putBehind(back);
    expect(rows(front)).toEqual(['0000', '0000', '1220', '3440']);
    expect(front.hasGaps()).toBe(false);
});

it('is made smaller by the mean of its pixels', () => {
    const [from, to] = [new Canvas(4, 2), new Canvas(3, 2)];
    from.pixels.set(Array.from({ length: 32 }, (_, i) => (i % 4 === 3 ? 255 : Math.floor(i / 4) * 10)));
    copySmaller(from, to, { x: 1, y: 1, by: 2 });
    /* 0 1 4 5 and 2 3 6 7, in tens */
    expect([...to.pixels].filter((_, i) => i % 4 === 0)).toEqual([0, 0, 0, 0, 25, 45]);
});
