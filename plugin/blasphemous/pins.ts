import { guard, type MapLandmark } from '@gameslate/sdk';
import type { Point } from '../unity/scene.js';
import { CELL_WIDTH, isMapRoom, zoneOf } from './cell-map.js';
import type { ItemKind } from './names.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import type { RoomThing } from './rooms.js';
import type { BehindDoor } from './off-map.js';
import { placeOnMap } from './slots.js';
import type { Region, Room, World } from './world.js';

/** A map place as the sdk's world: east, height (unused) and north. */
export const toWorld = ([x, y]: Point): [number, number, number] => [x, 0, y];

const BEHIND_DOOR = 'Through a door here, in a room the map doesn’t show.';

type ItemName = World['itemName'];

/* bones for the Ossuary: many, and each worth only its place there */
const isBone = (kind: ItemKind): boolean => kind === 'CollectibleItem';

/**
 * The flag that will say a thing was found. No state carries one yet, so no pin ticks itself; naming
 * it makes the pin a thing to find, which "Only what I've found" hides until it's marked done.
 */
export const foundFlag = (id: string): string => `found_${id}`;

function itemContext({ item, inChest }: Extract<RoomThing, { kind: 'item' }>): string {
    const what = isBone(item) ? 'A bone for the Ossuary' : 'An item to pick up';
    return inChest ? `${what}, in a chest.` : `${what}.`;
}

function pinOf(thing: RoomThing, world: MapLandmark['world'], itemName: ItemName): MapLandmark {
    const base = { id: thing.id, world, kind: 'poi' } as const;
    switch (thing.kind) {
        case 'prieDieu':
            return {
                ...base,
                label: 'Prie Dieu',
                category: PIN_CATEGORIES.prieDieus,
                context: 'A place to rest and save.',
                tint: 'yellow',
            };
        case 'cherub':
            return {
                ...base,
                label: 'Child of Moonlight',
                category: PIN_CATEGORIES.cherubs,
                context: 'One of the captive cherubs to free.',
                tint: 'orange',
                collectedBy: { flag: foundFlag(thing.id) },
            };
        case 'item': {
            const label = itemName(thing.item, thing.id);
            return {
                ...base,
                label,
                collectedBy: { flag: foundFlag(thing.id) },
                ...(isBone(thing.item)
                    ? { category: PIN_CATEGORIES.collectibles, tint: 'grey' as const }
                    : { category: PIN_CATEGORIES.items }),
                context: itemContext(thing),
            };
        }
    }
}

/* a cherub hangs just past the edge of its room's cells; a thing further out isn't in the room */
const REACH = 5;

/* A few boss rooms hold a prie-dieu far above the screen, out of reach, and the game's map marks
 * none there: only a prie-dieu the game marks is pinned. */
const isShown = (room: Room, thing: RoomThing): boolean =>
    thing.kind !== 'prieDieu' || room.slots.some(s => s.cell.hasPrieDieu);

const SIDE_BY_SIDE = 4;
const samePlace = (a: Point, b: Point): boolean => a[0] === b[0] && a[1] === b[1];

function thingPins(room: Room, itemName: ItemName): MapLandmark[] {
    const place = (thing: RoomThing): MapLandmark => {
        const { at, off } = placeOnMap(room.slots, thing.at);
        guard(off <= REACH, () => `${thing.id} stands outside ${room.name}'s cells`);
        return pinOf(thing, toWorld(at), itemName);
    };
    /* the things behind one door side by side, or only the top one could be tapped */
    const beside = ({ thing }: BehindDoor): RoomThing => {
        const same = room.behindDoors.filter(b => samePlace(b.thing.at, thing.at));
        const i = same.findIndex(b => b.thing.id === thing.id);
        const [x, y] = thing.at;
        return { ...thing, at: [x + (i - (same.length - 1) / 2) * SIDE_BY_SIDE, y] };
    };
    return [
        ...room.contents.things.filter(thing => isShown(room, thing)).map(place),
        ...room.behindDoors.map(b => {
            const pin = place(beside(b));
            return { ...pin, context: `${pin.context ?? ''} ${BEHIND_DOOR}`.trim() };
        }),
    ];
}

/* several doors side by side into one place (a pit's trapdoors) are one way out */
const SAME_EXIT = CELL_WIDTH / 2;
const sameExit = (a: MapLandmark, b: MapLandmark): boolean =>
    a.label === b.label &&
    Math.hypot(a.world[0] - b.world[0], a.world[2] - b.world[2]) < SAME_EXIT;

function exitPins(room: Room, region: Region, regionOf: ReadonlyMap<string, Region>): MapLandmark[] {
    const exits = room.contents.doors.flatMap((door, i): MapLandmark[] => {
        /* a door off the map, or one with no other side */
        if (!isMapRoom(door.toRoom)) return [];
        const to = regionOf.get(zoneOf(door.toRoom));
        /* a zone the game's map doesn't have */
        if (to === undefined || to === region) return [];
        /* a door is past its room's edge: the pin stands at the edge */
        const { at } = placeOnMap(room.slots, door.at);
        return [
            {
                id: `exit_${room.name}_${i}`,
                label: `To ${to.name}`,
                world: toWorld(at),
                kind: 'exit',
                category: PIN_CATEGORIES.exits,
                context: 'A way to another region.',
            },
        ];
    });
    return exits.filter((exit, i) => !exits.slice(0, i).some(before => sameExit(before, exit)));
}

/**
 * Every pin of a region: what can be found in it, and the ways to the others. The app finds room for
 * the last pins' names first, so one way to each other region comes last: the further doors to the
 * same place never crowd it out.
 */
export function regionPins(region: Region, world: World): MapLandmark[] {
    const regionOf = new Map(world.regions.map(r => [r.zone, r]));
    const exits = region.rooms.flatMap(room => exitPins(room, region, regionOf));
    const isFirst = (exit: MapLandmark) => exits.find(e => e.label === exit.label) === exit;
    return [
        ...exits.filter(exit => !isFirst(exit)),
        ...region.rooms.flatMap(room => thingPins(room, world.itemName)),
        ...exits.filter(isFirst),
    ];
}
