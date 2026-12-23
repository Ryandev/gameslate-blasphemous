import { Bytes, type MonoAnswer, type MonoFound } from '@gameslate/sdk';
import type { GameMemory } from '@gameslate/sdk/plugin';
import { need } from '../unity/need.js';
import type { MapCell } from './cell-map.js';
import { QUERY } from './running.js';

/*
 * A made-up running game: objects of the classes the plugin asks for, with their fields at places
 * picked here (none the game's, so nothing passes by knowing them). No place or name is the game's.
 */

const POINTER = 8;
/* apart enough for a rectangle, and off a pointer's own size so a mix-up shows */
const FIELD_SPACE = 24;
const FIRST_FIELD = 40;
const OBJECTS = { stringLength: 12, stringChars: 18, arrayLength: 20, arrayItems: 36 };
const STATICS = 0x5000n;
const HEAP = 0x10_0000n;

const layout = (): MonoFound => ({
    kind: 'found',
    classes: Object.fromEntries(
        Object.entries(QUERY).map(([key, { fields = [], statics = [] }]) => [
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
    cells: ReadonlyArray<MapCell & { revealed: boolean }>;
    mapName?: string;
    held?: readonly string[];
    flags?: Readonly<Record<string, boolean>>;
}

export class FakeGame {
    readonly found = layout();
    private readonly bytes = new Map<bigint, number>();
    private next = HEAP;
    answer: MonoAnswer = this.found;
    refreshes = 0;
    /** an address that can't be read now */
    unreadable: bigint | null = null;
    /** the addresses read */
    readonly reads: bigint[] = [];

    readonly memory: GameMemory = {
        buildId: 'c25a070b81b5c2cfe297457cf768cd9f8ee1862e',
        commandLine: [],
        moduleBase: 0n,
        read: (at, length) => {
            this.reads.push(at);
            if (at === this.unreadable) return null;
            const out = new Uint8Array(length);
            for (let i = 0; i < length; i++) {
                const byte = this.bytes.get(at + BigInt(i));
                if (byte === undefined) return null;
                out[i] = byte;
            }
            return new Bytes(out);
        },
        readMany: (addresses, length) => addresses.map(at => this.memory.read(at, length)),
        mono: { find: () => this.answer },
        isValidRange: () => true,
        resolveSymbol: () => null,
        refreshMappings: () => {
            this.refreshes++;
        },
    };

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
        for (let i = 0; i < length; i++) this.bytes.set(at + BigInt(i), view.getUint8(i));
    }

    private alloc(length: number): bigint {
        const at = this.next;
        for (let i = 0; i < length; i++) this.bytes.set(at + BigInt(i), 0);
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

    /* no longer than it is, so a read of a fixed length runs past its end */
    text(value: string): bigint {
        const at = this.alloc(OBJECTS.stringChars + value.length * 2);
        this.write(at + BigInt(OBJECTS.stringLength), value.length);
        [...value].forEach((c, i) => {
            const code = c.charCodeAt(0);
            const place = at + BigInt(OBJECTS.stringChars + i * 2);
            this.bytes.set(place, code & 0xff);
            this.bytes.set(place + 1n, code >> 8);
        });
        return at;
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

    /** The objects of a game in this state, and its statics pointing at them. */
    play(state: FakeState): { player: bigint; controller: bigint; cells: readonly bigint[] } {
        const cells = state.cells.map(c =>
            this.object('cell', {
                CellKey: this.object('key', {
                    '<X>k__BackingField': c.column,
                    '<Y>k__BackingField': c.row,
                }),
                ZoneId: this.zone(c.room),
                Type: c.hasPrieDieu ? 1 : 0,
                Bounding: { f32: [c.world.x, c.world.y, c.world.w, c.world.h] },
                Revealed: c.revealed,
            }),
        );
        const controller = this.object('controller', { m_prevPos: { f32: state.at } });
        const player =
            state.alive === null
                ? 0n
                : this.object('player', {
                      '<PlatformCharacterController>k__BackingField': controller,
                      Status: this.object('status', {
                          '<Orientation>k__BackingField': state.facesLeft ? 1 : 0,
                      }),
                      m_CachedPtr: state.alive === false ? 0n : 0x77n,
                  });
        const items = (state.held ?? []).map(id => this.object('item', { id: this.text(id) }));
        const flags = Object.entries(state.flags ?? {}).map(([id, value]) =>
            this.object('flag', { id: this.text(id), value }),
        );
        const managers: Record<string, bigint> = {
            '<NewMapManager>k__BackingField': this.object('maps', {
                CurrentMap: this.object('map', {
                    Name: this.text(state.mapName ?? 'CvstodiaDLC3'),
                    Cells: this.list(cells),
                }),
                '<CurrentScene>k__BackingField': this.zone(state.room),
            }),
            '<Logic>k__BackingField': this.object('logic', {
                '<Penitent>k__BackingField': player,
            }),
            '<InventoryManager>k__BackingField': this.object('inventory', {
                ownRellics: this.list(items.slice(0, 1)),
                ownBeads: this.list([]),
                ownQuestItems: this.list(items.slice(1)),
                ownPrayers: this.list([]),
                ownCollectibleItems: this.list([]),
                ownSwords: this.list([]),
            }),
            '<Events>k__BackingField': this.object('events', {
                flags: this.object('dictionary', {
                    /* a place emptied again, as a dictionary leaves one */
                    valueSlots: this.array([0n, ...flags]),
                    touchedSlots: flags.length + 1,
                }),
            }),
        };
        for (const [name, at] of Object.entries(this.found.classes.core?.statics ?? {}))
            this.write(at, need(managers[name], `no ${name}`));
        return { player, controller, cells };
    }

    /** The statics of a game that has started nothing yet. */
    boot(): void {
        for (const at of Object.values(this.found.classes.core?.statics ?? {})) this.write(at, 0n);
    }

    set(object: bigint, key: string, field: string, value: Value): void {
        this.write(this.fieldAt(object, key, field), value);
    }
}
