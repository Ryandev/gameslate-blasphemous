import { extent } from '@mabelguide/sdk';
import type { Point } from '../unity/scene.js';
import { Ground } from './ground.js';
import type { RoomDoor, RoomShape } from './rooms.js';
import { corners } from './shapes.js';
import { slotNearest } from './slots.js';
import type { Ways } from './ways.js';
import type { Room } from './world.js';

/* a thing stands on the floor or hangs from a wall: open ground is this near it */
const THING_REACH = 1.5;

export interface RoomGround {
    /** what the map draws of the room: its shapes but those in a hidden place, and as rock what
     * nobody walks into before such a place is opened, and what covers it */
    readonly shapes: readonly RoomShape[];
    /** Whether a point is in a hidden place inside the room: only what covers it keeps the player
     * out. */
    isCovered(at: Point): boolean;
}

const middle = (points: readonly Point[]): Point => {
    const between = (axis: 0 | 1) => {
        const { min, max } = extent(points.map(p => p[axis]), 'a shape with no corners');
        return (min + max) / 2;
    };
    return [between(0), between(1)];
};

/** What of a room's ground can be walked into. */
export function groundOf(room: Room, ways: Ways): RoomGround {
    const parts = room.slots.filter(s => !room.isHidden(s)).map(s => s.from);
    if (parts.length === 0) return { shapes: [], isCovered: () => false };
    /* nobody comes in by a door whose own way is closed until it is opened */
    const isOpen = ({ at, toRoom }: RoomDoor) =>
        ways.provenBy(slotNearest(room.slots, at).slot.cell, toRoom).length === 0;
    const doors = room.contents.doors.filter(isOpen).map(door => door.at);
    const solid = room.shapes.filter(s => s.kind === 'solid').map(s => s.points);
    const spec = { parts, doors, walls: solid };
    const closed = new Ground({ ...spec, walls: [...solid, ...room.covers] });
    const covers = room.covers.map((points): RoomShape => ({ kind: 'solid', points }));
    /* no door of the room is known to lead into it: nothing says what is behind what */
    if (!closed.isAnyReached)
        return { shapes: [...room.shapes, ...covers], isCovered: () => false };
    const rest = closed.unreached().map((box): RoomShape => ({ kind: 'solid', points: corners(box) }));
    const uncovered = room.covers.length > 0 ? new Ground(spec) : closed;
    const isIn = (at: Point, reach: number) =>
        !closed.isReached(at, reach) && uncovered.isReached(at, reach);
    /* a ledge or a ladder showing through the rock would give the place away */
    const seen = room.shapes.filter(s => s.kind === 'solid' || !isIn(middle(s.points), 0));
    return { shapes: [...seen, ...rest, ...covers], isCovered: at => isIn(at, THING_REACH) };
}
