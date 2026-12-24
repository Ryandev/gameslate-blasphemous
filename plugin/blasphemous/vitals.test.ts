import {
    evaluate,
    GameStateSchema,
    MonoQuerySchema,
    readCounterView,
    type GameState,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { MOST_UNFINISHED } from '../unity/steady.js';
import { need } from '../unity/need.js';
import { VITAL_COUNTERS } from './counters.js';
import { pack } from './pack.js';
import { FakeGame, MOST_DROPS, type FakeState } from './running.fixtures.js';
import { source } from './source.js';
import { VITALS_QUERY } from './vitals.js';

/* a room and a player, and what is under test beside them */
const state = (over: Partial<FakeState> = {}): FakeState => ({
    room: 'D31Z01S01',
    at: [10, 5.5],
    cells: [
        {
            column: 5,
            row: 9,
            room: 'D31Z01S01',
            hasPrieDieu: false,
            world: { x: 0, y: 0, w: 20, h: 11 },
            revealed: true,
        },
    ],
    ...over,
});

function start(over?: Partial<FakeState>) {
    const game = new FakeGame();
    const objects = game.play(state(over));
    const session = need(source.createSession(game.memory), 'no session');
    const poll = (): GameState => GameStateSchema.parse(session.poll());
    /* more polls than its lookups take */
    for (let n = 0; n < 5; n++) poll();
    return { game, poll, ...objects };
}
/* the counters under test, of all there are; undefined with none of them */
const VITALS = new Set(VITAL_COUNTERS.map(c => c.id));
const vitalsIn = ({ counters = {} }: GameState) => {
    const own = Object.entries(counters).filter(([id]) => VITALS.has(id));
    return own.length === 0 ? undefined : Object.fromEntries(own);
};
const vitalsOf = (over: FakeState['vitals']) => vitalsIn(start({ vitals: over }).poll());

it('asks the core for what a query may hold', () => {
    expect(MonoQuerySchema.safeParse(VITALS_QUERY).success).toBe(true);
});

describe('the vitals (BLAS-15)', () => {
    it('are what the game’s own bars, flasks and counter show', () => {
        expect(vitalsIn(start().poll())).toEqual({
            health: 80.5,
            healthMax: 120,
            fervour: 30,
            /* the cap, not the bonuses past it */
            fervourMax: 60,
            flasks: 1,
            flasksMax: 3,
            /* the game writes whole tears */
            tears: 1234,
            guilt: 2,
        });
    });

    it('take fervour’s own most when it is under the cap', () => {
        expect(vitalsOf({ fervour: [30, 45, 60] })?.fervourMax).toBe(45);
    });

    it.each([
        [0, false, 0],
        [3, false, 3],
        [0, true, 0],
        [1, true, MOST_DROPS],
    ])('count guilt as the game weighs it: %i left, only one kept %s', (guilt, isSingle, shown) => {
        expect(vitalsOf({ guilt, isSingle })?.guilt).toBe(shown);
    });

    it('are followed from poll to poll', () => {
        const { game, poll } = start();
        game.set(need(game.stats[0], 'no stats'), 'stat', '_currentValue', { f32: [12] });
        expect(poll().counters?.health).toBe(12);
    });

    it('stand at the head of Inventory, the flasks out of how many there are', () => {
        const now = start().poll();
        const [layout] = pack.catalogue.inventoryLayouts;
        const cards = layout?.kind === 'counters' ? layout.counters : [];
        const shown = cards.map(id => {
            const counter = need(pack.catalogue.counters.find(c => c.id === id), id);
            const reading = readCounterView(counter, now);
            return [counter.label, reading.kind === 'shown' ? reading.view.text : reading.kind];
        });
        expect(shown).toEqual([
            ['Tears of Atonement', '1234'],
            ['Bile Flasks', '1/3'],
            ['Guilt', '2'],
            ['Children of Moonlight', '0/38'],
        ]);
    });

    it('are safe to show at nought, which is no find held back', () => {
        const now = start({ vitals: { flask: [0, 3, 9], purge: [0, 1, 1], guilt: 0 } }).poll();
        for (const id of ['flasks', 'tears', 'guilt']) {
            const counter = need(pack.catalogue.counters.find(c => c.id === id), id);
            expect(now.counters?.[id]).toBe(0);
            expect(evaluate(need(counter.revealWhen, id), now)).toBe('met');
        }
    });
});

describe('vitals nothing can say (BLAS-16)', () => {
    it.each<[string, Partial<FakeState>]>([
        ['with nobody to play', { alive: null }],
        ['once the player’s object is destroyed', { alive: false }],
        ['with a stat that is no number', { vitals: { life: [NaN, 120, 400] } }],
    ])('are left out, never nought: %s', (_, over) => {
        expect(vitalsIn(start(over).poll())).toBeUndefined();
    });

    it('are left out for good after a while unread, and the log says why; the arrow stays', () => {
        const { game, poll } = start();
        const right = poll();
        game.unreadable = game.fieldAt(need(game.stats[3], 'no stats'), 'stat', '_currentValue');
        for (let n = 1; n < MOST_UNFINISHED; n++) expect(vitalsIn(poll())).toEqual(vitalsIn(right));
        const after = poll();
        expect(vitalsIn(after)).toBeUndefined();
        expect(after.position).toEqual(right.position);
        expect(after.position).not.toBeNull();
        expect(game.said).toEqual([expect.stringContaining("the player's vitals can't be read")]);
        game.unreadable = null;
        expect(vitalsIn(poll())).toEqual(vitalsIn(right));
    });

    it('are not taken while the game is working a stat’s most out', () => {
        const { game, poll } = start();
        const right = poll().counters;
        const life = need(game.stats[0], 'no stats');
        /* the game changes it between the two looks of one poll */
        let looks = 0;
        game.afterRead = at => {
            if (at < life || at >= life + 64n || ++looks > 1) return;
            game.set(life, 'stat', '_finalValue', { f32: [77] });
        };
        expect(poll().counters).toEqual(right);
        expect(poll().counters?.healthMax).toBe(77);
    });
});
