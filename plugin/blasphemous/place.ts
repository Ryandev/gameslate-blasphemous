import { CELL_HEIGHT, CELL_WIDTH, zoneOf, type MapCell } from './cell-map.js';
import { zoneNumber } from './map.js';
import { toWorld } from './pins.js';
import type { LiveMap } from './running.js';
import type { Point } from '../unity/scene.js';
import { placeOnMap } from './slots.js';

/* Where something in the running game is drawn: the player, and the enemies round them. */

const EAST = 90;
const WEST = 270;
export const headingOf = (facesLeft: boolean): number => (facesLeft ? WEST : EAST);

/* further than this from its room's cells, it isn't in that room: one of the two changed first, on
 * the way through a door */
const REACH = CELL_HEIGHT;
/** a boss dives and flies off the screen in its fight and is in it still, drawn at the room's edge */
export const BOSS_REACH = 2 * CELL_WIDTH;

export interface Placed {
    /** as the app takes a position */
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly roomId: number;
}

/** A point of a room's own world, on the map; null for a room off the map, or a point out of it. */
export function placeInRoom(
    { slots }: Pick<LiveMap, 'slots'>,
    room: string,
    point: Point,
    reach = REACH,
): { readonly placed: Placed; readonly cell: MapCell } | null {
    const own = slots.get(room);
    if (!own) return null;
    const { at, cell, off } = placeOnMap(own, point);
    if (off > reach) return null;
    const [x, y, z] = toWorld(at);
    return { placed: { x, y, z, roomId: zoneNumber(zoneOf(room)) }, cell };
}
