import { Bytes, type MonoAnswer, type MonoFound, type MonoQuery } from '@gameslate/sdk';
import type { GameMemory } from '@gameslate/sdk/plugin';
import { need } from '../unity/need.js';
import type { MapCell } from './cell-map.js';
import { FOUND_QUERY, OWNED } from './found.js';
import { PLACE_QUERY } from './running.js';
import { VITALS_QUERY } from './vitals.js';

/*
 * A made-up running game: objects of the classes the plugin asks for, with their fields at places
 * picked here (none the game's, so nothing passes by knowing them). No place or name is the game's.
 */

/* every lookup's classes in one answer, each with all that is asked of it */
const QUERY = new Map<string, { fields: string[]; statics: string[] }>();
for (const query of [PLACE_QUERY, FOUND_QUERY, VITALS_QUERY])
    for (const [key, { fields = [], statics = [] }] of Object.entries(query)) {
        const held = QUERY.get(key) ?? { fields: [], statics: [] };
        QUERY.set(key, {
            fields: [...new Set([...held.fields, ...fields])],
            statics: [...new Set([...held.statics, ...statics])],
        });
    }

const POINTER = 8;
/* apart enough for a rectangle, and off a pointer's own size so a mix-up shows */
const FIELD_SPACE = 24;
const FIRST_FIELD = 40;
const OBJECTS = { stringLength: 12, stringChars: 18, arrayLength: 20, arrayItems: 36 };
/* 'Z's: a text read too long shows */
const AFTER_TEXT = new Uint8Array(128).fill(0x5a);
const STATICS = 0x5000n;
const HEAP = 0x1_0000n;
/* room for a thousand of everything */
const MEMORY_BYTES = 4 * 1024 * 1024;

const layout = (): MonoFound => ({
    kind: 'found',
    classes: Object.fromEntries(
        [...QUERY].map(([key, { fields, statics }]) => [
            key,
            {
                fields: Object.fromEntries(fields.map((f, i) => [f, FIRST_FIELD + i * FIELD_SPACE])),
                statics: Object.fromEntries(statics.map((f, i) => [f, STATICS + BigInt(i * POINTER)])),
            },
        ]),
    ),
    objects: OBJECTS,
});

type Value = bigint | number | boolean | { f32: readonly number[] };

export interface FakeState {
    room: string;
    at: readonly [number, number];
    facesLeft?: boolean;
    /** false: the player's object is destroyed; null: there is none */
    alive?: boolean | null;
    /** null for a place the game's list leaves empty */
    cells: ReadonlyArray<(MapCell & { revealed: boolean }) | null>;
    mapName?: string;
    held?: readonly string[];
    flags?: Readonly<Record<string, boolean>>;
    vitals?: Partial<FakeVitals>;
    /** the main menu is 0, a new game 1 */
    mode?: number;
}

/* one stat as the game holds it: what is left, its most, and the cap on that */
type FakeStat = readonly [current: number, final: number, max: number];

export interface FakeVitals {
    life: FakeStat;
    fervour: FakeStat;
    flask: FakeStat;
    purge: FakeStat;
    /** how many fragments of guilt lie about */
    guilt: number;
    /** the penitence that leaves only one */
    isSingle: boolean;
}
const VITALS: FakeVitals = {
    life: [80.5, 120, 400],
    fervour: [30, 90, 60],
    flask: [1, 3, 9],
    purge: [1234.9, 1e9, 1e9],
    guilt: 2,
    isSingle: false,
};
export const MOST_DROPS = 6;

export class FakeGame {
    readonly found = layout();
    private readonly bytes = new Uint8Array(MEMORY_BYTES);
    /* 1 where something is: a read of anywhere else fails */
    private readonly there = new Uint8Array(MEMORY_BYTES);
    private next = HEAP;
    answer: MonoAnswer = this.found;
    /** another answer to one of the lookups */
    readonly answers = new Map<MonoQuery, MonoAnswer>();
    refreshes = 0;
    /** an address that can't be read now */
    unreadable: bigint | null = null;
    /** the flags' dictionary, once there is a game */
    dictionary = 0n;
    /** the flag objects in it */
    flags: readonly bigint[] = [];
    private map = 0n;
    /** what names the player */
    logic = 0n;
    /** what says whether a game is played */
    modes = 0n;
    /** health, fervour, flasks and tears */
    readonly stats: bigint[] = [];
    /** what the game does as soon as an address was read */
    afterRead: (at: bigint) => void = () => {};
    /** what the plugin's log says */
    readonly said: string[] = [];
    /** the addresses read */
    readonly reads: bigint[] = [];

    readonly memory: GameMemory = {
        buildId: 'c25a070b81b5c2cfe297457cf768cd9f8ee1862e',
        commandLine: [],
        moduleBase: 0n,
        read: (at, length) => {
            this.reads.push(at);
            if (at === this.unreadable) return null;
            const from = Number(at);
            if (from + length > MEMORY_BYTES || this.there.subarray(from, from + length).includes(0))
                return null;
            const read = new Bytes(this.bytes.slice(from, from + length));
            this.afterRead(at);
            return read;
        },
        readMany: (addresses, length) => addresses.map(at => this.memory.read(at, length)),
        mono: { find: query => this.answers.get(query) ?? this.answer },
        log: line => this.said.push(line),
        isValidRange: () => true,
        resolveSymbol: () => null,
        refreshMappings: () => {
            this.refreshes++;
        },
    };

    private put(at: bigint, bytes: Uint8Array): void {
        this.bytes.set(bytes, Number(at));
        this.there.fill(1, Number(at), Number(at) + bytes.length);
    }

    private write(at: bigint, value: Value): void {
        const view = new DataView(new ArrayBuffer(16));
        let length = POINTER;
        if (typeof value === 'bigint') view.setBigUint64(0, value, true);
        else if (typeof value === 'number') [length] = [4, view.setInt32(0, value, true)];
        else if (typeof value === 'boolean') [length] = [1, view.setUint8(0, value ? 1 : 0)];
        else {
            length = value.f32.length * 4;
            value.f32.forEach((v, i) => view.setFloat32(i * 4, v, true));
        }
        this.put(at, new Uint8Array(view.buffer, 0, length));
    }

    private alloc(length: number): bigint {
        const at = this.next;
        this.put(at, new Uint8Array(length));
        /* a gap no object fills: reading past one is seen */
        this.next += BigInt(length + 16);
        return at;
    }

    fieldAt(object: bigint, key: string, field: string): bigint {
        const at = need(this.found.classes[key]?.fields[field], `${key} has no ${field}`);
        return object + BigInt(at);
    }

    object(key: string, values: Readonly<Record<string, Value>>): bigint {
        const at = this.alloc(FIRST_FIELD + FIELD_SPACE * 8);
        for (const [field, value] of Object.entries(values))
            this.write(this.fieldAt(at, key, field), value);
        return at;
    }

    /* With other things after it, as in a real heap; or the last thing in one, where a read of a
     * fixed length runs past the end. */
    text(value: string, isLast = false): bigint {
        const length = OBJECTS.stringChars + value.length * 2;
        const at = this.alloc(isLast ? length : length + AFTER_TEXT.length);
        if (!isLast) this.put(at + BigInt(length), AFTER_TEXT);
        this.write(at + BigInt(OBJECTS.stringLength), value.length);
        [...value].forEach((c, i) => {
            const code = c.charCodeAt(0);
            const place = at + BigInt(OBJECTS.stringChars + i * 2);
            this.put(place, Uint8Array.of(code & 0xff, code >> 8));
        });
        return at;
    }

    setLength(text: bigint, length: number): void {
        this.write(text + BigInt(OBJECTS.stringLength), length);
    }

    private array(objects: readonly bigint[]): bigint {
        const at = this.alloc(OBJECTS.arrayItems + objects.length * POINTER);
        objects.forEach((o, i) => this.write(at + BigInt(OBJECTS.arrayItems + i * POINTER), o));
        return at;
    }

    private list(objects: readonly bigint[]): bigint {
        /* a list keeps room for more than it holds */
        return this.object('list', { _items: this.array([...objects, 0n]), _size: objects.length });
    }

    private zone(room: string): bigint {
        return this.object('zone', {
            _district: this.text(room.slice(0, 3)),
            _zone: this.text(room.slice(3, 6)),
            _scene: this.text(room.slice(6)),
        });
    }

    private slots(flags: Readonly<Record<string, boolean>>): { valueSlots: bigint; touchedSlots: number } {
        const all = Object.entries(flags).map(([id, value]) =>
            this.object('flag', { id: this.text(id), value }),
        );
        this.flags = all;
        /* a place emptied again, as a dictionary leaves one */
        return { valueSlots: this.array([0n, ...all]), touchedSlots: all.length + 1 };
    }

    /** The same dictionary with these flags, in new places, as one that grew. */
    regrow(flags: Readonly<Record<string, boolean>>): void {
        for (const [field, value] of Object.entries(this.slots(flags)))
            this.set(this.dictionary, 'dictionary', field, value);
    }

    private cell(c: FakeState['cells'][number]): bigint {
        if (c === null) return 0n;
        return this.object('cell', {
            CellKey: this.object('key', {
                '<X>k__BackingField': c.column,
                '<Y>k__BackingField': c.row,
            }),
            ZoneId: this.zone(c.room),
            Type: c.hasPrieDieu ? 1 : 0,
            Bounding: { f32: [c.world.x, c.world.y, c.world.w, c.world.h] },
            Revealed: c.revealed,
        });
    }

    /** The same map with these cells, in a new list. */
    refill(cells: FakeState['cells']): void {
        this.set(this.map, 'map', 'Cells', this.list(cells.map(c => this.cell(c))));
    }

    /** The objects of a game in this state, and its statics pointing at them. */
    play(state: FakeState): { player: bigint; controller: bigint; cells: readonly bigint[]; items: readonly bigint[] } {
        const cells = state.cells.map(c => this.cell(c));
        this.map = this.object('map', {
            Name: this.text(state.mapName ?? 'CvstodiaDLC3'),
            Cells: this.list(cells),
        });
        const now = { ...VITALS, ...state.vitals };
        const stat = ([current, final, max]: FakeStat) => {
            const at = this.object('stat', {
                _currentValue: { f32: [current] },
                _finalValue: { f32: [final] },
                _maxValue: { f32: [max] },
            });
            this.stats.push(at);
            return at;
        };
        this.stats.length = 0;
        const stats = this.object('stats', {
            '<Life>k__BackingField': stat(now.life),
            '<Fervour>k__BackingField': stat(now.fervour),
            '<Flask>k__BackingField': stat(now.flask),
            '<Purge>k__BackingField': stat(now.purge),
        });
        this.modes = this.object('modes', { currentMode: state.mode ?? 1 });
        const controller = this.object('controller', { m_prevPos: { f32: state.at } });
        const player =
            state.alive === null
                ? 0n
                : this.object('player', {
                      '<PlatformCharacterController>k__BackingField': controller,
                      Status: this.object('status', {
                          '<Orientation>k__BackingField': state.facesLeft ? 1 : 0,
                      }),
                      Stats: stats,
                      m_CachedPtr: state.alive === false ? 0n : 0x77n,
                  });
        const items = (state.held ?? []).map(id => this.object('item', { id: this.text(id) }));
        this.dictionary = this.object('dictionary', this.slots(state.flags ?? {}));
        this.logic = this.object('logic', { '<Penitent>k__BackingField': player });
        const managers: Record<string, bigint> = {
            '<NewMapManager>k__BackingField': this.object('maps', {
                CurrentMap: this.map,
                '<CurrentScene>k__BackingField': this.zone(state.room),
            }),
            '<Logic>k__BackingField': this.logic,
            '<InventoryManager>k__BackingField': this.object('inventory', {
                ...Object.fromEntries(
                    OWNED.map((kind, i) => [
                        kind,
                        this.list(items.filter((_, n) => n % OWNED.length === i)),
                    ]),
                ),
            }),
            '<GuiltManager>k__BackingField': this.object('guilt', {
                guiltDrops: this.list(Array.from({ length: now.guilt }, () => 0x99n)),
                DropSingleGuilt: now.isSingle,
                guiltConfig: this.object('guiltConfig', { maxDeathsDrops: MOST_DROPS }),
            }),
            '<GameModeManager>k__BackingField': this.modes,
            '<Events>k__BackingField': this.object('events', {
                flags: this.dictionary,
            }),
        };
        for (const [name, at] of Object.entries(this.found.classes.core?.statics ?? {}))
            this.write(at, need(managers[name], `no ${name}`));
        return { player, controller, cells, items };
    }

    /** The statics of a game that has started nothing yet. */
    boot(): void {
        for (const at of Object.values(this.found.classes.core?.statics ?? {})) this.write(at, 0n);
    }

    set(object: bigint, key: string, field: string, value: Value): void {
        this.write(this.fieldAt(object, key, field), value);
    }
}
