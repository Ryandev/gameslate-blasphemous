import {
    cellViewFor,
    evaluate,
    GameStateSchema,
    MonoQuerySchema,
    type GameState,
    type MonoAnswer,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { UnityGame } from '../unity/game-files.js';
import { cellId, isExplored } from './explored.js';
import { buildWorldMap } from './map.js';
import { readCellMap } from './cell-map.js';
import { FakeGame, type FakeState } from './running.fixtures.js';
import { pinOfFlag, QUERY } from './running.js';
import { source } from './source.js';
import { readWorld } from './world.js';
import { fakeWorld, MILL_EAST, MILL_WEST } from './world.fixtures.js';

/* the made-up world as the player's files hold it, and the same world running */
const files = new UnityGame(fakeWorld().build());
const CELLS = readCellMap(files);
const map = buildWorldMap(readWorld(files));

const state = (over: Partial<FakeState> = {}): FakeState => ({
    room: MILL_EAST,
    at: [110, 5.5],
    cells: CELLS.map(cell => ({ ...cell, revealed: cell.room === MILL_WEST })),
    ...over,
});

function start(over?: Partial<FakeState>) {
    const game = new FakeGame();
    const objects = game.play(state(over));
    const session = source.createSession(game.memory);
    if (!session) throw new Error('no session');
    const poll = (): GameState | null => {
        const polled = session.poll();
        return polled && GameStateSchema.parse(polled);
    };
    return { game, poll, ...objects };
}
/* more polls than the map and the flags are read over */
const POLLS = 12;
const settle = (poll: () => GameState | null): GameState | null => {
    for (let n = 1; n < POLLS; n++) poll();
    return poll();
};
const polled = (over?: Partial<FakeState>): GameState => {
    const now = settle(start(over).poll);
    if (!now) throw new Error('nothing polled');
    return now;
};
const NOTHING = {
    phase: 'in_stage',
    locationId: 'cvstodia',
    position: null,
    objectives: {},
    flags: {},
};

it('asks the core for what a query may hold', () => {
    expect(MonoQuerySchema.safeParse(QUERY).success).toBe(true);
});

describe('before the game can be read (BLAS-09)', () => {
    it.each<[string, MonoAnswer]>([
        ['its Mono is still starting', { kind: 'waiting', for: ['x'] }],
        ['its Mono is one the core refuses', { kind: 'refused', reason: 'x' }],
    ])('the map opens and nothing is claimed: %s', (_, answer) => {
        const { game, poll } = start();
        game.answer = answer;
        expect(poll()).toEqual({ ...NOTHING, provenance: expect.anything() });
        expect(game.reads).toEqual([]);
        game.answer = game.found;
        expect(settle(poll)?.position).not.toBeNull();
    });

    it('nor before the game has started its managers', () => {
        const { game, poll } = start();
        game.boot();
        expect(settle(poll)).toEqual({ ...NOTHING, provenance: expect.anything() });
    });
});

describe('the player (BLAS-10)', () => {
    it('stands where their room is drawn, squeezed as it is, on their region’s map', () => {
        /* a quarter along a room from 100 to 140, drawn in the cell from 120 to 140 */
        expect(polled().position).toEqual({ x: 125, y: 0, z: 104.5, headingDeg: 90, roomId: 3101 });
        const region = map.location.map?.layers.find(l => l.rooms?.includes(3101));
        expect(region?.name).toBe('Windmill');
    });

    it('faces the way they face', () => {
        expect(polled({ facesLeft: true }).position?.headingDeg).toBe(270);
    });

    it('is followed from poll to poll', () => {
        const { game, poll, player, controller } = start();
        expect(settle(poll)?.position?.x).toBe(125);
        game.set(controller, 'controller', 'm_prevPos', { f32: [120, 5.5] });
        expect(poll()?.position?.x).toBe(130);
        game.set(player, 'player', 'm_CachedPtr', 0n);
        expect(poll()?.position).toBeNull();
    });
});

describe('no place is claimed (BLAS-11)', () => {
    it.each<[string, Partial<FakeState>]>([
        ['nobody plays', { alive: null }],
        ['the player’s object is destroyed', { alive: false }],
        ['the room is off the map', { room: 'D31BZ01S01' }],
        ['the room is none of the map’s', { room: 'D99Z99S99' }],
        ['the player is far from the room the game names', { at: [500, 5] }],
        ['the map is of an older set of chapters', { mapName: 'CvstodiaDLC2' }],
    ])('when %s', (_, over) => {
        expect(polled(over).position).toBeNull();
    });
});

describe('what the game’s map shows (BLAS-12)', () => {
    it('is what the map draws at the levels that hold back, cell by cell', () => {
        const now = polled();
        const shown = CELLS.filter(c => evaluate(isExplored(c), now) === 'met');
        expect(shown.map(c => c.room)).toEqual([MILL_WEST]);
        for (const layer of map.location.map?.layers ?? []) {
            const view = cellViewFor(layer, now, 'found');
            const drawn = map.drawings.find(d => d.id === layer.id)?.drawing.layers ?? [];
            const cells = new Set(drawn.flatMap(l => l.cells ?? []));
            expect(cells.size).toBeGreaterThan(0);
            for (const cell of CELLS.filter(c => cells.has(cellId(c))))
                expect(view(cellId(cell)) === 'shown', cellId(cell)).toBe(cell.room === MILL_WEST);
        }
    });

    it('grows as the game reveals it', () => {
        const { game, poll, cells } = start();
        settle(poll);
        game.set(cells[1] ?? 0n, 'cell', 'Revealed', true);
        const now = settle(poll);
        if (!now) throw new Error('nothing polled');
        expect(CELLS.filter(c => evaluate(isExplored(c), now) === 'met')).toHaveLength(2);
    });

    it('is unknown, never "not explored", with no map to read', () => {
        const now = polled({ mapName: 'CvstodiaDLC2' });
        expect(CELLS.map(c => evaluate(isExplored(c), now))).toEqual(CELLS.map(() => 'unknown'));
    });
});

describe('what was found (BLAS-13)', () => {
    it.each([
        ['RB101_OWNED', 'RB101'],
        ['CO05_OWNED', 'CO05'],
        ['RESCUED_CHERUB_07', 'cherub_07'],
        ['REDENTO_CAVE_ITEM_OWNED', null],
        ['D01Z02S03_BOSSDEAD', null],
    ])('the flag %s is the pin %s', (flag, pin) => {
        expect(pinOfFlag(flag)).toBe(pin);
    });

    it('ticks the pin of what was picked up, is held, or was freed, and no other', () => {
        const now = polled({
            held: ['RE01', 'QI20'],
            flags: { RB101_OWNED: true, CO05_OWNED: false, RESCUED_CHERUB_07: true, OTHER: true },
        });
        expect(now.flags).toEqual({
            found_RE01: true,
            found_QI20: true,
            found_RB101: true,
            found_cherub_07: true,
        });
    });

    it('names every pin to find by an id a flag can give', () => {
        const pins = map.location.map?.layers.flatMap(l => l.landmarks) ?? [];
        for (const { id, collectedBy } of pins)
            if (collectedBy) expect(collectedBy).toEqual({ flag: `found_${id}` });
        expect(pins.filter(p => p.collectedBy).length).toBeGreaterThan(0);
    });
});

describe('a poll the game moves under (BLAS-14)', () => {
    const settledReads = () => {
        const { game, poll } = start({ flags: { RB101_OWNED: true } });
        return { right: settle(poll), addresses: [...new Set(game.reads)] };
    };

    it('claims nothing wrong, whichever read fails, and is right again after', () => {
        const { right, addresses } = settledReads();
        if (!right) throw new Error('nothing polled');
        expect(addresses.length).toBeGreaterThan(30);
        for (const address of addresses) {
            const { game, poll } = start({ flags: { RB101_OWNED: true } });
            game.unreadable = address;
            for (let n = 0; n < POLLS; n++) {
                const during = poll();
                if (!during) continue;
                /* each part of it is as it is, or not there */
                expect([null, right.position]).toContainEqual(during.position);
                expect([undefined, right.flagSets]).toContainEqual(during.flagSets);
                expect([{}, right.flags]).toContainEqual(during.flags);
            }
            game.unreadable = null;
            expect(settle(poll)).toEqual({ ...right, provenance: expect.anything() });
        }
    });

    it('that fails keeps what was shown, and looks at the memory the game has now', () => {
        const { game, poll, player } = start();
        settle(poll);
        game.unreadable = game.fieldAt(player, 'player', 'Status');
        expect(poll()).toBeNull();
        expect(game.refreshes).toBe(1);
    });

    it('starts again on another save’s flags, and never mixes the two', () => {
        const many = Object.fromEntries(
            Array.from({ length: 250 }, (_, i) => [`RB${i}_OWNED`, true]),
        );
        const { game, poll } = start({ flags: many });
        /* part of the way through */
        for (let n = 0; n < 3; n++) poll();
        game.play(state({ flags: { CO05_OWNED: true } }));
        const seen = Array.from({ length: POLLS }, () => poll()?.flags ?? {});
        expect(seen.at(-1)).toEqual({ found_CO05: true });
        expect(seen.filter(f => Object.keys(f).length > 1)).toEqual([]);
    });
});

it('does a little a poll, however much the game holds: the sandbox stops a long one (BLAS-14)', () => {
    const [first] = CELLS;
    if (!first) throw new Error('no cells');
    const cells = Array.from({ length: 1000 }, (_, i) => ({
        ...first,
        column: i % 100,
        row: Math.floor(i / 100),
        revealed: true,
    }));
    const flags = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`FLAG_${i}`, true]));
    const { game, poll } = start({ cells, flags });
    const reads = Array.from({ length: 40 }, () => {
        game.reads.length = 0;
        poll();
        return game.reads.length;
    });
    /* it did read them all */
    expect(reads.reduce((all, n) => all + n)).toBeGreaterThan(5000);
    expect(Math.max(...reads)).toBeLessThan(2000);
});
