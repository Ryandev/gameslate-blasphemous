import type { Catalogue, CollectibleSet } from '@mabelguide/sdk';
import { localList } from './items.js';

/** The Children of Moonlight, by the pin ids `cherub_01` and on (rooms.ts). */

/* as the game counts them when it frees one */
const HOW_MANY = 38;
const SET = 'cherubs';

export const CHERUBS: readonly string[] = Array.from(
    { length: HOW_MANY },
    (_, i) => `cherub_${String(i + 1).padStart(2, '0')}`,
);

export const CHERUB_COUNTER = {
    id: SET,
    label: 'Children of Moonlight',
    max: HOW_MANY,
} satisfies Catalogue['counters'][number];

export const CHERUB_SET: CollectibleSet = {
    id: SET,
    title: 'Children of Moonlight',
    noun: 'Child of Moonlight',
    counter: SET,
    localSource: localList(SET),
};
