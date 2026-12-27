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

    it('has a card for each kind, and a label with each item’s own number', () => {
        const carried = catalogue.inventoryLayouts.find(l => l.id === 'carried');
        expect(carried).toMatchObject({
            counters: ['relics', 'beads', 'prayers', 'hearts', 'bones', 'questItems'],
        });
        const labelOf = (id: string) => catalogue.items.find(i => i.id === id)?.label;
        expect(['RE07', 'RB301', 'QI20'].map(labelOf)).toEqual([
            'Relic 7',
            'Rosary Bead 301',
            'Quest Item 20',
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

/* Written out again, as the fights' own scenes say (files.test.ts, with the game's file): the table
 * under test can't vouch for itself. */
const FLAG_OF: Readonly<Record<string, string>> = {
    boss_elderbrother: 'D17Z01_BOSSDEAD',
    boss_piety: 'D01Z06S01_BOSSDEAD',
    boss_burntface: 'D02Z05S01_BOSSDEAD',
    boss_anguish: 'D03Z04S01_BOSSDEAD',
    boss_esdras: 'D08Z01S01_BOSSDEAD',
    boss_bejeweled: 'D04Z04S01_BOSSDEAD',
    boss_blindbaby: 'D05Z01S13_BOSSDEAD',
    boss_quirce: 'D09Z01S03_BOSSDEAD',
    boss_crisanta: 'D06Z01S25_BOSSDEAD',
    boss_isidora: 'D01BZ08S01_BOSSDEAD',
    boss_sierpes: 'D20Z02S08_BOSSDEAD',
    boss_amanecida1: 'SANTOS_AMANECIDA_AXE_DEFEATED',
    boss_amanecida2: 'SANTOS_AMANECIDA_BOW_DEFEATED',
    boss_amanecida3: 'SANTOS_AMANECIDA_FACCATA_DEFEATED',
    boss_amanecida4: 'SANTOS_AMANECIDA_LANCE_DEFEATED',
    boss_laudes: 'SANTOS_LAUDES_DEFEATED',
};

/* the errand a fight is part of, which names nobody (quests.test.ts) */
const SHOWS_TOO: Readonly<Record<string, readonly string[]>> = {
    boss_isidora: ['quest_eyes'],
    boss_sierpes: ['quest_eyes'],
};

describe('what the save records as done (BLAS-19)', () => {
    const done = (now: GameState) =>
        catalogue.missions.filter(m => evaluate(m.done, now) === 'met').map(m => m.id);

    it('has every boss under test', () => {
        expect(BOSSES.map(b => b.id)).toEqual(Object.keys(FLAG_OF));
    });

    it('lists the bosses of the main way apart from the others', () => {
        const sectionOf = (id: string) => {
            const { group, section } = need(catalogue.missions.find(m => m.id === id), id);
            return [group, section];
        };
        expect(sectionOf('boss_piety')).toEqual(['main', 'Bosses']);
        expect(sectionOf('boss_isidora')).toEqual(['side', 'Other bosses']);
    });

    it('puts the Children of Moonlight above the bosses, most of them not named yet', () => {
        expect(catalogue.missions.map(m => m.id)[0]).toBe('free_cherubs');
    });

    it('says where each boss is fought', () => {
        const bosses = catalogue.missions.filter(m => m.id.startsWith('boss_'));
        const entries = catalogue.reference.flatMap(s => s.entries);
        expect(bosses.map(m => m.where)).toEqual(
            bosses.map(({ id }) => entries.find(e => e.id === `ref_${id}`)?.where),
        );
        expect(bosses.every(m => m.where !== undefined)).toBe(true);
    });

    it('shows the Children of Moonlight as a mission from the first one freed', () => {
        const mission = need(catalogue.missions.find(m => m.id === 'free_cherubs'), 'no mission');
        const reveal = need(mission.revealWhen, 'no reveal');
        expect(evaluate(reveal, saved({}))).not.toBe('met');
        expect(evaluate(reveal, saved({ flags: { RESCUED_CHERUB_05: true } }))).toBe('met');
        expect(mission.progress).toEqual({ counter: 'cherubs', target: 38 });
    });

    it.each(Object.entries(FLAG_OF))('says %s is beaten by its own flag', (id, flag) => {
        const now = saved({ flags: { [flag]: true } });
        /* the last of the horn's fights ends that errand too */
        expect(done(now)).toEqual(id === 'boss_laudes' ? ['quest_jibrael', id] : [id]);
        const left = catalogue.missions.filter(m => evaluate(m.done, now) !== 'met');
        expect(left.map(m => evaluate(m.done, now))).toEqual(left.map(() => 'unmet'));
        /* only a beaten boss may be named */
        const named = catalogue.missions.filter(
            m => !m.revealWhen || evaluate(m.revealWhen, now) === 'met',
        );
        expect(named.map(m => m.id)).toEqual([...(SHOWS_TOO[id] ?? []), id]);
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

it('says which enemies were killed, read from the save’s own flags (BLAS-28)', () => {
    const now = saved({ flags: { EN01_KILLED: true, EV29_KILLED: true, EN02_KILLED: false } });
    const killed = Object.entries(now.flags).filter(([id, is]) => id.startsWith('enemy_') && is);
    expect(killed.map(([id]) => id)).toEqual(['enemy_en01', 'enemy_ev29']);
    expect(now.flags.enemy_en02).toBe(false);
});

describe('what the save can’t say (BLAS-20)', () => {
    /* `flags`: what is known all the same, and nothing said to be missing */
    const isSilent = (now: GameState, flags: GameState['flags'] = {}) => {
        expect(now.flags).toEqual(flags);
        expect(evaluate({ flag: 'found_cherub_02' }, now)).toBe('unknown');
        expect(now.inventory).toBeUndefined();
        for (const { id } of CARRIED) expect(cardOf(now, id)).toBe('unread');
        expect(cardOf(now, 'cherubs')).toBe('unread');
        for (const m of catalogue.missions) expect(evaluate(m.done, now)).toBe('unknown');
    };

    it('is not said to be missing in the main menu, whose lists are empty or the last game’s', () => {
        const now = saved({ mode: 0, held: ['RE01'], flags: { D17Z01_BOSSDEAD: true } });
        isSilent(now, { found_RE01: true });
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

    it.each([1, 2, 3, 4])('is said in each way to play: mode %i', mode => {
        expect(saved({ mode, held: ['RE01'] }).inventory).toEqual(['RE01']);
    });

    it.each([-1, 5])('is left out while the game says it is in no mode it has: %i', mode => {
        const now = saved({ mode, held: ['RE01'] });
        isSilent(now);
        expect(now.position).not.toBeNull();
    });
});
