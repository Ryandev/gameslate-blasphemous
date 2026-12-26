import { createEvaluationContext, findNextStep, type GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { need } from '../unity/need.js';
import { ARENAS } from './bosses.js';
import { BOSS_TEXT, LAST_BOSSES } from './manual-text.js';
import { LOCATION_ID } from './map.js';
import { pack } from './pack.js';
import { STANDS } from './people.js';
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
    ['D09Z01S03_BOSSDEAD', 'step_crisanta'],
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

    it('leaves the Humiliations and the masks not done yet, whichever was done first', () => {
        expect(nextAfter(...upTo(2), 'D02Z05S01_BOSSDEAD')).toBe('step_piety');
        expect(nextAfter(...upTo(3), 'D02Z05S01_BOSSDEAD')).toBe('step_anguish');
        expect(nextAfter(...upTo(6), 'D09Z01S03_BOSSDEAD')).toBe('step_bejeweled');
        expect(nextAfter(...upTo(7), 'D09Z01S03_BOSSDEAD')).toBe('step_blindbaby');
    });

    it('doesn’t wait for the witness’s mark once something later is done', () => {
        const [out] = WAY[0] ?? [''];
        expect(nextAfter(out, 'TIRSO_FIRSTCONVERSATION_DONE')).toBe('step_piety');
        expect(nextAfter(out, 'D01Z06S01_BOSSDEAD')).toBe('step_anguish');
    });

    it('says nothing in the main menu, where no save is read', () => {
        expect(nextOf(saved(upTo(4), { mode: 0 }))).toBeUndefined();
    });

    it('sends the player to a pin the map has, but for the last fights and the climb', () => {
        const pins = new Set([...ARENAS, ...STANDS].map(({ id }) => id));
        expect(STEPS.filter(s => s.pinId === undefined).map(s => s.id)).toEqual([
            'step_last',
            'step_climb',
        ]);
        for (const { id, pinId, locationId } of STEPS) {
            if (pinId === undefined) continue;
            expect(pins.has(pinId), id).toBe(true);
            expect(locationId, id).toBe(LOCATION_ID);
        }
    });

    it('names nobody who waits in a fight', () => {
        const words = walkthrough.chapters
            .flatMap(c => [c.title, ...c.steps.flatMap(s => [s.title, s.text])])
            .join(' ');
        const names = [...Object.values(BOSS_TEXT), ...LAST_BOSSES]
            .map(({ title }) => title.split(/,| of the /)[0] ?? title)
            /* the title of the head of the Church, whom the backstory names by his office */
            .filter(name => name !== 'His Holiness Escribar');
        expect(names).toContain('Ten Piedad');
        const said = words.replaceAll('Convent of Our Lady of the Charred Visage', '');
        for (const name of [...names, 'Escribar']) expect(said).not.toContain(name);
    });
});
