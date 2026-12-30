import { guard } from '@mabelguide/sdk';
import type { UnityGame } from '../unity/game-files.js';
import { need } from '../unity/need.js';
import { readCellMap, zoneOf } from './cell-map.js';
import { readNames, type GameNames } from './names.js';
import { pinAtDoors, type BehindDoor } from './off-map.js';
import { readContents, readCovers, readShapes, roomScenes, type RoomContents, type RoomShape } from './rooms.js';
import type { Point } from '../unity/scene.js';
import { slotsByRoom, type Slot } from './slots.js';
import { scenesAtTheTop } from './step-places.js';
import { Ways } from './ways.js';

/** A room as the map needs it. */
export interface Room {
    readonly name: string;
    readonly slots: readonly Slot[];
    readonly shapes: readonly RoomShape[];
    /** what closes its hidden places until the player opens them */
    readonly covers: ReadonlyArray<readonly Point[]>;
    /** Whether one of its cells is a hidden place. */
    readonly isHidden: (slot: Slot) => boolean;
    readonly contents: RoomContents;
    /** what is in the rooms off the map that this one's doors lead to */
    readonly behindDoors: readonly BehindDoor[];
}

/** One of the game's zones, under the name the game shows for it. */
export interface Region {
    /** `D01Z02` */
    readonly zone: string;
    readonly name: string;
    readonly rooms: readonly Room[];
}

export interface World {
    readonly ways: Ways;
    readonly regions: readonly Region[];
    /** things in rooms off the map that no door can be shown to lead to, by id */
    readonly unplaced: readonly string[];
    readonly itemName: GameNames['item'];
    readonly bossName: GameNames['boss'];
}

export function readWorld(game: UnityGame): World {
    const names = readNames(game);
    const cells = readCellMap(game);
    const ways = new Ways(cells);
    const slots = slotsByRoom(cells);
    const scenes = roomScenes(game);
    const level = (scene: string) => need(scenes.get(scene), () => `the game has no ${scene}`);
    const contents = new Map(
        [...slots].map(([room, own]) => {
            const { things, doors } = readContents(game, level(`${room}_LOGIC`), room);
            return [room, { things: [...things, ...scenesAtTheTop(room, own)], doors }];
        }),
    );
    /* every room the map leaves out, whether or not a door leads there: what is in one is pinned
     * or listed in `unplaced`, never lost */
    const finds = [...scenes.keys()].flatMap(scene => {
        const room = scene.replace(/_(LOGIC|LAYOUT)$/, '');
        if (!scene.endsWith('_LOGIC') || contents.has(room)) return [];
        const inside = readContents(game, level(scene), room);
        if (inside.things.length === 0) return [];
        const shapes = readShapes(game, level(`${room}_LAYOUT`), level(scene));
        return [pinAtDoors({ name: room, contents: inside, shapes }, contents)];
    });
    for (const [room, { doors }] of contents)
        for (const { toRoom } of doors)
            guard(
                toRoom === '' || scenes.has(`${toRoom}_LOGIC`),
                () => `${room} has a door to ${toRoom}, which the game doesn't have`,
            );
    const behindDoors = finds.flatMap(f => f.behindDoors);
    const rooms = [...slots].map(([name, own]): Room => ({
        name,
        slots: own,
        shapes: readShapes(game, level(`${name}_LAYOUT`), level(`${name}_LOGIC`)),
        covers: readCovers(game, level(`${name}_LOGIC`)),
        isHidden: slot => ways.isHidden(slot.cell),
        contents: need(contents.get(name), () => `${name} wasn't read`),
        behindDoors: behindDoors.filter(b => b.room === name),
    }));
    return {
        ways,
        regions: regionsOf(rooms, names.zone),
        unplaced: finds.flatMap(f => f.unplaced.map(t => t.id)),
        itemName: names.item,
        bossName: names.boss,
    };
}

/** The rooms by their zone, in the order of the zones' numbers. */
export function regionsOf(rooms: readonly Room[], nameOf: (zone: string) => string): Region[] {
    const zones = [...new Set(rooms.map(r => zoneOf(r.name)))].sort();
    return zones.map(zone => ({
        zone,
        name: nameOf(zone),
        rooms: rooms.filter(r => zoneOf(r.name) === zone),
    }));
}
