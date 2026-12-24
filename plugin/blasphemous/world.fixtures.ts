import { ByteWriter } from '../unity/archive.fixtures.js';
import { box, FakeGame, polygon, script, type FakeThing } from '../unity/game.fixtures.js';
import { languages } from '../unity/localization.fixtures.js';
import { spriteOn, textureOf } from '../unity/sprite.fixtures.js';
import { BOSSES } from './bosses.js';
import { CARRIED, itemIds } from './items.js';

/*
 * A made-up world of two zones (the later one first by name, and the bigger), in the shapes the game keeps its own in: two rooms side by side in
 * "Windmill", one of them a screen that stands off the grid, a room of "Abbey" below, and a
 * cellar the map leaves out. No place, name or number in it is the game's.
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

function cellMap(cells: readonly FakeCell[]): ByteWriter {
    const w = new ByteWriter();
    open(open(w, 'Cells'), 'CellsDict');
    w.u8(6).i64(cells.length + 1);
    /* a place on the grid with no cell */
    int(int(open(open(w)), 'X', 0), 'Y', 0).u8(5).u8(46).u8(5);
    for (const { column, row, room, kind = NORMAL, world } of cells) {
        int(int(open(open(w)), 'X', column), 'Y', row).u8(5);
        const [district, zone, scene] = [room.slice(0, 3), room.slice(3, 6), room.slice(6)];
        text(text(text(open(open(w), 'ZoneId'), '_district', district), '_zone', zone), '_scene', scene);
        int(w.u8(5), 'Type', kind);
        open(w, 'CalculatedWorldBounding');
        for (const v of world) w.u8(32).f32(v);
        w.u8(5).u8(5).u8(5);
    }
    return w.u8(7).u8(5).u8(5).u8(49);
}

const item = (kind: number, id: string) =>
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

type RoomScenes = Readonly<Record<string, readonly [layout: FakeThing[], logic: FakeThing[]]>>;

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

/** `ownId`: what an item's prefab says its id is. */
export function fakeWorld(
    cells = CELLS,
    rooms: RoomScenes = ROOMS,
    ownId = (id: string) => id,
): FakeGame {
    const map = cellMap(cells);
    const game = new FakeGame()
        .asset(
            'new maps/cvstodiadlc3',
            script('MapData', new ByteWriter().i32(0, map.length).bytes(map.done())),
        )
        .resource('i2languages', languages({ 'Map/D31_Z01': 'Windmill', 'Map/D32_Z04': 'Abbey', ...BOSS_NAMES }))
        .resource('inventory/languages', languages({ ...ITEM_NAMES, ...CARRIED_NAMES }))
        .scene('Assets/#Design/Scenes/UI/Landing.unity');
    addItems(game, ownId);
    for (const [room, [layout, logic]] of Object.entries(rooms)) {
        game.scene(`Assets/x/${room}/${room}_LAYOUT.unity`, layout);
        game.scene(`Assets/x/${room}/${room}_LOGIC.unity`, logic);
    }
    return game;
}
