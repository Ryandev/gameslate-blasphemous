import {
    evaluate,
    GameStateSchema,
    type Condition,
    type GameState,
    type MapLandmark,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { need } from '../unity/need.js';
import { UnityGame } from '../unity/game-files.js';
import { MOST_UNFINISHED } from '../unity/steady.js';
import { readCellMap } from './cell-map.js';
import { isThingCovered } from './covered.js';
import { GATES } from './gates.js';
import { buildWorldMap } from './map.js';
import { FakeGame, type FakeSnapshot, type FakeState } from './running.fixtures.js';
import { LEVERS_QUERY, OPENED_QUERY } from './opened.js';
import { source } from './source.js';
import { fakeWorld, type FakeCell } from './world.fixtures.js';
import { readWorld } from './world.js';

/* A made-up sewer whose rooms go by the ids of rooms with a gate, a lift and a fight in them. */
const GATED = 'D01Z04S09';
const SHAFT = 'D01Z05S25';
const FIGHT = 'D01Z04S18';
const TOMB = 'D03Z01S03';
const cells: FakeCell[] = [GATED, FIGHT, SHAFT, TOMB].map((room, i) => ({
    column: 5 + i,
    row: 9,
    room,
    world: [i * 100, 0, 20, 11],
}));
const files = new UnityGame(
    fakeWorld(cells, {
        [GATED]: [[], [{ at: [4, 2], name: 'GateClosed' }, { at: [4, 2], name: 'GateOpened' }]],
        [FIGHT]: [[], [{ at: [110, 2], name: 'PietyMonster' }]],
        /* somebody else stands in this one */
        [TOMB]: [[], [{ at: [310, 2], name: 'ACT_AMANECIDAS_TOMB' }, { at: [303, 2], name: 'Redento' }, { at: [307, 2], name: 'ACT_Lever' }]],
        [SHAFT]: [[], [{ at: [205, 2], name: 'ACT_Elevator' }, { at: [215, 2], name: 'SafetyGate' }, { at: [210, 2], name: 'Gate' }]],
    }).build(),
);
const CELLS = readCellMap(files);
const pins = buildWorldMap(readWorld(files)).location.map?.layers.flatMap(l => l.landmarks) ?? [];
const pin = (id: string): MapLandmark => need(pins.find(p => p.id === id), () => `no pin ${id}`);

function saved(over: Partial<FakeState>): GameState {
    const game = new FakeGame();
    game.play({
        room: GATED,
        at: [10, 5.5],
        cells: CELLS.map(c => ({ ...c, revealed: true })),
        ...over,
    });
    const session = need(source.createSession(game.memory), 'no session');
    const poll = () => GameStateSchema.parse(session.poll());
    return Array.from({ length: 12 }, poll).at(-1) ?? poll();
}
const answer = (condition: Condition | undefined, over: Partial<FakeState>) =>
    evaluate(need(condition, 'nothing asked'), saved(over));

describe('a gate (BLAS-32)', () => {
    const id = `gate_${GATED}`;
    it('is pinned where the room has it, shut', () => {
        expect(pins.filter(p => p.category === 'gates').map(p => [p.id, p.world])).toEqual([
            [`gate_${SHAFT}`, [155, 0, 101]],
            [`lift_${SHAFT}`, [145, 0, 101]],
            [`gate_${SHAFT}_2`, [150, 0, 101]],
            [`lever_${TOMB}`, [167, 0, 101]],
            [id, [104, 0, 101]],
        ]);
    });

    it('reads open once the save says it was opened, by its own flag', () => {
        const open = (over: Partial<FakeState>) => answer(pin(id).collectedBy, over);
        expect(open({})).toBe('unmet');
        expect(open({ flags: { D01Z05S12_SHORTCUTGATESEWERS: true } })).toBe('met');
        expect(open({ flags: { D01Z05S24_SHORTCUTGATESEWERS: true } })).toBe('unmet');
        /* the menu says nothing of a game */
        expect(open({ mode: 0 })).toBe('unknown');
        /* where the last game's flags are still there */
        const left = { mode: 0, flags: { D01Z05S12_SHORTCUTGATESEWERS: true } };
        expect(open(left)).toBe('unknown');
    });

    it('is nothing to tick off when it is a lift that always runs', () => {
        expect(pin(`lift_${SHAFT}`).collectedBy).toBeUndefined();
    });
});

describe('where a boss is fought (BLAS-33)', () => {
    const arena = pin('arena_boss_piety');
    it('has a pin that says a boss is there, and names them only once they are beaten', () => {
        expect(arena).toMatchObject({ category: 'bosses', label: 'Boss', holds: 'Made-up PIETY.', world: [130, 0, 101] });
        expect(arena.revealWhen).toBeUndefined();
        expect(answer(arena.holdsRevealWhen, {})).toBe('unmet');
        expect(answer(arena.holdsRevealWhen, { flags: { D17Z01_BOSSDEAD: true } })).toBe('unmet');
        const beaten = { flags: { D01Z06S01_BOSSDEAD: true } };
        expect(answer(arena.holdsRevealWhen, beaten)).toBe('met');
        expect(answer(arena.collectedBy, beaten)).toBe('met');
    });

    it('isn’t there while nobody can be waiting: before its own tomb has risen, or in the menu', () => {
        const { hiddenWhen } = pin('arena_boss_amanecida1');
        expect(answer(hiddenWhen, {})).toBe('met');
        const risen = (n: number) => ({ flags: { [`SANTOS_AMANECIDA_LOCATION${n}_ACTIVATED`]: true } });
        expect(answer(hiddenWhen, risen(2))).toBe('met');
        expect(answer(hiddenWhen, risen(1))).toBe('unmet');
        expect(answer(hiddenWhen, { mode: 0, ...risen(1) })).toBe('met');
        expect(arena.hiddenWhen).toBeUndefined();
    });

    it('says nothing of them beside the name', () => {
        expect(arena.context).toBe('Where a boss is fought.');
    });
});

/* A gate, a ladder and a lever, two of them known by one id, and what a save could remember of them. */
const remembered = (room: string, kind: string) =>
    need(
        GATES.find(g => g.room === room && g.kind === kind && g.saved !== null),
        () => `no ${kind} in ${room}`,
    );
const YARD = remembered('D01Z04S13', 'gate');
const WELL = remembered('D04Z01S06', 'ladder');
const CRANE = remembered('D03Z01S03', 'lever');
const keyOf = ({ room }: { room: string }) => room.toLowerCase();
const idOf = ({ saved }: { saved: string | null }) => need(saved, 'no id');

/* what the app is told of each: opened, not, or nothing */
const told = (state: GameState) =>
    [YARD, WELL, CRANE].map(g => state.flags[`found_${g.id}`] ?? null);

function play(rooms: FakeSnapshot, over: Partial<FakeState> = {}) {
    const game = new FakeGame();
    game.play({ room: GATED, at: [10, 5.5], cells: CELLS.map(c => ({ ...c, revealed: true })), remembered: rooms, ...over });
    const session = need(source.createSession(game.memory), 'no session');
    const poll = (polls = 1): GameState => {
        const states = Array.from({ length: polls }, () => GameStateSchema.parse(session.poll()));
        return need(states.at(-1), 'no poll');
    };
    return { game, poll };
}
/* more polls than its lookups and a whole look take */
const ENOUGH = 20;
const gate = (is: boolean) => ({ gate: is });

describe('a gate, a ladder and a lever with no flag (BLAS-37)', () => {
    it('are looked up apart from what a new game may use later', () => {
        expect(YARD.saved).toBe(WELL.saved);
        expect(Object.keys(OPENED_QUERY)).not.toContain('lever');
        expect(Object.keys(LEVERS_QUERY)).toEqual(['lever']);
    });

    it('read as opened once the save remembers each so, by its own room', () => {
        const all = { [keyOf(YARD)]: { [idOf(YARD)]: gate(true) }, [keyOf(WELL)]: { [idOf(WELL)]: gate(false) } };
        expect(told(play({}).poll(ENOUGH))).toEqual([false, false, false]);
        expect(told(play(all).poll(ENOUGH))).toEqual([true, false, false]);
        const lever = { [keyOf(CRANE)]: { [idOf(CRANE)]: { lever: true } } };
        expect(told(play(lever).poll(ENOUGH))).toEqual([false, false, true]);
        const up = { [keyOf(CRANE)]: { [idOf(CRANE)]: { lever: false } } };
        expect(told(play(up).poll(ENOUGH))).toEqual([false, false, false]);
    });

    it('are not said of where the save has the room without them, nor in the menu', () => {
        const other = { [keyOf(YARD)]: { 'another-thing': gate(true) } };
        expect(told(play(other).poll(ENOUGH))).toEqual([null, false, false]);
        const open = { [keyOf(YARD)]: { [idOf(YARD)]: gate(true) } };
        expect(told(play(open, { mode: 0 }).poll(ENOUGH))).toEqual([null, null, null]);
    });

    it('are found among hundreds of rooms and things', () => {
        const many = Object.fromEntries(Array.from({ length: 250 }, (_, i) => [`room-${i}`, {}]));
        const things = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`thing-${i}`, gate(false)]));
        const rooms = { ...many, [keyOf(YARD)]: { ...things, [idOf(YARD)]: gate(true) } };
        expect(told(play(rooms).poll(ENOUGH))).toEqual([true, false, false]);
    });

    it('follow the save as the player goes on, and to another save', () => {
        const { game, poll } = play({});
        expect(told(poll(ENOUGH))[0]).toBe(false);
        game.remember({ [keyOf(YARD)]: { [idOf(YARD)]: gate(true) } });
        /* of the save before, nothing is said once it is another */
        expect(told(poll())).toEqual([null, null, null]);
        expect(told(poll(ENOUGH))[0]).toBe(true);
    });

    it('say nothing of the last game once the menu has been back, until its part is read again', () => {
        const { game, poll } = play({
            /* so many that they take longer to read than the finds do */
            ...Object.fromEntries(Array.from({ length: 700 }, (_, i) => [`room-${i}`, {}])),
            [keyOf(YARD)]: { [idOf(YARD)]: gate(true) },
        });
        expect(told(poll(ENOUGH))[0]).toBe(true);
        game.set(game.modes, 'modes', 'currentMode', 0);
        expect(told(poll(ENOUGH))).toEqual([null, null, null]);
        /* another game, in the very same objects */
        game.set(need(game.rooms.get(keyOf(YARD)), 'no room'), 'dictionary', 'touchedSlots', 0);
        game.set(game.modes, 'modes', 'currentMode', 1);
        const after = Array.from({ length: ENOUGH }, () => told(poll())[0]);
        expect(after).not.toContain(true);
    });

    it('show the pin of one in a hidden place once it is opened', () => {
        const isHeldBack = (rooms: FakeSnapshot) => evaluate(isThingCovered(YARD.id), play(rooms).poll(ENOUGH));
        expect(isHeldBack({})).toBe('met');
        expect(isHeldBack({ [keyOf(YARD)]: { [idOf(YARD)]: gate(false) } })).toBe('met');
        expect(isHeldBack({ [keyOf(YARD)]: { [idOf(YARD)]: gate(true) } })).toBe('unmet');
    });

    it('wait for the levers’ class without holding up the rest', () => {
        const rooms = {
            [keyOf(YARD)]: { [idOf(YARD)]: gate(true) },
            [keyOf(CRANE)]: { [idOf(CRANE)]: { lever: true } },
        };
        const { game, poll } = play(rooms);
        game.answers.set(LEVERS_QUERY, { kind: 'waiting', for: ['x'] });
        expect(told(poll(ENOUGH))).toEqual([true, false, null]);
        game.answers.delete(LEVERS_QUERY);
        expect(told(poll(ENOUGH))).toEqual([true, false, true]);
    });

    it('keep what they last said while the game fills a room’s part again', () => {
        const { game, poll } = play({ [keyOf(YARD)]: { [idOf(YARD)]: gate(true) } });
        expect(told(poll(ENOUGH))[0]).toBe(true);
        const part = need(game.rooms.get(keyOf(YARD)), 'no room');
        /* it changes between a look’s start and its end, over and over */
        let used = 0;
        const before = game.afterRead;
        game.afterRead = at => {
            if (at === game.fieldAt(part, 'dictionary', 'touchedSlots'))
                game.set(part, 'dictionary', 'touchedSlots', used++ % 2);
        };
        for (let n = 0; n < ENOUGH; n++) expect(told(poll())[0]).toBe(true);
        game.afterRead = before;
        game.set(part, 'dictionary', 'touchedSlots', 2);
        expect(told(poll(ENOUGH))[0]).toBe(true);
    });

    it('are still read while the player goes into one new room after another', () => {
        const many = Object.fromEntries(Array.from({ length: 700 }, (_, i) => [`room-${i}`, {}]));
        const { game, poll } = play({ [keyOf(YARD)]: { [idOf(YARD)]: gate(true) }, ...many });
        poll(ENOUGH);
        const scenes = game.scenes;
        /* the last places of the dictionary hold no room yet */
        for (let n = 1; n <= MOST_UNFINISHED + ENOUGH; n++) {
            game.set(scenes, 'dictionary', 'touchedSlots', 600 + n);
            expect(told(poll())[0]).toBe(true);
        }
    });

    it.each([
        ['another memory of the rooms', (game: FakeGame) => game.set(game.snapshot, 'snapshot', 'sceneElements', game.emptyRooms())],
        ['one emptied for a new game', (game: FakeGame) => game.set(game.scenes, 'dictionary', 'touchedSlots', 1)],
    ])('are not said from a look that began on %s', (_, change) => {
        const { game, poll } = play({ [keyOf(YARD)]: { [idOf(YARD)]: gate(true) } }, {});
        const part = need(game.rooms.get(keyOf(YARD)), 'no room');
        /* once the first look has read the room's part */
        let isChanged = false;
        game.afterRead = at => {
            if (isChanged || at !== game.fieldAt(part, 'dictionary', 'valueSlots')) return;
            isChanged = true;
            change(game);
        };
        const after = Array.from({ length: ENOUGH }, () => told(poll())[0]);
        expect(isChanged).toBe(true);
        expect(after).not.toContain(true);
        expect(after.at(-1)).toBe(false);
    });

    it('say nothing once any part of what they are read from can’t be', () => {
        const rooms = {
            [keyOf(YARD)]: { [idOf(YARD)]: gate(true) },
            [keyOf(CRANE)]: { [idOf(CRANE)]: { lever: true } },
        };
        const { game, poll } = play(rooms);
        poll(ENOUGH);
        game.reads.length = 0;
        poll(ENOUGH);
        const parts = [game.snapshot, ...game.rooms.values()];
        const own = ['sceneElements'].map(f => game.fieldAt(game.snapshot, 'snapshot', f));
        for (const part of game.rooms.values())
            for (const f of ['keySlots', 'valueSlots', 'touchedSlots']) own.push(game.fieldAt(part, 'dictionary', f));
        expect(parts).toHaveLength(3);
        const [open, used] = game.marks;
        own.push(game.fieldAt(need(open, 'no gate'), 'opened', 'triggered'));
        own.push(game.fieldAt(need(used, 'no lever'), 'lever', 'AlreadyUsed'));
        for (const address of own) {
            expect(game.reads).toContain(address);
            game.unreadable = address;
            expect(told(poll(MOST_UNFINISHED + ENOUGH)), String(address)).toEqual([null, null, null]);
            game.unreadable = null;
            expect(told(poll(MOST_UNFINISHED + ENOUGH))).toEqual([true, false, true]);
        }
    });

    it('say nothing for a room or a save of a number of things no game has', () => {
        const { game, poll } = play({ [keyOf(YARD)]: { [idOf(YARD)]: gate(true) } });
        poll(ENOUGH);
        const part = need(game.rooms.get(keyOf(YARD)), 'no room');
        for (const count of [-1, 1e6]) {
            game.set(part, 'dictionary', 'touchedSlots', count);
            expect(told(poll(MOST_UNFINISHED + ENOUGH))).toEqual([null, null, null]);
            expect(game.said.at(-1)).toContain(`${count} things`);
            game.set(part, 'dictionary', 'touchedSlots', 2);
            expect(told(poll(ENOUGH))[0]).toBe(true);
        }
    });
});

describe('the pins of what the save remembers (BLAS-37)', () => {
    it('stand where the room has each, and tick as the save says', () => {
        const lever = pin(CRANE.id);
        expect(lever).toMatchObject({ label: 'Lever', category: 'gates', context: 'Sets a platform nearby moving.' });
        const used = (was: boolean) => ({ remembered: { [keyOf(CRANE)]: { [idOf(CRANE)]: { lever: was } } } });
        const { poll } = play({}, used(true));
        expect(evaluate(need(lever.collectedBy, 'nothing asked'), poll(ENOUGH))).toBe('met');
        const other = play({}, used(false)).poll(ENOUGH);
        expect(evaluate(need(lever.collectedBy, 'nothing asked'), other)).toBe('unmet');
    });

    it('each say how it opens, and tick by what was read', () => {
        const all = GATES.filter(g => g.saved !== null);
        expect(new Set(all.map(g => `${g.room} ${g.saved}`)).size).toBe(all.length);
        expect(all.filter(g => g.flag !== null)).toEqual([]);
        expect(new Set(GATES.map(g => g.id)).size).toBe(GATES.length);
    });
});
