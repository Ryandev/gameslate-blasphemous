import type { Catalogue } from '@mabelguide/sdk';
import { need } from '../unity/need.js';
import { isReached } from './areas.js';
import { arenaOf, BOSSES, foughtFlag, type Boss } from './bosses.js';
import { isThingCovered } from './covered.js';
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
    note: 'Nobody needs these beaten to reach the end. Each is told of once you have been in its region, and gets its name once you have beaten it.',
};

/* the region each fight off the main way is in, and how a title says it */
const REGIONS: ReadonlyMap<string, readonly [zone: string, title: string]> = new Map([
    ['boss_isidora', ['D01Z02', 'A boss in Albero']],
    ['boss_sierpes', ['D20Z02', 'A boss in Mourning and Havoc']],
    ['boss_amanecida1', ['D03Z01', 'A boss in the Mountains of the Endless Dusk']],
    ['boss_amanecida2', ['D02Z02', 'A boss in the Graveyard of the Peaks']],
    ['boss_amanecida3', ['D04Z01', 'A boss in the Patio of the Silent Steps']],
    ['boss_amanecida4', ['D09Z01', 'A boss in the Wall of the Holy Prohibitions']],
    ['boss_laudes', ['D08Z03', 'A boss in the Hall of the Dawning']],
]);

type Mission = Catalogue['missions'][number];

const common = ({ id }: Boss) => ({
    where: need(PLACES.get(id), () => `no place is told for ${id}`),
    pins: [{ pinId: OPENED_AT.get(id) ?? arenaOf(`arena_${id}`).id, locationId: LOCATION_ID }],
    done: { flag: id },
});

/* Built, this row has the boss's own name for a title, whatever is held back: it says who waits, so it opens
 * as the boss's page in Reference does, in the fight: the app holds back a page whose name another row still hides. Those of the main way aren't listed in Missions: the app shows the walkthrough
 * in their place. */
const named = (boss: Boss, i: number): Mission => ({
    ...common(boss),
    id: boss.id,
    title: `Boss ${i + 1}`,
    group: boss.isMain ? 'main' : 'side',
    section: boss.isMain ? 'Bosses' : OFF_THE_WAY,
    ...(boss.isMain ? {} : { when: { not: isThingCovered(boss.id) } }),
    revealWhen: { any: [{ flag: foughtFlag(boss.id) }, { flag: boss.id }] },
});

/* In its place until then, as what a boss needs helps nobody who has beaten it: no name, and no label of
 * the build's. By the covered bit, which is there while nothing can be read, so that one of the two always is. */
function unnamed(boss: Boss): Mission {
    const [zone, title] = need(REGIONS.get(boss.id), () => `no region is told for ${boss.id}`);
    const needsText = NEEDS.get(boss.id);
    return {
        ...common(boss),
        id: `fight_${boss.id}`,
        title,
        group: 'side',
        section: OFF_THE_WAY,
        ...(needsText === undefined ? {} : { needsText }),
        when: isThingCovered(boss.id),
        revealWhen: isReached(zone),
    };
}

export const BOSS_MISSIONS: Catalogue['missions'] = BOSSES.flatMap((boss, i) =>
    boss.isMain ? [named(boss, i)] : [unnamed(boss), named(boss, i)],
);
