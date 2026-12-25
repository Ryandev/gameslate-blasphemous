import { need } from '../unity/need.js';
import type { Point } from '../unity/scene.js';
import { CELL_HEIGHT, CELL_WIDTH, type MapCell, type Rect } from './cell-map.js';

/*
 * Where each room's world goes on the map. Rooms load one at a time, so some share a stretch of
 * world with others, and a few stand off the grid or fill one cell with a bigger room. The map's
 * grid is the only place where all of them fit: each cell's part of the world is moved, and where
 * it isn't one screen squeezed, into the cell's own place.
 */

export interface Slot {
    readonly cell: MapCell;
    /** the part of the room's world drawn here */
    readonly from: Rect;
    /** where it goes, in map units: one screen is 20 by 11, up is positive */
    readonly to: Rect;
}

const EPSILON = 0.01;

const overlaps = (a: Rect, b: Rect): boolean =>
    Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > EPSILON &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > EPSILON;

/* what is left of `a` beside `b`, where `b` covers one whole side of it; else all of it */
function without(a: Rect, b: Rect): Rect {
    if (!overlaps(a, b)) return a;
    const right = { a: a.x + a.w, b: b.x + b.w };
    const top = { a: a.y + a.h, b: b.y + b.h };
    if (b.y <= a.y + EPSILON && top.b >= top.a - EPSILON) {
        if (right.b >= right.a - EPSILON && b.x > a.x + EPSILON) return { ...a, w: b.x - a.x };
        if (b.x <= a.x + EPSILON && right.b < right.a - EPSILON)
            return { ...a, x: right.b, w: right.a - right.b };
    }
    if (b.x <= a.x + EPSILON && right.b >= right.a - EPSILON) {
        if (top.b >= top.a - EPSILON && b.y > a.y + EPSILON) return { ...a, h: b.y - a.y };
        if (b.y <= a.y + EPSILON && top.b < top.a - EPSILON)
            return { ...a, y: top.b, h: top.a - top.b };
    }
    return a;
}

const area = (r: Rect): number => r.w * r.h;

/** Each room's cells with the world each draws: where two cells claim one stretch, the smaller. */
export function slotsByRoom(cells: readonly MapCell[]): Map<string, Slot[]> {
    const rooms = new Map<string, MapCell[]>();
    for (const cell of cells) {
        const held = rooms.get(cell.room);
        if (held) held.push(cell);
        else rooms.set(cell.room, [cell]);
    }
    const slots = new Map<string, Slot[]>();
    for (const [room, own] of rooms) {
        const done: Slot[] = [];
        for (const cell of own.sort((a, b) => area(a.world) - area(b.world))) {
            const from = done.reduce((left, slot) => without(left, slot.from), cell.world);
            const to = {
                x: cell.column * CELL_WIDTH,
                y: cell.row * CELL_HEIGHT,
                w: CELL_WIDTH,
                h: CELL_HEIGHT,
            };
            done.push({ cell, from, to });
        }
        slots.set(room, done);
    }
    return slots;
}

export const onMap = ({ from, to }: Slot, [x, y]: Point): Point => [
    to.x + ((x - from.x) * to.w) / from.w,
    to.y + ((y - from.y) * to.h) / from.h,
];

const outside = (low: number, length: number, at: number): number =>
    Math.max(low - at, 0, at - low - length);

export interface MapPlace {
    readonly at: Point;
    /** the cell nearest it, where it is drawn */
    readonly cell: MapCell;
    /** how far it stands from the nearest cell of its room, in the game's units: 0 inside one */
    readonly off: number;
}

/** The room's cell nearest a point of it, and how far off that is. */
export function slotNearest(
    slots: readonly Slot[],
    [x, y]: Point,
): { readonly slot: Slot; readonly off: number } {
    const ranked = slots.map(slot => {
        const { from } = slot;
        return { slot, off: Math.hypot(outside(from.x, from.w, x), outside(from.y, from.h, y)) };
    });
    return need(ranked.sort((a, b) => a.off - b.off)[0], 'a room with no cells');
}

/** Where a point of a room is on the map, held inside the room's cell nearest it. */
export function placeOnMap(slots: readonly Slot[], [x, y]: Point): MapPlace {
    const nearest = slotNearest(slots, [x, y]);
    const { from } = nearest.slot;
    const held: Point = [
        Math.min(Math.max(x, from.x), from.x + from.w),
        Math.min(Math.max(y, from.y), from.y + from.h),
    ];
    return { at: onMap(nearest.slot, held), cell: nearest.slot.cell, off: nearest.off };
}
