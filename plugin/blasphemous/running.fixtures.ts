import { Bytes, type MonoAnswer, type MonoFound, type MonoQuery, type UnityNativeOffsets } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { need } from '../unity/need.js';
import type { MapCell } from './cell-map.js';
import { FOES_QUERY } from './foes.js';
import { FOUND_QUERY, OWNED } from './found.js';
import { LEVERS_QUERY, OPENED_QUERY } from './opened.js';
import { PLACE_QUERY } from './running.js';
import { VITALS_QUERY } from './vitals.js';

/*
 * A made-up running game: objects of the classes the plugin asks for, with their fields at places
 * picked here (none the game's, so nothing passes by knowing them). No place or name is the game's.
 */

/* every lookup's classes in one answer, each with all that is asked of it */
const QUERY = new Map<string, { fields: string[]; statics: string[] }>();
for (const query of [
    PLACE_QUERY,
    FOUND_QUERY,
    VITALS_QUERY,
    OPENED_QUERY,
    LEVERS_QUERY,
    FOES_QUERY,
])
    for (const [key, { fields = [], statics = [] }] of Object.entries(query)) {
        const held = QUERY.get(key) ?? { fields: [], statics: [] };
        QUERY.set(key, {
            fields: [...new Set([...held.fields, ...fields])],
            statics: [...new Set([...held.statics, ...statics])],
        });
    }

/* a lever's mark apart from a gate's, so that one read as the other shows */
QUERY.get('lever')?.fields.unshift('elsewhere');
/* an enemy's own fields come after those of every living thing */
QUERY.get('enemy')?.fields.unshift(...(QUERY.get('entity')?.fields ?? []));

const POINTER = 8;
/* apart enough for a rectangle, and off a pointer's own size so a mix-up shows */
const FIELD_SPACE = 24;
const FIRST_FIELD = 40;
const OBJECTS = { stringLength: 12, stringChars: 18, arrayLength: 20, arrayItems: 36 };
/* 'Z's: a text read too long shows */
const AFTER_TEXT = new Uint8Array(128).fill(0x5a);
const STATICS = 0x5000n;
/* each class's apart from the next's */
const STATICS_SPACE = 0x100;
const HEAP = 0x1_0000n;
/* room for a thousand of everything */
const MEMORY_BYTES = 4 * 1024 * 1024;

const layout = (): MonoFound => ({
    kind: 'found',
    classes: Object.fromEntries(
        [...QUERY].map(([key, { fields, statics }], n) => [
            key,
            {
                fields: Object.fromEntries(fields.map((f, i) => [f, FIRST_FIELD + i * FIELD_SPACE])),
                statics: Object.fromEntries(
                    statics.map((f, i) => [f, STATICS + BigInt(n * STATICS_SPACE + i * POINTER)]),
                ),
            },
        ]),
    ),
    objects: OBJECTS,
    native: { kind: 'known', offsets: ENGINE },
});

/* where the made-up engine keeps things, each its own so one taken for another is seen */
const ENGINE: UnityNativeOffsets & Required<Pick<UnityNativeOffsets, 'seen'>> = {
    /* where every living thing has it: its second field */
    cachedPointer: FIRST_FIELD + FIELD_SPACE,
    gameObject: 0x18,
    components: 0x28,
    firstComponent: 0x08,
    tree: 0x38,
    index: 0x4c,
    places: 0x08,
    parents: 0x18,
    transforms: 0x30,
    place: { bytes: 0x40, rotation: 0x14, scale: 0x2c },
    seen: {
        active: 0x31,
        enabled: 0x51,
        renderers: [0x900, 0x980],
        sprite: { kind: 0x980, alpha: 0x54 },
    },
};
const { seen: SEEN } = ENGINE;
/* what everything alive hangs under: a place read without its parent's is seen */
const PARENT_AT = [7, 3] as const;

/* one's engine half, its GameObject and its place; and its sprite's engine half */
type EnginePart = 'half' | 'thing' | 'place' | 'sprite';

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
    /** what the save remembers of each room, by the things' own ids */
    remembered?: FakeSnapshot;
    vitals?: Partial<FakeVitals>;
    /** a room is being loaded */
    isLoading?: boolean;
    /** the main menu is 0, a new game 1 */
    mode?: number;
    /** the living things but the player, in the game's order */
    living?: readonly FakeFoe[];
    /** which of them the boss's bar was last for */
    fought?: number;
}

/** A living thing; one with no id is no enemy. */
export interface FakeFoe {
    readonly id: string | null;
    /** where the engine has it, when apart from where its controller does */
    readonly stands?: readonly [number, number];
    /** false until the game has switched it on */
    readonly isStarted?: boolean;
    readonly isChasing?: boolean;
    /** switched on with its parents, 1 or 0; anything else, the engine hasn't worked out */
    readonly active?: number;
    /** the same of its sprite's renderer; null for one with no sprite */
    readonly drawn?: number | null;
    /** its sprite's colour, from clear to solid */
    readonly alpha?: number;
    /** false for one that can't hurt by touch */
    readonly isTouching?: boolean;
    /** null for one that no controller walks */
    readonly at?: readonly [number, number] | null;
    readonly facesLeft?: boolean;
    /** what is left, the most, and the cap on that; null before it is made */
    readonly life?: FakeStat | null;
    readonly isDead?: boolean;
    /** its object is destroyed, though the list still has it */
    readonly isGone?: boolean;
}

/** by the room as the game keys it, then by id: whether a gate or a ladder is open, or a lever used */
export type FakeSnapshot = Readonly<
    Record<string, Readonly<Record<string, { gate: boolean } | { lever: boolean }>>>
>;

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
    /** what says whether a room is being loaded */
    levels = 0n;
    /** what says whether a game is played */
    modes = 0n;
    /** what the save remembers */
    snapshot = 0n;
    /** its rooms */
    scenes = 0n;
    /** what each thing in it is remembered by, in order */
    readonly marks: bigint[] = [];
    /** each room's part of it */
    readonly rooms = new Map<string, bigint>();
    /** what keeps it */
    private keeper = 0n;
    /** health, fervour, flasks and tears */
    readonly stats: bigint[] = [];
    /** what the game does as soon as an address was read */
    afterRead: (at: bigint) => void = () => {};
    /** the living things made, in order */
    readonly living: Array<Record<'object' | 'controller' | 'life' | 'status' | EnginePart, bigint>> = [];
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
        const at = this.alloc(FIRST_FIELD + FIELD_SPACE * 9);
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

    /* a dictionary by text, with a place emptied again before the rest, whose old value is still there */
    private byText(all: ReadonlyArray<readonly [string, bigint]>): bigint {
        return this.object('dictionary', {
            keySlots: this.array([0n, ...all.map(([key]) => this.text(key))]),
            valueSlots: this.array([0n, ...all.map(([, value]) => value)]),
            touchedSlots: all.length + 1,
        });
    }

    /** The save's memory of the rooms, in a new object, as another save's. */
    remember(rooms: FakeSnapshot): void {
        this.rooms.clear();
        this.marks.length = 0;
        for (const [room, things] of Object.entries(rooms)) {
            const data = Object.entries(things).map(([id, was]): [string, bigint] => [
                id,
                'gate' in was
                    ? this.object('opened', { triggered: was.gate })
                    : this.object('lever', { AlreadyUsed: was.lever, elsewhere: !was.lever }),
            ]);
            this.marks.push(...data.map(([, mark]) => mark));
            this.rooms.set(room, this.byText(data));
        }
        this.scenes = this.byText([...this.rooms]);
        this.snapshot = this.object('snapshot', { sceneElements: this.scenes });
        this.set(this.keeper, 'persistence', 'currentSnapshot', this.snapshot);
    }

    /** a save's rooms with none in it */
    emptyRooms(): bigint {
        return this.byText([]);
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

    private stat([current, final, max]: FakeStat): bigint {
        return this.object('stat', {
            _currentValue: { f32: [current] },
            _finalValue: { f32: [final] },
            _maxValue: { f32: [max] },
        });
    }

    /* the engine's half of an object: its GameObject, that one's transform, and the tree this is in,
     * with nothing after a place in it */
    private engineHalf([x, y]: readonly [number, number]): Record<'half' | 'thing' | 'place', bigint> {
        const [tree, transform] = [this.alloc(0x80), this.alloc(0x60)];
        const [half, thing, components] = [this.alloc(0x60), this.alloc(0x60), this.alloc(0x20)];
        const places = this.alloc(2 * ENGINE.place.bytes);
        const lists = { parents: this.alloc(2 * 4), transforms: this.alloc(2 * POINTER) };
        const write = (at: bigint, offset: number, value: Value) => this.write(at + BigInt(offset), value);
        write(half, ENGINE.gameObject, thing);
        write(thing, ENGINE.components, components);
        write(components, ENGINE.firstComponent, transform);
        write(transform, ENGINE.gameObject, thing);
        write(transform, ENGINE.tree, tree);
        write(transform, ENGINE.index, 1);
        write(tree, ENGINE.places, places);
        write(tree, ENGINE.parents, lists.parents);
        write(tree, ENGINE.transforms, lists.transforms);
        write(lists.parents, 0, -1);
        write(lists.parents, 4, 0);
        write(lists.transforms, POINTER, transform);
        const place = places + BigInt(ENGINE.place.bytes);
        for (const [at, own] of [
            [places, PARENT_AT],
            [place, [x - PARENT_AT[0], y - PARENT_AT[1]]],
        ] as const) {
            write(at, 0, { f32: own });
            write(at, ENGINE.place.rotation, { f32: [0, 0, 0, 1] });
            write(at, ENGINE.place.scale, { f32: [1, 1, 1] });
        }
        this.byte(thing + BigInt(SEEN.active), 1);
        return { half, thing, place };
    }

    private byte(at: bigint, value: number): void {
        this.put(at, Uint8Array.of(value));
    }

    engineAt(half: bigint, field: 'gameObject'): bigint {
        return half + BigInt(ENGINE[field]);
    }

    /** The engine says this of one of the living, and of its sprite. */
    show(
        { thing, sprite }: Record<'thing' | 'sprite', bigint>,
        { active, drawn, alpha }: Pick<FakeFoe, 'active' | 'drawn' | 'alpha'>,
    ): void {
        if (active !== undefined) this.byte(thing + BigInt(SEEN.active), active);
        if (typeof drawn === 'number') this.byte(sprite + BigInt(SEEN.enabled), drawn);
        if (alpha !== undefined) this.write(sprite + BigInt(SEEN.sprite.alpha), { f32: [alpha] });
    }

    /** The engine has this one of the living somewhere else now. */
    stand(foe: FakeGame['living'][number], [x, y]: readonly [number, number]): void {
        this.write(foe.place, { f32: [x - PARENT_AT[0], y - PARENT_AT[1]] });
    }

    private foe({ id, at = [0, 0], life = [50, 50, 500], ...foe }: FakeFoe): FakeGame['living'][number] {
        const { half, thing, place } = this.engineHalf(foe.stands ?? at ?? [0, 0]);
        /* on an object of its own, elsewhere */
        const { half: sprite } = this.engineHalf([-50, -50]);
        this.write(sprite, BigInt(SEEN.sprite.kind));
        const engine = { half, thing, place, sprite };
        this.show(engine, { active: 1, drawn: 1, alpha: 1, ...foe });
        const head = {
            Id: id === null ? 0n : this.text(id),
            m_CachedPtr: foe.isGone ? 0n : half,
            OnDamaged: foe.isStarted === false ? 0n : 0x55n,
            '<SpriteRenderer>k__BackingField':
                foe.drawn === null ? 0n : this.object('entity', { m_CachedPtr: sprite }),
        };
        /* what isn't an enemy has other things where an enemy's own would be, at no address */
        if (id === null || id === '') {
            const other = { Stats: 0x99n, Status: 0x99n, '<Controller>k__BackingField': 0x99n };
            const object = this.object('enemy', { ...head, ...other });
            return { object, controller: 0n, life: 0n, status: 0n, ...engine };
        }
        const controller =
            at === null ? 0n : this.object('controller', { m_prevPos: { f32: at } });
        const own = life === null ? 0n : this.stat(life);
        const status = this.object('status', {
            '<Orientation>k__BackingField': foe.facesLeft ? 1 : 0,
            '<Dead>k__BackingField': foe.isDead ?? false,
        });
        const object = this.object('enemy', {
            ...head,
            Stats: this.object('stats', { '<Life>k__BackingField': own }),
            Status: status,
            '<Controller>k__BackingField': controller,
            '<IsChasing>k__BackingField': foe.isChasing ?? false,
            DamageByContact: foe.isTouching ?? true,
        });
        return { object, controller, life: own, status, ...engine };
    }

    /** These living things in place of the others, and the boss's bar for one of them. */
    fill(foes: readonly FakeFoe[], fought?: number): void {
        this.living.length = 0;
        this.living.push(...foes.map(foe => this.foe(foe)));
        this.write(
            this.staticAt('entity', 'livingEntities'),
            this.list(this.living.map(l => l.object)),
        );
        this.fight(fought);
    }

    /** The boss's bar for one of the living things; it is made with nobody's. */
    fight(fought?: number): void {
        const target = fought === undefined ? 0n : need(this.living[fought], 'nobody').object;
        const bossHealth = this.object('bossBar', { target });
        this.write(this.staticAt('screen', 'instance'), this.object('screen', { bossHealth }));
    }

    staticAt(key: string, name: string): bigint {
        return need(this.found.classes[key]?.statics[name], `${key} has no static ${name}`);
    }

    /** The objects of a game in this state, and its statics pointing at them. */
    play(state: FakeState): { player: bigint; controller: bigint; cells: readonly bigint[]; items: readonly bigint[] } {
        const cells = state.cells.map(c => this.cell(c));
        this.map = this.object('map', {
            Name: this.text(state.mapName ?? 'CvstodiaDLC3'),
            Cells: this.list(cells),
        });
        const now = { ...VITALS, ...state.vitals };
        const stat = (of: FakeStat) => {
            const at = this.stat(of);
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
        this.levels = this.object('levels', {
            '<InsideChangeLevel>k__BackingField': state.isLoading ?? false,
        });
        this.keeper = this.object('persistence', {});
        this.remember(state.remembered ?? {});
        const managers: Record<string, bigint> = {
            '<Persistence>k__BackingField': this.keeper,
            '<LevelManager>k__BackingField': this.levels,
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
        this.fill(state.living ?? [], state.fought);
        return { player, controller, cells, items };
    }

    /** The statics of a game that has started nothing yet. */
    boot(): void {
        for (const { statics } of Object.values(this.found.classes))
            for (const at of Object.values(statics)) this.write(at, 0n);
    }

    set(object: bigint, key: string, field: string, value: Value): void {
        this.write(this.fieldAt(object, key, field), value);
    }
}
