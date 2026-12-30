import {
    createEvaluationContext,
    evaluate,
    findNextStep,
    spoilerView,
    walkthroughReach,
    type GameState,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { need } from '../unity/need.js';
import { BOSS_TEXT, LAST_BOSSES } from './manual-text.js';
import { CARRIED, itemIds } from './items.js';
import { pack } from './pack.js';
import { PORTRAITS } from './portraits.js';
import { FakeGame, type FakeState } from './running.fixtures.js';
import { source } from './source.js';

const walkthrough = need(pack.catalogue.walkthrough, 'no walkthrough');
const STEPS = walkthrough.chapters.flatMap(c => c.steps);

/* what the app is sent of a save with these of the game's own flags */
function saved(flags: readonly string[], over: Partial<FakeState> = {}): GameState {
    const game = new FakeGame();
    game.play({
        room: 'D31Z01S01',
        at: [1, 1],
        cells: [],
        flags: Object.fromEntries(flags.map(f => [f, true])),
        ...over,
    });
    const session = need(source.createSession(game.memory), 'no session');
    return need(Array.from({ length: 12 }, () => session.poll()).at(-1), 'nothing sent');
}
const nextOf = (now: GameState) =>
    findNextStep(walkthrough, now, createEvaluationContext(pack.catalogue, now))?.step.id;
const nextAfter = (...flags: string[]) => nextOf(saved(flags));

/* the game's own flags, in the order the story sets them, and the step that each of them brings */
const WAY: ReadonlyArray<readonly [flag: string, next: string | undefined]> = [
    ['D17Z01_BOSSDEAD', 'step_witness'],
    ['DEOSGRACIAS_CUTSCENE_PLAYED', 'step_piety'],
    ['D01Z06S01_BOSSDEAD', 'step_anguish'],
    ['D03Z04S01_BOSSDEAD', 'step_burntface'],
    ['D02Z05S01_BOSSDEAD', 'step_esdras'],
    ['D08Z01S01_BOSSDEAD', 'step_bejeweled'],
    ['D04Z04S01_BOSSDEAD', 'step_blindbaby'],
    ['D05Z01S13_BOSSDEAD', 'step_quirce'],
    ['D09Z01S03_BOSSDEAD', 'step_peaks'],
    ['D09Z01S10_ELEVATORUSED', 'step_crisanta'],
    ['D06Z01S25_BOSSDEAD', 'step_last'],
    ['D07Z01S02_BOSSDEAD', 'step_climb'],
    ['D07Z01S03_ENDING_A', undefined],
];
const upTo = (n: number): string[] => WAY.slice(0, n).map(([flag]) => flag);

describe('where to go next (BLAS-46)', () => {
    it('starts with the way out of the first place', () => {
        expect(nextAfter()).toBe('step_elderbrother');
    });

    it.each(WAY.map(([flag, next], i) => [flag, next, i + 1] as const))(
        'after %s says %s',
        (_, next, n) => {
            expect(nextAfter(...upTo(n))).toBe(next);
        },
    );

    it('leaves the Humiliations not done yet, whichever was done first', () => {
        expect(nextAfter(...upTo(2), 'D02Z05S01_BOSSDEAD')).toBe('step_piety');
        expect(nextAfter(...upTo(3), 'D02Z05S01_BOSSDEAD')).toBe('step_anguish');
    });

    it('leaves whichever of the first two masks is not won, with the Wall’s or without', () => {
        const [canvases, wall] = ['D05Z01S13_BOSSDEAD', 'D09Z01S03_BOSSDEAD'];
        expect(nextAfter(...upTo(6), canvases)).toBe('step_bejeweled');
        expect(nextAfter(...upTo(6), canvases, wall)).toBe('step_bejeweled');
        expect(nextAfter(...upTo(7), wall)).toBe('step_blindbaby');
    });

    it('says that the Wall needs a mask in the lift, and only the other two that order is free', () => {
        const textOf = (id: string) => need(STEPS.find(s => s.id === id), id).text;
        expect(textOf('step_quirce')).toMatch(/Archcathedral Rooftops, and put a mask in the great lift/);
        const free = STEPS.filter(s => /mask/.test(s.title) && /either order|any order/.test(s.text));
        expect(free.map(s => s.id)).toEqual(['step_bejeweled', 'step_blindbaby']);
        for (const { text } of free) expect(text).not.toMatch(/Wall|three masks/);
    });

    it('ticks the first place in a New Game Plus, which has no fight there, once past the witness', () => {
        const now = saved(['DEOSGRACIAS_CUTSCENE_PLAYED']);
        expect(nextOf(now)).toBe('step_piety');
        const first = need(walkthrough.chapters[0], 'no first chapter').steps;
        expect(first.map(s => evaluate(need(s.done, s.id), now))).toEqual(['met', 'met']);
    });

    it('is over with the climb done, though the game takes back the mark of the fights before it', () => {
        expect(nextAfter(...upTo(11), 'D07Z01S03_ENDING_A')).toBeUndefined();
        expect(nextAfter('D07Z01S03_ENDING_A')).toBe('step_elderbrother');
        const now = saved(['D07Z01S03_ENDING_A']);
        const throne = need(walkthrough.chapters.at(-1), 'no last chapter').steps;
        expect(throne.map(s => evaluate(need(s.done, s.id), now))).toEqual(['met', 'met']);
    });

    it('holds the end back until the way to it is open, in the titles of its chapter and steps', () => {
        const end = need(walkthrough.chapters.at(-1), 'no last chapter');
        const viewsOf = (now: GameState) => {
            const ctx = createEvaluationContext(pack.catalogue, now);
            const reach = walkthroughReach(walkthrough, now, ctx);
            const view = (found: ReturnType<typeof reach.step>, when: typeof end.revealWhen) =>
                spoilerView('left', { found, safe: when && evaluate(when, now, ctx), kind: 'title' });
            return [
                view(reach.chapter(end.id), end.revealWhen),
                ...end.steps.map(s => view(reach.step(s.id), s.revealWhen)),
            ];
        };
        for (const n of [0, 1, 10]) expect(viewsOf(saved(upTo(n)))).toEqual(['masked', 'masked', 'masked']);
        expect(viewsOf(saved(upTo(11)))).toEqual(['shown', 'shown', 'masked']);
        expect(viewsOf(saved(upTo(12)))).toEqual(['shown', 'shown', 'shown']);
        const freed = [...upTo(10), 'CRISANTA_LIBERATED'];
        expect(viewsOf(saved(freed))).toEqual(['shown', 'shown', 'masked']);
        const before = walkthrough.chapters.slice(0, -1).flatMap(c => [c.title, ...c.steps.flatMap(s => [s.title, s.text])]);
        expect(before.join(' ')).not.toMatch(/throne|two fights|\bash\b|Deambulatory/i);
    });

    it('doesn’t wait for the witness’s mark once something later is done', () => {
        const [out] = WAY[0] ?? [''];
        expect(nextAfter(out, 'TIRSO_FIRSTCONVERSATION_DONE')).toBe('step_piety');
        expect(nextAfter(out, 'D01Z06S01_BOSSDEAD')).toBe('step_anguish');
    });

    it('has no next step in the main menu, where no save is read', () => {
        expect(nextOf(saved(upTo(4), { mode: 0 }))).toBeUndefined();
    });

    /* Each mark of the way in turn, with the first later one that can only come after it. The three Humiliations
     * open the bridge together, and the masks the top of the rooftops: until then one of them missing is one not done. */
    it.each([
        ['D17Z01_BOSSDEAD', 'DEOSGRACIAS_CUTSCENE_PLAYED'],
        ['DEOSGRACIAS_CUTSCENE_PLAYED', 'D01Z06S01_BOSSDEAD'],
        ['D01Z06S01_BOSSDEAD', 'D08Z01S01_BOSSDEAD'],
        ['D03Z04S01_BOSSDEAD', 'D08Z01S01_BOSSDEAD'],
        ['D02Z05S01_BOSSDEAD', 'D08Z01S01_BOSSDEAD'],
        ['D08Z01S01_BOSSDEAD', 'D04Z04S01_BOSSDEAD'],
        ['D04Z04S01_BOSSDEAD', 'D06Z01S25_BOSSDEAD'],
        ['D05Z01S13_BOSSDEAD', 'D06Z01S25_BOSSDEAD'],
        ['D09Z01S03_BOSSDEAD', 'D09Z01S10_ELEVATORUSED'],
        ['D09Z01S10_ELEVATORUSED', 'D06Z01S25_BOSSDEAD'],
        ['D06Z01S25_BOSSDEAD', 'D07Z01S02_BOSSDEAD'],
        ['D07Z01S02_BOSSDEAD', 'D07Z01S03_ENDING_A'],
    ])('goes on without %s once %s is set', (missing, proof) => {
        const from = WAY.findIndex(([flag]) => flag === proof);
        expect(from).toBeGreaterThan(WAY.findIndex(([flag]) => flag === missing));
        WAY.forEach(([, next], i) => {
            if (i < from) return;
            expect(nextAfter(...upTo(i + 1).filter(f => f !== missing)), `after ${i + 1} marks`).toBe(next);
        });
    });

    it('goes on past the bridge’s guard and the last guard where neither was beaten in a fight', () => {
        const swap = (n: number) =>
            upTo(n).map(f => (f === 'D08Z01S01_BOSSDEAD' ? 'ESDRAS_CHAPEL' : f === 'D06Z01S25_BOSSDEAD' ? 'CRISANTA_LIBERATED' : f));
        for (const n of [6, 11, 12]) expect(nextAfter(...swap(n)), `after ${n}`).toBe(WAY[n - 1]?.[1]);
    });

    it.each(['D04Z04S01_BOSSDEAD', 'D05Z01S13_BOSSDEAD', 'D09Z01S03_BOSSDEAD', 'D09Z01S10_ELEVATORUSED', 'CRISANTA_LIBERATED'])(
        'takes the bridge for crossed by %s alone',
        proof => {
            const now = saved([...upTo(5), proof]);
            expect(evaluate(need(STEPS.find(s => s.id === 'step_esdras'), 'no bridge').done ?? { flag: 'none' }, now)).toBe('met');
        },
    );

    it('ticks the key once its lift was taken, whatever became of the fight’s mark', () => {
        const now = saved([...upTo(8), 'D09Z01S10_ELEVATORUSED']);
        expect(evaluate(need(STEPS.find(s => s.id === 'step_quirce'), 'no key').done ?? { flag: 'none' }, now)).toBe('met');
    });

    it('takes the great lift with all its masks in it for the masks won', () => {
        expect(nextAfter(...upTo(6), 'ELEVATOR_FULL_UNLOCKED')).toBe('step_crisanta');
    });

    it('says where each mask is, and never that a fight itself gives it', () => {
        const textOf = (id: string) => need(STEPS.find(s => s.id === id), id).text;
        expect(textOf('step_bejeweled')).toContain('the mask is past it');
        expect(textOf('step_blindbaby')).toContain('a lift goes up to the mask');
        expect(textOf('step_quirce')).toContain('is not where you fight but in the room above');
        expect(textOf('step_peaks')).toContain('the mask is in the building to the west');
        /* the step that asks for all three says so again */
        expect(textOf('step_crisanta')).toContain('Short of one?');
    });

    it('goes by nothing the player carries: each thing is given away or used up in the end', () => {
        const carried = STEPS.filter(s => /"(has|item|counter)"/.test(JSON.stringify(s.done)));
        expect(carried).toEqual([]);
        const all = CARRIED.flatMap(itemIds);
        WAY.forEach(([, next], i) => expect(nextOf(saved(upTo(i + 1), { held: all }))).toBe(next));
    });

    it('says in each step’s first sentence where its way starts', () => {
        const starts: Readonly<Record<string, string>> = {
            step_elderbrother: 'You wake in the Brotherhood of the Silent Sorrow',
            step_witness: 'From the door of the Brotherhood of the Silent Sorrow',
            step_piety: 'From The Holy Line',
            step_anguish: 'From the Desecrated Cistern',
            step_burntface: 'From the Wasteland of the Buried Churches',
            step_esdras: 'From the Wasteland of the Buried Churches',
            step_bejeweled: 'From the Bridge of the Three Calvaries',
            step_blindbaby: 'From the Mother of Mothers',
            step_quirce: 'From the Mother of Mothers',
            step_peaks: 'From the fight in the Wall of the Holy Prohibitions',
            step_crisanta: 'From the foot of the Archcathedral Rooftops',
            step_last: 'From the top of the Archcathedral Rooftops',
            step_climb: 'From the last fight',
        };
        expect(STEPS.map(s => s.id)).toEqual(Object.keys(starts));
        for (const { id, text } of STEPS) expect(text.startsWith(need(starts[id], id)), id).toBe(true);
    });

    it('has a done for every step', () => {
        expect(STEPS.filter(s => s.done === undefined)).toEqual([]);
    });

    it('shows what each step is about, never who waits there (BLAS-48)', () => {
        const pictures = new Set([...PORTRAITS.map(p => p.icon), ...CARRIED.flatMap(itemIds)]);
        const shown = STEPS.map(s => [s.id, (s.shows ?? []).map(p => ('item' in p ? p.item : 'icon' in p ? p.icon : p.actor))] as const);
        for (const [id, all] of shown)
            for (const picture of all) {
                expect(pictures.has(picture), `${id}: ${picture}`).toBe(true);
                expect(picture).not.toMatch(/boss|deogracias/);
            }
        /* these three are about nobody but who waits: their place alone */
        expect(shown.filter(([, all]) => all.length === 0).map(([id]) => id)).toEqual(['step_esdras', 'step_crisanta', 'step_last']);
        const wounds = ['step_piety', 'step_anguish', 'step_burntface'].map(id => shown.find(([s]) => s === id)?.[1]);
        /* as the places Deogracias tells of each (people.ts) */
        expect(wounds).toEqual([['QI38'], ['QI39'], ['QI40']]);
    });

    it('says the region of each fight', () => {
        /* her page calls the region something else, as its name has hers in it */
        const regionOf = (where: string) =>
            where === 'The convent at the top of the peaks'
                ? 'Convent of Our Lady of the Charred Visage'
                : where.replace(/^(The |Behind a door at the bottom of )/, '');
        const fights = Object.entries(BOSS_TEXT).flatMap(([id, { where }]) => {
            const found = STEPS.find(s => `boss_${s.id.slice('step_'.length)}` === id);
            return found ? [{ said: `${found.title} ${found.text}`, region: regionOf(where) }] : [];
        });
        expect(fights).toHaveLength(9);
        for (const { said, region } of fights) expect(said).toContain(region);
    });

    it('names nobody who waits in a fight', () => {
        const plain = (text: string) =>
            text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/^the /, '');
        const said = plain(
            walkthrough.chapters
                .flatMap(c => [c.title, ...c.steps.flatMap(s => [s.title, s.text])])
                .join(' ')
                .replaceAll('Convent of Our Lady of the Charred Visage', ''),
        );
        const names = [...Object.values(BOSS_TEXT), ...LAST_BOSSES]
            .map(({ title }) => plain(title.split(/,| of the /)[0] ?? title))
            /* "His Holiness" is said: the Map names a region after him, in the list from the start */
            .map(name => name.replace(/^his holiness /, ''));
        expect(names).toEqual(expect.arrayContaining(['ten piedad', 'escribar', 'last son', 'melquiades']));
        for (const name of [...names, 'charred visage']) expect(said).not.toContain(name);
    });
});
