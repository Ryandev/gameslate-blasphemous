import {
    createEvaluationContext,
    evaluate,
    GameStateSchema,
    layoutSlotViews,
    readCounterView,
    type GameState,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { need } from '../unity/need.js';
import { BOSSES } from './bosses.js';
import { CARRIED, itemIds } from './items.js';
import { pack } from './pack.js';
import { FakeGame, type FakeState } from './running.fixtures.js';
import { source } from './source.js';

/* what the save says beyond the map's pins, as the running game holds it */

const { catalogue } = pack;
const room = 'D31Z01S01';
const world = { x: 0, y: 0, w: 20, h: 11 };
const state = (over: Partial<FakeState>): FakeState => ({
    room,
    at: [10, 5.5],
    cells: [{ column: 5, row: 9, room, hasPrieDieu: false, world, revealed: true }],
    ...over,
});
function start(over: Partial<FakeState>) {
    const game = new FakeGame();
    game.play(state(over));
    const session = need(source.createSession(game.memory), 'no session');
    const poll = (): GameState => GameStateSchema.parse(session.poll());
    /* more polls than its lookups and the flags take */
    const settle = () => Array.from({ length: 12 }, poll).at(-1) ?? poll();
    return { game, poll, settle };
}
const saved = (over: Partial<FakeState>) => start(over).settle();
const cardOf = (now: GameState, id: string) => {
    const reading = readCounterView(need(catalogue.counters.find(c => c.id === id), id), now);
    return reading.kind === 'shown' ? reading.view.text : reading.kind;
};
const HELD = ['RE01', 'RB02', 'QI20', 'PR03', 'CO04', 'HE05', 'RE07'];

describe('what the player carries (BLAS-17)', () => {
    it('is each item held, and no other', () => {
        const now = saved({ held: HELD });
        expect([...(now.inventory ?? [])].sort()).toEqual([...HELD].sort());
        const drawn = catalogue.inventoryLayouts.flatMap(layout =>
            layout.kind === 'slotGrid' ? layoutSlotViews(layout, now, createEvaluationContext(catalogue, now)) : [],
        );
        expect(drawn).toHaveLength(CARRIED.flatMap(itemIds).length);
        expect(drawn.filter(s => s.status === 'collected').map(s => s.id).sort()).toEqual(
            [...HELD].sort(),
        );
        expect(drawn.filter(s => s.status === 'untracked')).toEqual([]);
    });

    it('is counted by kind, out of all of them only where all can be held at once', () => {
        const now = saved({ held: HELD });
        expect(CARRIED.map(({ id }) => [id, cardOf(now, id)])).toEqual([
            ['relics', '2/7'],
            ['beads', '1'],
            ['prayers', '1/17'],
            ['hearts', '1/11'],
            ['bones', '1/44'],
            ['questItems', '1'],
        ]);
    });

    it('leaves out an item the game doesn’t have', () => {
        const now = saved({ held: ['RE01', 'RE99'] });
        expect(now.inventory).toEqual(['RE01']);
        expect(cardOf(now, 'relics')).toBe('1/7');
    });

    it('no longer has an item given away, whose name may still be shown', () => {
        const now = saved({ held: ['RB02'], flags: { RB01_OWNED: true, RB02_OWNED: true } });
        const reveals = ['RB01', 'RB02', 'RB03'].map(id => {
            const item = need(catalogue.items.find(i => i.id === id), id);
            return [
                evaluate({ has: id }, now),
                evaluate(need(item.revealWhen, 'no reveal'), now),
            ];
        });
        expect(reveals).toEqual([
            ['unmet', 'met'],
            ['met', 'met'],
            ['unmet', 'unknown'],
        ]);
    });
});

describe('what the save records as done (BLAS-19)', () => {
    const done = (now: GameState) =>
        catalogue.missions.filter(m => evaluate(m.done, now) === 'met').map(m => m.id);

    it.each(BOSSES.map(b => [b.id, b.flag]))('says %s is beaten by its own flag', (id, flag) => {
        const now = saved({ flags: { [flag]: true } });
        expect(done(now)).toEqual([id]);
        const left = catalogue.missions.filter(m => evaluate(m.done, now) !== 'met');
        expect(left.map(m => evaluate(m.done, now))).toEqual(left.map(() => 'unmet'));
        /* only a beaten boss may be named */
        const named = catalogue.missions.filter(
            m => !m.revealWhen || evaluate(m.revealWhen, now) === 'met',
        );
        expect(named.map(m => m.id)).toEqual([id]);
    });

    it('doesn’t take a flag that is not set for a boss beaten', () => {
        expect(done(saved({ flags: { D17Z01_BOSSDEAD: false } }))).toEqual([]);
    });

    it('counts the Children of Moonlight freed, of the game’s 38', () => {
        const flags = { RESCUED_CHERUB_01: true, RESCUED_CHERUB_38: true, RESCUED_CHERUB_39: true };
        const now = saved({ flags });
        expect(cardOf(now, 'cherubs')).toBe('2/38');
        expect(evaluate({ flag: 'found_cherub_02' }, now)).toBe('unmet');
        const all = Object.fromEntries(
            Array.from({ length: 38 }, (_, i) => [
                `RESCUED_CHERUB_${String(i + 1).padStart(2, '0')}`,
                true,
            ]),
        );
        expect(done(saved({ flags: all }))).toEqual(['free_cherubs']);
    });
});

describe('what the save can’t say (BLAS-20)', () => {
    const isSilent = (now: GameState) => {
        expect(now.inventory).toBeUndefined();
        for (const { id } of CARRIED) expect(cardOf(now, id)).toBe('unread');
        expect(cardOf(now, 'cherubs')).toBe('unread');
        for (const m of catalogue.missions) expect(evaluate(m.done, now)).toBe('unknown');
    };

    it('is not said to be missing in the main menu, whose lists are empty or the last game’s', () => {
        const now = saved({ mode: 0, held: ['RE01'], flags: { D17Z01_BOSSDEAD: true } });
        isSilent(now);
    });

    it('is said once a game is played, and not from what the menu held', () => {
        const flags = Object.fromEntries(
            Array.from({ length: 250 }, (_, i) => [`FLAG_${i}`, true]),
        );
        const { game, poll, settle } = start({ mode: 0, held: [], flags });
        isSilent(settle());
        game.set(game.modes, 'modes', 'currentMode', 2);
        /* read anew: nothing until it is whole */
        isSilent(poll());
        expect(settle().inventory).toEqual([]);
    });

    it('is left out while the game says it is in no mode it has', () => {
        const now = saved({ mode: 7, held: ['RE01'] });
        isSilent(now);
        expect(now.flags).toEqual({});
        expect(now.position).not.toBeNull();
    });
});
