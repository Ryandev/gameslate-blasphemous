import { evaluate } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { UnityGame } from '../unity/game-files.js';
import { need } from '../unity/need.js';
import { spriteOn, textureOf } from '../unity/sprite.fixtures.js';
import { ENEMIES, ENEMY_ICONS, enemyKey, enemyOfFlag } from './enemies.js';
import { buildSpriteIcons } from './sprite-icons.js';
import { pack } from './pack.js';
import { stateOf } from './source.js';
import { enemyShade, fakeWorld } from './world.fixtures.js';

const guide = need(
    pack.catalogue.reference.find(r => r.id === 'enemies'),
    'no list of enemies',
);
/* what Reference knows of each enemy's reveal with these flags of the save set */
const reveals = (flags: readonly string[], isPlaying = true) => {
    const killed = flags.flatMap(f => enemyOfFlag(f) ?? []);
    const { flags: known } = stateOf({ isPlaying, pins: [], held: [], beaten: [], met: [], stands: [], story: [], killed });
    const now = { phase: 'in_stage' as const, locationId: 'cvstodia', position: null, objectives: {}, flags: known, provenance: { source: 'ram' as const, asOf: 0 } };
    return new Map(
        guide.entries.map(e => [e.title, evaluate(need(e.revealWhen, `${e.id} is always named`), now)]),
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

    it('are ticked by the same flag that names them', () => {
        for (const entry of guide.entries) expect(entry.done).toEqual(entry.revealWhen);
    });

    it('each have a name of their own', () => {
        expect(new Set(guide.entries.map(e => e.title)).size).toBe(ENEMIES.length);
    });

    it('each have their own picture, without the empty space around it', () => {
        const pictures = buildSpriteIcons(new UnityGame(fakeWorld().build()), ENEMY_ICONS);
        const shades = new Map(
            pictures.map(o => (o.kind === 'image' ? [o.id, [o.width, o.height, ...o.pixels]] : ['', []])),
        );
        expect(guide.entries.map(e => shades.get(e.icon ?? ''))).toEqual(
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
