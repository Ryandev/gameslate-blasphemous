import { actorLabelToSlug, guard, type ActorNotesFile, type AssetOutput } from '@gameslate/sdk';
import type { ByteReader } from '../unity/byte-reader.js';
import { componentsOf, type FoundObject, type UnityGame } from '../unity/game-files.js';
import { need } from '../unity/need.js';
import { Scene } from '../unity/scene.js';
import { CLASS, type SerializedFile } from '../unity/serialized-file.js';
import { AREA_FILTER, areaId, AREAS, ENEMY_NOTES } from './areas.js';
import { readCellMap, zoneOf } from './cell-map.js';
import { ENEMIES, enemyKey, findEnemy } from './enemies.js';
import { roomScenes } from './rooms.js';

/*
 * Reference's list of enemies: which regions each kind waits in, by the points in the rooms' scenes that
 * make one. A kind no point makes by itself (one thrown by another, or hung inside another's prefab) says no region.
 */

export const SPAWN = 'Tools.Level.Layout.EnemySpawnPoint';
/* where a spawn point's own fields name the prefab it makes */
const PREFAB_AT = 56;

interface PrefabScript {
    readonly part: FoundObject;
    readonly script: string;
}

/** The scripts on the prefab a spawn point makes; null where it makes none. */
export function scriptsOfSpawn(game: UnityGame, file: SerializedFile, spawn: number): PrefabScript[] | null {
    const r = game.fields({ file, id: spawn });
    r.skip(PREFAB_AT);
    const ref = r.ref();
    if (ref.id === 0) return null;
    const prefab = game.follow(file, ref);
    return componentsOf(prefab.file.reader(prefab.id))
        .map(part => game.follow(prefab.file, part))
        .filter(part => part.file.classOf(part.id) === CLASS.monoBehaviour)
        .map(part => ({ part, script: game.scriptName(part.file, part.id) ?? '' }));
}

/** The next field as a string; null where it is something else, in a script that is no enemy's. */
export function startOf(r: ByteReader): string | null {
    try {
        return r.string();
    } catch {
        /* Recovered: not an enemy, so it has no id to read. */
        return null;
    }
}

/** The kinds of the list no point makes by itself, so that no region is known: one hung inside another's prefab,
 * or that a room's own script brings. files.test.ts holds them. */
export const NOWHERE_BY_ITSELF: ReadonlySet<string> = new Set(['EN10', 'EN28', 'EV05', 'EV27']);

/* an entry has 8 lines at most: with this many regions on each, all 28 fit */
const REGIONS_A_LINE = 4;

/* the app refuses the whole file for an entry in more; `where` still names every one */
const MOST_CHOICES = 20;

function linesOf(names: readonly string[]): string[] {
    const lines = Math.ceil(names.length / REGIONS_A_LINE);
    return Array.from({ length: lines }, (_, i) =>
        names.slice(i * REGIONS_A_LINE, (i + 1) * REGIONS_A_LINE).join(', '),
    );
}

/** The regions each enemy the game counts is made in, by the enemy's id. */
export function readEnemyZones(game: UnityGame): Map<string, Set<string>> {
    const scenes = roomScenes(game);
    const zones = new Map<string, Set<string>>();
    for (const room of new Set(readCellMap(game).map(c => c.room))) {
        const file = game.scene(need(scenes.get(`${room}_LOGIC`), () => `the game has no ${room}_LOGIC`));
        for (const { id } of new Scene(file).scripts(game, new Set([SPAWN]))) {
            const kind = (scriptsOfSpawn(game, file, id) ?? [])
                .map(({ part }) => startOf(game.fields(part)))
                .find(own => own !== null && findEnemy(own) !== undefined);
            if (kind) zones.set(kind, (zones.get(kind) ?? new Set()).add(zoneOf(room)));
        }
    }
    return zones;
}

export function enemyNotes(zones: ReadonlyMap<string, ReadonlySet<string>>): ActorNotesFile {
    return {
        actors: Object.fromEntries(
            ENEMIES.map(enemy => {
                const areas = AREAS.filter(a => zones.get(enemy.id)?.has(a.zone));
                return [
                    actorLabelToSlug(enemy.name),
                    {
                        name: enemy.name,
                        seenWhen: { flag: enemyKey(enemy) },
                        picture: enemyKey(enemy),
                        ...(areas.length > 0
                            ? {
                                  where: linesOf(areas.map(a => a.name)),
                                  filters: {
                                      [AREA_FILTER]: areas.slice(0, MOST_CHOICES).map(a => areaId(a.zone)),
                                  },
                              }
                            : {}),
                    },
                ];
            }),
        ),
    };
}

export function buildEnemyNotes(game: UnityGame): AssetOutput {
    const zones = readEnemyZones(game);
    /* a spawn point read wrong looks like one that makes nothing: the list would say no region, as if it were so */
    const lost = ENEMIES.filter(({ id }) => !zones.has(id) && !NOWHERE_BY_ITSELF.has(id)).map(e => e.id);
    guard(lost.length === 0, () => `no room makes ${lost.join(', ')}: the game's spawn points aren't as GameSlate reads them`);
    return { kind: 'notes', id: ENEMY_NOTES, json: JSON.stringify(enemyNotes(zones)) };
}
