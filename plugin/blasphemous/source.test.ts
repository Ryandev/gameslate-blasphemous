import {
    cellViewFor,
    evaluate,
    GameStateSchema,
    MonoQuerySchema,
    type GameState,
    type MonoAnswer,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { need } from '../unity/need.js';
import { UnityGame } from '../unity/game-files.js';
import { COVERED_SET, coveredSet, isPlaceCovered, isThingCovered } from './covered.js';
import { cellId, EXPLORED_SET, isExplored } from './explored.js';
import { buildWorldMap } from './map.js';
import { readCellMap } from './cell-map.js';
import { FakeGame, type FakeState } from './running.fixtures.js';
import { foundFlag } from './found-flag.js';
import { FOUND_QUERY, pinOfFlag } from './found.js';
import { GATES } from './gates.js';
import { LEVERS_QUERY, OPENED_QUERY } from './opened.js';
import { PLACE_QUERY } from './running.js';
import { MOST_UNFINISHED } from '../unity/steady.js';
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
/* room on a loaded machine for hundreds of made-up games, not a budget */
const MANY_GAMES_MS = 60_000;
/* more polls than the map and the flags are read over */
const POLLS = 12;
/* and more than one that fails is waited for, whichever of its polls fails first */
const GIVEN_UP = MOST_UNFINISHED + POLLS;
const settle = (poll: () => GameState | null, polls = POLLS): GameState | null => {
    for (let n = 1; n < polls; n++) poll();
    return poll();
};
const polled = (over?: Partial<FakeState>): GameState => {
    const now = settle(start(over).poll);
    if (!now) throw new Error('nothing polled');
    return now;
};
/* the pins that tick themselves; the rest of what the save says is saved.test.ts's */
const ticked = (now: GameState | null | undefined) =>
    Object.fromEntries(
        Object.entries(now?.flags ?? {}).filter(([id, isSet]) => id.startsWith('found_') && isSet),
    );
const NOTHING = {
    phase: 'in_stage',
    locationId: 'cvstodia',
    position: null,
    objectives: {},
    flags: {},
    flagSets: { [COVERED_SET]: coveredSet([], []) },
};
const exploredIn = (now: GameState | null | undefined) => now?.flagSets?.[EXPLORED_SET];
const coveredIn = (now: GameState | null | undefined) => now?.flagSets?.[COVERED_SET] ?? [];

it.each([PLACE_QUERY, FOUND_QUERY, OPENED_QUERY, LEVERS_QUERY])('asks the core for what a query may hold', query => {
    expect(MonoQuerySchema.safeParse(query).success).toBe(true);
});

/* the ids the two versions carry: their programs' own, and their game code's sha1 in the manifest */
const LINUX = 'c25a070b81b5c2cfe297457cf768cd9f8ee1862e';
const WINDOWS = '8ef8e2a93af6344fabadd29405218f32';

describe('the versions it reads (BLAS-60, BLAS-61)', () => {
    it('are the Linux one and the Windows one, by their programs', () => {
        expect([...source.supportedBuildIds.keys()]).toEqual([LINUX, WINDOWS]);
        /* any other of either is named to the player, by its program's name */
        expect(source.executableHints).toEqual(['Blasphemous.x86_64', 'Blasphemous.exe']);
    });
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
        /* on the way through a door, the room's name changes first: a screen away is too far */
        ['the player is a screen outside the room', { at: [160, 5.5] }],
        ['the player is nowhere a player can be', { at: [NaN, 5] }],
        ['the player is past any world', { at: [1e9, 5] }],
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
        const { game, poll } = start({ mapName: 'CvstodiaDLC2' });
        const now = settle(poll);
        if (!now) throw new Error('nothing polled');
        /* said once, and what was found is still known */
        expect(game.said).toEqual([expect.stringContaining('older set of chapters')]);
        expect(CELLS.map(c => evaluate(isExplored(c), now))).toEqual(CELLS.map(() => 'unknown'));
    });
});

describe('a hidden place (BLAS-21)', () => {
    const [seen, unseen] = [MILL_WEST, MILL_EAST].map(room =>
        need(CELLS.find(c => c.room === room), `no cell of ${room}`),
    );
    const stillCovered = (now: GameState) => [
        ...[seen, unseen].map(c => evaluate(isPlaceCovered(need(c, 'no cell')), now)),
        ...['CO05', 'CO06', 'cherub_07'].map(id => evaluate(isThingCovered(id), now)),
    ];

    it('is covered until the game says it was been to, or what is in it found', () => {
        const now = polled({ flags: { CO05_OWNED: true, RESCUED_CHERUB_07: true } });
        expect(stillCovered(now)).toEqual(['unmet', 'met', 'unmet', 'met', 'unmet']);
    });

    it('is covered while nothing can be read', () => {
        const { game, poll } = start();
        game.answer = { kind: 'waiting', for: ['x'] };
        const now = need(poll(), 'nothing polled');
        expect(new Set(stillCovered(now))).toEqual(new Set(['met']));
        const older = polled({ mapName: 'CvstodiaDLC2' });
        expect(stillCovered(older).slice(0, 2)).toEqual(['met', 'met']);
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
            /* one of each kind of item, and a text that is no item's */
            held: ['RE01', 'RB02', 'QI20', 'PR03', 'CO04', 'HE05', 'some-account-name'],
            flags: { RB101_OWNED: true, CO05_OWNED: false, RESCUED_CHERUB_07: true, OTHER: true },
        });
        expect(ticked(now)).toEqual({
            found_RE01: true,
            found_RB02: true,
            found_QI20: true,
            found_PR03: true,
            found_CO04: true,
            found_HE05: true,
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

describe('a part of the game that can’t be read (BLAS-14)', () => {
    const over = { held: ['QI20'], flags: { RB101_OWNED: true } };

    it('is never claimed wrong, whichever read fails, and is right again after', () => {
        const { game: good, poll: goodPoll } = start(over);
        const right = settle(goodPoll);
        const addresses = [...new Set(good.reads)];
        if (!right) throw new Error('nothing polled');
        expect(right.position).not.toBeNull();
        expect(Object.keys(ticked(right))).toHaveLength(2);
        expect(right.inventory).toEqual(['QI20']);
        /* what the save remembers of its rooms is a part of its own */
        const remembered = new Set(GATES.flatMap(g => (g.saved === null ? [] : [foundFlag(g.id)])));
        const unsaid = Object.fromEntries(Object.entries(right.flags).filter(([id]) => !remembered.has(id)));
        expect(Object.keys(right.flags).length - Object.keys(unsaid).length).toBe(remembered.size);
        const counters = Object.entries(right.counters ?? {});
        expect(counters.length).toBeGreaterThan(8);
        expect(addresses.length).toBeGreaterThan(30);
        for (const address of addresses) {
            const { game, poll } = start(over);
            game.unreadable = address;
            for (let n = 0; n < POLLS; n++) {
                const during = poll();
                /* each part of it is as it is, or not there */
                expect([null, right.position]).toContainEqual(during?.position);
                expect([undefined, exploredIn(right)]).toContainEqual(exploredIn(during));
                /* no hidden place shows that isn't known to have been found */
                expect(coveredIn(during)).toHaveLength(coveredIn(right).length);
                expect(coveredIn(right).filter((b, i) => b & ~(coveredIn(during)[i] ?? 0))).toEqual([]);
                expect([{}, right.flags, unsaid]).toContainEqual(during?.flags);
                expect([undefined, right.inventory]).toContainEqual(during?.inventory);
                for (const count of Object.entries(during?.counters ?? {}))
                    expect(counters).toContainEqual(count);
            }
            game.unreadable = null;
            expect(settle(poll)).toEqual({ ...right, provenance: expect.anything() });
        }
    }, MANY_GAMES_MS);

    it('keeps what was shown at first, then shows nothing and says why, and leaves the rest', () => {
        const { game, poll, player } = start(over);
        const right = settle(poll);
        game.unreadable = game.fieldAt(player, 'player', 'Status');
        for (let n = 1; n < MOST_UNFINISHED; n++) expect(poll()?.position).toEqual(right?.position);
        const after = settle(poll);
        expect(after).toMatchObject({ position: null, flags: right?.flags });
        expect(after?.flagSets).toEqual(right?.flagSets);
        expect(game.said).toEqual([expect.stringContaining("the player's place can't be read")]);
    });

    it('leaves the arrow when it is the flags', () => {
        const { game, poll } = start(over);
        game.set(game.dictionary, 'dictionary', 'touchedSlots', -1);
        const now = settle(poll, GIVEN_UP);
        expect(now?.position).not.toBeNull();
        expect(now?.flags).toEqual({});
        expect(game.said).toEqual([expect.stringContaining('what was found')]);
    });

    it('gives up on finds whose flags fail part of the way through, and says why', () => {
        const { game, poll } = start(over);
        const right = settle(poll);
        /* a flag is no longer there, though the list is */
        game.unreadable = game.fieldAt(need(game.flags[0], 'no flag'), 'flag', 'value');
        const now = settle(poll, GIVEN_UP);
        expect(now?.position).toEqual(right?.position);
        expect(now?.flags).toEqual({});
        expect(game.said).toEqual([expect.stringContaining('what was found')]);
        game.unreadable = null;
        expect(settle(poll)?.flags).toEqual(right?.flags);
    });

    it.each([50, 150])('says why when cell %i of the map is no cell', bad => {
        const [first] = CELLS;
        const cells = Array.from({ length: 250 }, (_, i) => ({
            ...need(first, 'no cells'),
            column: i === bad ? -5 : i % 100,
            row: Math.floor(i / 100),
            revealed: true,
        }));
        const { game, poll } = start({ cells });
        const now = settle(poll, GIVEN_UP);
        expect(now).toMatchObject({ position: null });
        expect(exploredIn(now)).toBeUndefined();
        expect(game.said).toEqual([expect.stringContaining('a map cell at -5')]);
    });

    it('shows the arrow while the finds’ classes are still to be loaded', () => {
        const { game, poll } = start(over);
        game.answers.set(FOUND_QUERY, { kind: 'waiting', for: ['x'] });
        const before = settle(poll);
        expect(before?.position).not.toBeNull();
        expect(before?.flags).toEqual({});
        game.answers.clear();
        expect(Object.keys(ticked(settle(poll)))).toHaveLength(2);
    });

    it('reads the map past a place its list leaves empty', () => {
        const cells = [null, ...state().cells, null];
        expect(polled({ cells }).position?.x).toBe(125);
    });

    it('starts again when another save fills the very same objects', () => {
        const flags = Object.fromEntries(
            Array.from({ length: 250 }, (_, i) => [`FLAG_${i}`, true]),
        );
        const { game, poll, items } = start({ held: ['QI20'], flags });
        for (let n = 0; n < 3; n++) poll();
        game.set(items[0] ?? 0n, 'item', 'id', game.text('QI31'));
        const seen = Array.from({ length: POLLS }, () => ticked(poll()));
        expect(seen.at(-1)).toEqual({ found_QI31: true });
        expect(seen.some(f => f.found_QI20)).toBe(false);
    });

    it('shows another map’s cells once the game has one, and never the two mixed', () => {
        /* more than one poll's worth, so the change comes part of the way through too */
        const cells = (isLeft: boolean) =>
            Array.from({ length: 250 }, (_, i) => ({
                column: i % 100,
                row: Math.floor(i / 100),
                room: MILL_EAST,
                hasPrieDieu: false,
                world: { x: 100, y: 0, w: 40, h: 11 },
                revealed: i % 100 < 50 === isLeft,
            }));
        const shownOf = exploredIn;
        const other = shownOf(polled({ cells: cells(false) }));
        for (const before of [2, POLLS]) {
            const { game, poll } = start({ cells: cells(true) });
            let first: ReturnType<typeof shownOf>;
            for (let n = 0; n < before; n++) first = shownOf(poll());
            game.play(state({ cells: cells(false) }));
            const seen = Array.from({ length: POLLS }, () => shownOf(poll()));
            expect(seen.at(-1)).toEqual(other);
            expect(first).not.toEqual(other);
            for (const shown of seen) expect([undefined, other]).toContainEqual(shown);
        }
    });

    it('reads the same map again once its list of cells is another', () => {
        const { game, poll } = start();
        const before = settle(poll)?.flagSets?.explored;
        const all = state().cells.map(cell => cell && { ...cell, revealed: true });
        game.refill(all);
        const after = settle(poll)?.flagSets?.explored;
        expect(after).toEqual(polled({ cells: all }).flagSets?.explored);
        expect(after).not.toEqual(before);
    });

    it('never shows a list of cells the map let go of while it was read', () => {
        const [first] = CELLS;
        const cells = (revealed: boolean) =>
            Array.from({ length: 250 }, (_, i) => ({
                ...need(first, 'no cells'),
                column: i % 100,
                row: Math.floor(i / 100),
                revealed,
            }));
        const right = exploredIn(polled({ cells: cells(true) }));
        const { game, poll } = start({ cells: cells(false) });
        for (let n = 0; n < 3; n++) expect(exploredIn(poll())).toBeUndefined();
        game.refill(cells(true));
        const seen = Array.from({ length: POLLS }, () => exploredIn(poll()));
        expect(seen.at(-1)).toEqual(right);
        for (const shown of seen) expect([undefined, right]).toContainEqual(shown);
    });

    it('starts again when a flag is added part of the way through', () => {
        const flags = {
            RB102_OWNED: true,
            ...Object.fromEntries(Array.from({ length: 250 }, (_, i) => [`FLAG_${i}`, true])),
        };
        const { game, poll } = start({ flags });
        for (let n = 0; n < 2; n++) expect(poll()?.flags).toEqual({});
        game.regrow({ ...flags, RB101_OWNED: true });
        const seen = Array.from({ length: POLLS }, () => ticked(poll()));
        const both = { found_RB101: true, found_RB102: true };
        expect(seen.at(-1)).toEqual(both);
        /* the old places alone would be a list without the new one */
        for (const shown of seen) expect([{}, both]).toContainEqual(shown);
    });

    it('starts again on another save’s flags, and never mixes the two', () => {
        const many = Object.fromEntries(
            Array.from({ length: 250 }, (_, i) => [`RB${i}_OWNED`, true]),
        );
        const { game, poll } = start({ flags: many });
        /* part of the way through */
        for (let n = 0; n < 3; n++) poll();
        game.play(state({ flags: { CO05_OWNED: true } }));
        const seen = Array.from({ length: POLLS }, () => ticked(poll()));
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
}, MANY_GAMES_MS);
