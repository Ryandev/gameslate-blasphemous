import type { EnemyActor, GameState, MonoFound, MonoQuery, Position3D } from '@gameslate/sdk';
import type { GameMemory, GamePlugin } from '@gameslate/sdk/plugin';
import { finished, Steady } from '../unity/steady.js';
import { REACHED_SET, reachedSet } from './areas.js';
import { zoneOf, type MapCell } from './cell-map.js';
import { BOSSES, foughtFlag } from './bosses.js';
import { fightOf } from './manual.js';
import { LAST_BOSSES } from './manual-text.js';
import { CHERUB_COUNTER, CHERUBS } from './cherubs.js';
import { COVERED_SET, coveredSet } from './covered.js';
import { EXPLORED_SET, exploredSet } from './explored.js';
import { ENEMIES, enemyKey } from './enemies.js';
import { GATES } from './gates.js';
import { FOES_QUERY, Foes, foesOnMap, type Foe } from './foes.js';
import { Finds, FOUND_QUERY, type Found } from './found.js';
import { heldCounts, isKnownItem } from './items.js';
import { LEVERS_QUERY, Opened, OPENED_QUERY, type OpenedNow } from './opened.js';
import { GAME_ID, LOCATION_ID } from './game-id.js';
import { metFlag, PEOPLE } from './people.js';
import { GIFTS, SAVE_MARKS } from './quest-marks.js';
import { SHRINES } from './shrines.js';
import { foundFlag } from './found-flag.js';
import { headingOf, placeInRoom } from './place.js';
import { PLACE_QUERY, RunningGame, type LiveMap, type Place } from './running.js';
import { Vitals, VITALS_QUERY, type VitalsNow } from './vitals.js';

/*
 * Follows the running game (running.ts, found.ts, vitals.ts, opened.ts, foes.ts). While it can't be read, whether it is still starting or
 * its Mono is one GameSlate doesn't know, the map still opens and claims nothing.
 */

/* A hidden place is held back until it is known to have been found: said even while nothing can be
 * read, which is no reason to show one. */
const covered = (explored: readonly MapCell[], found: Pick<Found, 'pins' | 'stands' | 'beaten' | 'story'> | null) => ({
    [COVERED_SET]: coveredSet(explored, found ? [...found.pins, ...found.stands, ...found.beaten, ...found.story] : []),
});

/* a gate opened is one found, for a pin that is held back until then */
const withOpened = ({ pins, stands, beaten, story, isPlaying }: Found, opened: OpenedNow | null) => ({
    pins: [...pins, ...[...(opened ?? [])].flatMap(([id, is]) => (is ? [id] : []))],
    stands,
    /* the menu's flags are nobody's, or the last game's */
    beaten: isPlaying ? beaten : [],
    story: isPlaying ? story : [],
});

const NOTHING_READ = {
    phase: 'in_stage' as const,
    locationId: LOCATION_ID,
    position: null,
    objectives: {},
    flags: {},
    flagSets: covered([], null),
};

export function positionOf(place: Place | null, map: LiveMap | null): Position3D | null {
    if (!place?.player || place.room === null || !map) return null;
    const { at, facesLeft } = place.player;
    const drawn = placeInRoom(map, place.room, at);
    return drawn && { ...drawn.placed, headingDeg: headingOf(facesLeft) };
}

interface Seen {
    readonly place: Place | null;
    readonly map: LiveMap | null;
    readonly found: Found | null;
    readonly vitals: VitalsNow | null;
}

/* Left out, never "none", while they or the player's place can't be read. */
function enemiesOf(foes: readonly Foe[] | null, { place, map, found, vitals }: Seen): { enemies?: EnemyActor[] } {
    if (!foes || !place?.player || place.room === null || !map) return {};
    if (!placeInRoom(map, place.room, place.player.at)) return {};
    const around = {
        room: place.room,
        player: place.player.at,
        map,
        killed: found?.killed ?? [],
        /* health that can't be read is no sign of a death */
        hasDied: vitals !== null && vitals.health <= 0,
    };
    return { enemies: foesOnMap(foes, around) };
}

/* What the save says, as the app's lists and pins ask for it. In play, a Child of Moonlight still
 * captive, the gift of an errand not given, a shrine not used, a gate not opened, somebody not met and a boss not beaten are said to be so; in the menu nothing is said to be missing. */
export function stateOf(
    found: Found,
    opened: OpenedNow | null = null,
    begun: ReadonlySet<string> = new Set(),
): Pick<GameState, 'flags' | 'counters' | 'inventory'> {
    const pins = Object.fromEntries(found.pins.map(id => [foundFlag(id), true]));
    if (!found.isPlaying) return { flags: pins };
    const held = found.held.filter(isKnownItem);
    const freed = new Set(found.pins);
    return {
        flags: {
            ...pins,
            ...Object.fromEntries([...CHERUBS, ...GIFTS].map(id => [foundFlag(id), freed.has(id)])),
            ...Object.fromEntries(
                [...SHRINES, ...GATES].flatMap(s => (s.flag === null ? [] : [[foundFlag(s.id), freed.has(s.id)]])),
            ),
            ...Object.fromEntries([...(opened ?? [])].map(([id, is]) => [foundFlag(id), is])),
            ...Object.fromEntries(
                PEOPLE.flatMap(p =>
                    p.met === null ? [] : [[metFlag(p.id), found.met.includes(p.id)]],
                ),
            ),
            ...Object.fromEntries(SAVE_MARKS.map(({ id }) => [id, found.story.includes(id)])),
            ...Object.fromEntries(BOSSES.map(({ id }) => [id, found.beaten.includes(id)])),
            ...Object.fromEntries([...BOSSES, ...LAST_BOSSES].map(({ id }) => [foughtFlag(id), begun.has(id)])),
            ...Object.fromEntries(
                ENEMIES.map(enemyKey).map(key => [key, found.killed.includes(key)]),
            ),
        },
        counters: {
            ...heldCounts(held),
            [CHERUB_COUNTER.id]: CHERUBS.filter(id => freed.has(id)).length,
        },
        inventory: held,
    };
}

/* The place and the map, then the finds, the vitals and what was opened: a lookup a poll, each part's own, so that one
 * that can't be read leaves the others. The core says in the plugin's log what a lookup waits for,
 * or why it is refused. */
function reader(memory: GameMemory): () => Omit<GameState, 'provenance'> {
    let place: Steady<Place> | null = null;
    let map: Steady<LiveMap> | null = null;
    let finds: Steady<Found> | null = null;
    let vitals: Steady<VitalsNow> | null = null;
    let ways: Opened | null = null;
    let opened: Steady<OpenedNow> | null = null;
    let foes: Steady<readonly Foe[]> | null = null;
    /* the fights begun since the save was opened: how to win one is wanted after a death too */
    const begun = new Set<string>();
    let isPlaying = false;
    let polls = 0;
    const lookUp = (query: MonoQuery): MonoFound | null => {
        const classes = memory.mono?.find(query);
        return classes?.kind === 'found' ? classes : null;
    };
    /* once the finds and the vitals are asked for: the levers' class last, which may never come */
    const findOpened = (): void => {
        if (!ways) {
            const classes = lookUp(OPENED_QUERY);
            if (!classes) return;
            const found = new Opened(memory, classes);
            ways = found;
            opened = new Steady('what was opened', memory, () => found.read(isPlaying));
        } else if (!ways.hasLevers) {
            const classes = lookUp(LEVERS_QUERY);
            if (classes) ways.findLevers(classes);
        }
    };
    const findFoes = (): void => {
        const classes = lookUp(FOES_QUERY);
        if (!classes) return;
        const all = new Foes(memory, classes);
        foes = new Steady('the enemies', memory, () => all.read(), true);
    };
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
            const classes = lookUp(FOUND_QUERY);
            if (classes) {
                isLookedUp = true;
                const found = new Finds(memory, classes);
                finds = new Steady('what was found', memory, () => found.read());
            }
        }
        /* asked for too while the finds are waited for or refused */
        if (!vitals && !isLookedUp) {
            const classes = lookUp(VITALS_QUERY);
            if (classes) {
                isLookedUp = true;
                const player = new Vitals(memory, classes);
                vitals = new Steady("the player's vitals", memory, () => player.read());
            }
        }
        /* in turns: either may be waited for all session */
        if (!isLookedUp) {
            if (!foes && polls++ % 2 === 0) findFoes();
            else findOpened();
        }
        const live = map.read();
        const here = place.read();
        const now = vitals?.read();
        const found = finds?.read();
        isPlaying = found?.isPlaying ?? false;
        const open = opened?.read() ?? null;
        const living = foes?.read() ?? null;
        /* the menu's next save is another player's, for all that is known */
        if (found && !found.isPlaying) begun.clear();
        else
            for (const { kind } of living?.filter(f => f.isBoss) ?? []) {
                const fight = fightOf(kind, here?.room ?? null);
                if (fight !== null) begun.add(fight);
            }
        const { counters, ...save } = found ? stateOf(found, open, begun) : { flags: {} };
        return {
            ...NOTHING_READ,
            position: positionOf(here, live),
            ...enemiesOf(living, {
                place: here,
                map: live,
                found: found ?? null,
                vitals: now ?? null,
            }),
            ...save,
            flagSets: {
                ...covered(live?.explored ?? [], found ? withOpened(found, open) : null),
                ...(live
                    ? {
                          [EXPLORED_SET]: exploredSet(live.explored),
                          [REACHED_SET]: reachedSet(live.explored.map(c => zoneOf(c.room))),
                      }
                    : {}),
            },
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
        /* Unity's own player program, the same in many games: the manifest's code sha1 says it is this */
        ['8ef8e2a93af6344fabadd29405218f32', { region: 'Steam, Windows (through Proton)' }],
    ]),
    /* any other build of either is named to the player as one that isn't supported */
    executableHints: ['Blasphemous.x86_64', 'Blasphemous.exe'],
    createSession: memory => {
        const read = reader(memory);
        return {
            poll: () => ({ ...read(), provenance: { source: 'ram', asOf: Date.now() } }),
            close: () => {},
        };
    },
};
