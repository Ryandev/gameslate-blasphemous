import { guard, type Condition } from '@mabelguide/sdk';
import { setBits } from './explored.js';

/* The regions of the game's map, by its own number for each: Reference's enemies are chosen by them. The
 * names on the maps are read from the player's files; files.test.ts holds these against those. */
export const AREAS: ReadonlyArray<{ readonly zone: string; readonly name: string }> = (
    [
        ['D17Z01', 'Brotherhood of the Silent Sorrow'],
        ['D01Z01', 'The Holy Line'],
        ['D01Z02', 'Albero'],
        ['D01Z03', 'Wasteland of the Buried Churches'],
        ['D01Z04', 'Mercy Dreams'],
        ['D01Z05', 'Desecrated Cistern'],
        ['D01Z06', 'Petrous'],
        ['D02Z01', 'Where Olive Trees Wither'],
        ['D02Z02', 'Graveyard of the Peaks'],
        ['D02Z03', 'Convent of Our Lady of the Charred Visage'],
        ['D03Z01', 'Mountains of the Endless Dusk'],
        ['D03Z02', 'Jondo'],
        ['D03Z03', 'Grievance Ascends'],
        ['D20Z01', 'Echoes of Salt'],
        ['D20Z02', 'Mourning and Havoc'],
        ['D20Z03', 'The Resting Place of the Sister'],
        ['D08Z01', 'Bridge of the Three Calvaries'],
        ['D08Z02', 'Ferrous Tree'],
        ['D08Z03', 'Hall of the Dawning'],
        ['D04Z01', 'Patio of the Silent Steps'],
        ['D04Z02', 'Mother of Mothers'],
        ['D04Z03', 'Knot of the Three Words'],
        ['D04Z04', 'All the Tears of the Sea'],
        ['D05Z01', 'Library of the Negated Words'],
        ['D05Z02', 'The Sleeping Canvases'],
        ['D09Z01', 'Wall of the Holy Prohibitions'],
        ['D06Z01', 'Archcathedral Rooftops'],
        ['D07Z01', 'Deambulatory of His Holiness'],
    ] as const
).map(([zone, name]) => ({ zone, name }));

/** A region as the filter knows it. */
export const areaId = (zone: string): string => zone.toLowerCase();

/* a bit for each region, by its place in the list: set once the game's own map shows a cell of it */
export const REACHED_SET = 'reached';

export function reachedSet(zones: Iterable<string>): number[] {
    const reached = new Set(zones);
    return setBits(
        AREAS.length,
        AREAS.flatMap(({ zone }, i) => (reached.has(zone) ? [i] : [])),
    );
}

export function isReached(zone: string): Condition {
    const bit = AREAS.findIndex(a => a.zone === zone);
    guard(bit >= 0, () => `no region ${zone}`);
    return { bit: { set: REACHED_SET, index: bit >> 3, mask: 1 << (bit & 7) } };
}

/** A region as a place of its own in the registry's manifest, which says when it was reached: the whole map names
 * a region by it from then on. */
export const regionPlaceId = (zone: string): string => `region_${zone.toLowerCase()}`;

/** The file that says where each enemy is, and the filter a region chooses them by. */
export const ENEMY_NOTES = 'enemies';
export const AREA_FILTER = 'area';
