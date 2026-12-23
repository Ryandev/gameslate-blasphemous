import { append, getMonoStatic, type MonoFound, type MonoQuery } from '@gameslate/sdk';
import type { GameMemory } from '@gameslate/sdk/plugin';
import { InSteps, pieces } from '../unity/in-steps.js';
import { LIST, LIST_CLASS, NO_OBJECT, Objects, Unread } from '../unity/objects.js';
import type { Point } from '../unity/scene.js';
import { DATA_MAP_NAME, isMapRoom, type MapCell } from './cell-map.js';
import { isOnGrid } from './explored.js';
import { slotsByRoom, type Slot } from './slots.js';

/*
 * The running game's own objects: where the player is, the room, the map's cells and what was found.
 * Class and field names are from the game's own assemblies; nothing here is an address. The process
 * holds more than the game, so a text goes on only when it has the shape of what was asked for.
 *
 * Checked on a test program running the game's own Mono, and not yet in play (docs/probe.md).
 */

const GAME = 'Assembly-CSharp';
/* how C# names the field behind a property */
const behind = (property: string) => `<${property}>k__BackingField`;

const managers = (name: string) => ({
    assembly: GAME,
    namespace: 'Framework.Managers',
    name,
});
const map = (name: string, fields: string[]) => ({
    assembly: GAME,
    namespace: 'Framework.Map',
    name,
    fields,
});

const MANAGERS = ['NewMapManager', 'Logic', 'InventoryManager', 'Events'] as const;
/* what the player holds, a list for each kind of item */
const OWNED = [
    'ownRellics',
    'ownBeads',
    'ownQuestItems',
    'ownPrayers',
    'ownCollectibleItems',
    'ownSwords',
];
/* the fields read together, and their bytes */
const ZONE_PARTS = { _district: 8, _zone: 8, _scene: 8 };
const CELL_PARTS = { CellKey: 8, ZoneId: 8, Type: 4, Bounding: 16 };
const KEY_PARTS = { [behind('X')]: 4, [behind('Y')]: 4 };

export const QUERY: MonoQuery = {
    core: { ...managers('Core'), statics: MANAGERS.map(behind) },
    maps: { ...managers('NewMapManager'), fields: ['CurrentMap', behind('CurrentScene')] },
    logic: { ...managers('LogicManager'), fields: [behind('Penitent')] },
    inventory: { ...managers('InventoryManager'), fields: OWNED },
    events: { ...managers('EventManager'), fields: ['flags'] },
    map: map('MapData', ['Name', 'Cells']),
    cell: map('CellData', [...Object.keys(CELL_PARTS), 'Revealed']),
    key: map('CellKey', Object.keys(KEY_PARTS)),
    zone: map('ZoneKey', Object.keys(ZONE_PARTS)),
    flag: { assembly: GAME, name: 'FlagObject', fields: ['id', 'value'] },
    item: {
        assembly: GAME,
        namespace: 'Framework.Inventory',
        name: 'BaseInventoryObject',
        fields: ['id'],
    },
    player: {
        assembly: GAME,
        namespace: 'Gameplay.GameControllers.Penitent',
        name: 'Penitent',
        fields: [behind('PlatformCharacterController'), 'Status', 'm_CachedPtr'],
    },
    status: {
        assembly: GAME,
        namespace: 'Framework.FrameworkCore',
        name: 'EntityStatus',
        fields: [behind('Orientation')],
    },
    controller: {
        assembly: `${GAME}-firstpass`,
        namespace: 'CreativeSpore.SmartColliders',
        name: 'PlatformCharacterController',
        fields: ['m_prevPos'],
    },
    [LIST]: LIST_CLASS,
    dictionary: {
        assembly: 'mscorlib',
        namespace: 'System.Collections.Generic',
        name: 'Dictionary`2',
        fields: ['valueSlots', 'touchedSlots'],
    },
};

export interface Player {
    /** in the room's own world */
    readonly at: Point;
    readonly facesLeft: boolean;
}

export interface Sample {
    /** null with nobody to play: the menu, a load */
    readonly player: Player | null;
    /** the room's scene, `D01Z02S03`; null outside the map's rooms */
    readonly room: string | null;
    /** each room's cells, and what the game's map shows of them; null with no map loaded */
    readonly map: {
        readonly slots: ReadonlyMap<string, readonly Slot[]>;
        readonly explored: readonly MapCell[];
    } | null;
    /** the pin ids of what was found (pins.ts) */
    readonly found: readonly string[];
}

/* well past the game's own, and far short of a misread number */
const MOST_CELLS = 4000;
const MOST_FLAGS = 4000;
const MOST_ITEMS = 500;
const MOST_UNITS = 100_000;
const NAME_CHARS = 40;
/* what one poll does of a long look: on a busy laptop a whole one took over the sandbox's 250 ms
 * a call (2026-12-23), and the same laptop does a piece in a fifth of that */
const CELLS_A_POLL = 100;
const FLAGS_A_POLL = 100;
/* a thousand cells, which change as the player walks: once a second is enough */
const POLLS_AN_EXPLORED = 5;

const LEFT = 1;
const PRIE_DIEU_CELL = 1;
/* an item's id, as `readItem` finds it in a room: two letters and a number */
const ITEM_ID = /^[A-Z]{2}\d{1,3}$/;
const OWNED_FLAG = /^([A-Z]{2}\d{1,3})_OWNED$/;
const CHERUB_FLAG = /^RESCUED_CHERUB_(\d{1,3})$/;

/** The pin id a set flag stands for; null for any other flag. */
export function pinOfFlag(flag: string): string | null {
    const cherub = CHERUB_FLAG.exec(flag)?.[1];
    if (cherub !== undefined) return `cherub_${cherub}`;
    return OWNED_FLAG.exec(flag)?.[1] ?? null;
}

/** A list in the game, as it stood when it was read. */
interface Held {
    readonly items: bigint;
    readonly count: number;
}

interface LiveMap {
    readonly from: Held;
    readonly objects: readonly bigint[];
    readonly cells: readonly MapCell[];
    readonly slots: ReadonlyMap<string, readonly Slot[]>;
}

const isSame = (a: Held | null, b: Held): boolean => a?.items === b.items && a.count === b.count;

export class RunningGame {
    private readonly objects: Objects;
    private readonly statics: readonly bigint[];
    private polls = 0;
    private data = NO_OBJECT;
    private liveMap: LiveMap | null = null;
    private explored: readonly MapCell[] = [];
    private readonly mapLook = new InSteps(() => this.readMap(this.data));
    private inventory = NO_OBJECT;
    private events = NO_OBJECT;
    private found: readonly string[] = [];
    private readonly foundLook = new InSteps(() => this.readFound());

    constructor(memory: GameMemory, classes: MonoFound) {
        this.objects = new Objects(memory, classes);
        this.statics = MANAGERS.map(name => getMonoStatic(classes, 'core', behind(name)));
    }

    /** Null until the game has started its managers. Throws `Unread` when it moved underneath. */
    sample(): Sample | null {
        const managersNow = this.objects.at(this.statics, 8).map(b => b.readBigUInt64LE());
        const [maps, logic, inventory, events] = managersNow;
        if (!maps || !logic || !inventory || !events) return null;
        this.polls++;
        [this.inventory, this.events] = [inventory, events];
        this.found = this.foundLook.step()?.value ?? this.found;
        const scene = this.objects.followOne(maps, 'maps', behind('CurrentScene'));
        return {
            player: this.player(this.objects.followOne(logic, 'logic', behind('Penitent'))),
            room: scene === NO_OBJECT ? null : (this.rooms([scene])[0] ?? null),
            map: this.map(this.objects.followOne(maps, 'maps', 'CurrentMap')),
            found: this.found,
        };
    }

    private player(penitent: bigint): Player | null {
        if (penitent === NO_OBJECT) return null;
        /* a destroyed Unity object stays in memory with its last values, its engine half gone */
        if (this.objects.followOne(penitent, 'player', 'm_CachedPtr') === NO_OBJECT) return null;
        const controller = this.objects.followOne(
            penitent,
            'player',
            behind('PlatformCharacterController'),
        );
        const status = this.objects.followOne(penitent, 'player', 'Status');
        if (controller === NO_OBJECT || status === NO_OBJECT) return null;
        const [place] = this.objects.each([controller], 'controller', 'm_prevPos', 8);
        const [facing] = this.objects.each([status], 'status', behind('Orientation'), 4);
        const at: Point = [place?.readFloatLE(0) ?? NaN, place?.readFloatLE(4) ?? NaN];
        if (!at.every(n => Math.abs(n) <= MOST_UNITS)) throw new Unread();
        return { at, facesLeft: facing?.readInt32LE() === LEFT };
    }

    /* each zone key's room; null for one the map doesn't have */
    private rooms(zones: readonly bigint[]): Array<string | null> {
        const { at, read } = this.objects.parts(zones, 'zone', ZONE_PARTS);
        const parts = at.map(place =>
            this.objects.texts(
                read.map(zone => zone.readBigUInt64LE(place)),
                NAME_CHARS,
            ),
        );
        return zones.map((_, i) => {
            const room = parts.map(texts => texts[i] ?? '').join('');
            return isMapRoom(room) ? room : null;
        });
    }

    private map(data: bigint): Sample['map'] {
        if (data === NO_OBJECT) return null;
        const now = this.objects.held(this.objects.followOne(data, 'map', 'Cells'), MOST_CELLS);
        if (now.count === 0) return null;
        if (data !== this.data) this.mapLook.restart();
        this.data = data;
        let live = this.liveMap;
        const isNew = !isSame(live?.from ?? null, now);
        if (isNew) {
            this.liveMap = null;
            live = this.mapLook.step()?.value ?? null;
        }
        if (!live) return null;
        if (isNew || this.polls % POLLS_AN_EXPLORED === 0) {
            const shown = this.objects.each(live.objects, 'cell', 'Revealed', 1);
            this.explored = live.cells.filter((_, i) => shown[i]?.readUInt8() === 1);
        }
        /* kept only once its explored cells were read too */
        this.liveMap = live;
        return { slots: live.slots, explored: this.explored };
    }

    /* the cells' places and rooms, which stay as they are for as long as the map is loaded */
    private *readMap(data: bigint): Generator<undefined, LiveMap | null> {
        const [name] = this.objects.texts([this.objects.followOne(data, 'map', 'Name')], NAME_CHARS);
        /* an older set of chapters has a map of its own, which isn't the one drawn */
        if (name?.toLowerCase() !== DATA_MAP_NAME) return null;
        const from = this.objects.held(this.objects.followOne(data, 'map', 'Cells'), MOST_CELLS);
        const objects = this.objects.array(from.items, from.count);
        const cells: MapCell[] = [];
        for (const some of pieces(objects, CELLS_A_POLL)) {
            append(cells, this.cells(some));
            yield;
        }
        return { from, objects, cells, slots: slotsByRoom(cells) };
    }

    private cells(objects: readonly bigint[]): MapCell[] {
        const { at, read } = this.objects.parts(objects, 'cell', CELL_PARTS);
        const [key = 0, zone = 0, kind = 0, bounds = 0] = at;
        const rooms = this.rooms(read.map(cell => cell.readBigUInt64LE(zone)));
        const keys = this.objects.parts(
            read.map(cell => cell.readBigUInt64LE(key)),
            'key',
            KEY_PARTS,
        );
        const [column = 0, row = 0] = keys.at;
        return read.map((cell, i): MapCell => {
            const room = rooms[i];
            const place = {
                column: keys.read[i]?.readInt32LE(column) ?? -1,
                row: keys.read[i]?.readInt32LE(row) ?? -1,
            };
            const [x, y, w, h] = [
                cell.readFloatLE(bounds),
                cell.readFloatLE(bounds + 4),
                cell.readFloatLE(bounds + 8),
                cell.readFloatLE(bounds + 12),
            ];
            /* a map half filled, or not one: looked at again */
            if (!room || !isOnGrid(place) || !(w > 0 && h > 0)) throw new Unread();
            return {
                ...place,
                room,
                hasPrieDieu: cell.readInt32LE(kind) === PRIE_DIEU_CELL,
                world: { x, y, w, h },
            };
        });
    }

    /* The game sets a flag when an item is first picked up, and keeps it when the item is given
     * away; quest items get none, so those are known only while they are held. */
    private *readFound(): Generator<undefined, string[]> {
        const held = OWNED.flatMap(kind => {
            const list = this.objects.followOne(this.inventory, 'inventory', kind);
            const { items, count } = this.objects.held(list, MOST_ITEMS);
            return this.objects.array(items, count);
        });
        const found = new Set(
            this.objects
                .texts(this.objects.follow(held, 'item', 'id'), NAME_CHARS)
                .filter((id): id is string => id !== null && ITEM_ID.test(id)),
        );
        const { events } = this;
        const flags = this.flags(events);
        for (const some of pieces(this.objects.array(flags.items, flags.count), FLAGS_A_POLL)) {
            yield;
            /* another save was loaded, or a flag was added: these are no longer its places */
            if (this.events !== events || !isSame(flags, this.flags(events))) throw new Unread();
            for (const flag of this.setFlags(some)) {
                const pin = pinOfFlag(flag);
                if (pin !== null) found.add(pin);
            }
        }
        return [...found];
    }

    private flags(events: bigint): Held {
        const flags = this.objects.followOne(events, 'events', 'flags');
        const [used] = this.objects.each([flags], 'dictionary', 'touchedSlots', 4);
        const count = used?.readInt32LE() ?? -1;
        if (count < 0 || count > MOST_FLAGS) throw new Unread();
        return { items: this.objects.followOne(flags, 'dictionary', 'valueSlots'), count };
    }

    private setFlags(slots: readonly bigint[]): string[] {
        /* a place in the dictionary emptied again */
        const all = slots.filter(flag => flag !== NO_OBJECT);
        const values = this.objects.each(all, 'flag', 'value', 1);
        const set = all.filter((_, i) => values[i]?.readUInt8() === 1);
        return this.objects
            .texts(this.objects.follow(set, 'flag', 'id'), NAME_CHARS)
            .filter(id => id !== null);
    }
}
