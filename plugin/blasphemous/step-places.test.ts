import {
    createEvaluationContext,
    evaluate,
    findNextStep,
    GameStateSchema,
    goalPinProblems,
    goalPinVisible,
    knownGoalPins,
    LocationMetaSchema,
    spoilerView,
    type Condition,
    type GameState,
    type MapLandmark,
    type SpoilerView,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import type { FakeThing } from '../unity/game.fixtures.js';
import { UnityGame } from '../unity/game-files.js';
import { need } from '../unity/need.js';
import { ARENAS, BOSSES } from './bosses.js';
import { GATES } from './gates.js';
import { buildWorldMap, WHOLE_MAP_ID } from './map.js';
import { pack } from './pack.js';
import { STANDS } from './people.js';
import { FakeGame } from './running.fixtures.js';
import { SHRINES } from './shrines.js';
import { source } from './source.js';
import { door, fakeWorld, type FakeCell } from './world.fixtures.js';
import { readWorld } from './world.js';

/*
 * A made-up world of the rooms the walkthrough's steps are in, each with what the game has there by its
 * name. One fight is in a room off the map, behind a door; the room of the last climb is a U,
 * two screens high.
 */
const [ROAD, FIRST_FIGHTS, CLIMB] = ['D01Z01S07', 'D07Z01S02', 'D07Z01S03'];
const [TOMB, HER_ROOM, CAVE] = ['D02Z01S08', 'D04Z03S02', 'D02Z01S04'];
const [OFF_MAP, DOOR_TO_IT] = ['D03BZ01S01', 'D03Z03S15'];
const MAIN = ARENAS.filter(a => a.boss.isMain);
const LIFT = 'D09Z01S06';
const onMap = [...MAIN.map(a => a.room).filter(r => r !== OFF_MAP), DOOR_TO_IT, ROAD, LIFT, FIRST_FIGHTS];
const cells: FakeCell[] = [
    ...onMap.map((room, i): FakeCell => ({ column: 5 + i, row: 9, room, world: [i * 100, 0, 20, 11] })),
    { column: 40, row: 9, room: CLIMB, world: [5000, 0, 20, 11] },
    { column: 41, row: 9, room: CLIMB, world: [5020, 0, 20, 11] },
    { column: 42, row: 9, room: CLIMB, world: [5040, 0, 20, 11] },
    { column: 40, row: 10, room: CLIMB, world: [5000, 11, 20, 11] },
    { column: 42, row: 10, room: CLIMB, world: [5040, 11, 20, 11] },
    /* where the game has it: the wall's pin asks for that very cell */
    { column: 38, row: 43, room: TOMB, world: [6000, 0, 20, 11] },
    { column: 39, row: 45, room: CAVE, world: [6100, 0, 20, 11] },
    { column: 60, row: 9, room: HER_ROOM, world: [7000, 0, 20, 11] },
];
/* whatever the pack looks for in a room has to be in it: the fight first, then the rest beside it */
const objectsIn = (room: string) => [
    ...new Set([...ARENAS, ...STANDS, ...SHRINES, ...GATES].filter(t => t.room === room).map(t => t.object)),
];
type Room = readonly [layout: FakeThing[], logic: FakeThing[]];
const logicOf = (room: string, i: number): FakeThing[] => [
    ...objectsIn(room).map((name, n): FakeThing => ({ at: [i * 100 + 6 + n * 3, 2], name })),
    ...(room === DOOR_TO_IT ? [{ at: [i * 100 + 16, 2] as const, components: [door('Down', OFF_MAP, 'Up')] }] : []),
];
const rooms: Record<string, Room> = {
    [CLIMB]: [[], objectsIn(CLIMB).map((name, n): FakeThing => ({ at: [5003 + n * 3, 2], name }))],
    [TOMB]: [[], [{ at: [6004, 3], name: 'ACT_Offering' }]],
    [CAVE]: [[], [{ at: [6100, 3], name: 'GEO_DestroyableBlock (32x128)' }]],
    [HER_ROOM]: [[], [{ at: [7004, 3], name: 'FourthVisage' }]],
    [OFF_MAP]: [[], [{ at: [3, 0], name: 'BossFight' }, { at: [0, 0], components: [door('Up', DOOR_TO_IT, 'Down')] }]],
};
onMap.forEach((room, i) => (rooms[room] = [[], logicOf(room, i)]));
const { location } = buildWorldMap(readWorld(new UnityGame(fakeWorld(cells, rooms).build())));
const layers = need(location.map, 'no map').layers;
const whole = need(layers.find(l => l.id === WHOLE_MAP_ID), 'no whole map').landmarks.filter(p => p.kind !== 'calibration');
const regional = layers.filter(l => l.id !== WHOLE_MAP_ID).flatMap(l => l.landmarks);

const walkthrough = need(pack.catalogue.walkthrough, 'no walkthrough');
const STEPS = walkthrough.chapters.flatMap(c => c.steps.map(step => ({ step, chapter: c })));

/* the marks the game sets, in the order of the story */
const STORY = [
    'D17Z01_BOSSDEAD', 'DEOSGRACIAS_CUTSCENE_PLAYED', 'D01Z06S01_BOSSDEAD', 'D03Z04S01_BOSSDEAD', 'D02Z05S01_BOSSDEAD',
    'D08Z01S01_BOSSDEAD', 'D04Z04S01_BOSSDEAD', 'D05Z01S13_BOSSDEAD', 'D09Z01S03_BOSSDEAD', 'D09Z01S10_ELEVATORUSED', 'D06Z01S25_BOSSDEAD',
    'D07Z01S02_BOSSDEAD', 'D07Z01S03_ENDING_A',
];
const after = (n: number): GameState => withMarks(STORY.slice(0, n));
function withMarks(marks: readonly string[]): GameState {
    const game = new FakeGame();
    const flags = Object.fromEntries(marks.map(f => [f, true]));
    game.play({ room: 'D31Z01S01', at: [1, 1], cells: [], flags });
    const session = need(source.createSession(game.memory), 'no session');
    return GameStateSchema.parse(need(Array.from({ length: 12 }, () => session.poll()).at(-1), 'nothing sent'));
}
const nextOf = (now: GameState) => {
    const next = findNextStep(walkthrough, now, createEvaluationContext(pack.catalogue, now));
    return next === null ? null : need(STEPS.find(s => s.step.id === next.step.id), next.step.id);
};

/* What each spoiler level draws of a pin, as the core has it (SPOILERS-12, SPOILERS-19, SPOILERS-45, MAP-441) */
const LEVELS = ['found', 'left', 'all'] as const;
type Level = (typeof LEVELS)[number];
function drawn(pin: MapLandmark, level: Level, now: GameState): { view: SpoilerView; said: string } {
    const is = (c: Condition | undefined) => c && evaluate(c, now);
    const next = nextOf(now);
    const goal = next && { locationId: need(next.chapter.locationId, 'no place'), pinId: need(next.step.pinId, 'no pin') };
    if (is(pin.hiddenWhen) === 'met' || !goalPinVisible(pin, goal)) return { view: 'withheld', said: '' };
    const found = pin.collectedBy === undefined ? 'none' : is(pin.collectedBy) === 'met' ? 'met' : 'unmet';
    const view = (safe: ReturnType<typeof is>) => spoilerView(level, { found, safe, kind: 'title' });
    const own = view(is(pin.revealWhen));
    if (own !== 'shown') return { view: own, said: '' };
    const context = view(is(pin.contextRevealWhen)) === 'shown' ? pin.context : '';
    const holds = view(is(pin.holdsRevealWhen) ?? 'unmet') === 'shown' ? pin.holds : '';
    return { view: own, said: [pin.label, context, holds].join(' ') };
}

describe('each step on the Map (BLAS-47)', () => {
    it('has one pin on its region’s map and one on the whole map', () => {
        for (const { step, chapter } of STEPS) {
            expect(chapter.locationId, step.id).toBe('cvstodia');
            const own = regional.filter(p => p.id === step.pinId);
            expect(own.map(p => p.id), step.id).toHaveLength(1);
            const goals = whole.filter(p => p.goal?.pinId === step.pinId);
            expect(goals.map(p => p.world), step.id).toEqual(own.map(p => p.world));
        }
        expect(whole).toHaveLength(STEPS.length);
        expect(goalPinProblems(whole, knownGoalPins(walkthrough))).toEqual([]);
        expect(LocationMetaSchema.safeParse(location).success).toBe(true);
    });

    it.each(STORY.map((_, n) => n))('is there for Next, named by nothing but what it is, after %i of the story’s marks', n => {
        const now = after(n);
        const { step } = need(nextOf(now), 'nothing next');
        const own = need(regional.find(p => p.id === step.pinId), step.id);
        expect(LEVELS.map(level => drawn(own, level, now).view).slice(1)).toEqual(['shown', 'shown']);
        for (const level of LEVELS) {
            const there = whole.filter(p => drawn(p, level, now).view !== 'withheld');
            expect(there.map(p => p.goal?.pinId)).toEqual([step.pinId]);
            expect(there.map(p => drawn(p, level, now).said.trim())).toEqual([own.label]);
        }
    });

    it('leaves nothing on the whole map once the story is over', () => {
        const now = after(STORY.length);
        expect(nextOf(now)).toBeNull();
        expect(whole.filter(p => drawn(p, 'all', now).view !== 'withheld')).toEqual([]);
    });

    it.each(STORY.map((_, n) => n))('names no boss not beaten, at either lower spoiler level, after %i marks', n => {
        const now = after(n);
        const isBeaten = (flag: string) => STORY.slice(0, n).includes(flag);
        for (const level of ['found', 'left'] as const) {
            const said = [...regional, ...whole].map(p => drawn(p, level, now).said).join('\n');
            const named = BOSSES.filter(b => said.includes(`Made-up ${b.term}`)).map(b => b.term);
            expect(named, level).toEqual(BOSSES.filter(b => b.isMain && isBeaten(b.flag)).map(b => b.term));
        }
    });

    it('names every boss at the level that shows everything', () => {
        const now = after(0);
        const said = regional.map(p => drawn(p, 'all', now).said).join('\n');
        for (const { boss } of MAIN) expect(said).toContain(`Made-up ${boss.term}`);
    });

    it('ticks by the save, but for the way up, which is only a way', () => {
        for (const [n, { step }] of STEPS.entries()) {
            const own = need(regional.find(p => p.id === step.pinId), step.id);
            if (own.id === 'scene_climb') {
                expect(own.collectedBy).toBeUndefined();
                continue;
            }
            const done = need(own.collectedBy, step.id);
            expect([evaluate(done, after(n)), evaluate(done, after(n + 1))], step.id).toEqual(['unmet', 'met']);
        }
    });

    it('says of one done what was done there, in the words of its kind', () => {
        const words = STEPS.map(({ step }) => {
            const own = need(regional.find(p => p.id === step.pinId), step.id);
            return own.collectedBy && pack.catalogue.pinCategories?.find(c => c.id === own.category)?.doneWord;
        });
        expect(words).toEqual(['Beaten', 'Found', ...Array<string>(7).fill('Beaten'), 'Opened', 'Beaten', 'Beaten', undefined]);
    });

    it('is where the thing stands, at the door to a room off the map, or at the top of a climb, in a cell of it though its top row has a gap', () => {
        const at = (id: string) => need(regional.find(p => p.id === id), id).world;
        const cellOf = (room: string) => need(cells.find(c => c.room === room), room).column * 20;
        expect(at('arena_boss_elderbrother')).toEqual([cellOf('D17Z01S11') + 6, 0, 101]);
        expect(at('arena_boss_anguish')).toEqual([cellOf(DOOR_TO_IT) + 16, 0, 101]);
        expect(at('scene_last')).toEqual([cellOf(FIRST_FIGHTS) + 10, 0, 104.5]);
        expect(at('scene_climb')).toEqual([40 * 20 + 10, 0, 115.5]);
    });

    it('says nothing of the end until the last guard is out of the way, but at the level that shows everything', () => {
        const end = ['scene_last', 'scene_climb'].map(id => need(regional.find(p => p.id === id), id));
        for (const n of [0, 6, 10]) {
            expect(end.map(p => drawn(p, 'left', after(n)).view)).toEqual(['masked', 'masked']);
            expect(end.map(p => drawn(p, 'found', after(n)).view)).toEqual(['withheld', 'withheld']);
        }
        expect(end.map(p => drawn(p, 'left', after(11)).view)).toEqual(['shown', 'shown']);
        /* set free is as good as beaten */
        const freed = withMarks([...STORY.slice(0, 10), 'CRISANTA_LIBERATED']);
        expect(end.map(p => drawn(p, 'left', freed).view)).toEqual(['shown', 'shown']);
        /* the whole map's own copy is there by Next alone */
        expect(whole.filter(p => p.revealWhen !== undefined)).toEqual([]);
    });

    describe('a hidden place an errand leads to', () => {
        const pinOf = (id: string) => need(regional.find(p => p.id === id), id);
        const [tomb, face] = [pinOf('scene_tomb'), pinOf('fourth_visage_D04Z03S02')];
        const then = (pin: MapLandmark, flags: string[], revealed: string[] = [], mode = 1) => {
            const game = new FakeGame();
            const at = cells.filter(c => revealed.includes(c.room));
            const shown = at.map(c => ({ ...c, hasPrieDieu: false, world: { x: c.world[0], y: c.world[1], w: 20, h: 11 }, revealed: true }));
            game.play({ room: 'D31Z01S01', at: [1, 1], cells: shown, mode, flags: Object.fromEntries(flags.map(f => [f, true])) });
            const session = need(source.createSession(game.memory), 'no session');
            const now = GameStateSchema.parse(need(Array.from({ length: 12 }, () => session.poll()).at(-1), 'nothing sent'));
            return [evaluate(need(pin.hiddenWhen, 'always there'), now), pin.collectedBy && evaluate(pin.collectedBy, now)];
        };

        it('is the tomb, once its room is on the map, and ticked by the prayer', () => {
            expect(tomb.world).toEqual([38 * 20 + 4, 0, 43 * 11 + 3]);
            /* the map draws no room there before: a pin would stand in nothing */
            expect(then(tomb, ['RB10_OWNED'])).toEqual(['met', 'unmet']);
            expect(then(tomb, [], [TOMB])).toEqual(['unmet', 'unmet']);
            expect(then(tomb, ['RB10_OWNED', 'PR04_OWNED'], [TOMB])).toEqual(['unmet', 'met']);
        });

        it('is told by the wall on the way until then, from when he has gone there (BLAS-59)', () => {
            const wall = pinOf('scene_tomb_wall');
            expect(wall.world).toEqual([39 * 20, 0, 45 * 11 + 3]);
            expect(then(wall, [])[0]).toBe('met');
            expect(then(wall, ['GEMINO_CAVE'])[0]).toBe('unmet');
            expect(then(wall, ['RB10_OWNED'])[0]).toBe('unmet');
            expect(then(wall, ['RB10_OWNED'], [TOMB])[0]).toBe('met');
            /* he was left too long, and the wall stays shut */
            expect(then(wall, ['RB10_OWNED', 'GEMINO_TREE_ENDING'])[0]).toBe('met');
        });

        it('is the golden face, once the key to her door is given or her room is found', () => {
            expect(then(face, [])[0]).toBe('met');
            expect(then(face, ['ESDRAS_KEY_REWARD'])[0]).toBe('unmet');
            expect(then(face, [], [HER_ROOM])[0]).toBe('unmet');
            /* the main menu's marks are nobody's */
            expect(then(face, ['ESDRAS_KEY_REWARD'], [], 0)[0]).toBe('met');
        });
    });

    it('has the witness as somebody from the start, and himself beside that once his scene is played', () => {
        const him = need(regional.find(p => p.id === `deogracias_${ROAD}`), 'no Deogracias');
        expect(drawn(him, 'all', after(1)).view).toBe('withheld');
        expect(drawn(him, 'all', after(2)).view).toBe('shown');
        const somebody = need(regional.find(p => p.id === 'scene_witness'), 'nobody');
        expect([1, 2].map(n => drawn(somebody, 'left', after(n)).view)).toEqual(['shown', 'shown']);
    });

    /* the made-up rooms are joined by nothing, so all but one of them are hidden places */
    it('is there though no open way leads to it, as Missions has said to go there', () => {
        const own = regional.filter(p => STEPS.some(s => s.step.pinId === p.id));
        expect(own.filter(p => p.hiddenWhen !== undefined)).toEqual([]);
    });
});
