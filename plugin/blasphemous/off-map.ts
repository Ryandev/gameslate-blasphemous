import type { Point } from '../unity/scene.js';
import type { RoomContents, RoomShape, RoomThing } from './rooms.js';

/*
 * Some rooms aren't on the game's map: a shrine behind a door, a prison's cells. What is in one is
 * pinned at the door that leads to it, when that is certain: the thing and the door's far side
 * have nothing solid between them, so the player walks in by that door and is there.
 */

/** A thing in a room off the map, at the door on the map that leads to it. */
export interface BehindDoor {
    readonly room: string;
    readonly thing: RoomThing;
}

export interface OffMapFinds {
    readonly behindDoors: readonly BehindDoor[];
    /** things no door can be shown to lead to */
    readonly unplaced: readonly RoomThing[];
}

const side = (a: Point, b: Point, p: Point): number =>
    (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);

const crosses = (a: Point, b: Point, c: Point, d: Point): boolean =>
    side(a, b, c) > 0 !== side(a, b, d) > 0 && side(c, d, a) > 0 !== side(c, d, b) > 0;

/* both ends are lifted off the floor they stand on: about the player's waist */
const WAIST = 1;
const waist = ([x, y]: Point): Point => [x, y + WAIST];

function inPlainReach(from: Point, to: Point, shapes: readonly RoomShape[]): boolean {
    const [a, b] = [waist(from), waist(to)];
    return !shapes.some(
        ({ kind, points }) =>
            kind === 'solid' && points.some((p, i) => crosses(a, b, points.at(i - 1) ?? p, p)),
    );
}

const distance = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

interface OffMapRoom {
    readonly name: string;
    readonly contents: RoomContents;
    readonly shapes: readonly RoomShape[];
}

/** Where the things of a room off the map are pinned: by the nearest door in plain reach. */
export function pinAtDoors(
    room: OffMapRoom,
    onMap: ReadonlyMap<string, RoomContents>,
): OffMapFinds {
    const ways = [...onMap].flatMap(([outside, { doors }]) =>
        doors
            .filter(d => d.toRoom === room.name)
            .flatMap(door =>
                room.contents.doors
                    .filter(inner => inner.name === door.toDoor)
                    .map(inner => ({ outside, at: door.at, inside: inner.at })),
            ),
    );
    const behindDoors: BehindDoor[] = [];
    const unplaced: RoomThing[] = [];
    for (const thing of room.contents.things) {
        const [way] = ways
            .filter(w => inPlainReach(thing.at, w.inside, room.shapes))
            .sort((a, b) => distance(a.inside, thing.at) - distance(b.inside, thing.at));
        if (way) behindDoors.push({ room: way.outside, thing: { ...thing, at: way.at } });
        else unplaced.push(thing);
    }
    return { behindDoors, unplaced };
}
