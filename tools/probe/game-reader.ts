import { guard, guardNotNull } from '@mabelguide/sdk';
import { fieldOf, type Fields, type Mono } from './mono.js';

/*
 * What the probe asks of the running game, and all it writes down. The game's process holds more
 * than the game (Steam's session is in there), so whatever was read must have the shape of what was
 * asked for, or it goes nowhere: no text or number from memory is passed on as it came.
 */

export interface Sample {
    /** the player, in the room's world; null with nobody to play (the menu, a load) */
    readonly position: readonly [number, number] | null;
    /** the room's scene, `D01Z02S03`; null outside the world, `NOT_A_ROOM` for anything else */
    readonly room: string | null;
    /** the map cell the game last saw the player in, `column,row`; `UNLISTED` when it is none of
     * the map's, which only a misread gives */
    readonly cell: string | null;
    /** the cells the game's map shows; null with no map loaded */
    readonly revealed: readonly string[] | null;
}

export const NOT_A_ROOM = 'not-a-room';
export const UNLISTED = 'unlisted';
const ROOM = /^D\d\dB?Z\d\dS\d\d$/;
/* well past the game's own, and far short of an address or a random number */
const MOST_COLUMNS = 1000;
const MOST_UNITS = 100_000;

const GAME_IMAGE = 'Assembly-CSharp';
const PLUGINS_IMAGE = 'Assembly-CSharp-firstpass';
/* how C# names the field behind a property */
const behind = (property: string) => `<${property}>k__BackingField`;

const CLASSES = {
    core: 'Framework.Managers.Core',
    maps: 'Framework.Managers.NewMapManager',
    logic: 'Framework.Managers.LogicManager',
    map: 'Framework.Map.MapData',
    cell: 'Framework.Map.CellData',
    key: 'Framework.Map.CellKey',
    zone: 'Framework.Map.ZoneKey',
    player: 'Gameplay.GameControllers.Penitent.Penitent',
} as const;
const CONTROLLER = 'CreativeSpore.SmartColliders.PlatformCharacterController';

interface Resolved {
    readonly statics: number;
    readonly fields: Readonly<Record<keyof typeof CLASSES | 'controller', Fields>>;
}

export class GameReader {
    private resolved: Resolved | null = null;
    private missing: readonly string[] = [GAME_IMAGE];
    /* the cells are the same objects as long as the map is, once it holds them all */
    private cells: {
        readonly map: number;
        readonly count: number;
        readonly at: ReadonlyMap<number, string>;
    } | null = null;

    constructor(private readonly mono: Mono) {}

    /** What the game had not loaded or used yet at the last look, by its name in the game. */
    get waitingFor(): readonly string[] {
        return this.missing;
    }

    /** Null until the game has loaded and used what is read here. */
    sample(): Sample | null {
        this.resolved ??= this.resolve();
        if (this.resolved === null) return null;
        const { statics, fields } = this.resolved;
        this.missing = [];
        const maps = this.follow(statics, fields.core, behind('NewMapManager'));
        const logic = this.follow(statics, fields.core, behind('Logic'));
        if (maps === 0 || logic === 0) {
            this.missing = [maps === 0 ? 'the map manager' : 'the logic manager'];
            return null;
        }
        const map = this.follow(maps, fields.maps, 'CurrentMap');
        const cells = map === 0 ? new Map<number, string>() : this.cellsOf(map, fields);
        const last = this.follow(maps, fields.maps, 'LastPlayerCell');
        const revealedAt = fieldOf(fields.cell, 'Revealed');
        return {
            position: this.position(logic, fields),
            room: this.room(this.follow(maps, fields.maps, behind('CurrentScene')), fields.zone),
            cell: last === 0 ? null : (cells.get(last) ?? UNLISTED),
            revealed:
                map === 0
                    ? null
                    : [...cells].flatMap(([at, key]) =>
                          this.mono.flag(at + revealedAt) ? [key] : [],
                      ),
        };
    }

    private follow(object: number, fields: Fields, name: string): number {
        return this.mono.pointer(object + fieldOf(fields, name));
    }

    private resolve(): Resolved | null {
        const images = this.mono.images();
        const game = images.get(GAME_IMAGE);
        const plugins = images.get(PLUGINS_IMAGE);
        this.missing = [GAME_IMAGE, PLUGINS_IMAGE].filter(name => !images.has(name));
        if (game === undefined || plugins === undefined) return null;
        const classes = this.mono.classes(game);
        const controller = this.mono.classes(plugins).get(CONTROLLER);
        /* a class is listed once the game has first used it: ask again later */
        this.missing = Object.values(CLASSES).filter(name => !classes.has(name));
        if (controller === undefined) this.missing = [...this.missing, CONTROLLER];
        if (controller === undefined || this.missing.length > 0) return null;
        const of = (name: string) => {
            const cls = classes.get(name);
            guardNotNull(cls, `no class ${name}`);
            return cls;
        };
        const statics = this.mono.statics(of(CLASSES.core));
        if (statics === null) {
            this.missing = [`${CLASSES.core} (not used yet)`];
            return null;
        }
        const needed = Object.values(CLASSES).map((name): [string, number] => [name, of(name)]);
        this.missing = [...needed, [CONTROLLER, controller] as const]
            .filter(([, cls]) => !this.mono.isReady(cls))
            .map(([name]) => `${name} (not laid out yet)`);
        if (this.missing.length > 0) return null;
        const fields = (name: string) => this.mono.fields(of(name));
        return {
            statics,
            fields: {
                core: fields(CLASSES.core),
                maps: fields(CLASSES.maps),
                logic: fields(CLASSES.logic),
                map: fields(CLASSES.map),
                cell: fields(CLASSES.cell),
                key: fields(CLASSES.key),
                zone: fields(CLASSES.zone),
                player: fields(CLASSES.player),
                controller: this.mono.fields(controller),
            },
        };
    }

    private position(logic: number, fields: Resolved['fields']): readonly [number, number] | null {
        const player = this.follow(logic, fields.logic, behind('Penitent'));
        if (player === 0) return null;
        const at = this.follow(player, fields.player, behind('PlatformCharacterController'));
        if (at === 0) return null;
        const [x, y] = this.mono.floats(at + fieldOf(fields.controller, 'm_prevPos'), 2);
        guardNotNull(x, 'no position');
        guardNotNull(y, 'no position');
        const isLikely = (n: number) => Math.abs(n) <= MOST_UNITS;
        guard(isLikely(x) && isLikely(y), 'a position of no likely size');
        return [Math.round(x * 100) / 100, Math.round(y * 100) / 100];
    }

    private room(zone: number, fields: Fields): string | null {
        if (zone === 0) return null;
        const parts = ['_district', '_zone', '_scene'];
        const name = parts.map(p => this.mono.text(this.follow(zone, fields, p))).join('');
        if (name === '') return null;
        return ROOM.test(name) ? name : NOT_A_ROOM;
    }

    private cellsOf(map: number, fields: Resolved['fields']): ReadonlyMap<number, string> {
        const list = this.follow(map, fields.map, 'Cells');
        const count = this.mono.listSize(list);
        if (this.cells?.map === map && this.cells.count === count) return this.cells.at;
        const at = new Map<number, string>();
        const isLikely = (n: number) => n >= 0 && n <= MOST_COLUMNS;
        for (const cell of this.mono.list(list)) {
            const key = this.follow(cell, fields.cell, 'CellKey');
            const x = this.mono.int(key + fieldOf(fields.key, behind('X')));
            const y = this.mono.int(key + fieldOf(fields.key, behind('Y')));
            guard(isLikely(x) && isLikely(y), 'a cell of no likely place');
            at.set(cell, `${x},${y}`);
        }
        this.cells = { map, count, at };
        return at;
    }
}
