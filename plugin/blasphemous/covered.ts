import type { Condition } from '@mabelguide/sdk';
import { need } from '../unity/need.js';
import { ARENAS, BOSSES } from './bosses.js';
import { CHERUBS } from './cherubs.js';
import { bitOf, PLACES, setBits, type Place } from './explored.js';
import { GATES } from './gates.js';
import { CARRIED, itemIds } from './items.js';
import { STANDS } from './people.js';
import { QUEST } from './quest-marks.js';
import { SHRINES } from './shrines.js';

/*
 * What the map keeps to itself: a bit for every place of the game's map the player isn't known to
 * have been to, for every thing they aren't known to have found, and for every place where nobody is
 * known to be standing; and for every boss not known to be beaten, whom Missions then doesn't name; and
 * for a few marks of people's errands, until they are set. It is set while neither can be
 * read, unlike what is explored (explored.ts), so that a hidden place never shows for want of a
 * record: the map holds one back until its bit is clear.
 */

export const COVERED_SET = 'covered';

const THINGS: ReadonlyMap<string, number> = new Map(
    [...CARRIED.flatMap(itemIds), ...CHERUBS, ...STANDS.map(s => s.id), ...SHRINES.map(s => s.id), ...GATES.map(g => g.id), ...ARENAS.map(a => a.id), ...BOSSES.map(b => b.id), QUEST.key.id, QUEST.cave.id, QUEST.tree.id].map(
        (id, i) => [id, PLACES + i],
    ),
);
const BITS = PLACES + THINGS.size;

const bit = (n: number): Condition => ({
    bit: { set: COVERED_SET, index: n >> 3, mask: 1 << (n & 7) },
});

export const isPlaceCovered = (place: Place): Condition => bit(bitOf(place));

export const isThingCovered = (id: string): Condition =>
    bit(need(THINGS.get(id), () => `${id} is hidden, and nothing records finding it`));

export function coveredSet(explored: readonly Place[], found: readonly string[]): number[] {
    const seen = explored.map(bitOf);
    const things = found.flatMap(id => THINGS.get(id) ?? []);
    return setBits(BITS, [...seen, ...things]).map(byte => byte ^ 0xff);
}
