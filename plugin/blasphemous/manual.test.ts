import {
    createEvaluationContext,
    evaluate,
    manualProblems,
    manualReachProblems,
    padProblems,
    referenceFound,
    spoilerView,
    type GameState,
    type ReferenceEntry,
    type ReferenceSection,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { UnityGame } from '../unity/game-files.js';
import { need } from '../unity/need.js';
import { BOSSES } from './bosses.js';
import { CARRIED, itemIcon, itemIds } from './items.js';
import { pack } from './pack.js';
import { PEOPLE } from './people.js';
import { fightOf } from './manual.js';
import { PORTRAITS } from './portraits.js';
import { FakeGame, type FakeState } from './running.fixtures.js';
import { source } from './source.js';
import { buildSpriteIcons } from './sprite-icons.js';
import { fakePortraits } from './world.fixtures.js';

const section = (id: string): ReferenceSection =>
    need(pack.catalogue.reference.find(s => s.id === id), () => `no section ${id}`);
const MANUAL = pack.catalogue.reference;
const textOf = (e: ReferenceEntry) => [
    e.title,
    e.summary ?? '',
    e.where ?? '',
    ...(e.notes ?? []),
    ...(e.rows ?? []).flatMap(r => [r.label, r.detail]),
];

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
const viewOf = (level: 'found' | 'left' | 'all', e: ReferenceEntry, now: GameState) =>
    spoilerView(level, {
        found: referenceFound(e, now, createEvaluationContext(pack.catalogue, now)),
        safe: e.revealWhen ? evaluate(e.revealWhen, now) : undefined,
        kind: 'title',
    });
const shown = (id: string, flags: readonly string[], over: Partial<FakeState> = {}) => {
    const now = saved(flags, over);
    return section(id)
        .entries.filter(e => viewOf('left', e, now) === 'shown')
        .map(e => e.id);
};

describe('Reference as the manual (BLAS-34)', () => {
    it('has the pages of the other games’ manuals, in their order', () => {
        const pages = need(pack.catalogue.manual, 'no manual').sections;
        expect(pages.map(p => p.title)).toEqual([
            'Story',
            'Characters',
            'Controls',
            'How to play',
            'Relics',
            'Enemies',
            'Bosses',
            'What opens the way',
            'How it ends',
        ]);
        expect(manualProblems(pack.catalogue)).toEqual([]);
        expect(manualReachProblems(pack.catalogue)).toEqual([]);
    });

    it('has no page on how it ends before the last guard is behind the player', () => {
        const page = need(pack.catalogue.manual?.sections.find(p => p.id === 'endings'), 'no page');
        const isListed = (flags: readonly string[]) =>
            evaluate(need(page.revealWhen, 'always there'), saved(flags));
        expect(isListed(['D09Z01S03_BOSSDEAD'])).toBe('unmet');
        expect(isListed(['D06Z01S25_BOSSDEAD'])).toBe('met');
    });

    it('tells the backstory and how to play from the start', () => {
        for (const id of ['backstory', 'controls', 'how_to_play', 'barriers'])
            expect(shown(id, [])).toEqual(section(id).entries.map(e => e.id));
    });

    it('has every button on both pads, at the same place on each (BLAS-53)', () => {
        const sets = section('controls').entries;
        expect(sets.map(e => e.pad)).toEqual(['xbox', 'ps']);
        /* the same place by the two makers' names for it */
        const SAME: Readonly<Record<string, string>> = {
            A: 'Cross', B: 'Circle', X: 'Square', Y: 'Triangle', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2',
        };
        const [xbox = [], ps] = sets.map(e => (e.rows ?? []).flatMap(r => r.buttons ?? []));
        expect([...xbox].sort()).toEqual(Object.keys(SAME).sort());
        expect(ps).toEqual(xbox.map(b => SAME[b]));
        expect(padProblems(pack.catalogue.reference)).toEqual([]);
    });

    it('shows a relic only once it is held, and says which way each opens (BLAS-54)', () => {
        const relics = section('relics_found').entries;
        const there = (held: readonly string[]) => {
            const now = saved([], { held: [...held] });
            const ctx = createEvaluationContext(pack.catalogue, now);
            return relics.filter(e => evaluate(need(e.when, e.id), now, ctx) === 'met').map(e => e.id);
        };
        expect(there([])).toEqual([]);
        expect(there(['RE07'])).toEqual(['relic_re07']);
        const kept = CARRIED.filter(k => k.kind === 'Relic').flatMap(itemIds);
        expect(relics.map(e => e.icon)).toEqual(kept.map(itemIcon));
        /* by the name the other pages have for it */
        const labels = kept.map(id => pack.catalogue.items.find(i => i.id === id)?.label);
        expect(relics.map(e => e.title.split(':')[0])).toEqual(labels);
        const needed = section('barriers').entries.flatMap(e => e.needs ?? []);
        expect([...needed].sort()).toEqual(kept.filter(id => id !== 'RE02' && id !== 'RE04'));
    });

    it('tells no bar by its colour: Inventory’s aren’t the game’s', () => {
        const words = [...section('controls').entries, ...section('how_to_play').entries]
            .flatMap(textOf)
            .join(' ');
        expect(words).toContain('fervour');
        expect(words).not.toMatch(/\b(red|blue|green|yellow|gold)\b/i);
    });

    it('fits each summary on two lines of a phone', () => {
        const long = MANUAL.flatMap(s => s.entries).filter(e => (e.summary ?? '').length > 110);
        expect(long.map(e => e.id)).toEqual([]);
    });
});

/* a playthrough in the order most take it: the game's own flag for each step, and what opens then */
const PLAYED: ReadonlyArray<readonly [flag: string, ...opens: string[]]> = [
    ['D17Z01_BOSSDEAD', 'part_warden', 'ref_boss_elderbrother'],
    ['DEOSGRACIAS_CUTSCENE_PLAYED', 'part_witness', 'person_deogracias'],
    ['TIRSO_FIRSTCONVERSATION_DONE', 'person_tirso'],
    ['D01Z06S01_BOSSDEAD', 'part_attrition', 'ref_boss_piety'],
    ['ALTASGRACIAS_FIRST_OFFERING', 'person_altasgracias'],
    ['D03Z04S01_BOSSDEAD', 'part_contrition', 'ref_boss_anguish'],
    ['D02Z05S01_BOSSDEAD', 'part_compunction', 'ref_boss_burntface'],
    ['D08Z01S01_BOSSDEAD', 'part_bridge', 'ref_boss_esdras'],
    ['MOONCHILD_FIRSTENCOUNTER_DONE', 'person_jocinero'],
    ['D05Z01S13_BOSSDEAD', 'part_masks', 'ref_boss_blindbaby'],
    ['D09Z01S03_BOSSDEAD', 'ref_boss_quirce'],
    ['D06Z01S25_BOSSDEAD', 'part_legion', 'ref_boss_crisanta'],
    ['D07Z01S02_BOSSDEAD', 'part_throne', 'ref_escribar', 'ref_last_son'],
    ['D07Z01S03_ENDING_A', 'part_climb'],
    ['SANTOS_FIRSTCONVERSATION_DONE', 'part_dawn', 'person_jibrael'],
    ['SANTOS_LAUDES_DEFEATED', 'part_laudes', 'ref_boss_laudes'],
];
const GATED = ['story_so_far', 'people', 'bosses', 'endings'];
const START = ['part_awakening', 'person_penitent'];

describe('the story, the people and the bosses (BLAS-35)', () => {
    it('open one by one, each by the save’s own mark, and never before it', () => {
        const flags: string[] = [];
        let before = new Set(GATED.flatMap(id => shown(id, flags)));
        expect([...before]).toEqual(START);
        for (const [flag, ...opens] of PLAYED) {
            flags.push(flag);
            const now = new Set(GATED.flatMap(id => shown(id, flags)));
            expect([...now].filter(id => !before.has(id)), flag).toEqual(opens);
            before = now;
        }
    });

    it('tell the last fight still once the climb is done, though its own mark was taken back', () => {
        expect(shown('story_so_far', ['D07Z01S03_ENDING_A'])).toContain('part_throne');
    });

    it('open each person met, and nobody else but whom the same talk is with', () => {
        for (const { id, met } of PEOPLE) {
            const entry = section('people').entries.find(e => e.id === `person_${id}`);
            if (met === null || !entry) continue;
            const others = PEOPLE.filter(p => p.met === met).map(p => `person_${p.id}`);
            expect(shown('people', [met]).filter(x => x !== 'person_penitent'), id).toEqual(others);
        }
    });

    it('have an entry for every boss in Missions', () => {
        const told = section('bosses').entries.map(e => e.id);
        expect(BOSSES.filter(b => !told.includes(`ref_${b.id}`))).toEqual([]);
    });

    it('leave an ending the save has no mark of to the player', () => {
        const all = PLAYED.map(([flag]) => flag);
        expect(shown('endings', all)).toEqual(['part_climb']);
        const everything = section('endings').entries.map(e => viewOf('all', e, saved([])));
        expect(new Set(everything)).toEqual(new Set(['shown']));
    });

    it('are "?" with only what’s left to find shown, and missing with only what was found', () => {
        const now = saved([]);
        for (const e of GATED.flatMap(id => section(id).entries)) {
            if (START.includes(e.id)) continue;
            expect([viewOf('found', e, now), viewOf('left', e, now)], e.id).toEqual([
                'withheld',
                'masked',
            ]);
        }
    });

    it('say nothing in the main menu', () => {
        const all = PLAYED.map(([flag]) => flag);
        expect(GATED.flatMap(id => shown(id, all, { mode: 0 }))).toEqual(START);
    });

    it('name nobody still hidden in what is always there', () => {
        const always = [
            ...pack.catalogue.reference.flatMap(s => [s.title, s.badge ?? '', s.intro ?? '']),
            ...MANUAL.flatMap(s => s.entries.filter(e => !e.revealWhen).flatMap(textOf)),
        ].join('\n');
        const hidden = GATED.flatMap(id => section(id).entries).filter(e => e.revealWhen);
        const names = hidden
            .flatMap(e => e.title.split(/[\s,]+/))
            .filter(word => /^\p{Lu}\p{L}{4,}$/u.test(word));
        /* words that name nobody by themselves */
        const plain = ['Wound', 'Three', 'Miracle', 'Silent', 'Sorrow', 'Visage', 'Church', 'Holiness', 'Brotherhood'];
        const told = [...new Set(names)].filter(n => !plain.includes(n) && always.includes(n));
        expect(told).toEqual([]);
    });

    it('count nothing in a heading', () => {
        for (const id of GATED) expect(section(id).badge).toBe('');
    });
});

describe('the fight a boss’s bar is for (BLAS-57)', () => {
    it('is told by the boss’s id, and for a sister by her tomb’s room', () => {
        expect([fightOf('BS12', null), fightOf('BS17', 'D07Z01S02')]).toEqual(['boss_esdras', 'last_son']);
        expect(['D03Z01S03', 'D02Z02S14', 'D08Z03S03'].map(room => fightOf('BS101', room))).toEqual([
            'boss_amanecida1',
            'boss_amanecida2',
            'boss_laudes',
        ]);
        /* a bar nobody here is known by, in a room of somebody who is */
        expect([fightOf('BS101', 'D08Z01S01'), fightOf('BS101', null)]).toEqual([null, null]);
    });

    it('has a page that says how to win it, but for the five sisters', () => {
        const untold = need(MANUAL.find(s => s.id === 'bosses'), 'no page').entries.filter(e => !e.notes);
        expect(untold.map(e => e.id)).toEqual(['ref_boss_amanecida1', 'ref_boss_amanecida2', 'ref_boss_amanecida3', 'ref_boss_amanecida4', 'ref_boss_laudes']);
    });
});

describe('the pictures of the people and bosses (BLAS-36)', () => {
    it('are built for every entry that has one, and for no other', () => {
        const icons = ['people', 'bosses'].flatMap(id =>
            section(id).entries.flatMap(e => e.icon ?? []),
        );
        const built = buildSpriteIcons(new UnityGame(fakePortraits().build()), PORTRAITS);
        expect(built.map(o => (o.kind === 'image' ? o.id : '')).sort()).toEqual([...icons].sort());
    });
});

it('a picture isn’t guessed at when two sprites have its name (BLAS-36)', () => {
    const twice = PORTRAITS.filter(p => p.icon === 'portrait_boss_esdras').map(
        ({ sheet: _sheet, ...rest }) => rest,
    );
    expect(() => buildSpriteIcons(new UnityGame(fakePortraits().build()), twice)).toThrow(
        'more than one sprite',
    );
});
