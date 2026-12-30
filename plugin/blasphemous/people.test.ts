import {
    evaluate,
    GameStateSchema,
    isPinFindable,
    type GameState,
    type MapLandmark,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { need } from '../unity/need.js';
import { UnityGame } from '../unity/game-files.js';
import { readCellMap } from './cell-map.js';
import { buildWorldMap } from './map.js';
import { FakeGame, type FakeState } from './running.fixtures.js';
import { source } from './source.js';
import { door, fakeWorld, item, type FakeCell } from './world.fixtures.js';
import { readWorld } from './world.js';

/*
 * A made-up mine whose rooms go by the ids of rooms people stand in, each where no one of the
 * game's stands: one who leaves for good, one who comes with what is carried, a shop behind a door.
 */
const FLASKS = 'D01Z05S27';
const WOUND = 'D01Z05S19';
const LADY = 'D01Z05S22';
const SHOP = 'D01BZ02S01';
const cells: FakeCell[] = [FLASKS, WOUND, LADY].map((room, i) => ({
    column: 5 + i,
    row: 9,
    room,
    world: [i * 100, 0, 20, 11],
}));
const files = new UnityGame(
    fakeWorld(cells, {
        [FLASKS]: [[], [{ at: [5, 2], name: 'Nacimiento' }, { at: [9, 2], name: 'Bystander' }]],
        [WOUND]: [
            [],
            [
                { at: [105, 2], name: 'Deosgracias' },
                { at: [118, 9], name: 'SafetyGate' },
                { at: [115, 2], components: [door('Shop', SHOP, 'Out')] },
            ],
        ],
        [LADY]: [[], [{ at: [207, 2], name: 'DaggerLady' }, { at: [207, 2], components: [item(0, 'RE91')] }]],
        [SHOP]: [
            [],
            [
                { at: [5, 0], name: 'Candelaria' },
                { at: [0, 0], components: [door('Out', WOUND, 'Shop')] },
            ],
        ],
    }).build(),
);
const CELLS = readCellMap(files);
const pins = buildWorldMap(readWorld(files)).location.map?.layers.flatMap(l => l.landmarks) ?? [];
const pin = (id: string): MapLandmark => need(pins.find(p => p.id === id), () => `no pin ${id}`);

function saved(over: Partial<FakeState>, been: string[] = []): GameState {
    const game = new FakeGame();
    game.play({
        room: FLASKS,
        at: [10, 5.5],
        cells: CELLS.map(c => ({ ...c, revealed: been.includes(c.room) })),
        ...over,
    });
    const session = need(source.createSession(game.memory), 'no session');
    const poll = () => GameStateSchema.parse(session.poll());
    return Array.from({ length: 12 }, poll).at(-1) ?? poll();
}
const isThere = (id: string, now: GameState): boolean => {
    const { hiddenWhen } = pin(id);
    return hiddenWhen === undefined || evaluate(hiddenWhen, now) !== 'met';
};
const isNamed = (id: string, now: GameState): boolean =>
    evaluate(need(pin(id).revealWhen, 'always named'), now) === 'met';

const NACIMIENTO = `nacimiento_${FLASKS}`;
const DEOGRACIAS = `deogracias_${WOUND}`;
const CANDELARIA = `candelaria_${SHOP}`;

describe('people (BLAS-29)', () => {
    it('are pinned where their room’s scene has them, and nobody else is', () => {
        const people = pins.filter(p => p.category === 'people');
        expect(people.map(p => [p.id, p.label, p.world[0], p.world[2]])).toEqual([
            [NACIMIENTO, 'Nacimiento', 105, 101],
            [DEOGRACIAS, 'Deogracias', 125, 101],
            /* at the door to the shop, which the map leaves out */
            [CANDELARIA, 'Candelaria', 135, 101],
        ]);
        expect(pin(CANDELARIA).context).toContain('Through a door here');
        /* nobody to tick off */
        expect(people.filter(p => isPinFindable(p, [], saved({})))).toEqual([]);
    });

    it('are named once they were talked to', () => {
        expect(isNamed(CANDELARIA, saved({}))).toBe(false);
        const flags = { CANDELARIA_FIRST_CONVERSATION_DONE: true };
        expect(isNamed(CANDELARIA, saved({ flags }))).toBe(true);
        expect(isNamed(NACIMIENTO, saved({ flags }))).toBe(false);
    });

    it('are named once their room was been to, where the game keeps no mark of talking', () => {
        expect(isNamed(DEOGRACIAS, saved({}, [FLASKS]))).toBe(false);
        expect(isNamed(DEOGRACIAS, saved({}, [WOUND]))).toBe(true);
    });

    it('are missed out loud when the room no longer has them', () => {
        const without = fakeWorld(cells.slice(0, 1), { [FLASKS]: [[], []] });
        expect(() => readWorld(new UnityGame(without.build()))).toThrow(/just one Nacimiento/);
    });
});

describe('somebody who comes and goes (BLAS-30)', () => {
    it('is on the map only while the save says they are there', () => {
        const there = (over: Partial<FakeState>) =>
            [NACIMIENTO, DEOGRACIAS, CANDELARIA].filter(id => isThere(id, saved(over)));
        expect(there({})).toEqual([NACIMIENTO, CANDELARIA]);
        expect(there({ held: ['QI38'] })).toEqual([NACIMIENTO, DEOGRACIAS, CANDELARIA]);
        const flags = { NACIMIENTO_DEAD: true, DEOSGRACIAS_ATTRITION_DONE: true };
        expect(there({ held: ['QI38'], flags })).toEqual([CANDELARIA]);
    });

    it('is not on it while the save can’t be read, or in the main menu', () => {
        const menu = saved({ mode: 0, held: ['QI38'] });
        expect([NACIMIENTO, DEOGRACIAS].filter(id => isThere(id, menu))).toEqual([]);
        const unread = GameStateSchema.parse(
            need(source.createSession(new FakeGame().memory), 'no session').poll(),
        );
        expect([NACIMIENTO, DEOGRACIAS].filter(id => isThere(id, unread))).toEqual([]);
    });
});

describe('a shrine (BLAS-31)', () => {
    const id = `lady_${LADY}`;
    it('stands beside what is on the very same spot, so each can be tapped', () => {
        expect([pin('RE91'), pin(id)].map(p => p.world[0])).toEqual([145, 149]);
    });

    it('is pinned where it stands, and ticks itself once used', () => {
        expect(pin(id)).toMatchObject({ category: 'shrines', world: [149, 0, 101] });
        const done = (over: Partial<FakeState>) =>
            evaluate(need(pin(id).collectedBy, 'never ticks'), saved(over));
        expect(done({})).toBe('unmet');
        expect(done({ flags: { DAGGER_ENCOUNTER_1_DONE: true } })).toBe('met');
        expect(done({ flags: { DAGGER_ENCOUNTER_2_DONE: true } })).toBe('unmet');
        expect(done({ mode: 0 })).toBe('unknown');
    });
});
