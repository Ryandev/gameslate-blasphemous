import type { Catalogue } from '@mabelguide/sdk';
import { CHERUB_COUNTER } from './cherubs.js';

/** How the player is doing (vitals.ts): the two bars, and what the game counts beside them. */

type Counters = Catalogue['counters'];

/* none of it is a find: a nought is shown too, at every spoiler level */
const always = (id: string) => ({ revealWhen: { counter: id, gte: 0 } });

export const VITAL_COUNTERS: Counters = [
    { id: 'health', label: 'Health', role: 'health', max: 'healthMax' },
    { id: 'healthMax', label: 'Full health', amount: true },
    { id: 'fervour', label: 'Fervour', role: 'magic', max: 'fervourMax' },
    { id: 'fervourMax', label: 'Full fervour', amount: true },
    { id: 'flasks', label: 'Bile Flasks', max: 'flasksMax', amount: true, ...always('flasks') },
    { id: 'flasksMax', label: 'Bile Flasks, full', amount: true },
    { id: 'tears', label: 'Tears of Atonement', amount: true, ...always('tears') },
    { id: 'guilt', label: 'Guilt', amount: true, ...always('guilt') },
];

/** At the head of Inventory, under the bars, with the Children of Moonlight, whose list opens there. */
export const VITAL_LAYOUT: Catalogue['inventoryLayouts'][number] = {
    kind: 'counters',
    id: 'vitals',
    title: 'The Penitent One',
    counters: ['tears', 'flasks', 'guilt', CHERUB_COUNTER.id],
    /* the one of them that is there whenever any is */
    ...always('flasks'),
};
