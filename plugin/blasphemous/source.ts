import type { GameState, Position3D } from '@gameslate/sdk';
import type { GameMemory, GamePlugin } from '@gameslate/sdk/plugin';
import { finished, Steady } from '../unity/steady.js';
import { CELL_HEIGHT, zoneOf } from './cell-map.js';
import { BOSSES } from './bosses.js';
import { CHERUB_COUNTER, CHERUBS } from './cherubs.js';
import { EXPLORED_SET, exploredSet } from './explored.js';
import { Finds, FOUND_QUERY, type Found } from './found.js';
import { heldCounts, isKnownItem } from './items.js';
import { LOCATION_ID, zoneNumber } from './map.js';
import { GAME_ID } from './pack.js';
import { foundFlag, toWorld } from './pins.js';
import { PLACE_QUERY, RunningGame, type LiveMap, type Place } from './running.js';
import { placeOnMap } from './slots.js';
import { Vitals, VITALS_QUERY, type VitalsNow } from './vitals.js';

/*
 * Follows the running game (running.ts, found.ts, vitals.ts). While it can't be read, whether it is still starting or
 * its Mono is one GameSlate doesn't know, the map still opens and claims nothing.
 */

const EAST = 90;
const WEST = 270;
/* further than this from its room's cells, the player isn't in that room: one of the two changed
 * first, on the way through a door */
const REACH = CELL_HEIGHT;

const NOTHING_READ = {
    phase: 'in_stage',
    locationId: LOCATION_ID,
    position: null,
    objectives: {},
    flags: {},
} as const;

export function positionOf(place: Place | null, map: LiveMap | null): Position3D | null {
    const { player, room } = place ?? { player: null, room: null };
    const slots = room === null ? undefined : map?.slots.get(room);
    if (!player || room === null || !slots) return null;
    const { at, off } = placeOnMap(slots, player.at);
    if (off > REACH) return null;
    const [x, y, z] = toWorld(at);
    return {
        x,
        y,
        z,
        headingDeg: player.facesLeft ? WEST : EAST,
        roomId: zoneNumber(zoneOf(room)),
    };
}

/* What the save says, as the app's lists and pins ask for it. In play, a Child of Moonlight still
 * captive and a boss not beaten are said to be so; in the menu nothing is said to be missing. */
export function stateOf(found: Found): Pick<GameState, 'flags' | 'counters' | 'inventory'> {
    const pins = Object.fromEntries(found.pins.map(id => [foundFlag(id), true]));
    if (!found.isPlaying) return { flags: pins };
    const held = found.held.filter(isKnownItem);
    const freed = new Set(found.pins);
    return {
        flags: {
            ...pins,
            ...Object.fromEntries(CHERUBS.map(id => [foundFlag(id), freed.has(id)])),
            ...Object.fromEntries(BOSSES.map(({ id }) => [id, found.beaten.includes(id)])),
        },
        counters: {
            ...heldCounts(held),
            [CHERUB_COUNTER.id]: CHERUBS.filter(id => freed.has(id)).length,
        },
        inventory: held,
    };
}

/* The place and the map, then the finds and the vitals: a lookup a poll, each part's own, so that one
 * that can't be read leaves the others. The core says in the plugin's log what a lookup waits for,
 * or why it is refused. */
function reader(memory: GameMemory): () => Omit<GameState, 'provenance'> {
    let place: Steady<Place> | null = null;
    let map: Steady<LiveMap> | null = null;
    let finds: Steady<Found> | null = null;
    let vitals: Steady<VitalsNow> | null = null;
    return () => {
        if (!place || !map) {
            const classes = memory.mono?.find(PLACE_QUERY);
            if (classes?.kind !== 'found') return NOTHING_READ;
            const game = new RunningGame(memory, classes);
            place = new Steady("the player's place", memory, () => finished(game.place()));
            map = new Steady('the map', memory, () => game.map());
            /* the lookup was this poll's work */
            return NOTHING_READ;
        }
        let isLookedUp = false;
        if (!finds) {
            const classes = memory.mono?.find(FOUND_QUERY);
            if (classes?.kind === 'found') {
                isLookedUp = true;
                const found = new Finds(memory, classes);
                finds = new Steady('what was found', memory, () => found.read());
            }
        }
        /* asked for too while the finds are waited for or refused */
        if (!vitals && !isLookedUp) {
            const classes = memory.mono?.find(VITALS_QUERY);
            if (classes?.kind === 'found') {
                const player = new Vitals(memory, classes);
                vitals = new Steady("the player's vitals", memory, () => finished(player.read()));
            }
        }
        const live = map.read();
        const now = vitals?.read();
        const found = finds?.read();
        const { counters, ...save } = found ? stateOf(found) : { flags: {} };
        return {
            ...NOTHING_READ,
            position: positionOf(place.read(), live),
            ...save,
            ...(live ? { flagSets: { [EXPLORED_SET]: exploredSet(live.explored) } } : {}),
            ...(now || counters ? { counters: { ...now, ...counters } } : {}),
        };
    };
}

export const source: GamePlugin = {
    gameId: GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['map_2d', 'location', 'inventory', 'stats'],
    supportedBuildIds: new Map([
        ['c25a070b81b5c2cfe297457cf768cd9f8ee1862e', { region: 'Steam, Linux' }],
    ]),
    executableHints: ['Blasphemous.x86_64'],
    createSession: memory => {
        const read = reader(memory);
        return {
            poll: () => ({ ...read(), provenance: { source: 'ram', asOf: Date.now() } }),
            close: () => {},
        };
    },
};
