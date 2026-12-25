import { describe, expect, it } from 'vitest';
import { Canvas } from '../unity/canvas.js';
import type { Rect } from './cell-map.js';
import { lift, lifted, liftFor } from './readable.js';

const SIDE = 30;
const cellAt = (n: number): Rect => ({ x: n * SIDE, y: 0, w: SIDE, h: SIDE });

/* a row of cells: each all shadow but for its lit top half */
function region(...cells: ReadonlyArray<readonly [shadow: number, lit: number]>) {
    const picture = new Canvas(cells.length * SIDE, SIDE);
    cells.forEach(([shadow, lit], n) => {
        for (let y = 0; y < SIDE; y++)
            for (let x = 0; x < SIDE; x++) {
                const level = y < SIDE / 2 ? lit : shadow;
                const at = (y * picture.width + n * SIDE + x) * 4;
                picture.pixels.set([level, level / 2, 0, 255], at);
            }
    });
    return { picture, cells: cells.map((_, n) => cellAt(n)) };
}
const pixel = ({ pixels, width }: Canvas, x: number, y: number) => [
    ...pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 4),
];

describe('a dark region is made readable (BLAS-26)', () => {
    const dark = region([14, 24], [30, 120], [30, 200]);
    const by = liftFor(dark.picture, dark.cells);
    lift(dark.picture, dark.cells, by);

    it('its darkest rooms’ ground stands out from their shadow', () => {
        const [ground] = pixel(dark.picture, 0, 0);
        const [shadow] = pixel(dark.picture, 0, SIDE - 1);
        expect(ground).toBeGreaterThanOrEqual(60);
        expect((ground ?? 0) - (shadow ?? 0)).toBeGreaterThan(30);
    });

    it('by one curve that keeps what is lighter lighter, and never darkens it past the shadows', () => {
        const levels = Array.from({ length: 256 }, (_, n) => lifted(n, by));
        for (let n = 1; n < 256; n++) expect(levels[n]).toBeGreaterThanOrEqual(levels[n - 1] ?? 0);
        expect(levels.slice(24).every((level, n) => level >= n + 24)).toBe(true);
    });

    it('keeping its colours, and leaving what is bright as painted', () => {
        const [red = 0, green = 0] = pixel(dark.picture, SIDE, 0);
        expect(red).toBeGreaterThan(120);
        expect(green / red).toBeCloseTo(0.5, 1);
        expect(pixel(dark.picture, 2 * SIDE, 0)).toEqual([200, 100, 0, 255]);
    });
});

it.each([
    ['a region that reads as painted', [[10, 90], [40, 150]] as const],
    ['one with a single dark room among twenty', [[10, 20], ...Array<[number, number]>(19).fill([10, 90])] as const],
])('%s is left alone (BLAS-26)', (_, cells) => {
    const { picture, cells: boxes } = region(...cells);
    const before = picture.pixels.slice();
    lift(picture, boxes, liftFor(picture, boxes));
    expect(picture.pixels).toEqual(before);
});

it('only the cells asked for are lifted', () => {
    const { picture, cells } = region([14, 24], [14, 24]);
    lift(picture, cells.slice(1), liftFor(picture, cells));
    expect(pixel(picture, 0, 0)).toEqual([24, 12, 0, 255]);
    expect(pixel(picture, SIDE, 0)[0]).toBeGreaterThan(24);
});
