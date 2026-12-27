import type { Condition, Manual, ReferenceEntry, ReferenceSection } from '@gameslate/sdk';
import { need } from '../unity/need.js';
import { ARENAS, BOSSES, foughtFlag } from './bosses.js';
import {
    BACKSTORY,
    BARRIERS,
    BOSS_TEXT,
    BUTTONS,
    HOW_TO,
    LAST_BOSSES,
    PEOPLE_TEXT,
    RELIC_TEXT,
    STORY_TEXT,
    type BossText,
    type ManualText,
} from './manual-text.js';
import { ENEMY_LIST } from './enemy-list.js';
import { foundFlag } from './found-flag.js';
import { itemIcon } from './items.js';
import { LOGO_ICON_ID } from './logo.js';
import { metFlag, PEOPLE } from './people.js';
import { portraitOf } from './portraits.js';
import { PAST_THE_LAST_GUARD, STORY } from './story.js';

/*
 * Reference as the game's manual would read (manual-text.ts has the words): each part of the
 * story, person and boss opens by what the save says, and by nothing else. An ending the save has
 * no mark of never opens by itself: the player reveals it.
 */

const BEATEN = (term: string): Condition => ({ flag: `boss_${term}` });
const NOTHING_SAYS = (id: string): Condition => ({ flag: `untold_${id}` });
const LAST: Condition = { any: [{ flag: STORY.last.id }, { flag: STORY.climb.id }] };

/** When each part of the story may be told, in the order most players come to them; null: from the start. */
export const STORY_REACH: ReadonlyArray<readonly [keyof typeof STORY_TEXT, Condition | null]> = [
    ['awakening', null],
    ['warden', BEATEN('elderbrother')],
    ['witness', { flag: STORY.witness.id }],
    ['attrition', BEATEN('piety')],
    ['contrition', BEATEN('anguish')],
    ['compunction', BEATEN('burntface')],
    ['bridge', BEATEN('esdras')],
    ['masks', { any: ['bejeweled', 'blindbaby', 'quirce'].map(BEATEN) }],
    ['legion', BEATEN('crisanta')],
    ['throne', LAST],
    ['miriam', { flag: metFlag('miriam') }],
    ['visage', { flag: metFlag('fourth_visage') }],
    ['dawn', { flag: metFlag('jibrael') }],
    ['laudes', BEATEN('laudes')],
];

/** The endings, of which the save has a mark for one. */
const ENDINGS: ReadonlyArray<readonly [keyof typeof STORY_TEXT, Condition]> = [
    ['climb', { flag: STORY.climb.id }],
    ['sink', NOTHING_SAYS('sink')],
    ['wills', NOTHING_SAYS('wills')],
];

/* the people the save keeps no mark of talking to, by the point of the story they come in at */
const COMES_IN: Readonly<Partial<Record<keyof typeof PEOPLE_TEXT, string>>> = {
    deogracias: STORY.witness.id,
    altasgracias: STORY.offering.id,
    jocinero: STORY.moonchild.id,
};

function metWhen(id: keyof typeof PEOPLE_TEXT): Condition | null {
    if (id === 'penitent') return null;
    const person = need(PEOPLE.find(p => p.id === id), () => `nobody is ${id}`);
    const flag = person.met === null ? COMES_IN[id] : metFlag(id);
    return { flag: need(flag, () => `nothing says that ${id} was met`) };
}

const told = (id: string, { title, summary, notes }: ManualText, when: Condition | null): ReferenceEntry => ({
    id,
    title,
    summary,
    ...(notes.length > 0 ? { notes: [...notes] } : {}),
    ...(when === null ? {} : { revealWhen: when }),
});

const isPerson = (id: string): id is keyof typeof PEOPLE_TEXT => id in PEOPLE_TEXT;
export const isBoss = (id: string): id is keyof typeof BOSS_TEXT => id in BOSS_TEXT;

/** The name of whoever the game knows by this id in a fight; null where it doesn't say which. */
export function bossOfKind(kind: string): string | null {
    const id = BOSSES.find(b => b.kind === kind)?.id;
    if (id !== undefined && isBoss(id)) return BOSS_TEXT[id].title;
    return LAST_BOSSES.find(b => b.kind === kind)?.title ?? null;
}

/** The fight a boss of this id in this room is; null for a boss of no fight we know. */
export function fightOf(kind: string, room: string | null): string | null {
    const known = [...BOSSES, ...LAST_BOSSES].find(b => b.kind === kind);
    if (known) return known.id;
    /* the sisters share an id, and each has a room of her own */
    return ARENAS.find(a => a.room === room && a.boss.kind === null)?.boss.id ?? null;
}

/* It opens with the fight: that is when it helps. */
const bossEntry = (id: string, { title, summary, where, notes }: BossText, beaten: Condition): ReferenceEntry => ({
    id: `ref_${id}`,
    title,
    summary,
    where,
    ...(notes ? { notes: [...notes] } : {}),
    revealWhen: { any: [{ flag: foughtFlag(id) }, beaten] },
    done: beaten,
});

const PADS = [
    { pad: 'xbox', title: 'Xbox pad' },
    { pad: 'ps', title: 'PlayStation pad' },
] as const;

export const MANUAL: readonly ReferenceSection[] = [
    {
        id: 'backstory',
        title: 'Backstory',
        entries: Object.entries(BACKSTORY).map(([id, text]) => told(`backstory_${id}`, text, null)),
    },
    {
        id: 'story_so_far',
        title: 'The Story So Far',
        badge: '',
        intro: 'Each part opens once your save has reached it.',
        entries: STORY_REACH.map(([id, when]) => told(`part_${id}`, STORY_TEXT[id], when)),
    },
    {
        id: 'people',
        title: 'People',
        badge: '',
        intro: 'Each is here once you have met them.',
        entries: Object.keys(PEOPLE_TEXT)
            .filter(isPerson)
            .map(id => ({
                ...told(`person_${id}`, PEOPLE_TEXT[id], metWhen(id)),
                icon: portraitOf(id),
            })),
    },
    {
        id: 'bosses',
        title: 'Bosses',
        badge: '',
        intro: 'Who they are, and how to beat them. One you haven’t fought yet stays hidden, unless you have chosen to see everything.',
        entries: [
            ...BOSSES.map(({ id }) => {
                const text = need(isBoss(id) ? BOSS_TEXT[id] : undefined, () => `nothing is told of ${id}`);
                return { ...bossEntry(id, text, { flag: id }), icon: portraitOf(id) };
            }),
            ...LAST_BOSSES.map(({ id, ...text }) => bossEntry(id, text, LAST)),
        ],
    },
    {
        id: 'controls',
        title: 'Controls',
        badge: '',
        intro: 'The left stick walks. These are the buttons as the game sets them.',
        /* an entry with a pad of its own is a set the page switches to */
        entries: PADS.map(({ pad, title }) => ({
            id: `pad_${pad}`,
            title,
            pad,
            rows: BUTTONS.map(({ label, detail, [pad]: button }) => ({ label, detail, buttons: [button] })),
        })),
    },
    {
        id: 'how_to_play',
        title: 'How to Play',
        badge: '',
        entries: HOW_TO.map(({ id, title, summary, notes }) => ({
            id: `how_${id}`,
            title,
            summary,
            ...(notes ? { notes: [...notes] } : {}),
        })),
    },
    {
        id: 'relics_found',
        title: 'Relics',
        badge: '',
        intro: 'What each relic you have found does, while you wear it. You can wear three.',
        entries: Object.entries(RELIC_TEXT).map(([id, text]) => ({
            id: `relic_${id.toLowerCase()}`,
            ...text,
            icon: itemIcon(id),
            when: { has: id },
            done: { has: id },
            /* it names the item, so it is held back just as the item's name is */
            revealWhen: { flag: foundFlag(id) },
        })),
    },
    {
        id: 'barriers',
        title: 'What opens the way',
        badge: '',
        intro: 'A relic works only while you wear it. Once you have found the one a way needs, it says so here.',
        entries: BARRIERS.map(({ id, title, summary, notes, relic, needsText }) => ({
            id: `way_${id}`,
            title,
            summary,
            ...(notes ? { notes: [...notes] } : {}),
            ...(relic ? { needs: [relic] } : {}),
            ...(needsText ? { needsText } : {}),
        })),
    },
    {
        id: 'endings',
        title: 'How It Ends',
        badge: '',
        intro: 'GameSlate can tell only one of the endings from your save. The others are yours to reveal.',
        entries: ENDINGS.map(([id, when]) => told(`part_${id}`, STORY_TEXT[id], when)),
    },
];

/** Reference as the game's manual, page by page, in the order of the other games' (BLAS-34). */
export const MANUAL_PAGES: Manual = {
    logo: LOGO_ICON_ID,
    sections: [
        { id: 'story', title: 'Story', kind: 'story', ref: 'backstory', soFar: 'story_so_far' },
        { id: 'characters', title: 'Characters', kind: 'people', ref: 'people' },
        { id: 'controls', title: 'Controls', kind: 'controls', ref: 'controls' },
        /* folded cards: this kind must name a pad, and draws none when no row here has a button */
        { id: 'how_to_play', title: 'How to play', kind: 'controls', pad: 'xbox', ref: 'how_to_play' },
        { id: 'relics', title: 'Relics', kind: 'items', ref: 'relics_found' },
        { id: 'enemies', title: 'Enemies', kind: 'bestiary', ref: ENEMY_LIST.reference.id },
        { id: 'bosses', title: 'Bosses', kind: 'items', ref: 'bosses' },
        { id: 'ways', title: 'What opens the way', kind: 'obstacles', ref: 'barriers' },
        { id: 'endings', title: 'How it ends', kind: 'items', ref: 'endings', revealWhen: PAST_THE_LAST_GUARD },
    ],
};
