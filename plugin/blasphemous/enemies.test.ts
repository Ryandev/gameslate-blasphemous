import {
    actorFilterEntryProblems,
    ActorNotesFileSchema,
    evaluate,
    type ActorFacts,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { ByteWriter } from '../unity/archive.fixtures.js';
import { UnityGame } from '../unity/game-files.js';
import { FakeGame, RESOURCES, script, type FakeThing } from '../unity/game.fixtures.js';
import { need } from '../unity/need.js';
import { spriteOn, textureOf } from '../unity/sprite.fixtures.js';
import { areaId, AREAS } from './areas.js';
import { ENEMIES, ENEMY_ICONS, enemyKey, enemyOfFlag } from './enemies.js';
import { buildEnemyNotes, enemyNotes, readEnemyZones, SPAWN } from './enemy-notes.js';
import { buildSpriteIcons } from './sprite-icons.js';
import { pack } from './pack.js';
import { FakeGame as RunningFake } from './running.fixtures.js';
import { source, stateOf } from './source.js';
import { CELLS, enemyShade, fakeWorld, WEIR, type FakeCell } from './world.fixtures.js';

const listed = need(pack.catalogue.actorNotes?.reference, 'no list of enemies');
const NOWHERE = new Map<string, Set<string>>();
const entriesOf = (zones: ReadonlyMap<string, ReadonlySet<string>>): ActorFacts[] =>
    Object.values(ActorNotesFileSchema.parse(enemyNotes(zones)).actors);
const guide = entriesOf(NOWHERE);

/* what Reference knows of each enemy's reveal with these flags of the save set */
const reveals = (flags: readonly string[], isPlaying = true) => {
    const killed = flags.flatMap(f => enemyOfFlag(f) ?? []);
    const { flags: known } = stateOf({ isPlaying, pins: [], held: [], beaten: [], met: [], stands: [], story: [], killed });
    const now = { phase: 'in_stage' as const, locationId: 'cvstodia', position: null, objectives: {}, flags: known, provenance: { source: 'ram' as const, asOf: 0 } };
    return new Map(
        guide.map(e => [e.name, evaluate(need(e.seenWhen, `${e.name} is always named`), now)]),
    );
};

describe('the enemies in Reference (BLAS-28)', () => {
    it('are named once the save says one was killed, and no other with them', () => {
        const now = reveals(['EN12_KILLED', 'EV02_KILLED', 'EN99_KILLED', 'EN01']);
        expect([...now].filter(([, r]) => r === 'met').map(([title]) => title)).toEqual([
            'Sister of the Charred Visage',
            'Acolyte, second kind',
        ]);
        expect(now.get('Flagellant')).toBe('unmet');
    });

    it('are not said to be unmet in the main menu', () => {
        expect(new Set(reveals(['EN12_KILLED'], false).values())).toEqual(new Set(['unknown']));
    });

    it('are all there, each with a name and an entry of its own', () => {
        expect(guide.map(e => e.name)).toEqual(ENEMIES.map(e => e.name));
        expect(new Set(guide.map(e => e.name)).size).toBe(ENEMIES.length);
    });

    it('don’t have their names called safe, which would show them all from the start', () => {
        expect(listed.namesSafe).toBeUndefined();
    });

    it('each have their own picture, without the empty space around it', () => {
        const pictures = buildSpriteIcons(new UnityGame(fakeWorld().build()), ENEMY_ICONS, 'actor');
        const shades = new Map(
            pictures.map(o =>
                o.kind === 'image' && o.purpose === 'actor'
                    ? [o.id, [o.width, o.height, ...o.pixels]]
                    : ['', []],
            ),
        );
        expect(guide.map(e => shades.get(e.picture ?? ''))).toEqual(
            ENEMIES.map((_, n) => [1, 1, ...Array<number>(4).fill(enemyShade(n))]),
        );
        expect([...shades.keys()].sort()).toEqual(ENEMIES.map(enemyKey).sort());
    });
});

it('an enemy’s picture is not guessed at when two sprites have its name (BLAS-28)', () => {
    const fake = fakeWorld();
    const sheet = fake.object(28, textureOf('sheet', 1, 1, new Uint8Array(4).fill(9)));
    fake.object(213, spriteOn(sheet, [0, 0, 1, 1], 0, undefined, 'menina_idle_0'));
    expect(() => buildSpriteIcons(new UnityGame(fake.build()), ENEMY_ICONS)).toThrow(
        'more than one sprite menina_idle_0',
    );
});

/* two rooms of real regions' numbers, and one the map leaves out */
const LINE = 'D01Z01S01';
const ALBERO = 'D01Z02S01';
const OFF_MAP = 'D01Z03S01';
const HOLLOW: readonly FakeCell[] = [
    { column: 1, row: 1, room: LINE, world: [0, 0, 20, 11] },
    { column: 2, row: 1, room: ALBERO, world: [100, 0, 20, 11] },
];
const BEFORE_PREFAB = 14;

/* a game whose rooms have points that make these: an enemy's id, or null for a point that makes none */
function gameWith(rooms: Readonly<Record<string, ReadonlyArray<string | null>>>): UnityGame {
    const game = new FakeGame();
    const prefabs = new Map<string, number>();
    const prefabOf = (kind: string) => {
        const held = prefabs.get(kind);
        if (held !== undefined) return held;
        /* what an enemy's prefab has beside its own script: one with no text, one with another's */
        const id = game.prefab([
            script('Gameplay.Walker', new ByteWriter().i32(-1)),
            script('Gameplay.Label', new ByteWriter().string('EN')),
            script('Gameplay.Enemies.Enemy', new ByteWriter().string(kind)),
        ]);
        prefabs.set(kind, id);
        return id;
    };
    const point = (kind: string | null): FakeThing => {
        const fields = new ByteWriter().i32(...Array<number>(BEFORE_PREFAB).fill(0));
        return { at: [1, 1], components: [script(SPAWN, fields.ref(kind === null ? 0 : RESOURCES, kind === null ? 0 : prefabOf(kind)))] };
    };
    const scenes = Object.fromEntries(
        Object.entries(rooms).map(([room, kinds]): [string, [FakeThing[], FakeThing[]]] => [
            room,
            [[], kinds.map(point)],
        ]),
    );
    return new UnityGame(fakeWorld(HOLLOW, scenes, undefined, game).build());
}

describe('the enemies by region (BLAS-55)', () => {
    const zones = readEnemyZones(
        gameWith({
            [LINE]: ['EN01', 'EN01', null, 'XX77'],
            [ALBERO]: ['EN01', 'EN02'],
            [OFF_MAP]: ['EN03'],
        }),
    );

    it('are read from the points in the rooms of the map that make one, and from no other', () => {
        expect([...zones].map(([id, at]) => [id, [...at]])).toEqual([
            ['EN01', ['D01Z01', 'D01Z02']],
            ['EN02', ['D01Z02']],
        ]);
    });

    it('say their regions, and are chosen by them', () => {
        const [first, second, third] = entriesOf(zones);
        expect(first).toMatchObject({
            where: ['The Holy Line, Albero'],
            filters: { area: ['d01z01', 'd01z02'] },
        });
        expect(second?.where).toEqual(['Albero']);
        /* nothing makes it by itself: no place is said, rather than a guess */
        expect(third?.name).toBe('Esquilon');
        expect(third).not.toHaveProperty('where');
        expect(third).not.toHaveProperty('filters');
    });

    it('name only regions the list offers, with room for all the game has', () => {
        const all = new Map([['EN01', new Set(AREAS.map(a => a.zone))]]);
        const file = ActorNotesFileSchema.parse(enemyNotes(all));
        expect(actorFilterEntryProblems(listed.filters, file)).toEqual([]);
        expect(Object.values(file.actors)[0]?.where?.join(', ')).toBe(AREAS.map(a => a.name).join(', '));
        expect(listed.filters?.[0]?.choices.map(c => c.id)).toEqual(AREAS.map(a => areaId(a.zone)));
        expect(new Set(AREAS.map(a => a.zone)).size).toBe(28);
    });

    it('offer the regions the game’s own map shows some of, and no other', () => {
        const rooms = [LINE, ALBERO, 'D20Z03S01', WEIR];
        const offered = (explored: readonly string[]) => {
            const fake = new RunningFake();
            const cells = rooms.map((room, column) => ({
                ...need(CELLS[0], 'no cell'),
                hasPrieDieu: false,
                column,
                room,
                world: { x: column * 100, y: 0, w: 20, h: 11 },
                revealed: explored.includes(room),
            }));
            fake.play({ room: LINE, at: [1, 1], cells });
            const session = need(source.createSession(fake.memory), 'no session');
            const now = need(Array.from({ length: 12 }, () => session.poll()).at(-1), 'nothing sent');
            const choices = need(listed.filters?.[0], 'no regions').choices;
            return choices.filter(c => evaluate(need(c.revealWhen, c.id), now) === 'met').map(c => c.id);
        };
        expect(offered([])).toEqual([]);
        expect(offered([ALBERO, 'D20Z03S01', WEIR])).toEqual(['d01z02', 'd20z03']);
    });

    it('are written where the app looks for them', () => {
        const notes = buildEnemyNotes(new UnityGame(fakeWorld(CELLS).build()));
        expect(`notes/${notes.id}.json`).toBe(pack.catalogue.actorNotes?.file);
    });
});
