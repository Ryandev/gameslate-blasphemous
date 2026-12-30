import {
    createEvaluationContext,
    findNextStep,
    getActiveChips,
    levelProblems,
    levelsHere,
    namesMatcher,
    packViewsFor,
    unseenNames,
    type GameState,
    type SpoilerLevel,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { UnityGame } from '../unity/game-files.js';
import { need } from '../unity/need.js';
import { BOSSES } from './bosses.js';
import { BOSS_TEXT, LAST_BOSSES } from './manual-text.js';
import { wayOf } from './facts.js';
import { LOCATION_ID } from './game-id.js';
import { buildWorldMap } from './map.js';
import { pack } from './pack.js';
import { PEOPLE } from './people.js';
import { FakeGame, type FakeState } from './running.fixtures.js';
import { source } from './source.js';
import { fakeWorld } from './world.fixtures.js';
import { readWorld } from './world.js';

/* the game's own marks, in the order of the story, with somebody met and a side boss on the way */
const STORY = [
    'D17Z01_BOSSDEAD', 'DEOSGRACIAS_CUTSCENE_PLAYED', 'TIRSO_FIRSTCONVERSATION_DONE', 'D01Z06S01_BOSSDEAD',
    'ALTASGRACIAS_FIRST_OFFERING', 'D03Z04S01_BOSSDEAD', 'D02Z05S01_BOSSDEAD', 'D08Z01S01_BOSSDEAD', 'D04Z04S01_BOSSDEAD',
    'MOONCHILD_FIRSTENCOUNTER_DONE', 'D05Z01S13_BOSSDEAD', 'D09Z01S03_BOSSDEAD', 'D09Z01S10_ELEVATORUSED', 'D06Z01S25_BOSSDEAD',
    'D07Z01S02_BOSSDEAD', 'D07Z01S03_ENDING_A',
];
const CELL = { column: 5, row: 9, room: 'D31Z01S01', hasPrieDieu: false, world: { x: 0, y: 0, w: 20, h: 11 }, revealed: true };
function saved(flags: readonly string[], over: Partial<FakeState> = {}): GameState {
    const game = new FakeGame();
    game.play({ room: 'D31Z01S01', at: [10, 5], cells: [CELL], flags: Object.fromEntries(flags.map(f => [f, true])), ...over });
    const session = need(source.createSession(game.memory), 'no session');
    return need(Array.from({ length: 14 }, () => session.poll()).at(-1), 'nothing sent');
}
const factsOf = (state: GameState) => packViewsFor(pack, state).facts;
const contextOf = (state: GameState) => createEvaluationContext(pack.catalogue, state);
/* a line that names what a level holds back is dropped by the app before it is sent */
function dropped(level: SpoilerLevel, state: GameState, lines: readonly string[]): string[] {
    const names = unseenNames({
        catalogue: pack.catalogue,
        state,
        ctx: contextOf(state),
        level,
        isRevealed: () => false,
        unvisitedAreas: [],
    });
    return lines.filter(namesMatcher(names));
}
const STAGES = STORY.map((_, n) => n + 1);

describe('what the chat is told of the save (BLAS-50)', () => {
    it('is nothing in the menu, or before the save is read', () => {
        expect(factsOf(saved(STORY, { mode: 0 }))).toEqual([]);
        const game = new FakeGame();
        const session = need(source.createSession(game.memory), 'no session');
        expect(factsOf(need(session.poll(), 'nothing sent'))).toEqual([]);
    });

    it.each([0, ...STAGES])('has the next step and the way to it, none of it dropped, after %i marks', n => {
        const now = saved(STORY.slice(0, n));
        const next = findNextStep(need(pack.catalogue.walkthrough, 'no way'), now, contextOf(now));
        const said = factsOf(now);
        if (next === null) expect(said.join('\n')).not.toContain('next step');
        else {
            expect(said).toContain(`Main Quests’ next step: "${next.step.title}"`);
            expect(said).toContain(`the way to that step: ${wayOf(next.step)}`);
        }
        expect(dropped('left', now, said)).toEqual([]);
        expect(dropped('found', now, said)).toEqual([]);
    });

    it.each([0, ...STAGES])('names no boss before the save says he is beaten, nor anybody not met, after %i marks', n => {
        const flags = STORY.slice(0, n);
        const said = factsOf(saved(flags)).join('\n').replaceAll('Convent of Our Lady of the Charred Visage', '');
        const titles: Readonly<Record<string, { title: string }>> = BOSS_TEXT;
        const named = BOSSES.filter(b => said.includes(need(titles[b.id], b.id).title));
        expect(named.map(b => b.flag).sort()).toEqual(BOSSES.map(b => b.flag).filter(f => flags.includes(f)).sort());
        const isOver = flags.includes('D07Z01S02_BOSSDEAD');
        for (const { title } of LAST_BOSSES) expect(said.includes(title), title).toBe(isOver);
        const met = PEOPLE.filter(p => p.met !== null && flags.includes(p.met)).map(p => p.name);
        const byStory = { Deogracias: 'DEOSGRACIAS_CUTSCENE_PLAYED', Altasgracias: 'ALTASGRACIAS_FIRST_OFFERING', Jocinero: 'MOONCHILD_FIRSTENCOUNTER_DONE' };
        const known = [...met, ...Object.entries(byStory).flatMap(([name, flag]) => (flags.includes(flag) ? [name] : []))];
        /* Esdras and Crisanta are bosses first: held above */
        const people = PEOPLE.map(p => p.name).filter(name => !['Esdras', 'Crisanta'].includes(name));
        expect(people.filter(name => said.includes(name)).sort()).toEqual(known.sort());
    });

    it('says that the end isn’t open until the last guard is out of the way, beaten or freed', () => {
        const isShut = (flags: readonly string[]) => factsOf(saved(flags)).some(f => f.includes('isn’t open yet'));
        expect(isShut(STORY.slice(0, 13))).toBe(true);
        expect(isShut(STORY.slice(0, 14))).toBe(false);
        expect(isShut([...STORY.slice(0, 13), 'CRISANTA_LIBERATED'])).toBe(false);
    });

    it('counts the Humiliations and the fights for a mask apart', () => {
        expect(factsOf(saved(STORY.slice(0, 11)))).toContain('won so far: 3 of 3 Humiliations, 2 of 3 fights that lead to a mask');
    });

    it('says when the player’s place can’t be read, and nothing of it when it can', () => {
        const isAsked = (state: GameState) => factsOf(state).some(f => f.includes('can’t be read'));
        expect(isAsked(saved([]))).toBe(false);
        expect(isAsked(saved([], { room: 'D99Z01S01' }))).toBe(true);
    });

    it('fits in the 2 KB the app sends, with everything done', () => {
        const all = saved([...STORY.slice(0, 14), ...BOSSES.map(b => b.flag), ...PEOPLE.flatMap(p => p.met ?? [])]);
        expect(new TextEncoder().encode(factsOf(all).join('\n')).length).toBeLessThan(2048);
    });
});

describe('where the chat has the player (BLAS-49)', () => {
    const { location } = buildWorldMap(readWorld(new UnityGame(fakeWorld().build())));

    it('is the region they stand in, under the game’s name for it, in Cvstodia', () => {
        const at = (roomId: number) => levelsHere(location, { x: 130, y: 0, z: 104, roomId, headingDeg: 0 });
        expect(at(3101)).toEqual(['Cvstodia', 'Windmill']);
        expect(at(3204)).toEqual(['Cvstodia', 'Abbey']);
    });

    it('is Cvstodia alone while their place can’t be read', () => {
        expect(levelsHere(location, null)).toEqual(['Cvstodia']);
    });

    it('is named by levels the core has nothing against', () => {
        expect(levelProblems({ [LOCATION_ID]: location })).toEqual([]);
    });
});

describe('what the chat offers to ask (BLAS-51)', () => {
    const HERE = { location: 'Cvstodia › Windmill' };
    const offered = (state: GameState) => getActiveChips(pack.catalogue, state, HERE).map(c => c.id);
    const [out = '', witness = ''] = STORY;

    it('is nothing in the menu', () => {
        expect(offered(saved(STORY, { mode: 0 }))).toEqual([]);
    });

    it('goes by the save: the Humiliations while none is done, guilt while there is any, the end once it is near', () => {
        const none = { vitals: { guilt: 0 } };
        expect(offered(saved([out], none))).toEqual(['the_way_there', 'get_stronger']);
        expect(offered(saved([out, witness], none))).toEqual(['which_humiliation', 'the_way_there', 'get_stronger']);
        expect(offered(saved(STORY.slice(0, 4), none))).toEqual(['the_way_there', 'get_stronger']);
        expect(offered(saved(STORY.slice(0, 4), { vitals: { guilt: 2 } }))).toEqual(['lose_guilt', 'the_way_there', 'get_stronger']);
        expect(offered(saved(STORY.slice(0, 14), none))).toEqual(['before_the_end', 'the_way_there', 'get_stronger']);
        expect(offered(saved(STORY.slice(0, 15), none))).toEqual(['get_stronger']);
    });

    it('names nothing the app holds back then, in the button or in what it asks', () => {
        for (const n of [0, ...STAGES]) {
            const now = saved(STORY.slice(0, n), { vitals: { guilt: 1 } });
            const said = getActiveChips(pack.catalogue, now, HERE).flatMap(c => [c.label, c.prompt]);
            expect(dropped('found', now, said), `after ${n} marks`).toEqual([]);
        }
    });

    it('asks every time for nothing unseen to be named', () => {
        for (const { id, prompt } of pack.catalogue.chips) expect(prompt, id).toMatch(/Name no boss or person I haven’t met yet\.$/);
    });
});
