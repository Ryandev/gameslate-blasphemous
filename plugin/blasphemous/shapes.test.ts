import { describe, expect, it } from 'vitest';
import type { Point } from '../unity/scene.js';
import { corners, cutTo, facing, widened } from './shapes.js';

const screen = { x: 0, y: 0, w: 20, h: 11 };
const area = (points: readonly Point[]) =>
    points.reduce((sum, [x, y], i) => {
        const [px, py] = points.at(i - 1) ?? [0, 0];
        return sum + (px * y - x * py) / 2;
    }, 0);

describe('cutTo', () => {
    it.each<[string, Point[], number]>([
        ['leaves a shape inside alone', corners({ x: 1, y: 1, w: 2, h: 2 }), 4],
        ['cuts one that runs past two sides', corners({ x: -5, y: 9, w: 40, h: 2 }), 40],
        ['cuts a corner off a slope', [[-10, 0], [10, 0], [10, 20]], 109.5],
        ['drops one outside', corners({ x: 30, y: 0, w: 2, h: 2 }), 0],
    ])('%s', (_, shape, left) => {
        expect(area(cutTo(shape, screen))).toBeCloseTo(left);
    });
});

it('widens a sliver about its middle, and leaves a wide shape alone', () => {
    expect(widened(corners({ x: 4, y: 0, w: 1, h: 9 }), 3)).toEqual(
        corners({ x: 3, y: 0, w: 3, h: 9 }),
    );
    expect(widened(corners({ x: 4, y: 0, w: 5, h: 9 }), 3)).toEqual(
        corners({ x: 4, y: 0, w: 5, h: 9 }),
    );
});

describe('facing', () => {
    const square = corners({ x: 0, y: 0, w: 2, h: 2 });

    it('turns every shape one way, so overlapping ones fill as one', () => {
        expect(facing(square)).toEqual(square);
        expect(area(facing([...square].reverse()) ?? [])).toBe(4);
    });

    it('drops a shape with no area', () => {
        expect(facing([[0, 0], [5, 5], [2, 2]])).toBeNull();
        expect(facing([])).toBeNull();
    });
});
