import { extent } from '@mabelguide/sdk';
import type { Point } from '../unity/scene.js';
import type { Rect } from './cell-map.js';

/** Polygons cut to a rectangle and turned one way round, so overlapping ones fill as one. */

type Side = (p: Point) => number;

function cutBySide(points: readonly Point[], inside: Side): Point[] {
    const out: Point[] = [];
    points.forEach((p, i) => {
        const before = points.at(i - 1) ?? p;
        const [now, was] = [inside(p), inside(before)];
        if (now >= 0 !== was >= 0) {
            const t = was / (was - now);
            out.push([before[0] + (p[0] - before[0]) * t, before[1] + (p[1] - before[1]) * t]);
        }
        if (now >= 0) out.push(p);
    });
    return out;
}

/** The part of a polygon inside `r` (Sutherland and Hodgman's cut, a side at a time). */
export function cutTo(points: readonly Point[], r: Rect): Point[] {
    const sides: Side[] = [
        p => p[0] - r.x,
        p => r.x + r.w - p[0],
        p => p[1] - r.y,
        p => r.y + r.h - p[1],
    ];
    return sides.reduce<Point[]>((left, side) => cutBySide(left, side), [...points]);
}

const EMPTY_AREA = 1e-4;

/** The polygon counter-clockwise, or null when it covers nothing. */
export function facing(points: readonly Point[]): readonly Point[] | null {
    let twice = 0;
    points.forEach(([x, y], i) => {
        const [px, py] = points.at(i - 1) ?? [x, y];
        twice += px * y - x * py;
    });
    if (Math.abs(twice) < EMPTY_AREA) return null;
    return twice > 0 ? points : [...points].reverse();
}

export const corners = ({ x, y, w, h }: Rect): Point[] => [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
];

export const grown = ({ x, y, w, h }: Rect, by: number): Rect => ({
    x: x - by,
    y: y - by,
    w: w + 2 * by,
    h: h + 2 * by,
});

/** The box round a shape, at least this wide. */
export function widened(points: readonly Point[], width: number): Point[] {
    const none = 'a shape with no points';
    const across = points.map(p => p[0]);
    const up = points.map(p => p[1]);
    const [xs, ys] = [extent(across, none), extent(up, none)];
    const extra = Math.max(0, width - (xs.max - xs.min)) / 2;
    return corners({
        x: xs.min - extra,
        y: ys.min,
        w: xs.max - xs.min + 2 * extra,
        h: ys.max - ys.min,
    });
}
