import { guard } from '@mabelguide/sdk';
import type { UnityGame } from '../unity/game-files.js';
import { need } from '../unity/need.js';
import { Scene, type Collider, type Point, type SceneScript } from '../unity/scene.js';
import { ARENAS } from './bosses.js';
import { GATES } from './gates.js';
import { ITEM_KINDS, type ItemKind } from './names.js';
import { STANDS } from './people.js';
import { TOMB, TOMB_WALL, WITNESS } from './step-places.js';
import { SHRINES } from './shrines.js';

/*
 * What a room's scenes hold: its solid shapes (`_LAYOUT`), and the things standing in it and its
 * moving platforms (`_LOGIC`). Only what is switched on when the room loads: the rest waits on the story.
 */

export type ShapeKind = 'solid' | 'platform' | 'ladder';
/* the game's collision layers (its TagManager's numbers) */
const WALL_LAYER = 8;
const LAYERS: ReadonlyMap<number, ShapeKind> = new Map([
    [WALL_LAYER, 'solid'],
    [13, 'platform'],
    [17, 'ladder'],
    [19, 'solid'],
]);
const LAYER_IDS = new Set(LAYERS.keys());
/* what the game climbs on in a `_LOGIC` scene: platforms that move, come and go, and ladders. Its
 * solid boxes there are gates and the covers of hidden places, which the map keeps to itself. */
const MOVING_LAYER_IDS = new Set([13, 17]);

export interface RoomShape {
    readonly kind: ShapeKind;
    readonly points: readonly Point[];
}

export type RoomThing =
    | {
          readonly kind: 'prieDieu' | 'cherub' | 'person' | 'shrine' | 'gate' | 'arena' | 'scene';
          readonly id: string;
          readonly at: Point;
      }
    | {
          readonly kind: 'item';
          readonly id: string;
          readonly item: ItemKind;
          readonly inChest: boolean;
          readonly at: Point;
      };

export interface RoomDoor {
    readonly name: string;
    readonly toRoom: string;
    readonly toDoor: string;
    readonly at: Point;
}

export interface RoomContents {
    readonly things: readonly RoomThing[];
    readonly doors: readonly RoomDoor[];
}

const SCRIPT = {
    prieDieu: 'Tools.Level.Interactables.PrieDieu',
    cherub: 'CherubCaptorPersistentObject',
    item: 'Framework.Inventory.InteractableInvAdd',
    chest: 'Tools.Level.Interactables.Chest',
    door: 'Tools.Level.Interactables.Door',
} as const;
const SCRIPTS: ReadonlySet<string> = new Set(Object.values(SCRIPT));

const ROOM_SCENE = /\/(D\d\dB?Z\d\dS\d\d)_(LAYOUT|LOGIC|DECO)\.unity$/;

/** The level numbers of every room's scenes, by the room and which scene: `D01Z01S01_LAYOUT`. */
export function roomScenes(game: UnityGame): Map<string, number> {
    const scenes = new Map<string, number>();
    game.scenes.forEach((path, level) => {
        const [, room, part] = ROOM_SCENE.exec(path) ?? [];
        if (room === undefined || part === undefined) return;
        const key = `${room}_${part}`;
        guard(!scenes.has(key), () => `two scenes are ${key}`);
        scenes.set(key, level);
    });
    return scenes;
}

const toShape = ({ layer, points }: Collider): RoomShape => ({
    kind: need(LAYERS.get(layer), () => `layer ${layer} has no kind`),
    points,
});

/* What covers a hidden place: a wall or a floor to break, and what the game fades away as the
 * player walks in. The shapes that stand in the way hang from one or the other. */
export const COVER_SCRIPTS: ReadonlySet<string> = new Set([
    'Tools.Level.Actionables.HiddenArea',
    'Tools.Level.Actionables.BreakableWall',
]);

/** The shapes of a room that close a hidden place until the player opens it. */
export function readCovers(game: UnityGame, logic: number): Array<readonly Point[]> {
    const scene = new Scene(game.scene(logic));
    const covers = new Set(scene.scripts(game, COVER_SCRIPTS).map(s => s.gameObject));
    if (covers.size === 0) return [];
    return scene
        .colliders(null)
        .filter(
            ({ gameObject, layer }) =>
                covers.has(gameObject) ||
                (LAYERS.get(layer) === 'solid' && scene.isUnder(gameObject, covers)),
        )
        .map(({ points }) => points);
}

/** A room's shapes, from the level numbers of its two scenes. */
export const readShapes = (game: UnityGame, layout: number, logic: number): RoomShape[] => [
    ...new Scene(game.scene(layout)).colliders(LAYER_IDS).map(toShape),
    ...new Scene(game.scene(logic)).colliders(MOVING_LAYER_IDS).map(toShape),
];

/* a script's own string in the room's id space: `RESCUED_CHERUB_07` → `cherub_07` */
const cherubId = (flag: string): string => {
    const number = /^RESCUED_CHERUB_(\d+)$/.exec(flag)?.[1];
    guard(number !== undefined, () => `"${flag}" isn't a cherub's flag`);
    return `cherub_${number}`;
};

export function readContents(game: UnityGame, level: number, room: string): RoomContents {
    const file = game.scene(level);
    const scene = new Scene(file);
    const found = scene.scripts(game, SCRIPTS).filter(s => s.on);
    const chests = new Set(found.filter(s => s.script === SCRIPT.chest).map(s => s.gameObject));
    const things: RoomThing[] = [];
    const doors: RoomDoor[] = [];
    for (const script of found) {
        const r = game.fields({ file, id: script.id });
        const { at } = script;
        switch (script.script) {
            case SCRIPT.prieDieu:
                things.push({ kind: 'prieDieu', id: prieDieuId(room, things), at });
                break;
            case SCRIPT.cherub:
                r.i32();
                things.push({ kind: 'cherub', id: cherubId(r.string()), at });
                break;
            case SCRIPT.item:
                things.push(readItem(r, script, chests.has(script.gameObject)));
                break;
            case SCRIPT.door:
                doors.push(readDoor(r, at));
                break;
            default:
                /* a chest is known by the item on it */
                break;
        }
    }
    return { things: [...things, ...readNamed(scene, room)], doors };
}

/* what is known by the name the scene has for it */
const NAMED = [
    ...GATES.map(({ id, room, object }) => ({ kind: 'gate' as const, id, room, object })),
    ...ARENAS.map(({ id, room, object }) => ({ kind: 'arena' as const, id, room, object })),
    ...STANDS.map(({ id, room, object }) => ({ kind: 'person' as const, id, room, object })),
    ...SHRINES.map(({ id, room, object }) => ({ kind: 'shrine' as const, id, room, object })),
    { kind: 'scene' as const, ...WITNESS },
    { kind: 'scene' as const, ...TOMB },
    { kind: 'scene' as const, ...TOMB_WALL },
];

function readNamed(scene: Scene, room: string): RoomThing[] {
    const wanted = NAMED.filter(n => n.room === room);
    if (wanted.length === 0) return [];
    const objects = scene.named(new Set(wanted.map(n => n.object)));
    return wanted.map(({ kind, id, object }) => {
        const [only, ...more] = objects.filter(o => o.name === object);
        guard(only && more.length === 0, () => `${room} doesn't have just one ${object}`);
        return { kind, id, at: only.at };
    });
}

function prieDieuId(room: string, things: readonly RoomThing[]): string {
    const before = things.filter(t => t.kind === 'prieDieu').length;
    return `prie_dieu_${room}${before === 0 ? '' : `_${before}`}`;
}

type Fields = ReturnType<UnityGame['fields']>;

function readItem(r: Fields, { id, at }: SceneScript, inChest: boolean): RoomThing {
    const kind = r.i32();
    return {
        kind: 'item',
        item: need(ITEM_KINDS[kind], () => `item ${id} is of an unknown kind ${kind}`),
        id: r.string(),
        inChest,
        at,
    };
}

/* the developers write "-" for a door that leads nowhere, and some names in lower case */
const roomNamed = (text: string): string => (text === '-' ? '' : text.toUpperCase());

function readDoor(r: Fields, at: Point): RoomDoor {
    /* its unlock rules, sounds, animators and the objects it switches */
    r.skip(8);
    r.ref();
    r.skip(8);
    r.string();
    r.skip(8);
    for (let n = r.i32(); n > 0; n--) r.ref();
    r.ref();
    r.ref();
    const name = r.string();
    r.skip(24);
    return { name, toRoom: roomNamed(r.string()), toDoor: r.string(), at };
}
