import { guard, type Condition, type MapLandmark } from '@mabelguide/sdk';
import { need } from '../unity/need.js';
import type { Point } from '../unity/scene.js';
import { CELL_WIDTH, isMapRoom, zoneOf } from './cell-map.js';
import { isExplored, type Place } from './explored.js';
import { isPlaceCovered, isThingCovered } from './covered.js';
import { foundFlag } from './found-flag.js';
import type { ItemKind } from './names.js';
import { metFlag, standOf } from './people.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { QUEST } from './quest-marks.js';
import type { RoomThing } from './rooms.js';
import { arenaOf, foughtFlag } from './bosses.js';
import { gateOf } from './gates.js';
import { shrineOf } from './shrines.js';
import { groundOf, type RoomGround } from './room-ground.js';
import { isStepPin, SCENES, TOMB_CELL } from './step-places.js';
import { PAST_THE_LAST_GUARD, STORY } from './story.js';
import { placeOnMap, slotNearest } from './slots.js';
import type { Region, Room, World } from './world.js';

/** A map place as the sdk's world: east, height (unused) and north. */
export const toWorld = ([x, y]: Point): [number, number, number] => [x, 0, y];

const BEHIND_DOOR = 'Through a door here, in a room the map doesn’t show.';

const BOSS_LABEL = 'Boss';

type Names = Pick<World, 'itemName' | 'bossName'>;

/* bones for the Ossuary: many, and each worth only its place there */
const isBone = (kind: ItemKind): boolean => kind === 'CollectibleItem';

function itemContext({ item, inChest }: Extract<RoomThing, { kind: 'item' }>): string {
    const what = isBone(item) ? 'A bone for the Ossuary' : 'An item to pick up';
    return inChest ? `${what}, in a chest.` : `${what}.`;
}

interface PinSpec {
    readonly world: MapLandmark['world'];
    /** the cell of the game's map it is in */
    readonly cell: Place;
    readonly names: Names;
}

/* A person is named once they were talked to; one the game keeps no such mark of, once their room
 * was been to. */
function personPin(id: string, { world, cell }: PinSpec): MapLandmark {
    const { person, context = person.context } = standOf(id);
    return {
        id,
        world,
        kind: 'npc',
        label: person.name,
        category: PIN_CATEGORIES.people,
        context,
        tint: 'green',
        revealWhen: person.met === null ? isExplored(cell) : { flag: metFlag(person.id) },
    };
}

function shrinePin(id: string, { world }: PinSpec): MapLandmark {
    const { label, context, flag } = shrineOf(id);
    return {
        id,
        world,
        kind: 'poi',
        label,
        category: PIN_CATEGORIES.shrines,
        context,
        tint: 'purple',
        ...(flag === null ? {} : { collectedBy: { flag: foundFlag(id) } }),
    };
}

function gatePin(id: string, { world }: PinSpec): MapLandmark {
    const { label, context, flag, saved } = gateOf(id);
    return {
        id,
        world,
        kind: 'poi',
        label,
        category: PIN_CATEGORIES.gates,
        context,
        tint: 'blue',
        ...(flag === null && saved === null ? {} : { collectedBy: { flag: foundFlag(id) } }),
    };
}

/* Its name would say who waits: the pin only says that somebody does, and keeps the name in a line of its
 * own until the fight has begun. */
function arenaPin(id: string, { world, names }: PinSpec): MapLandmark {
    const { boss } = arenaOf(id);
    return {
        id,
        world,
        kind: 'poi',
        label: BOSS_LABEL,
        category: PIN_CATEGORIES.bosses,
        context: 'Where a boss is fought.',
        holds: `${names.bossName(boss.term)}.`,
        holdsRevealWhen: { any: [{ flag: foughtFlag(boss.id) }, { flag: boss.id }] },
        tint: 'red',
        collectedBy: { flag: boss.id },
    };
}

/* the places the story goes through that are no boss of the save's */
const SCENE_PINS: Readonly<Record<string, Omit<MapLandmark, 'id' | 'world'>>> = {
    [SCENES.witness]: {
        label: 'Somebody waits here',
        kind: 'npc',
        category: PIN_CATEGORIES.people,
        context: 'On the road out of the first place.',
        tint: 'green',
        collectedBy: { flag: STORY.witness.id },
    },
    [SCENES.last]: {
        label: BOSS_LABEL,
        kind: 'poi',
        category: PIN_CATEGORIES.bosses,
        context: 'Two fights, one right after the other.',
        revealWhen: PAST_THE_LAST_GUARD,
        tint: 'red',
        /* the game takes back the mark of the fights before a rematch */
        collectedBy: { any: [{ flag: STORY.last.id }, { flag: STORY.climb.id }] },
    },
    [SCENES.climb]: {
        label: 'The way up',
        kind: 'poi',
        category: PIN_CATEGORIES.exits,
        context: 'To the top of this room.',
        revealWhen: PAST_THE_LAST_GUARD,
    },
    [SCENES.tomb]: {
        label: 'A tomb',
        kind: 'poi',
        category: PIN_CATEGORIES.items,
        context: 'Dried flowers belong on it.',
        tint: 'green',
        collectedBy: { flag: foundFlag('PR04') },
    },
    [SCENES.tombWall]: {
        label: 'A wall that breaks',
        kind: 'poi',
        category: PIN_CATEGORIES.items,
        context: 'Behind it is the way down to a tomb.',
        tint: 'green',
    },
};
const scenePin = (id: string, { world }: PinSpec): MapLandmark => ({
    id,
    world,
    ...need(SCENE_PINS[id], () => `no scene is ${id}`),
});

function pinOf(thing: RoomThing, spec: PinSpec): MapLandmark {
    const { world, names } = spec;
    const base = { id: thing.id, world, kind: 'poi' } as const;
    switch (thing.kind) {
        case 'person':
            return personPin(thing.id, spec);
        case 'shrine':
            return shrinePin(thing.id, spec);
        case 'gate':
            return gatePin(thing.id, spec);
        case 'arena':
            return arenaPin(thing.id, spec);
        case 'scene':
            return scenePin(thing.id, spec);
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
            const label = names.itemName(thing.item, thing.id);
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
/* closer than this, one pin covers the other */
const SAME_SPOT = 2;
const isNear = (a: Point, b: Point, reach: number): boolean =>
    Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;

const isWayOut = (room: Room, to: string): boolean =>
    isMapRoom(to) && zoneOf(to) !== zoneOf(room.name);

/** Things on one spot (behind one door, or somebody and what they give) side by side, and clear of
 * what stands next to them, or only the top one could be tapped. */
function spread(room: Room, all: readonly RoomThing[]): (thing: RoomThing) => RoomThing {
    const spotOf = ([x, y]: Point, right = 0) => placeOnMap(room.slots, [x + right, y]).at;
    /* the ways out have pins of their own, which stay put */
    const exits = room.contents.doors.filter(d => isWayOut(room, d.toRoom)).map(d => spotOf(d.at));
    return thing => {
        const isWith = (other: RoomThing) => isNear(spotOf(other.at), spotOf(thing.at), SAME_SPOT);
        const same = all.filter(isWith);
        const others = all.filter(other => !isWith(other));
        const offsetOf = (i: number) => (i - (same.length - 1) / 2) * SIDE_BY_SIDE;
        const isClear = (right: number) =>
            same.every(({ at }, i) =>
                [...others.map(o => spotOf(o.at)), ...exits].every(
                    spot => !isNear(spotOf(at, offsetOf(i) + right), spot, SAME_SPOT),
                ),
            );
        const right = [0, 1, -1].map(n => n * SIDE_BY_SIDE).find(isClear) ?? 0;
        const [x, y] = thing.at;
        return { ...thing, at: [x + offsetOf(same.findIndex(o => o.id === thing.id)) + right, y] };
    };
}

/* A hidden place an errand leads to (quests.ts), and what the player has by then. */
const SENT_BY: ReadonlyMap<string, string> = new Map([[standOf('fourth_visage_D04Z03S02').id, QUEST.key.id]]);
/* The map shows no room where the tomb is before the player has been in it: until then the errand leads to
 * the wall on the way, from when he waits behind it. */
const TOMB_WALL_AWAY: Condition = {
    any: [
        { not: isPlaceCovered(TOMB_CELL) },
        { all: [isThingCovered(QUEST.cave.id), isThingCovered('RB10')] },
        { not: isThingCovered(QUEST.tree.id) },
    ],
};

/* A pin in a hidden place says that there is one, whatever its label: it isn't there until the
 * place is known to have been found. */
function hiddenUntilFound(room: Room, thing: RoomThing, ground: RoomGround): Partial<MapLandmark> {
    /* Missions sends the player there, and says so: a place it can't show is no help */
    if (isStepPin(thing.id)) return {};
    if (thing.id === SCENES.tombWall) return { hiddenWhen: TOMB_WALL_AWAY };
    const { slot } = slotNearest(room.slots, thing.at);
    /* an errand sends the player there too, but only once they have what comes before it */
    const before = SENT_BY.get(thing.id);
    if (before !== undefined) return { hiddenWhen: { all: [isPlaceCovered(slot.cell), isThingCovered(before)] } };
    const isPerson = thing.kind === 'person';
    /* somebody who comes and goes is on the map only while the save says they are there, and a fight
     * only once it can come about */
    const comesLater =
        (isPerson && standOf(thing.id).here !== undefined) ||
        (thing.kind === 'arena' && arenaOf(thing.id).opens !== undefined);
    const why = comesLater ? [isThingCovered(thing.id)] : [];
    if (room.isHidden(slot)) why.push(isPlaceCovered(slot.cell));
    else if (ground.isCovered(thing.at)) {
        guard(!isPerson, () => `${thing.id} is in a corner nothing records opening`);
        why.push(isThingCovered(thing.id));
    }
    const [only, ...more] = why;
    return only ? { hiddenWhen: more.length > 0 ? { any: why } : only } : {};
}

function thingPins(room: Room, names: Names, ground: RoomGround): MapLandmark[] {
    const place = (thing: RoomThing): MapLandmark => {
        const { at, off } = placeOnMap(room.slots, thing.at);
        guard(off <= REACH, () => `${thing.id} stands outside ${room.name}'s cells`);
        const { cell } = slotNearest(room.slots, thing.at).slot;
        const pin = pinOf(thing, { world: toWorld(at), cell, names });
        return { ...pin, ...hiddenUntilFound(room, thing, ground) };
    };
    const inside = room.contents.things.filter(thing => isShown(room, thing));
    const all = [...inside, ...room.behindDoors.map(b => b.thing)];
    const beside = spread(room, all);
    return [
        ...inside.map(thing => place(beside(thing))),
        ...room.behindDoors.map(({ thing }) => {
            const pin = place(beside(thing));
            return { ...pin, context: `${pin.context ?? ''} ${BEHIND_DOOR}`.trim() };
        }),
    ];
}

/**
 * A step's pin again for the whole map, which has no other: there only while the step is Next (`goal`),
 * at every spoiler level, so it has neither what would tick it off nor a name to keep back.
 */
export function goalPin(pin: MapLandmark, locationId: string): MapLandmark {
    const { id, context: _said, contextRevealWhen: _saidWhen, holds: _who, holdsRevealWhen: _whoWhen, collectedBy: _done, revealWhen: _when, ...rest } = pin;
    return { ...rest, id: `goal_${id}`, goal: { locationId, pinId: id } };
}

/* several doors side by side into one place (a pit's trapdoors) are one way out */
const SAME_EXIT = CELL_WIDTH / 2;
const sameExit = (a: MapLandmark, b: MapLandmark): boolean =>
    a.label === b.label &&
    /* one never gives way to another that comes at some other time */
    JSON.stringify(a.hiddenWhen) === JSON.stringify(b.hiddenWhen) &&
    Math.hypot(a.world[0] - b.world[0], a.world[2] - b.world[2]) < SAME_EXIT;

/* a way that is closed until the player opens it, or that leaves from or leads to a hidden place, is
 * as good as told by its pin: not there until what shows it has been to */
function closedUntilSeen(proof: ReadonlyArray<readonly Place[]>): { hiddenWhen?: Condition } {
    if (proof.length === 0) return {};
    return { hiddenWhen: { any: proof.map(cells => ({ all: cells.map(isPlaceCovered) })) } };
}

interface ExitSpec {
    readonly region: Region;
    readonly regionOf: ReadonlyMap<string, Region>;
    readonly ways: World['ways'];
}

function exitPins(room: Room, { region, regionOf, ways }: ExitSpec): MapLandmark[] {
    const exits = room.contents.doors.flatMap((door, i): MapLandmark[] => {
        /* a door off the map, or one with no other side */
        if (!isMapRoom(door.toRoom)) return [];
        const to = regionOf.get(zoneOf(door.toRoom));
        /* a zone the game's map doesn't have */
        if (to === undefined || to === region) return [];
        /* a door is past its room's edge: the pin stands at the edge */
        const { at } = placeOnMap(room.slots, door.at);
        const { cell } = slotNearest(room.slots, door.at).slot;
        return [
            {
                id: `exit_${room.name}_${i}`,
                label: `To ${to.name}`,
                world: toWorld(at),
                kind: 'exit',
                category: PIN_CATEGORIES.exits,
                context: 'A way to another region.',
                ...closedUntilSeen(ways.provenBy(cell, door.toRoom)),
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
export function regionPins(
    region: Region,
    world: World,
    ground: (room: Room) => RoomGround = room => groundOf(room, world.ways),
): MapLandmark[] {
    const regionOf = new Map(world.regions.map(r => [r.zone, r]));
    const exits = region.rooms.flatMap(room => exitPins(room, { region, regionOf, ways: world.ways }));
    const isFirst = (exit: MapLandmark) => exits.find(e => e.label === exit.label) === exit;
    return [
        ...exits.filter(exit => !isFirst(exit)),
        ...region.rooms.flatMap(room => thingPins(room, world, ground(room))),
        ...exits.filter(isFirst),
    ];
}
