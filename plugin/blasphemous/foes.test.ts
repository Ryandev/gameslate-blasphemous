import { evaluate, GameStateSchema, MonoQuerySchema, namesMatcher, unseenNames, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { need } from '../unity/need.js';
import { MOST_UNFINISHED } from '../unity/steady.js';
import { isExplored } from './explored.js';
import { BOSSES } from './bosses.js';
import { ENEMIES } from './enemies.js';
import { FOES_QUERY, ID } from './foes.js';
import { bossOfKind } from './manual.js';
import { LAST_BOSSES } from './manual-text.js';
import { pack } from './pack.js';
import { LEVERS_QUERY } from './opened.js';
import { FakeGame, type FakeFoe, type FakeState } from './running.fixtures.js';
import { DRAWN, POSES } from './sight.js';
import { source } from './source.js';

/* a room three screens wide, drawn from the map's column 5; its last screen isn't explored */
const ROOM = 'D31Z01S01';
const cell = (n: number) => ({
    column: 5 + n,
    row: 9,
    room: ROOM,
    hasPrieDieu: false,
    world: { x: n * 20, y: 0, w: 20, h: 11 },
    revealed: n < 2,
});
const state = (living: readonly FakeFoe[], over: Partial<FakeState> = {}): FakeState => ({
    room: ROOM,
    at: [10, 5],
    cells: [cell(0), cell(1), cell(2)],
    living,
    ...over,
});
/* what isn't an enemy: people, shots, the player's own */
const OTHERS: readonly FakeFoe[] = [{ id: null }, { id: '' }];
const FOE: FakeFoe = { id: 'EN01', at: [15, 5], life: [30, 50, 500] };

/* an object in FakeGame */
const OBJECT_BYTES = 256n;
/* more polls than its lookups and the flags take */
const POLLS = 12;
function start(living: readonly FakeFoe[], over?: Partial<FakeState>) {
    const game = new FakeGame();
    const objects = game.play(state(living, over));
    const session = need(source.createSession(game.memory), 'no session');
    const poll = (): GameState => GameStateSchema.parse(session.poll());
    const settle = (polls = POLLS): GameState => {
        for (let n = 1; n < polls; n++) poll();
        return poll();
    };
    return { game, poll, settle, ...objects };
}
const enemies = (living: readonly FakeFoe[], over?: Partial<FakeState>) =>
    start(living, over).settle().enemies;

it('asks the core for what a query may hold', () => {
    expect(MonoQuerySchema.safeParse(FOES_QUERY).success).toBe(true);
});

describe('the enemies round the player (BLAS-38)', () => {
    it('stand where they are on the map, face their way and have their health', () => {
        expect(enemies([...OTHERS, { ...FOE, facesLeft: true }, ...OTHERS])).toEqual([
            {
                id: 'foe_1',
                label: 'Enemy',
                x: 115,
                y: 0,
                z: 104,
                roomId: 3101,
                headingDeg: 270,
                health: { left: 30, full: 50 },
            },
        ]);
        expect(enemies([FOE])?.[0]?.headingDeg).toBe(90);
    });

    it.each<[string, FakeFoe['life'], object]>([
        ['whole', [50, 50, 500], { left: 50, full: 50 }],
        ['with a sliver left, never none', [0.2, 50, 500], { left: 1, full: 50 }],
        ['with a cap under its most, which the game holds it to', [40, 60, 40], { left: 40, full: 40 }],
    ])('are read %s', (_, life, health) => {
        expect(enemies([{ ...FOE, life }])?.[0]?.health).toEqual(health);
    });

    it.each<[string, FakeFoe]>([
        ['with no life left', { ...FOE, life: [0, 50, 500] }],
        ['the game says is dead', { ...FOE, isDead: true }],
        ['whose object is destroyed', { ...FOE, isGone: true }],
        ['still being made', { ...FOE, life: null }],
        ['kept asleep for an ambush, whose place was never noted', { ...FOE, at: [0, 0], stands: [15, 5] }],
        ['far out of the room, as one of the room before', { ...FOE, at: [500, 5] }],
        ['with an id that is no enemy’s', { ...FOE, id: 'an-account' }],
    ])('leave out one %s, and no other', (_, foe) => {
        const now = enemies([foe, { ...FOE, id: 'EN02', at: [12, 5] }]);
        expect(now?.map(e => e.x)).toEqual([112]);
    });

    it.each(['Stats', 'Status'])('leave out one with no %s yet, and no other', part => {
        const { game, poll, settle } = start([FOE, { ...FOE, at: [12, 5] }]);
        settle();
        game.set(need(game.living[0], 'no foe').object, 'enemy', part, 0n);
        expect(poll().enemies?.map(e => e.x)).toEqual([112]);
    });

    it('are followed from poll to poll, each by its own id', () => {
        const { game, poll, settle } = start([FOE, { ...FOE, at: [5, 5] }]);
        const before = need(settle().enemies, 'no enemies');
        expect(new Set(before.map(e => e.id)).size).toBe(2);
        const [first, second] = game.living;
        game.stand(need(first, 'no foe'), [16, 5]);
        game.set(need(first, 'no foe').life, 'stat', '_currentValue', { f32: [7] });
        game.set(need(second, 'no foe').status, 'status', '<Dead>k__BackingField', true);
        expect(poll().enemies).toEqual([
            { ...before[0], x: 116, health: { left: 7, full: 50 } },
        ]);
        /* no address of the player's PC goes out */
        for (const { object } of game.living)
            expect(JSON.stringify(before)).not.toContain(String(object));
    });

    it('are none in a room with none, and unknown with nobody to play or no map', () => {
        expect(enemies(OTHERS)).toEqual([]);
        /* the last: the room changed first, on the way through a door */
        for (const over of [
            { alive: null },
            { room: 'D31BZ01S01' },
            { mapName: 'CvstodiaDLC2' },
            { at: [500, 5] as const },
        ])
            expect(enemies([FOE], over)).toBeUndefined();
    });

    it('come though the levers’ class never does', () => {
        const { game, settle } = start([FOE]);
        game.answers.set(LEVERS_QUERY, { kind: 'waiting', for: ['x'] });
        expect(settle().enemies).toHaveLength(1);
    });

    it('are waited for while the game has made none, and the rest goes on', () => {
        const { game, settle } = start([FOE]);
        game.answers.set(FOES_QUERY, { kind: 'waiting', for: ['x'] });
        const now = settle();
        expect(now.enemies).toBeUndefined();
        expect(now.position).not.toBeNull();
        /* what was opened is asked for in turns with them */
        expect(now.flags).toHaveProperty('found_ladder_D02Z03S02');
        game.answers.clear();
        expect(settle().enemies).toHaveLength(1);
    });
});

it('follows every enemy the game counts, and every boss it can name (BLAS-38)', () => {
    const kinds = [...BOSSES, ...LAST_BOSSES].flatMap(b => b.kind ?? []);
    expect([...ENEMIES.map(e => e.id), ...kinds].filter(id => !ID.test(id))).toEqual([]);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(kinds.filter(kind => bossOfKind(kind) === null)).toEqual([]);
});

describe('an enemy the player can’t have seen (BLAS-39)', () => {
    const FAR: FakeFoe = { ...FOE, at: [50, 5] };

    it('is held back with the ground it stands on, until the game’s screen can show it', () => {
        const { game, poll, settle, controller } = start([FAR]);
        const now = settle();
        expect(evaluate(isExplored(cell(2)), now)).toBe('unmet');
        expect(now.enemies).toEqual([]);
        /* the map may not show this part yet, but the screen does */
        game.set(controller, 'controller', 'm_prevPos', { f32: [35, 5] });
        expect(poll().enemies).toHaveLength(1);
    });

    it('is shown at any distance where the map shows the ground', () => {
        const cells = [cell(0), cell(1), { ...cell(2), revealed: true }];
        expect(enemies([FAR], { cells })).toHaveLength(1);
    });
});

describe('an enemy the game hides (BLAS-39)', () => {
    it.each(['EN203', 'EV20'])('is left out where it lies hidden: %s', id => {
        expect(enemies([{ ...FOE, id }])).toEqual([]);
    });

    it('in a hidden corner shows only once hurt, and others of the room at any time', () => {
        const at = (living: readonly FakeFoe[]) => {
            const room = 'D01Z04S05';
            const cells = [{ ...cell(0), room }];
            return enemies(living, { room, cells })?.length;
        };
        expect(at([{ ...FOE, life: [50, 50, 500] }])).toBe(0);
        expect(at([FOE])).toBe(1);
        expect(at([{ ...FOE, id: 'EN02', life: [50, 50, 500] }])).toBe(1);
    });
});

describe('an enemy’s name (BLAS-40)', () => {
    it('is told only once one of its kind was killed', () => {
        const label = (id: string, flags = {}) => enemies([{ ...FOE, id }], { flags })?.[0]?.label;
        expect(label('EN01')).toBe('Enemy');
        expect(label('EN01', { EN02_KILLED: true, EN01_KILLED: false })).toBe('Enemy');
        expect(label('EN01', { EN01_KILLED: true })).toBe('Flagellant');
        /* one the game doesn't count */
        expect(label('EN201', { EN201_KILLED: true })).toBe('Enemy');
    });

    it('isn’t told while the finds can’t be read', () => {
        const { game, settle } = start([FOE], { flags: { EN01_KILLED: true } });
        game.unreadable = game.fieldAt(game.dictionary, 'dictionary', 'touchedSlots');
        expect(settle(MOST_UNFINISHED + POLLS).enemies?.[0]?.label).toBe('Enemy');
    });
});

describe('a boss (BLAS-41)', () => {
    const PIETY: FakeFoe = { id: 'BS01', at: [18, 5], life: [600, 800, 900] };

    it('is an enemy like any other, unnamed, until the game draws its bar', () => {
        const { game, poll, settle } = start([FOE, PIETY]);
        const before = need(settle().enemies?.[1], 'no boss');
        expect(before).toMatchObject({ label: 'Enemy' });
        expect(before).not.toHaveProperty('boss');
        game.fight(1);
        const [foe, boss] = poll().enemies ?? [];
        expect(boss).toEqual({ ...before, label: 'Ten Piedad', boss: true });
        expect(foe).not.toHaveProperty('boss');
    });

    describe('has its page in Reference open (BLAS-57)', () => {
        const page = (id: string, now: GameState) => {
            const entry = need(pack.catalogue.reference.flatMap(s => s.entries).find(e => e.id === `ref_${id}`), id);
            return evaluate(need(entry.revealWhen, 'always there'), now);
        };

        it('from when its fight begins, not as it stands there', () => {
            const { game, poll, settle } = start([FOE, PIETY]);
            expect(page('boss_piety', settle())).toBe('unmet');
            game.fight(1);
            const now = poll();
            expect([page('boss_piety', now), page('boss_anguish', now)]).toEqual(['met', 'unmet']);
            expect(now.flags.boss_piety).toBe(false);
        });

        it('with the build’s own names on the rows of Missions: one held back there would hide the page', () => {
            const missions = pack.catalogue.missions.map(m => (m.id === 'boss_piety' ? { ...m, title: 'Ten Piedad' } : m));
            const catalogue = { ...pack.catalogue, missions };
            const isHeldBack = (now: GameState) =>
                namesMatcher(
                    unseenNames({ catalogue, state: now, ctx: {}, level: 'left', isRevealed: () => false, unvisitedAreas: [] }),
                )('Ten Piedad');
            const { game, poll, settle } = start([PIETY]);
            expect(isHeldBack(settle())).toBe(true);
            game.fight(0);
            expect(isHeldBack(poll())).toBe(false);
        });

        it('still after a death, or once the bar is gone, until the main menu', () => {
            const { game, poll, settle } = start([PIETY], { fought: 0 });
            settle();
            game.fight();
            expect(page('boss_piety', poll())).toBe('met');
            game.play(state([], { mode: 0 }));
            expect(page('boss_piety', settle())).toBe('unknown');
            game.play(state([PIETY]));
            expect(page('boss_piety', settle())).toBe('unmet');
        });

        it('for the last two, whom the save has one mark for between them', () => {
            const now = start([{ ...PIETY, id: 'BS07' }], { fought: 0 }).settle();
            expect([page('escribar', now), page('last_son', now)]).toEqual(['met', 'unmet']);
        });
    });

    it('is none once dead, though the bar is still for it', () => {
        expect(enemies([{ ...PIETY, isDead: true, life: [0, 800, 900] }], { fought: 0 })).toEqual([]);
    });

    it('is none once the player has died: the game takes its bar away', () => {
        const [boss] = enemies([PIETY], { fought: 0, vitals: { life: [0, 100, 100] } }) ?? [];
        expect(boss).toMatchObject({ label: 'Enemy' });
        expect(boss).not.toHaveProperty('boss');
    });

    it('shows wherever it is in the room: its bar is on the screen', () => {
        const [boss] = enemies([{ ...PIETY, at: [55, 5] }], { fought: 0 }) ?? [];
        expect(boss?.boss).toBe(true);
    });

    it('has a plain name where the game’s id doesn’t say who it is', () => {
        expect(enemies([{ ...PIETY, id: 'BS101' }], { fought: 0 })?.[0]?.label).toBe('Boss');
    });
});

describe('where an enemy stands (BLAS-43)', () => {
    /* one its controller walks at 15, and one that floats, both elsewhere in the engine */
    const WALKER: FakeFoe = { ...FOE, stands: [18, 5] };
    const FLOATER: FakeFoe = { id: 'EN31', at: null, stands: [12, 5] };
    const xOf = (now: GameState) => now.enemies?.map(e => e.x);

    it('is where the engine has it, walked by a controller or not', () => {
        const { game, poll, settle } = start([WALKER, FLOATER]);
        expect(xOf(settle())).toEqual([118, 112]);
        game.stand(need(game.living[1], 'no foe'), [14, 5]);
        expect(xOf(poll())).toEqual([118, 114]);
    });

    it('is where its controller has it in an engine the core doesn’t know, which the log says once', () => {
        for (const native of [undefined, { kind: 'refused', reason: 'an engine unknown' }] as const) {
            const { game, settle } = start([WALKER, FLOATER]);
            game.answers.set(FOES_QUERY, { ...game.found, native });
            expect(xOf(settle())).toEqual([115]);
            expect(game.said).toHaveLength(1);
        }
    });

    it('is told to the log once a kind where the two are apart, by the kind and how far', () => {
        const near: FakeFoe = { ...FOE, id: 'EN02', stands: [16.9, 5] };
        const { game, settle } = start([WALKER, WALKER, near, FLOATER]);
        settle();
        expect(game.said).toEqual(['EN01 stands 3.0 from where its controller has it']);
    });

    it('outlives a moment its place can’t be read, then it is left out, never at 0,0', () => {
        const { game, poll, settle } = start([FLOATER, WALKER]);
        const right = settle();
        const foe = need(game.living[0], 'no foe');
        const cut = () => {
            game.unreadable = foe.place;
            const before = game.refreshes;
            const now = poll();
            expect(game.refreshes).toBeGreaterThan(before);
            return xOf(now);
        };
        expect([cut(), cut(), cut()]).toEqual(Array(3).fill(xOf(right)));
        expect([cut(), cut()]).toEqual([[118], [118]]);
        game.unreadable = null;
        expect(xOf(poll())).toEqual(xOf(right));
        /* and counts from none again */
        expect([cut(), cut(), cut()]).toEqual(Array(3).fill(xOf(right)));
    });

    it('is what its controller says while the engine’s can’t be read', () => {
        const { game, poll, settle } = start([WALKER]);
        settle();
        game.unreadable = need(game.living[0], 'no foe').place;
        expect(xOf(poll())).toEqual([115]);
        expect(game.said).toHaveLength(1);
    });

    it.each([
        [NaN, 5],
        [1e9, 5],
    ] as const)('is unknown at %d,%d, and nowhere from the first poll', (x, y) => {
        expect(enemies([{ ...FLOATER, stands: [x, y] }, FOE])?.map(e => e.x)).toEqual([115]);
    });

    it('stays put where the engine’s answer is no place in the world', () => {
        const { game, poll, settle } = start([FLOATER]);
        settle();
        game.stand(need(game.living[0], 'no foe'), [1e9, 5]);
        expect(xOf(poll())).toEqual([112]);
    });

    it('is no more once the engine has thrown it away between two reads', () => {
        const { game, poll, settle } = start([FLOATER]);
        settle();
        const { object, half } = need(game.living[0], 'no foe');
        /* gone after its fields were read */
        game.afterRead = at => {
            if (at === game.fieldAt(object, 'enemy', 'Stats'))
                game.set(object, 'entity', 'm_CachedPtr', 0n);
        };
        expect(xOf(poll())).toEqual([]);
        game.afterRead = () => {};
        game.set(object, 'entity', 'm_CachedPtr', half);
        expect(xOf(poll())).toEqual([112]);
    });

    it('whichever read fails, no enemy moves and the boss keeps its bar', () => {
        const WORM: FakeFoe = { id: 'BS06', at: null, stands: [18, 5], life: [600, 800, 900] };
        const { game, poll, settle } = start([FLOATER, WORM], { fought: 1 });
        const right = settle();
        expect(right.enemies?.map(e => e.boss)).toEqual([undefined, true]);
        game.reads.length = 0;
        poll();
        const all = [...new Set(game.reads)];
        const engines = game.living.map(l => l.place);
        expect(engines.every(at => all.includes(at))).toBe(true);
        for (const address of all) {
            game.unreadable = address;
            const during = poll();
            game.unreadable = null;
            /* the whole list waits a poll, or nothing in it changes */
            if (during.enemies !== undefined) expect(during.enemies).toEqual(right.enemies);
            if (engines.includes(address)) expect(during.enemies).toBeDefined();
            expect(settle().enemies).toEqual(right.enemies);
        }
        /* a poll for each read there is: room, not a budget */
    }, 60_000);
});

describe('an enemy no controller walks (BLAS-44)', () => {
    const one = (foe: Partial<FakeFoe> & { id: string }) =>
        enemies([{ at: null, stands: [12, 5], life: [50, 50, 500], ...foe }])?.length;

    /* what each sign is, with none of the others */
    const NONE = { isChasing: false, isTouching: false };
    const SIGNS: Record<string, Partial<FakeFoe>> = {
        started: {},
        chasing: { isChasing: true },
        touching: { isTouching: true },
        hurt: { life: [30, 50, 500] },
    };
    /* 0xff: the engine hasn't worked it out */
    const UNSAID = 0xff;

    it.each(Object.keys(DRAWN))('shows just while its sprite is drawn, whatever else it says: %s', id => {
        const signs = { ...NONE, ...SIGNS.hurt, isChasing: true };
        expect(one({ ...NONE, id })).toBe(1);
        for (const hidden of [{ active: 0 }, { drawn: 0 }, { alpha: 0 }, { alpha: 0.4 }, { isStarted: false }])
            expect([hidden, one({ ...signs, ...hidden, id })]).toEqual([hidden, 0]);
    });

    it.each(Object.entries(DRAWN))('shows by its own sign while the engine says nothing: %s, %s', (id, sign) => {
        const own = SIGNS[sign];
        for (const nothing of [{ drawn: UNSAID }, { drawn: null }, { alpha: NaN }]) {
            expect(one({ ...NONE, ...own, ...nothing, id })).toBe(sign === 'never' ? 0 : 1);
            expect(one({ ...NONE, ...nothing, id })).toBe(sign === 'started' ? 1 : 0);
        }
    });

    it.each(Object.entries(POSES))('shows by its own sign, though its sprite is on: %s, %s', (id, sign) => {
        const own = SIGNS[sign];
        expect(one({ ...NONE, id })).toBe(0);
        expect(one({ ...NONE, ...own, id })).toBe(1);
        expect(one({ ...NONE, ...own, active: UNSAID, id })).toBe(1);
        expect(one({ ...NONE, ...own, active: 0, id })).toBe(0);
        expect(one({ ...NONE, ...own, isStarted: false, id })).toBe(0);
    });

    it('stays as it was for two polls while the engine doesn’t say, then goes by its own sign', () => {
        const CRAWLER: FakeFoe = { id: 'EV08', at: null, stands: [12, 5] };
        const FLYER: FakeFoe = { id: 'EV17', at: null, stands: [14, 5] };
        const { game, poll, settle } = start([CRAWLER, FLYER]);
        const [crawler, flyer] = game.living.map(l => need(l, 'no foe'));
        const show = (drawn: number) => {
            for (const foe of [crawler, flyer]) game.show(need(foe, 'no foe'), { drawn });
            return poll().enemies?.map(e => e.x);
        };
        settle();
        expect([show(1), show(UNSAID), show(UNSAID)]).toEqual(Array(3).fill([112, 114]));
        expect([show(UNSAID), show(UNSAID)]).toEqual([[114], [114]]);
        expect([show(0), show(UNSAID), show(UNSAID)]).toEqual([[], [], []]);
        expect(show(UNSAID)).toEqual([114]);
        expect(show(1)).toEqual([112, 114]);
    });

    it('is told apart in a crowd bigger than one call to the core can hold', () => {
        const crowd = Array.from({ length: 200 }, (_, i): FakeFoe => ({
            id: 'EV08',
            at: null,
            stands: [12, 5],
            drawn: i % 2,
        }));
        expect(enemies(crowd)).toHaveLength(100);
    });

    it('in sight stays there through a failed read of its sprite', () => {
        const { game, poll, settle } = start([{ id: 'EV08', at: null, stands: [12, 5] }]);
        settle();
        const { sprite } = need(game.living[0], 'no foe');
        game.unreadable = game.engineAt(sprite, 'gameObject');
        const before = game.refreshes;
        expect(poll().enemies).toHaveLength(1);
        expect(game.refreshes).toBeGreaterThan(before);
    });

    it('that hangs still is seen once hurt too', () => {
        expect(one({ id: 'EN23', isTouching: false, life: [30, 50, 500] })).toBe(1);
    });

    it('that came off the wall stays in sight once it has lost the player', () => {
        const PORTRAIT: FakeFoe = { id: 'EN23', at: null, stands: [12, 5], life: [50, 50, 500] };
        const { game, poll, settle } = start([{ ...PORTRAIT, isTouching: false }]);
        const touch = (isTouching: boolean) => {
            const { object } = need(game.living[0], 'no foe');
            game.set(object, 'enemy', 'DamageByContact', isTouching);
            return poll().enemies?.length;
        };
        expect(settle().enemies).toEqual([]);
        expect([touch(true), touch(false), touch(false)]).toEqual([1, 1, 1]);
    });

    it('is left out where nothing says it is seen', () => {
        for (const id of ['EN07', 'EV09', 'EN35'])
            expect([id, one({ id, isChasing: true, life: [30, 50, 500] })]).toEqual([id, 0]);
    });

});

describe('an enemy a controller walks (BLAS-44)', () => {
    it('is left out while switched off, and only then', () => {
        const count = (foe: Partial<FakeFoe>) => enemies([{ ...FOE, ...foe }])?.length;
        expect(count({ active: 0 })).toBe(0);
        /* stunned, its sprite is off and another stands in for it */
        for (const on of [{ drawn: 0 }, { drawn: null }, { alpha: 0 }, { active: 0xff }])
            expect([on, count(on)]).toEqual([on, 1]);
    });

    it('goes under the ground and comes up again: the Restless Bones', () => {
        const count = (foe: Partial<FakeFoe>) => enemies([{ ...FOE, id: 'EN28', ...foe }])?.length;
        expect([count({ alpha: 1 }), count({ alpha: 0 })]).toEqual([1, 0]);
        expect([count({ drawn: 0xff }), count({ drawn: 0xff, isChasing: true })]).toEqual([0, 1]);
    });
});

describe('a boss no controller walks (BLAS-45)', () => {
    const FACE: FakeFoe = { id: 'BS03', at: null, stands: [18, 5], life: [600, 800, 900] };

    it('shows with its named bar while its fight is on, and not before', () => {
        const { game, poll, settle } = start([FACE, FOE]);
        const name = need(bossOfKind('BS03'), 'no name');
        expect(settle().enemies).toHaveLength(1);
        game.fight(0);
        expect(poll().enemies?.[0]).toMatchObject({
            label: name,
            x: 118,
            health: { left: 600, full: 800 },
            boss: true,
        });
    });

    it('keeps its bar where it dives out of the room, drawn at the edge', () => {
        const at = (y: number) => enemies([{ ...FACE, stands: [18, y] }], { fought: 0 });
        expect(at(-20)).toEqual(at(0));
        expect(at(-20)?.[0]?.boss).toBe(true);
        expect(at(-60)).toEqual([]);
    });

    it('keeps its bar whatever its sprite does', () => {
        for (const hidden of [{ drawn: 0 }, { alpha: 0 }, { active: 0 }])
            expect(enemies([{ ...FACE, ...hidden }], { fought: 0 })).toHaveLength(1);
    });

    it('goes with its death, the player’s, and the room', () => {
        expect(enemies([{ ...FACE, isDead: true }], { fought: 0 })).toEqual([]);
        expect(enemies([FACE], { fought: 0, vitals: { life: [0, 100, 100] } })).toEqual([]);
        expect(enemies([FACE], { fought: 0, isLoading: true })).toBeUndefined();
    });
});

describe('enemies that can’t be read (BLAS-42)', () => {
    const over = { fought: 1 };
    const living = [FOE, { ...FOE, id: 'BS01' }, ...OTHERS];

    it('aren’t shown, whichever read fails, the rest goes on, and they come back', () => {
        const { game, poll, settle } = start(living, over);
        const right = settle();
        expect(right.enemies).toHaveLength(2);
        game.reads.length = 0;
        poll();
        const all = [...new Set(game.reads)];
        const own = game.living.flatMap(l => [l.object, l.controller, l.life, l.status]);
        const isTheirs = (at: bigint) =>
            at === game.staticAt('entity', 'livingEntities') ||
            at === game.staticAt('screen', 'instance') ||
            /* the engine's half is asked for by itself, and one walked has another place */
            (own.some(o => o !== 0n && at >= o && at < o + OBJECT_BYTES) &&
                !game.living.some(l => at === game.fieldAt(l.object, 'entity', 'm_CachedPtr')));
        expect(all.filter(isTheirs).length).toBeGreaterThan(12);
        for (const address of all) {
            game.unreadable = address;
            const during = poll();
            game.unreadable = null;
            if (isTheirs(address)) {
                expect(during.enemies).toBeUndefined();
                expect({ ...during, provenance: null }).toEqual({
                    ...right,
                    enemies: undefined,
                    provenance: null,
                });
            } else expect([undefined, right.enemies]).toContainEqual(during.enemies);
            expect(settle().enemies).toEqual(right.enemies);
        }
        /* room, not a budget */
    }, 60_000);
    it('aren’t shown while a room loads: the next one’s are made in the room before', () => {
        const { game, poll, settle } = start([FOE]);
        settle();
        game.set(game.levels, 'levels', '<InsideChangeLevel>k__BackingField', true);
        expect(poll().enemies).toBeUndefined();
        game.set(game.levels, 'levels', '<InsideChangeLevel>k__BackingField', false);
        expect(poll().enemies).toHaveLength(1);
    });

    it.each<[string, FakeFoe]>([
        ['a place nothing can be at', { ...FOE, at: [NaN, 5] }],
        ['a place past any world', { ...FOE, at: [1e9, 5] }],
        ['a life of no number', { ...FOE, life: [NaN, 50, 500] }],
        ['a most of nought', { ...FOE, life: [10, 0, 500] }],
        ['a life past any boss’s', { ...FOE, life: [1e9, 1e9, 1e9] }],
    ])('are none of them shown with %s, and the log says why', (_, foe) => {
        const { game, settle } = start([FOE, foe]);
        const now = settle(MOST_UNFINISHED + POLLS);
        expect(now.enemies).toBeUndefined();
        expect(now.position).not.toBeNull();
        expect(game.said).toEqual([expect.stringContaining("the enemies can't be read")]);
    });

    it('are none of them shown from a list of impossible length', () => {
        const { game, settle } = start([FOE]);
        settle();
        game.fill(Array.from({ length: 1001 }, () => ({ id: null })));
        expect(settle(MOST_UNFINISHED + 1).enemies).toBeUndefined();
        expect(game.said).toEqual([expect.stringContaining('a list of 1001')]);
    });
});

it('reads a crowded room in few reads a poll (BLAS-42)', () => {
    const { game, poll, settle } = start([
        ...Array.from({ length: 160 }, () => ({ id: '' })),
        ...Array.from({ length: 40 }, (_, i) => ({ ...FOE, at: [i + 1, 5] as const })),
    ]);
    expect(settle().enemies).toHaveLength(40);
    game.reads.length = 0;
    poll();
    /* two for each living thing, some twenty more for each enemy, and what the rest of the pack reads */
    expect(game.reads.length).toBeLessThan(1500);
});
