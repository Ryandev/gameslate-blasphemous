import { ByteWriter, fakeSerializedFile, type FakeObject } from '../unity/archive.fixtures.js';
import { box, FakeGame, polygon, RESOURCES, script, type FakeThing } from '../unity/game.fixtures.js';
import { languages } from '../unity/localization.fixtures.js';
import { spriteOn, textureOf } from '../unity/sprite.fixtures.js';
import { need } from '../unity/need.js';
import { BOSSES } from './bosses.js';
import { ENEMIES, ENEMY_ICONS } from './enemies.js';
import { SPAWN } from './enemy-notes.js';
import { GATES } from './gates.js';
import { PORTRAITS } from './portraits.js';
import type { SpriteIcon } from './sprite-icons.js';
import { CARRIED, itemIds } from './items.js';

/*
 * A made-up world of two zones (the later one first by name, and the bigger), in the shapes the game keeps its own in: two rooms side by side in
 * "Windmill", one of them a screen that stands off the grid, a room of "Abbey" below, and a
 * cellar the map leaves out. No place, name or number in it is the game's, but for the ids and
 * sprite names the pack itself lists.
 */

export const SOLID = 19;
export const PLATFORM = 13;
export const LADDER = 17;
const WALL = 8;

export const MILL_WEST = 'D31Z01S01';
export const MILL_EAST = 'D31Z01S02';
export const WEIR = 'D32Z04S01';
export const CELLAR = 'D31BZ01S01';
/* like any room of the map by its name, but on no map and behind no door */
export const LOST = 'D31Z01S09';

export interface FakeCell {
    readonly column: number;
    readonly row: number;
    readonly room: string;
    readonly kind?: number;
    readonly world: readonly [number, number, number, number];
    /** the sides (up, down, left, right) that are walled up, until the player opens them */
    readonly walls?: readonly number[];
}

const NORMAL = 0;
const PRIE_DIEU = 1;

export const CELLS: readonly FakeCell[] = [
    { column: 5, row: 9, room: MILL_WEST, kind: PRIE_DIEU, world: [0, 0, 20, 11] },
    /* twice a screen wide, and in the same stretch of world as the weir */
    { column: 6, row: 9, room: MILL_EAST, world: [100, 0, 40, 11] },
    /* an L, whose middle is in none of its cells */
    { column: 5, row: 8, room: WEIR, world: [100, 0, 20, 11] },
    { column: 5, row: 7, room: WEIR, world: [100, -11, 20, 11] },
    { column: 5, row: 6, room: WEIR, world: [100, -22, 20, 11] },
    { column: 6, row: 6, room: WEIR, world: [120, -22, 20, 11] },
    { column: 7, row: 6, room: WEIR, world: [140, -22, 20, 11] },
];

const odinName = (w: ByteWriter, s: string) => w.u8(0).i32(s.length).bytes(Buffer.from(s));
const text = (w: ByteWriter, name: string, value: string) =>
    odinName(odinName(w.u8(39), name), value);
const int = (w: ByteWriter, name: string, value: number) => odinName(w.u8(23), name).i32(value);
/* a struct of no named type */
const open = (w: ByteWriter, name?: string) =>
    (name === undefined ? w.u8(4) : odinName(w.u8(3), name)).u8(46);

const STEPS = [[0, 1], [0, -1], [-1, 0], [1, 0]] as const;
const FACING = [1, 0, 3, 2];

/* a door wherever two rooms meet, but for the walls */
function doorsOf(cells: readonly FakeCell[], cell: FakeCell): number[] {
    return STEPS.map(([x, y], side) => {
        const next = cells.find(c => c.column === cell.column + x && c.row === cell.row + y);
        const isWalled = cell.walls?.includes(side) || next?.walls?.includes(FACING[side] ?? -1);
        return next && next.room !== cell.room && !isWalled ? 1 : 0;
    });
}

const sides = (value: (side: number) => number) => Uint8Array.from([0, 1, 2, 3], value);

function cellMap(cells: readonly FakeCell[]): ByteWriter {
    const w = new ByteWriter();
    open(open(w, 'Cells'), 'CellsDict');
    w.u8(6).i64(cells.length + 1);
    /* a place on the grid with no cell */
    int(int(open(open(w)), 'X', 0), 'Y', 0).u8(5).u8(46).u8(5);
    for (const cell of cells) {
        const { column, row, room, kind = NORMAL, world, walls = [] } = cell;
        int(int(open(open(w)), 'X', column), 'Y', row).u8(5);
        const [district, zone, scene] = [room.slice(0, 3), room.slice(3, 6), room.slice(6)];
        text(text(text(open(open(w), 'ZoneId'), '_district', district), '_zone', zone), '_scene', scene);
        int(w.u8(5), 'Type', kind);
        open(w, 'Walls').u8(8).i32(4, 1).bytes(sides(side => (walls.includes(side) ? 1 : 0)));
        const doors = doorsOf(cells, cell);
        open(w.u8(5), 'Doors').u8(8).i32(4, 1).bytes(sides(side => doors[side] ?? 0));
        open(w.u8(5), 'CalculatedWorldBounding');
        for (const v of world) w.u8(32).f32(v);
        w.u8(5).u8(5).u8(5);
    }
    return w.u8(7).u8(5).u8(5).u8(49);
}

export const item = (kind: number, id: string) =>
    script('Framework.Inventory.InteractableInvAdd', new ByteWriter().i32(kind).string(id).i32(1));
const chest = script('Tools.Level.Interactables.Chest');
const cherub = (n: string) =>
    script('CherubCaptorPersistentObject', new ByteWriter().i32(0).string(`RESCUED_CHERUB_${n}`));
const prieDieu = script('Tools.Level.Interactables.PrieDieu');

export function door(name: string, toRoom: string, toDoor: string) {
    const w = new ByteWriter().i32(0, 0).ref(0, 0).i32(0, 0).string('').i32(0, 0);
    w.i32(1).ref(0, 0).ref(0, 0).ref(0, 0).string(name).i32(0, 0, 0, 0, 0, 0);
    return script('Tools.Level.Interactables.Door', w.string(toRoom).string(toDoor));
}

type RoomScenes = Readonly<
    Record<string, readonly [layout: readonly FakeThing[], logic: readonly FakeThing[], deco?: readonly FakeThing[]]>
>;

export const ROOMS: RoomScenes = {
    [MILL_WEST]: [
        [
            /* a floor that runs on past the screen's edge */
            { at: [10, 1], layer: SOLID, components: [box([60, 2])] },
            { at: [4, 6], layer: PLATFORM, components: [box([4, 1])] },
            { at: [15, 5], layer: LADDER, components: [box([1, 4])] },
            /* a hidden wall, switched off until the player finds it */
            { at: [10, 8], layer: SOLID, off: true, components: [box([2, 2])] },
        ],
        [
            { at: [17, 2], components: [prieDieu] },
            { at: [5, 2], components: [item(2, 'RB91'), script('CollectibleItem')] },
            { at: [8, 2], components: [item(4, 'CO91'), script('CollectibleItem')] },
            { at: [8, 2], off: true, components: [item(4, 'CO92')] },
            { at: [21, 2], components: [door('E', MILL_EAST, 'W')] },
            { at: [12, 2], components: [door('Down', CELLAR.toLowerCase(), 'Up')] },
            { at: [1, 2], components: [door('ToWeir', WEIR, 'N')] },
            /* another door to the same place, right beside it, and one across the room */
            { at: [2, 2], components: [door('ToWeir2', WEIR, 'N')] },
            { at: [19, 2], components: [door('ToWeir3', WEIR, 'N')] },
            /* a door to nowhere, as the developers write it */
            { at: [3, 2], components: [door('Shut', '-', '-')] },
            /* a platform that moves, and a gate */
            { at: [16, 9], layer: PLATFORM, components: [box([4, 1])] },
            { at: [18, 9], layer: SOLID, components: [box([1, 3])] },
        ],
    ],
    [MILL_EAST]: [
        [{ at: [120, 0], layer: WALL, components: [polygon([[-20, 0], [0, 0], [0, 6]])] }],
        [
            { at: [130, 2], components: [chest, item(0, 'RE91')] },
            { at: [125, 2], components: [item(0, 'RE93')] },
            { at: [142, 5], components: [cherub('91')] },
            { at: [120, 40], components: [prieDieu] },
            { at: [99, 2], components: [door('W', MILL_WEST, 'E')] },
        ],
    ],
    [WEIR]: [
        [{ at: [110, 1], layer: SOLID, components: [box([20, 2])] }],
        [{ at: [110, 13], components: [door('N', MILL_WEST, 'ToWeir')] }],
    ],
    [LOST]: [[], [{ at: [0, 0], components: [item(3, 'QI93')] }]],
    [CELLAR]: [
        [{ at: [20, 5], layer: SOLID, components: [box([1, 10])] }],
        [
            { at: [0, 0], components: [door('Up', MILL_WEST, 'Down')] },
            { at: [5, 0], components: [item(3, 'QI91')] },
            { at: [7, 0], components: [chest, item(0, 'RE92')] },
            /* behind the wall: no door is known to reach it */
            { at: [30, 0], components: [item(3, 'QI92')] },
        ],
    ],
};

const ITEM_NAMES = {
    'Relic/RE91_CAPTION': 'Tin Whistle',
    'Relic/RE93_CAPTION': 'Bent Nail',
    'Relic/RE92_CAPTION': 'Old Coin',
    'RosaryBead/RB91_CAPTION': 'Glass Bead',
    'CollectibleItem/CO91_CAPTION': 'Left Shin',
    'QuestItem/QI91_CAPTION': 'Wet Rope',
};

/* names made up from the ids, as no name of the game's is here */
const CARRIED_NAMES = Object.fromEntries(
    CARRIED.flatMap(kind =>
        itemIds(kind).map(id => [`${kind.kind}/${id}_CAPTION`, `Made-up ${id}`]),
    ),
);
const BOSS_NAMES = Object.fromEntries(
    BOSSES.map(({ term }) => [`Bosses/${term}_NAME`, `Made-up ${term}`]),
);

/* the zones the steps of the walkthrough are in, for a world made of their rooms */
const STORY_ZONES = Object.fromEntries(
    ['D01_Z01', 'D02_Z01', 'D02_Z03', 'D03_Z03', 'D04_Z02', 'D04_Z03', 'D05_Z02', 'D06_Z01', 'D07_Z01', 'D08_Z01', 'D09_Z01', 'D17_Z01'].map(
        zone => [`Map/${zone}`, `Made-up zone ${zone}`],
    ),
);

/** The side of a made-up item's picture; they stand in a row on one sheet, each of one colour. */
export const PICTURE = 2;
/** The nth item's picture is all this byte. */
export const shadeOf = (n: number): number => (n % 200) + 1;

function addItems(game: FakeGame, ownId: (id: string) => string): void {
    const all = CARRIED.flatMap(kind => itemIds(kind).map(id => ({ kind: kind.kind, id })));
    const width = all.length * PICTURE;
    const shades = Uint8Array.from({ length: width * PICTURE * 4 }, (_, i) =>
        shadeOf(Math.floor(Math.floor((i / 4) % width) / PICTURE)),
    );
    const sheet = game.object(28, textureOf('sheet', width, PICTURE, shades));
    all.forEach(({ kind, id }, n) => {
        const picture = game.object(213, spriteOn(sheet, [n * PICTURE, 0, PICTURE, PICTURE]));
        const fields = new ByteWriter().string(ownId(id)).string('a').string('b').string('c');
        game.resource(`inventory/${kind.toLowerCase()}/${id.toLowerCase()}`, {
            components: [
                script('Framework.Inventory.EquipableItemEffect'),
                script(`Framework.Inventory.${kind}`, fields.ref(0, picture)),
            ],
        });
    });
}

/** The nth enemy's picture is one pixel of this, in the middle of an empty square. */
export const enemyShade = (n: number): number => n + 1;
const ENEMY_SIDE = 3;

function addIcons(game: FakeGame, icons: readonly SpriteIcon[]): void {
    const files = new Map<string | null, FakeObject[]>([[null, []]]);
    icons.forEach(({ sprite, scene, sheet: from }, n) => {
        const pixels = new Uint8Array(ENEMY_SIDE ** 2 * 4);
        pixels.fill(enemyShade(n), 16, 20);
        const objects = files.get(scene) ?? [];
        files.set(scene, objects);
        const add = (classId: number, data: Uint8Array) =>
            scene === null
                ? game.object(classId, data)
                : objects.push({ id: objects.length + 1, classId, data });
        const draw = (sheetName: string, of: Uint8Array) => {
            const sheet = add(28, textureOf(sheetName, ENEMY_SIDE, ENEMY_SIDE, of));
            add(213, spriteOn(sheet, [0, 0, ENEMY_SIDE, ENEMY_SIDE], 0, undefined, sprite));
        };
        if (from !== undefined) draw('another sheet', new Uint8Array(pixels.length).fill(255));
        draw(from ?? 'sheet', pixels);
    });
    for (const [scene, objects] of files) {
        if (scene === null) continue;
        /* one of these can be a room the pack has a gate in: it has to stand there too */
        const gates = GATES.filter(g => scene === `${g.room}_LOGIC`);
        const things = gates.map(({ object }): FakeThing => ({ at: [0, 0], name: object }));
        const level = game.scene(`Assets/x/${scene}.unity`, things).sceneCount - 1;
        game.file(`sharedassets${level}.assets`, fakeSerializedFile(objects));
        const [here] = gates;
        if (here) game.scene(`Assets/x/${here.room}_LAYOUT.unity`);
    }
}

/** `ownId`: what an item's prefab says its id is; `game`: one that has objects its scenes name. */
export function fakeWorld(
    cells = CELLS,
    rooms: RoomScenes = ROOMS,
    ownId = (id: string) => id,
    game = new FakeGame(),
): FakeGame {
    const map = cellMap(cells);
    game
        .asset(
            'new maps/cvstodiadlc3',
            script('MapData', new ByteWriter().i32(0, map.length).bytes(map.done())),
        )
        .resource('i2languages', languages({ 'Map/D31_Z01': 'Windmill', 'Map/D32_Z04': 'Abbey', 'Map/D33_Z01': 'Crypt', 'Map/D01_Z05': 'Mine',
        'Map/D01_Z04': 'Sewer', 'Map/D03_Z01': 'Ridge', ...STORY_ZONES, ...BOSS_NAMES }))
        .resource('inventory/languages', languages({ ...ITEM_NAMES, ...CARRIED_NAMES }))
        .scene('Assets/#Design/Scenes/UI/Landing.unity');
    addItems(game, ownId);
    for (const [room, [layout, logic, deco]] of Object.entries(rooms)) {
        game.scene(`Assets/x/${room}/${room}_LAYOUT.unity`, layout);
        game.scene(`Assets/x/${room}/${room}_LOGIC.unity`, logic);
        game.scene(`Assets/x/${room}/${room}_DECO.unity`, deco);
    }
    addIcons(game, ENEMY_ICONS);
    return game;
}

const BEFORE_PREFAB = 14;

/** Points in a room that each make one of these in `game`: an enemy's id, or null for a point that makes none. */
export function spawnPoints(game: FakeGame): (kind: string | null) => FakeThing {
    const prefabs = new Map<string, number>();
    const prefabOf = (kind: string) => {
        const held = prefabs.get(kind);
        if (held !== undefined) return held;
        /* what an enemy's prefab has beside its own script: one with no text, one with another's */
        const id = game.prefab([
            script('Gameplay.Walker', new ByteWriter().i32(-1)),
            script('Gameplay.Label', new ByteWriter().string('EN')),
            script('Gameplay.Enemies.Enemy', new ByteWriter().string(kind)),
        ]);
        prefabs.set(kind, id);
        return id;
    };
    return kind => {
        const fields = new ByteWriter().i32(...Array<number>(BEFORE_PREFAB).fill(0));
        return { at: [1, 1], components: [script(SPAWN, fields.ref(kind === null ? 0 : RESOURCES, kind === null ? 0 : prefabOf(kind)))] };
    };
}

/** The made-up world with a point that makes each of these, all in one room. */
export function withEnemies(kinds: readonly string[] = ENEMIES.map(e => e.id)): FakeGame {
    const game = new FakeGame();
    const [layout, logic] = need(ROOMS[MILL_WEST], 'no mill');
    const rooms = { ...ROOMS, [MILL_WEST]: [layout, [...logic, ...kinds.map(spawnPoints(game))]] as const };
    return fakeWorld(CELLS, rooms, undefined, game);
}

/** A game with only the scenes and the sheets the people's and bosses' pictures are cut from. */
export function fakePortraits(): FakeGame {
    const game = new FakeGame();
    addIcons(game, PORTRAITS);
    return game;
}
