import type { Catalogue } from '@gameslate/sdk';

/** How the player is doing (vitals.ts): the two bars, and what the game counts beside them. */

type Counters = Catalogue['counters'];

export const VITAL_COUNTERS: Counters = [
    { id: 'health', label: 'Health', role: 'health', max: 'healthMax' },
    { id: 'healthMax', label: 'Full health', amount: true },
    { id: 'fervour', label: 'Fervour', role: 'magic', max: 'fervourMax' },
    { id: 'fervourMax', label: 'Full fervour', amount: true },
    { id: 'flasks', label: 'Bile Flasks', max: 'flasksMax', amount: true },
    { id: 'flasksMax', label: 'Bile Flasks, full', amount: true },
    { id: 'tears', label: 'Tears of Atonement', amount: true },
    { id: 'guilt', label: 'Guilt', amount: true },
];

/** At the head of Inventory, under the bars. */
export const COUNTER_ROW: NonNullable<Catalogue['counterRow']> = [
    { kind: 'count', counter: 'tears' },
    { kind: 'count', counter: 'flasks' },
    { kind: 'count', counter: 'guilt' },
];
