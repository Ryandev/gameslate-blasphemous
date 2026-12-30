import { append, getMonoStatic, type MonoFound, type MonoQuery } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { InSteps, pieces } from '../unity/in-steps.js';
import { finished, unfinished, type Look } from '../unity/steady.js';
import { isSame, LIST, LIST_CLASS, NO_OBJECT, Objects, Unread, type Held } from '../unity/objects.js';
import type { Point } from '../unity/scene.js';
import { DATA_MAP_NAME, isMapRoom, type MapCell } from './cell-map.js';
import { isOnGrid } from './explored.js';
import { slotsByRoom, type Slot } from './slots.js';

/*
 * The running game's own objects: where the player is, the room, and the map's cells.
 * Class and field names are from the game's own assemblies; nothing here is an address. The process
 * holds more than the game, so a text goes on only when it has the shape of what was asked for.
 *
 * Checked on a test program running the game's own Mono, and not yet in play (docs/probe.md).
 */

export const GAME = 'Assembly-CSharp';
/* how C# names the field behind a property */
export const behind = (property: string) => `<${property}>k__BackingField`;

export const managers = (name: string) => ({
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

/* the fields read together, and their bytes */
const ZONE_FIELDS = ['_district', '_zone', '_scene'] as const;
const ZONE_PARTS = { _district: 8, _zone: 8, _scene: 8 };
const CELL_PARTS = { CellKey: 8, ZoneId: 8, Type: 4, Bounding: 16 };
const KEY_PARTS = { '<X>k__BackingField': 4, '<Y>k__BackingField': 4 };

/** What the player's place and the map are read from. */
export const PLACE_QUERY: MonoQuery = {
    core: { ...managers('Core'), statics: [behind('NewMapManager'), behind('Logic')] },
    maps: { ...managers('NewMapManager'), fields: ['CurrentMap', behind('CurrentScene')] },
    logic: { ...managers('LogicManager'), fields: [behind('Penitent')] },
    map: map('MapData', ['Name', 'Cells']),
    cell: map('CellData', [...Object.keys(CELL_PARTS), 'Revealed']),
    key: map('CellKey', Object.keys(KEY_PARTS)),
    zone: map('ZoneKey', [...ZONE_FIELDS]),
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
};

export interface Player {
    /** in the room's own world */
    readonly at: Point;
    readonly facesLeft: boolean;
}

export interface Place {
    /** null with nobody to play: the menu, a load */
    readonly player: Player | null;
    /** the room's scene, `D01Z02S03`; null outside the map's rooms */
    readonly room: string | null;
}

/** Each room's cells, and those the game's map shows. */
export interface LiveMap {
    readonly slots: ReadonlyMap<string, readonly Slot[]>;
    readonly explored: readonly MapCell[];
}

/* well past the game's own, and far short of a misread number */
const MOST_CELLS = 4000;
export const MOST_UNITS = 100_000;
export const NAME_CHARS = 40;
/* what one poll does of a long look: on a busy laptop a whole one took over the sandbox's 250 ms
 * a call (2026-12-23), and the same laptop does a piece in a fifth of that */
const CELLS_A_POLL = 100;
/* a thousand cells, which change as the player walks: once a second is enough */
const POLLS_AN_EXPLORED = 5;

/** The game's number for facing left (`EntityOrientation`), of the player and of enemies. */
export const LEFT = 1;
const PRIE_DIEU_CELL = 1;

interface Cells {
    readonly from: Held;
    readonly objects: readonly bigint[];
    readonly cells: readonly MapCell[];
    readonly slots: ReadonlyMap<string, readonly Slot[]>;
    /** whether it is the map this plugin draws */
    readonly isDrawn: boolean;
}

/** The player's place, and the map as the game shows it. */
export class RunningGame {
    private readonly objects: Objects;
    private readonly statics: readonly bigint[];
    private polls = 0;
    private data = NO_OBJECT;
    private cells: Cells | null = null;
    private explored: readonly MapCell[] = [];
    private readonly look = new InSteps(() => this.readCells(this.data));

    constructor(
        private readonly memory: GameMemory,
        classes: MonoFound,
    ) {
        this.objects = new Objects(memory, classes);
        this.statics = ['NewMapManager', 'Logic'].map(name =>
            getMonoStatic(classes, 'core', behind(name)),
        );
    }

    /** Null until the game has started its managers. */
    place(): Place | null {
        const managersNow = this.managers();
        if (!managersNow) return null;
        const { maps, logic } = managersNow;
        const scene = this.objects.followOne(maps, 'maps', behind('CurrentScene'));
        return {
            player: this.player(this.objects.followOne(logic, 'logic', behind('Penitent'))),
            room: scene === NO_OBJECT ? null : (this.rooms([scene])[0] ?? null),
        };
    }

    private managers(): { maps: bigint; logic: bigint } | null {
        const [maps, logic] = this.objects.at(this.statics, 8).map(b => b.readBigUInt64LE());
        return maps && logic ? { maps, logic } : null;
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
        if (!at.every(n => Math.abs(n) <= MOST_UNITS)) throw new Unread(`a player at ${at.join()}`);
        return { at, facesLeft: facing?.readInt32LE() === LEFT };
    }

    /* each zone key's room; null for one the map doesn't have */
    private rooms(zones: readonly bigint[]): Array<string | null> {
        const { at, read } = this.objects.parts(zones, 'zone', ZONE_PARTS);
        const parts = ZONE_FIELDS.map(field =>
            this.objects.texts(
                read.map(zone => zone.readBigUInt64LE(at(field))),
                NAME_CHARS,
            ),
        );
        return zones.map((_, i) => {
            const room = parts.map(texts => texts[i] ?? '').join('');
            return isMapRoom(room) ? room : null;
        });
    }

    /** Nothing with no map loaded, and until all of its cells are read. */
    map(): Look<LiveMap> {
        const managersNow = this.managers();
        const data = managersNow
            ? this.objects.followOne(managersNow.maps, 'maps', 'CurrentMap')
            : NO_OBJECT;
        if (data === NO_OBJECT) return finished<LiveMap>(null);
        const now = this.objects.held(this.objects.followOne(data, 'map', 'Cells'), MOST_CELLS);
        if (now.count === 0) return finished<LiveMap>(null);
        if (data !== this.data) {
            this.look.restart();
            this.cells = null;
        }
        this.data = data;
        const isKept = this.cells !== null && isSame(this.cells.from, now);
        if (!isKept) this.cells = null;
        const cells = this.cells ?? this.look.step()?.value;
        /* one of a list the map has since let go is read again */
        if (!cells || !isSame(cells.from, now)) return unfinished<LiveMap>(null);
        if (!isKept || this.polls % POLLS_AN_EXPLORED === 0) {
            const shown = this.objects.each(cells.objects, 'cell', 'Revealed', 1);
            this.explored = cells.cells.filter((_, i) => shown[i]?.readUInt8() === 1);
        }
        this.polls++;
        /* kept only once its explored cells were read too */
        this.cells = cells;
        return finished(
            cells.isDrawn ? { slots: cells.slots, explored: this.explored } : null,
        );
    }

    /* the cells' places and rooms, which stay as they are for as long as the map is loaded */
    private *readCells(data: bigint): Generator<undefined, Cells> {
        const from = this.objects.held(this.objects.followOne(data, 'map', 'Cells'), MOST_CELLS);
        const [name] = this.objects.texts([this.objects.followOne(data, 'map', 'Name')], NAME_CHARS);
        if (!name) throw new Unread('a map of no name');
        /* an older set of chapters has a map of its own, which isn't the one drawn */
        if (name.toLowerCase() !== DATA_MAP_NAME) {
            this.memory.log?.("the game's map is of an older set of chapters: no arrow is shown");
            return { from, objects: [], cells: [], slots: new Map(), isDrawn: false };
        }
        /* a place on the grid the developers left empty */
        const objects = this.objects.array(from.items, from.count).filter(c => c !== NO_OBJECT);
        const cells: MapCell[] = [];
        for (const some of pieces(objects, CELLS_A_POLL)) {
            append(cells, this.cellsOf(some));
            yield;
        }
        return { from, objects, cells, slots: slotsByRoom(cells), isDrawn: true };
    }

    private cellsOf(objects: readonly bigint[]): MapCell[] {
        const { at, read } = this.objects.parts(objects, 'cell', CELL_PARTS);
        const bounds = at('Bounding');
        const rooms = this.rooms(read.map(cell => cell.readBigUInt64LE(at('ZoneId'))));
        const keys = this.objects.parts(
            read.map(cell => cell.readBigUInt64LE(at('CellKey'))),
            'key',
            KEY_PARTS,
        );
        const column = keys.at('<X>k__BackingField');
        const row = keys.at('<Y>k__BackingField');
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
            const isReal = [x, y, w, h].every(n => Math.abs(n) <= MOST_UNITS) && w > 0 && h > 0;
            if (!room || !isOnGrid(place) || !isReal)
                throw new Unread(`a map cell at ${place.column},${place.row}`);
            return {
                ...place,
                room,
                hasPrieDieu: cell.readInt32LE(at('Type')) === PRIE_DIEU_CELL,
                world: { x, y, w, h },
            };
        });
    }
}
