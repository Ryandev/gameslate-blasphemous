import type { Catalogue } from '@gameslate/sdk';
import { need } from '../unity/need.js';
import { BOSSES } from './bosses.js';
import { BOSS_TEXT } from './manual-text.js';

/*
 * The bosses as Missions lists them, apart from bosses.ts: the map builder reads that one, and a word
 * changed here would have every player asked to build the maps again for nothing.
 */

const PLACES: ReadonlyMap<string, string> = new Map(
    Object.entries(BOSS_TEXT).map(([id, { where }]) => [id, where]),
);

/* those of the main way aren't listed in Missions: the app shows the walkthrough in their place */
export const BOSS_MISSIONS: Catalogue['missions'] = BOSSES.map(({ id, isMain }, i) => ({
    id,
    title: `Boss ${i + 1}`,
    group: isMain ? ('main' as const) : ('side' as const),
    where: need(PLACES.get(id), () => `no place is told for ${id}`),
    section: isMain ? 'Bosses' : 'Other bosses',
    done: { flag: id },
    /* its name would say who waits */
    revealWhen: { flag: id },
}));
