import type { Catalogue, CollectibleSet } from '@gameslate/sdk';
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

export const CHERUB_MISSION: Catalogue['missions'][number] = {
    id: 'free_cherubs',
    title: 'Free the Children of Moonlight',
    group: 'side',
    section: 'Children of Moonlight',
    done: { counter: SET, gte: HOW_MANY },
    /* the first one freed names them */
    revealWhen: { counter: SET, gte: 1 },
    progress: { counter: SET, target: HOW_MANY },
};
