import {
    createEvaluationContext,
    evaluate,
    findRowPin,
    namesMatcher,
    unseenNames,
    type GameState,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { need } from '../unity/need.js';
import { ARENAS } from './bosses.js';
import { pack } from './pack.js';
import { PEOPLE, STANDS } from './people.js';
import { GIFTS } from './quest-marks.js';
import { PEOPLE_SECTION, QUESTS, SPREAD_SECTION } from './quests.js';
import { FakeGame, type FakeState } from './running.fixtures.js';
import { SCENES } from './step-places.js';
import { source } from './source.js';

type Told = Pick<FakeState, 'held' | 'mode'>;
/* what the app is sent of a save with these of the game's own flags, and these things held */
function saved(flags: readonly string[], over: Partial<Told> = {}): GameState {
    const game = new FakeGame();
    game.play({ room: 'D31Z01S01', at: [1, 1], cells: [], flags: Object.fromEntries(flags.map(f => [f, true])), ...over });
    const session = need(source.createSession(game.memory), 'no session');
    return need(Array.from({ length: 14 }, () => session.poll()).at(-1), 'nothing sent');
}
const questOf = (id: string) => need(QUESTS.find(q => q.id === id), id);
const ctxOf = (now: GameState) => createEvaluationContext(pack.catalogue, now);
const pinOf = (id: string, now: GameState) => findRowPin(questOf(id).pins, now, ctxOf(now))?.pinId ?? null;
const isDone = (id: string, now: GameState) => evaluate(questOf(id).done, now, ctxOf(now));
const isKnown = (id: string, now: GameState) => evaluate(need(questOf(id).revealWhen, id), now, ctxOf(now));
/* those on the page of the rows that take each other's place */
const rowsOf = (id: string, now: GameState) =>
    QUESTS.filter(q => q.id.startsWith(id) && (q.when === undefined || evaluate(q.when, now, ctxOf(now)) !== 'unmet'));
const stepsOf = (id: string, now: GameState) =>
    (questOf(id).steps ?? []).filter(s => evaluate(s.done, now, ctxOf(now)) === 'met').map(s => s.id);

interface Stage {
    /** the game's own marks and gifts that this adds */
    readonly flags: readonly string[];
    readonly steps: readonly string[];
    readonly pin: string | null;
    /** a mark the game takes back as this one comes */
    readonly instead?: string;
}
const OWNED = (id: string) => `${id}_OWNED`;
const at = (steps: readonly string[], pin: string | null, ...flags: string[]): Stage => ({ flags, steps, pin });

/* Each errand as the save goes through it: what it adds, the steps ticked by then and the pin of the row. Written
 * out again from the rooms' own scenes: the table under test can't vouch for itself. */
const COURSES: Readonly<Record<string, readonly Stage[]>> = {
    quest_viridiana: [
        at([], 'viridiana_D01Z04S12', 'VIRIDIANA_FIRSTCONVERSATION_DONE'),
        at([], 'viridiana_D03Z03S11', 'D01Z06S01_BOSSDEAD'),
        at([], 'viridiana_D02Z03S09', 'D03Z04S01_BOSSDEAD'),
        at([], 'viridiana_D04Z02S21', 'D02Z05S01_BOSSDEAD'),
        at([], 'viridiana_D05Z02S06', 'D04Z04S01_BOSSDEAD'),
        /* where she waits next is a region nobody has been told of yet */
        at([], null, 'D05Z01S13_BOSSDEAD'),
        at([], 'viridiana_D07Z01S01', 'D06Z01S25_BOSSDEAD'),
        at([], 'viridiana_D07Z01S01', OWNED('PR08')),
    ],
    quest_lvdovico: [
        at([], 'lvdovico_D01Z02S03', 'PENITENT_MET_LVDOVICO'),
        at([], 'lvdovico_D01Z02S03', OWNED('PR03')),
    ],
    quest_gemino: [
        at([], 'gemino_D02Z01S01', 'GEMINO_FIRST_CONVERSATION_DONE'),
        at([], 'gemino_D02Z01S01', OWNED('PR04')),
    ],
    quest_gemino_left: [
        at([], 'scene_tomb_wall', 'GEMINO_FIRST_CONVERSATION_DONE', 'GEMINO_CAVE'),
        at(['bead'], 'scene_tomb_wall', OWNED('RB10')),
        at(['bead', 'tomb'], 'scene_tomb_wall', OWNED('PR04')),
    ],
    quest_gemino_lost: [
        at([], null, 'GEMINO_FIRST_CONVERSATION_DONE', 'GEMINO_TREE_ENDING'),
        at(['bead'], null, OWNED('RB10')),
        at(['bead', 'tomb'], null, OWNED('PR04')),
    ],
    quest_redento: [
        at([], 'redento_D03Z01S03', 'REDENTO_FIRSTCONVERSATION_DONE'),
        at(['jondo'], 'redento_D17Z01S04', 'REDENTO_LOCATION_2'),
        { ...at(['jondo', 'wall'], 'redento_D01Z03S06', 'REDENTO_LOCATION_3'), instead: 'REDENTO_LOCATION_2' },
        { ...at(['jondo', 'wall', 'trunk'], 'redento_D04Z01S04', 'REDENTO_LOCATION_4'), instead: 'REDENTO_LOCATION_3' },
        { ...at(['jondo', 'wall', 'trunk', 'patio'], 'redento_D04Z02S20', 'REDENTO_LOCATION_5'), instead: 'REDENTO_LOCATION_4' },
        at(['jondo', 'wall', 'trunk', 'patio', 'statue'], 'redento_D04Z02S20', 'REDENTO_STATUE_DISCOVERED', OWNED('RE03')),
    ],
    quest_altasgracias: [
        at(['gift'], 'altasgracias_D03Z03S10', 'ALTASGRACIAS_FIRST_OFFERING'),
        at(['gift', 'egg'], 'altasgracias_D03Z03S10', OWNED('RE10')),
    ],
    quest_socorro: [
        at([], 'socorro_D04Z02S10', 'PENITENT_MET_CLEOFAS'),
        at(['peace'], null, 'SOCORRO_STATE_GONE'),
        at(['peace'], 'cleofas_D06Z01S18', 'CLEOFAS_BURYING'),
        at(['peace', 'cord'], 'cleofas_D01BZ04S01', 'CLEOFAS_JOINED_ORDER'),
        at(['peace', 'cord', 'thanks'], 'cleofas_D01BZ04S01', OWNED('PR11')),
    ],
    quest_jailed_ghost: [
        at([], 'jailed_ghost_D17Z01S09', 'JAILED_FIRSTCONVERSATION_DONE'),
        at([], 'jailed_ghost_D17Z01S09', 'JAILED_QUEST_COMPLETED'),
    ],
    quest_diosdado: [
        at([], null, 'SERENO_FIRSTCONVERSATION_DONE'),
        at(['quiet'], 'diosdado_D05Z01S11', 'SERENO_REWARD_READY'),
        at(['quiet', 'bead'], 'diosdado_D05Z01S11', OWNED('RB203')),
    ],
    quest_miriam: [
        at([], 'miriam_D04Z04S02', 'MIRIAM_FIRSTENCOUNTER_DONE'),
        at(['first'], 'miriam_D04Z04S01', 'MIRIAM_CHALLENGE_1'),
        at(['first', 'rest'], 'miriam_D04Z04S01', 'MIRIAM__QUEST_COMPLETED'),
    ],
    quest_eyes: [
        /* met behind the door, which is open then */
        at(['key'], 'undertaker_D01BZ06S01', 'ABNEGATION_FIRST_CONVERSATION'),
        at(['bones', 'key'], 'arena_boss_sierpes', 'D01BZ08S01_BOSSDEAD'),
        at(['bones', 'sea', 'key'], 'fourth_visage_D04Z03S02', 'D20Z02S08_BOSSDEAD'),
        at(['bones', 'sea', 'key', 'face'], 'fourth_visage_D04Z03S02', OWNED('HE201')),
    ],
    quest_eyes_no_key: [at([], null, 'D01BZ08S01_BOSSDEAD', 'D08Z01S01_BOSSDEAD'), at([], null, OWNED('HE201'))],
    quest_eyes_no_heart: [at([], null, 'D01BZ08S01_BOSSDEAD', 'D06Z01S25_BOSSDEAD'), at([], null, OWNED('HE201'))],
    quest_jibrael: [
        at([], 'jibrael_D20Z01S05', 'SANTOS_FIRSTCONVERSATION_DONE'),
        at([], 'arena_boss_amanecida1', 'SANTOS_AMANECIDA_LOCATION1_ACTIVATED'),
        at(['amanecida1'], 'jibrael_D02Z03S23', 'SANTOS_AMANECIDA_AXE_DEFEATED'),
        /* played there before the others: its tomb comes first */
        at(['amanecida1'], 'arena_boss_amanecida4', 'SANTOS_AMANECIDA_LOCATION4_ACTIVATED'),
        at(['amanecida1', 'amanecida4'], 'jibrael_D02Z03S23', 'SANTOS_AMANECIDA_LANCE_DEFEATED'),
        at(['amanecida1', 'amanecida4'], 'arena_boss_amanecida2', 'SANTOS_AMANECIDA_LOCATION2_ACTIVATED'),
        at(['amanecida1', 'amanecida2', 'amanecida4'], 'jibrael_D06Z01S18', 'SANTOS_AMANECIDA_BOW_DEFEATED'),
        at(['amanecida1', 'amanecida2', 'amanecida4'], 'arena_boss_amanecida3', 'SANTOS_AMANECIDA_LOCATION3_ACTIVATED'),
        at(['amanecida1', 'amanecida2', 'amanecida3', 'amanecida4'], 'arena_boss_laudes', 'SANTOS_AMANECIDA_FACCATA_DEFEATED'),
        at(['amanecida1', 'amanecida2', 'amanecida3', 'amanecida4', 'last'], 'arena_boss_laudes', 'SANTOS_LAUDES_DEFEATED'),
    ],
};

/** The game's flags after each stage of a course. */
function flagsAfter(course: readonly Stage[]): string[][] {
    let now: string[] = [];
    return course.map(({ flags, instead }) => (now = [...now.filter(f => f !== instead), ...flags]));
}

describe('what the people want (BLAS-52)', () => {
    const forPeople = QUESTS.filter(q => q.section === PEOPLE_SECTION);

    it('has a course under test for each', () => {
        expect(forPeople.map(q => q.id).sort()).toEqual(Object.keys(COURSES).sort());
    });

    it('is kept back until its person is met, in a game just begun', () => {
        const now = saved([]);
        expect(forPeople.map(q => isKnown(q.id, now))).toEqual(forPeople.map(() => 'unmet'));
        expect(forPeople.map(q => isDone(q.id, now))).toEqual(forPeople.map(() => 'unmet'));
        expect(forPeople.flatMap(q => stepsOf(q.id, now))).toEqual([]);
    });

    it.each(Object.entries(COURSES))('%s ticks step by step, and its pin is where to go now', (id, course) => {
        const marks = flagsAfter(course);
        for (const [n, { steps, pin }] of course.entries()) {
            const now = saved(marks[n] ?? []);
            expect(isKnown(id, now), `${id} ${n}`).toBe('met');
            expect(stepsOf(id, now), `${id} ${n}`).toEqual(steps);
            expect(pinOf(id, now), `${id} ${n}`).toBe(pin);
            expect(isDone(id, now), `${id} ${n}`).toBe(n === course.length - 1 ? 'met' : 'unmet');
        }
    });

    it.each(Object.entries(COURSES))('%s has every step ticked by what ends it alone, whatever mark is missing', (id, course) => {
        const last = need(course.at(-1), id).flags;
        /* each sister is a fight of its own, and none of them stands for another */
        if (id === 'quest_jibrael') return;
        expect(stepsOf(id, saved(last))).toEqual((questOf(id).steps ?? []).map(s => s.id));
    });

    it('takes a gift held for one given, though its mark is missing', () => {
        const now = saved([], { held: ['RB203'] });
        expect([isDone('quest_diosdado', now), isKnown('quest_diosdado', now)]).toEqual(['met', 'unmet']);
    });

    it('keeps the egg’s pin off its plates while the egg is being carried', () => {
        const held = (...items: string[]) => pinOf('quest_altasgracias', saved(['ALTASGRACIAS_FIRST_OFFERING'], { held: items }));
        expect([held('QI11'), held('QI13'), held('QI14')]).toEqual(['altasgracias_D03Z03S10', null, null]);
    });

    it('leads to the cell first where the sword ended it, then to the rooftops as after the offering', () => {
        const killed = ['PENITENT_MET_CLEOFAS', 'SOCORRO_STATE_KILLED'];
        expect(stepsOf('quest_socorro', saved(killed))).toEqual(['peace']);
        expect(pinOf('quest_socorro', saved(killed))).toBe('cleofas_D09BZ01S01');
        expect(pinOf('quest_socorro', saved([...killed, 'CLEOFAS_CORRUPTED_PATH']))).toBe('cleofas_D06Z01S18');
    });

    it('says of Gemino only what still holds: to hurry while he waits, and the way to the tomb after', () => {
        const row = (...flags: string[]) => rowsOf('quest_gemino', saved(['GEMINO_FIRST_CONVERSATION_DONE', ...flags])).map(q => q.id);
        expect(row()).toEqual(['quest_gemino']);
        expect(row('GEMINO_CAVE')).toEqual(['quest_gemino_left']);
        /* the bead is by his tree only after the oil, or once he is past it */
        expect(row(OWNED('RB10'))).toEqual(['quest_gemino_left']);
        expect(row('GEMINO_TREE_ENDING')).toEqual(['quest_gemino_lost']);
        expect(row('GEMINO_TREE_ENDING', OWNED('RB10'))).toEqual(['quest_gemino_lost']);
        const { needsText, detail, steps } = questOf('quest_gemino_left');
        expect([needsText, detail]).toEqual([undefined, undefined]);
        expect((steps ?? []).map(s => s.label).join()).not.toMatch(/oil|boss/);
    });

    it('has one row of each while nothing is read, as in the main menu', () => {
        const now = saved(['GEMINO_TREE_ENDING', 'GEMINO_CAVE', 'D08Z01S01_BOSSDEAD', 'D06Z01S25_BOSSDEAD', 'D20Z02S08_BOSSDEAD'], { mode: 0 });
        expect(['quest_gemino', 'quest_eyes'].flatMap(id => rowsOf(id, now).map(q => q.id))).toEqual(['quest_gemino', 'quest_eyes']);
    });

    describe('the golden eyes, whose door may stay shut', () => {
        const FOUGHT = 'D08Z01S01_BOSSDEAD';
        const fails = (...flags: string[]) => {
            const now = saved(['D01BZ08S01_BOSSDEAD', ...flags]);
            /* the row that says why is on the page as it fails, in place of the other */
            const [row, ...more] = rowsOf('quest_eyes', now);
            expect(more).toEqual([]);
            const { id, failed } = need(row, 'no row');
            return [id, failed ? evaluate(failed, now, ctxOf(now)) : 'unmet'];
        };
        const OPEN = ['quest_eyes', 'unmet'];

        it('fail once the bridge’s guard is beaten in a fight, and not when he let the player by', () => {
            expect(fails()).toEqual(OPEN);
            expect(fails(FOUGHT)).toEqual(['quest_eyes_no_key', 'met']);
            /* he counts as beaten then too: these are the marks the peaceful way sets */
            expect(fails(FOUGHT, 'ESDRAS_CHAPEL')).toEqual(OPEN);
            expect(fails(FOUGHT, 'ESDRAS_KEY_REWARD')).toEqual(OPEN);
            expect(fails(FOUGHT, 'ABNEGATION_FIRST_CONVERSATION')).toEqual(OPEN);
        });

        it('fail once the last guard is beaten', () => {
            expect(fails(FOUGHT, 'ESDRAS_CHAPEL', 'D06Z01S25_BOSSDEAD')).toEqual(['quest_eyes_no_heart', 'met']);
            /* the key was lost first */
            expect(fails(FOUGHT, 'D06Z01S25_BOSSDEAD')).toEqual(['quest_eyes_no_key', 'met']);
            expect(fails(FOUGHT, 'D06Z01S25_BOSSDEAD', OWNED('HE201'))).toEqual(OPEN);
        });

        it('are not told of by failing: the app shows a row that failed, whatever holds it back', () => {
            const now = saved([FOUGHT, 'D06Z01S25_BOSSDEAD']);
            expect(isKnown('quest_eyes', now)).toBe('unmet');
            expect(rowsOf('quest_eyes', now).map(q => q.id)).toEqual(['quest_eyes']);
        });

        it('lead to him for the key, and to the door only once it opens', () => {
            const won = ['D01BZ08S01_BOSSDEAD', 'D20Z02S08_BOSSDEAD'];
            expect(pinOf('quest_eyes', saved(won))).toBeNull();
            expect(pinOf('quest_eyes', saved([...won, FOUGHT, 'ESDRAS_CHAPEL']))).toBe('esdras_D17Z01S15');
            expect(pinOf('quest_eyes', saved([...won, FOUGHT, 'ESDRAS_CHAPEL', 'ESDRAS_KEY_REWARD']))).toBe('fourth_visage_D04Z03S02');
        });
    });

    it('opens the eyes’ row by either of them, before the face that lost them is found', () => {
        for (const flag of ['D01BZ08S01_BOSSDEAD', 'D20Z02S08_BOSSDEAD']) expect(isKnown('quest_eyes', saved([flag]))).toBe('met');
    });

    it('is not said to be missing in the main menu', () => {
        const now = saved(['TIRSO_FIRSTCONVERSATION_DONE'], { mode: 0 });
        expect(QUESTS.map(q => isDone(q.id, now))).toEqual(QUESTS.map(() => 'unknown'));
        expect(QUESTS.map(q => pinOf(q.id, now)).filter(pin => pin !== null && /^(arena|jibrael|redento)/.test(pin))).toEqual([]);
    });

    it('says of every gift, in play, whether it was given', () => {
        const now = saved([OWNED('PR03')]);
        expect(GIFTS.map(id => now.flags[`found_${id}`])).toEqual(GIFTS.map(id => id === 'PR03'));
    });
});

describe('what is spread over Cvstodia (BLAS-52)', () => {
    const cherubs = (n: number) => Array.from({ length: n }, (_, i) => `RESCUED_CHERUB_${String(i + 1).padStart(2, '0')}`);
    const bones = (n: number) => Array.from({ length: n }, (_, i) => `CO${String(i + 1).padStart(2, '0')}`);

    it('is the Children of Moonlight and the bones', () => {
        expect(QUESTS.filter(q => q.section === SPREAD_SECTION).map(q => q.id)).toEqual(['free_cherubs', 'find_bones']);
    });

    it('leads to the first gift for twenty Children freed, until it is taken', () => {
        expect(pinOf('free_cherubs', saved(cherubs(19)))).toBeNull();
        expect(pinOf('free_cherubs', saved(cherubs(20)))).toBe('jocinero_D05Z02S10');
        expect(pinOf('free_cherubs', saved([...cherubs(20), OWNED('RE05')]))).toBeNull();
    });

    it('is done by the last gift fetched, not by the last Child freed, and leads to it', () => {
        const all = saved([...cherubs(38), OWNED('RE05')]);
        expect([isDone('free_cherubs', all), pinOf('free_cherubs', all)]).toEqual(['unmet', 'jocinero_D05Z02S10']);
        const fetched = saved([...cherubs(38), OWNED('RE05'), OWNED('PR05')]);
        expect([isDone('free_cherubs', fetched), pinOf('free_cherubs', fetched)]).toEqual(['met', null]);
    });

    it('counts the bones, and opens at the first or once their keeper is met', () => {
        expect(isKnown('find_bones', saved([]))).toBe('unmet');
        expect(isKnown('find_bones', saved([], { held: ['CO07'] }))).toBe('met');
        expect(isKnown('find_bones', saved(['UNDERTAKER_FIRST_CONVERSATION']))).toBe('met');
        expect(isDone('find_bones', saved([], { held: bones(43) }))).toBe('unmet');
        expect(isDone('find_bones', saved([], { held: bones(44) }))).toBe('met');
        expect(questOf('find_bones').progress).toEqual({ counter: 'bones', target: 44 });
    });
});

describe('the words of Side Quests (BLAS-52)', () => {
    const wordsOf = ({ title, where, needsText, reward, detail, steps }: (typeof QUESTS)[number]) => [
        title,
        ...[where, needsText, detail].filter(t => t !== undefined),
        ...(typeof reward === 'string' ? [reward] : (reward ?? []).map(r => r.text)),
        ...(steps ?? []).map(s => s.label),
    ];

    it.each(['found', 'left'] as const)('name nobody still kept back when a row opens, at the level "%s"', level => {
        const opens = Object.entries(COURSES).map(([id, course]) => [id, need(course[0], id).flags] as const);
        const early = [['quest_eyes', ['D01BZ08S01_BOSSDEAD']], ['quest_eyes', ['D20Z02S08_BOSSDEAD']]] as const;
        const spread = [['free_cherubs', ['RESCUED_CHERUB_01']], ['find_bones', ['UNDERTAKER_FIRST_CONVERSATION']]] as const;
        for (const [id, flags] of [...opens, ...early, ...spread]) {
            const now = saved(flags);
            const ctx = ctxOf(now);
            const unseen = unseenNames({ catalogue: pack.catalogue, state: now, ctx, level, isRevealed: () => false, unvisitedAreas: [] });
            const names = namesMatcher(unseen);
            expect(wordsOf(questOf(id)).filter(words => names(words)), id).toEqual([]);
        }
    });

    it('name nobody but whose errand it is', () => {
        for (const quest of QUESTS) {
            const said = wordsOf(quest).join('\n');
            const others = PEOPLE.filter(p => said.includes(p.name) && !quest.id.startsWith(`quest_${p.id}`));
            expect(others.map(p => p.id), quest.id).toEqual([]);
        }
    });

    it('say of each boss off the main way what its fight needs, but of the one that needs nothing', () => {
        const bosses = pack.catalogue.missions.filter(m => m.id.startsWith('fight_'));
        expect(bosses).toHaveLength(7);
        expect(bosses.filter(m => m.needsText === undefined).map(m => m.id)).toEqual(['fight_boss_sierpes']);
        const isidora = need(bosses.find(m => m.id === 'fight_boss_isidora'), 'no row');
        expect(isidora.pins?.map(p => p.pinId)).toEqual(['undertaker_D01BZ06S01']);
    });

    it('tell of nothing at the end before the way there is open', () => {
        const words = wordsOf(questOf('quest_viridiana')).join('\n');
        expect(words).not.toContain('Deambulatory');
        expect(words).toContain('the last region');
        expect(words).not.toMatch(/kill|dies|death/);
    });

    it('point at places the Map has', () => {
        const places = new Set([...[...STANDS, ...ARENAS].map(p => p.id), SCENES.tomb, SCENES.tombWall]);
        /* no door on the map leads to where Isidora is fought */
        places.delete('arena_boss_isidora');
        const pins = pack.catalogue.missions.flatMap(m => m.pins ?? []);
        expect(pins.filter(p => !places.has(p.pinId))).toEqual([]);
        expect(pack.catalogue.missions.filter(m => m.pins === undefined).map(m => m.id)).toEqual(['quest_eyes_no_key', 'quest_eyes_no_heart']);
        expect(new Set(pins.map(p => p.locationId))).toEqual(new Set(['cvstodia']));
    });
});
