import type { Catalogue, CollectibleSet } from '@mabelguide/sdk';
import { foundFlag } from './found-flag.js';
import type { ItemKind } from './names.js';

/*
 * What the player carries, by the game's own item ids. Their names and pictures are the game's, so
 * they are built from the player's files (lists.ts): here an item is its kind and its number.
 */

export interface Carried {
    readonly kind: ItemKind;
    /** what each id of the kind starts with */
    readonly prefix: string;
    /** the id of its counter, its grid and its checklist */
    readonly id: string;
    readonly title: string;
    readonly noun: string;
    readonly numbers: readonly number[];
    /** whether the game never takes one away, so that all of them can be held at once */
    readonly isKept: boolean;
}

const upTo = (first: number, last: number): number[] =>
    Array.from({ length: last - first + 1 }, (_, i) => first + i);

/* the numbers the game has an item for (its `Inventory/<kind>/` prefabs; files.test.ts holds it) */
export const CARRIED: readonly Carried[] = [
    {
        kind: 'Relic',
        prefix: 'RE',
        id: 'relics',
        title: 'Relics',
        noun: 'Relic',
        numbers: [...upTo(1, 5), 7, 10],
        isKept: true,
    },
    {
        kind: 'RosaryBead',
        prefix: 'RB',
        id: 'beads',
        title: 'Rosary Beads',
        noun: 'Rosary Bead',
        numbers: [
            ...upTo(1, 22),
            ...upTo(24, 26),
            28,
            ...upTo(30, 42),
            ...upTo(101, 108),
            ...upTo(201, 204),
            301,
        ],
        /* one bead is given up for the next */
        isKept: false,
    },
    {
        kind: 'Prayer',
        prefix: 'PR',
        id: 'prayers',
        title: 'Prayers',
        noun: 'Prayer',
        numbers: [1, ...upTo(3, 5), ...upTo(7, 12), ...upTo(14, 16), 101, ...upTo(201, 203)],
        isKept: true,
    },
    {
        kind: 'Sword',
        prefix: 'HE',
        id: 'hearts',
        title: 'Mea Culpa Hearts',
        noun: 'Mea Culpa Heart',
        numbers: [...upTo(1, 7), 10, 11, 101, 201],
        isKept: true,
    },
    {
        kind: 'CollectibleItem',
        prefix: 'CO',
        id: 'bones',
        title: 'Bones',
        noun: 'Bone',
        numbers: upTo(1, 44),
        isKept: true,
    },
    {
        kind: 'QuestItem',
        prefix: 'QI',
        id: 'questItems',
        title: 'Quest Items',
        noun: 'Quest Item',
        numbers: [
            ...upTo(1, 4),
            ...upTo(6, 8),
            ...upTo(10, 14),
            19,
            20,
            ...upTo(31, 35),
            ...upTo(37, 41),
            ...upTo(44, 72),
            ...upTo(75, 81),
            ...upTo(101, 110),
            ...upTo(201, 204),
            301,
        ],
        isKept: false,
    },
];

export const itemIds = ({ prefix, numbers }: Carried): string[] =>
    numbers.map(n => `${prefix}${String(n).padStart(2, '0')}`);

const KNOWN: ReadonlySet<string> = new Set(CARRIED.flatMap(itemIds));
/** Whether the catalogue has the item: a mod's own is left out. */
export const isKnownItem = (id: string): boolean => KNOWN.has(id);

/** How many of each kind are among `held`. */
export const heldCounts = (held: readonly string[]): Record<string, number> =>
    Object.fromEntries(
        CARRIED.map(({ id, prefix }) => [id, held.filter(item => item.startsWith(prefix)).length]),
    );

/** Its picture, built from the player's files (an asset's id is in lower case). */
export const itemIcon = (id: string): string => `item_${id.toLowerCase()}`;

/** The file of names and places the extractor writes, a list for each checklist. */
export const LISTS = 'lists';
export const localList = (set: string): CollectibleSet['localSource'] => ({
    file: `notes/${LISTS}.json`,
    key: set,
});

export const CARRIED_ITEMS: Catalogue['items'] = CARRIED.flatMap(kind =>
    itemIds(kind).map((id, i) => ({
        id,
        label: `${kind.noun} ${kind.numbers[i] ?? ''}`,
        icon: itemIcon(id),
        category: kind.id,
        /* one given away was seen, when the game marks it (found.ts) */
        revealWhen: { flag: foundFlag(id) },
    })),
);

/** What a tapped picture says: an item's name is in its checklist only. */
export const ITEM_GUIDE: NonNullable<Catalogue['itemGuide']> = CARRIED.flatMap(kind =>
    itemIds(kind).map((id, i) => ({
        id: `about_${id}`,
        title: `${kind.noun} ${kind.numbers[i] ?? ''}`,
        item: id,
        summary: `Tap ${kind.title} at the top for its name.`,
    })),
);

export const CARRIED_COUNTERS: Catalogue['counters'] = CARRIED.map(({ id, title, ...kind }) => ({
    id,
    label: title,
    ...(kind.isKept ? { max: kind.numbers.length } : {}),
}));

export const CARRIED_SETS: CollectibleSet[] = CARRIED.map(({ id, title, noun }) => ({
    id,
    title,
    noun,
    counter: id,
    localSource: localList(id),
}));

const COLUMNS = 8;
export const CARRIED_LAYOUTS: Catalogue['inventoryLayouts'] = [
    { kind: 'counters', id: 'carried', title: 'Carried', counters: CARRIED.map(c => c.id) },
    ...CARRIED.map(kind => ({
        kind: 'slotGrid' as const,
        id: `grid_${kind.id}`,
        title: kind.title,
        columns: COLUMNS,
        slots: itemIds(kind),
    })),
];
