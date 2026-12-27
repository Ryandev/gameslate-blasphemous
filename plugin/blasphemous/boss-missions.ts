import type { Catalogue } from '@gameslate/sdk';
import { need } from '../unity/need.js';
import { arenaOf, BOSSES } from './bosses.js';
import { LOCATION_ID } from './game-id.js';
import { BOSS_TEXT } from './manual-text.js';
import { standOf } from './people.js';

/*
 * The bosses as Missions lists them, apart from bosses.ts: the map builder reads that one, and a word
 * changed here would have every player asked to build the maps again for nothing.
 */

const PLACES: ReadonlyMap<string, string> = new Map(
    Object.entries(BOSS_TEXT).map(([id, { where }]) => [id, where]),
);

/* what the fight asks for first, where it asks for something */
const SECOND_PILGRIMAGE = 'A second pilgrimage, and the horn played for this tomb';
const NEEDS: ReadonlyMap<string, string> = new Map([
    ['boss_isidora', 'Thirty bones handed over at the Ossuary'],
    ...[1, 2, 3, 4].map((n): [string, string] => [`boss_amanecida${n}`, SECOND_PILGRIMAGE]),
    ['boss_laudes', 'A second pilgrimage, and the fights at all four tombs won'],
]);
/* no door on the map leads straight to this one: the pin is of the place that opens it */
const OPENED_AT: ReadonlyMap<string, string> = new Map([['boss_isidora', standOf('undertaker_D01BZ06S01').id]]);

const OFF_THE_WAY = 'Other bosses';
export const BOSS_SECTION = {
    section: OFF_THE_WAY,
    note: 'Nobody needs these beaten to reach the end. Each gets its name once you have beaten it.',
};

/* those of the main way aren't listed in Missions: the app shows the walkthrough in their place */
export const BOSS_MISSIONS: Catalogue['missions'] = BOSSES.map(({ id, isMain }, i) => ({
    id,
    title: `Boss ${i + 1}`,
    group: isMain ? ('main' as const) : ('side' as const),
    where: need(PLACES.get(id), () => `no place is told for ${id}`),
    section: isMain ? 'Bosses' : OFF_THE_WAY,
    ...(NEEDS.has(id) ? { needsText: NEEDS.get(id) } : {}),
    pins: [{ pinId: OPENED_AT.get(id) ?? arenaOf(`arena_${id}`).id, locationId: LOCATION_ID }],
    done: { flag: id },
    /* its name would say who waits */
    revealWhen: { flag: id },
}));
