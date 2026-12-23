import type { GameState, Position3D } from '@gameslate/sdk';
import type { GameMemory, GamePlugin } from '@gameslate/sdk/plugin';
import { Unread } from '../unity/objects.js';
import { CELL_HEIGHT, zoneOf } from './cell-map.js';
import { EXPLORED_SET, exploredSet } from './explored.js';
import { LOCATION_ID, zoneNumber } from './map.js';
import { GAME_ID } from './pack.js';
import { foundFlag, toWorld } from './pins.js';
import { QUERY, RunningGame, type Sample } from './running.js';
import { placeOnMap } from './slots.js';

/*
 * Follows the running game (running.ts). While it can't be read, whether it is still starting or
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

export function positionOf({ player, room, map }: Sample): Position3D | null {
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

const stateOf = (sample: Sample): Omit<GameState, 'provenance'> => ({
    ...NOTHING_READ,
    position: positionOf(sample),
    flags: Object.fromEntries(sample.found.map(id => [foundFlag(id), true])),
    ...(sample.map ? { flagSets: { [EXPLORED_SET]: exploredSet(sample.map.explored) } } : {}),
});

/* each poll's state; null when the game moved underneath, so the last one stands */
function reader(memory: GameMemory): () => Omit<GameState, 'provenance'> | null {
    let game: RunningGame | null = null;
    return () => {
        if (!game) {
            const found = memory.mono?.find(QUERY);
            /* the core says in the plugin's log what is waited for, or why it is refused */
            if (found?.kind !== 'found') return NOTHING_READ;
            game = new RunningGame(memory, found);
            /* the lookup was this poll's work */
            return NOTHING_READ;
        }
        try {
            const sample = game.sample();
            return sample ? stateOf(sample) : NOTHING_READ;
        } catch (e) {
            if (!(e instanceof Unread)) throw e;
            /* Recovered: the game moved while it was read. The next poll looks again, in memory
             * the game has taken since too. */
            memory.refreshMappings();
            return null;
        }
    };
}

export const source: GamePlugin = {
    gameId: GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['map_2d', 'location'],
    supportedBuildIds: new Map([
        ['c25a070b81b5c2cfe297457cf768cd9f8ee1862e', { region: 'Steam, Linux' }],
    ]),
    executableHints: ['Blasphemous.x86_64'],
    createSession: memory => {
        const read = reader(memory);
        return {
            poll: () => {
                const state = read();
                return state && { ...state, provenance: { source: 'ram', asOf: Date.now() } };
            },
            close: () => {},
        };
    },
};
