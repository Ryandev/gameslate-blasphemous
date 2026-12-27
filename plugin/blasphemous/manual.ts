import type { Condition, ReferenceEntry, ReferenceSection } from '@gameslate/sdk';
import { need } from '../unity/need.js';
import { BOSSES } from './bosses.js';
import {
    BACKSTORY,
    BOSS_TEXT,
    HOW_TO,
    LAST_BOSSES,
    PEOPLE_TEXT,
    STORY_TEXT,
    type BossText,
    type ManualText,
} from './manual-text.js';
import { metFlag, PEOPLE } from './people.js';
import { portraitOf } from './portraits.js';
import { STORY } from './story.js';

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
    ['climb', { flag: STORY.climb.id }],
    ['sink', NOTHING_SAYS('sink')],
    ['wills', NOTHING_SAYS('wills')],
    ['miriam', { flag: metFlag('miriam') }],
    ['visage', { flag: metFlag('fourth_visage') }],
    ['dawn', { flag: metFlag('jibrael') }],
    ['laudes', BEATEN('laudes')],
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

const bossEntry = (id: string, { title, summary, where }: BossText, when: Condition): ReferenceEntry => ({
    id: `ref_${id}`,
    title,
    summary,
    where,
    revealWhen: when,
    done: when,
});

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
        intro: 'Each part opens once your save has reached it. GameSlate can’t tell when you have seen some of the endings: those are yours to reveal.',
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
        intro: 'Each is here once you have beaten them.',
        entries: [
            ...BOSSES.map(({ id }) => {
                const text = need(isBoss(id) ? BOSS_TEXT[id] : undefined, () => `nothing is told of ${id}`);
                return { ...bossEntry(id, text, { flag: id }), icon: portraitOf(id) };
            }),
            ...LAST_BOSSES.map(({ id, ...text }) => bossEntry(id, text, LAST)),
        ],
    },
    {
        id: 'how_to_play',
        title: 'How to Play',
        entries: HOW_TO.map(({ id, title, summary, rows, notes }) => ({
            id: `how_${id}`,
            title,
            summary,
            ...(rows ? { rows: rows.map(row => ({ ...row })) } : {}),
            ...(notes ? { notes: [...notes] } : {}),
        })),
    },
];
