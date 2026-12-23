import { describe, expect, it } from 'vitest';
import { GameReader, NOT_A_ROOM, UNLISTED } from './game-reader.js';
import { Mono } from './mono.js';
import { BASE, FakeMono, fakeLibrary } from './mono.fixtures.js';

const G = 'Assembly-CSharp';
/* it walks thousands of steps of a slow made-up memory: room for a loaded machine, not a budget */
const ROUND_TIMEOUT_MS = 60_000;
const behind = (p: string) => `<${p}>k__BackingField`;
const CLASSES: Record<string, readonly string[]> = {
    'Framework.Managers.Core': ['other', behind('Logic'), behind('NewMapManager')],
    'Framework.Managers.NewMapManager': ['x', 'CurrentMap', 'LastPlayerCell', behind('CurrentScene')],
    'Framework.Managers.LogicManager': [behind('Penitent')],
    'Framework.Map.MapData': ['Name', 'Cells'],
    'Framework.Map.CellData': ['CellKey', 'Type', 'Revealed'],
    'Framework.Map.CellKey': [behind('Y'), behind('X')],
    'Framework.Map.ZoneKey': ['_scene', '_zone', '_district'],
    'Gameplay.GameControllers.Penitent.Penitent': ['hp', behind('PlatformCharacterController')],
    List: ['_size', '_items'],
};

function fakeGame({ without = '' } = {}) {
    const mono = new FakeMono();
    for (const [name, fields] of Object.entries(CLASSES))
        if (name !== without) mono.cls(G, name, fields);
    const plugins = 'Assembly-CSharp-firstpass';
    mono.cls(plugins, 'Base', ['m_first', 'm_prevPos']);
    mono.cls(plugins, 'CreativeSpore.SmartColliders.PlatformCharacterController', ['m_own'], 'Base');
    const reader = new GameReader(new Mono(mono.memory, fakeLibrary(), BASE));
    return { mono, reader };
}

function running() {
    const { mono, reader } = fakeGame();
    const cell = (x: number, y: number, revealed: number) =>
        mono.object('Framework.Map.CellData', {
            CellKey: mono.object('Framework.Map.CellKey', { [behind('X')]: x, [behind('Y')]: y }),
            Type: 1,
            Revealed: revealed,
        });
    const cells = [cell(4, 7, 1), cell(5, 7, 0)];
    const map = mono.object('Framework.Map.MapData', { Cells: mono.list(cells) });
    const zone = mono.object('Framework.Map.ZoneKey', {
        _district: mono.text('D31'),
        _zone: mono.text('Z01'),
        _scene: mono.text('S02'),
    });
    const maps = mono.object('Framework.Managers.NewMapManager', {
        CurrentMap: map,
        LastPlayerCell: cells[0] ?? 0,
        [behind('CurrentScene')]: zone,
    });
    const controller = mono.object('CreativeSpore.SmartColliders.PlatformCharacterController');
    const at = Buffer.alloc(8);
    at.writeFloatLE(-12.254, 0);
    at.writeFloatLE(6.5, 4);
    mono.memory.write(controller + 0x18, at);
    const player = mono.object('Gameplay.GameControllers.Penitent.Penitent', {
        [behind('PlatformCharacterController')]: controller,
    });
    const logic = mono.object('Framework.Managers.LogicManager', { [behind('Penitent')]: player });
    const core = mono.use('Framework.Managers.Core');
    const CORE = CLASSES['Framework.Managers.Core'] ?? [];
    const offset = (name: string) => 0x10 + 8 * CORE.indexOf(behind(name));
    mono.memory.pointer(core + offset('NewMapManager'), maps);
    mono.memory.pointer(core + offset('Logic'), logic);
    mono.done();
    return { mono, reader, cells, map, maps, logic, zone, controller };
}

const setLogic = (g: ReturnType<typeof running>, player: number) =>
    g.mono.set('Framework.Managers.LogicManager', g.logic, behind('Penitent'), player);

describe('the probe’s reading', () => {
    it('is the position, the room, the player’s cell and the revealed cells, by name', () => {
        const { reader } = running();
        expect(reader.sample()).toEqual({
            position: [-12.25, 6.5],
            room: 'D31Z01S02',
            cell: '4,7',
            revealed: ['4,7'],
        });
        expect(reader.waitingFor).toEqual([]);
    });

    it('follows a cell as the game reveals it', () => {
        const { mono, reader, cells } = running();
        reader.sample();
        mono.set('Framework.Map.CellData', cells[1] ?? 0, 'Revealed', 1);
        expect(reader.sample()?.revealed).toEqual(['4,7', '5,7']);
    });

    it('has no position with no player, and no room outside the world', () => {
        const g = running();
        setLogic(g, 0);
        g.mono.set('Framework.Managers.NewMapManager', g.maps, behind('CurrentScene'), 0);
        g.mono.set('Framework.Managers.NewMapManager', g.maps, 'LastPlayerCell', 0);
        expect(g.reader.sample()).toMatchObject({ position: null, room: null, cell: null });
    });

    it('waits, saying for what, while the game has not used a class', () => {
        const without = 'Framework.Map.CellKey';
        const { mono, reader } = fakeGame({ without });
        mono.done();
        expect(reader.sample()).toBeNull();
        expect(reader.waitingFor).toEqual([without]);

        const unused = fakeGame();
        unused.mono.done();
        expect(unused.reader.sample()).toBeNull();
        expect(unused.reader.waitingFor).toEqual(['Framework.Managers.Core (not used yet)']);
    });

    it('waits for a class whose fields Mono has not laid out, then reads them', () => {
        const player = 'Gameplay.GameControllers.Penitent.Penitent';
        for (const cls of [player, 'Base']) {
            const { mono, reader } = running();
            const layOut = mono.unready(cls);
            expect(reader.sample()).toBeNull();
            expect(reader.waitingFor).toHaveLength(1);
            layOut();
            expect(reader.sample()?.position).toEqual([-12.25, 6.5]);
        }
    });

    it('knows nothing revealed with no map, and reads a map again as it fills', () => {
        const { mono, reader, cells, map, maps } = running();
        const setMap = (at: number) =>
            mono.set('Framework.Managers.NewMapManager', maps, 'CurrentMap', at);
        setMap(0);
        expect(reader.sample()?.revealed).toBeNull();
        setMap(map);
        const setCells = (of: number[]) =>
            mono.set('Framework.Map.MapData', map, 'Cells', mono.list(of));
        setCells([]);
        expect(reader.sample()).toMatchObject({ revealed: [], cell: UNLISTED });
        setCells(cells);
        expect(reader.sample()).toMatchObject({ revealed: ['4,7'], cell: '4,7' });
    });

    it('passes on nothing from memory that is not what was asked for', () => {
        const g = running();
        g.mono.set('Framework.Map.ZoneKey', g.zone, '_zone', g.mono.text('SECRET-TICKET'));
        const sample = g.reader.sample();
        expect(sample?.room).toBe(NOT_A_ROOM);
        expect(JSON.stringify(sample)).not.toContain('SECRET');

        const long = g.mono.text('x');
        g.mono.memory.int(long + 0x10, 987_654);
        g.mono.set('Framework.Map.ZoneKey', g.zone, '_zone', long);
        expect(() => g.reader.sample()).toThrow(/^a string of no likely length$/);
    });

    it.each([Number.NaN, 1e30])('refuses a position of %s', x => {
        const g = running();
        const at = Buffer.alloc(4);
        at.writeFloatLE(x);
        g.mono.memory.write(g.controller + 0x18, at);
        expect(() => g.reader.sample()).toThrow('a position of no likely size');
    });

    it('gives up on a list of classes that goes round', () => {
        const { mono, reader } = running();
        mono.loop('Framework.Map.ZoneKey');
        expect(() => reader.sample()).toThrow('the class table does not end');
    }, ROUND_TIMEOUT_MS);

    it('fails on memory that is not there, rather than read nothing as zero', () => {
        const g = running();
        setLogic(g, 0x1234);
        expect(() => g.reader.sample()).toThrow('memory that is not there');
    });
});

it('refuses a Mono whose accessors are not plain loads', () => {
    const library = fakeLibrary({ mono_field_get_offset: Buffer.from([0x55, 0x48, 0x89, 0xe5]) });
    expect(() => new Mono(new FakeMono().memory, library, BASE)).toThrow(
        "mono_field_get_offset isn't a plain load",
    );
});
