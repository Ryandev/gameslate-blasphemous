import { need } from '../unity/need.js';
import type { Point } from '../unity/scene.js';
import type { Rect } from './cell-map.js';
import type { Slot } from './slots.js';
import { STORY } from './story.js';

/*
 * Where each step of the way through the game is on the Map. It is apart from the steps' words
 * (walkthrough.ts), which the map's builder must not take in: a change of one would have every player
 * build the maps again.
 */

/** Places of the story with no fight or no boss of ours, by the mark their room's scene sets. */
export const SCENES = {
    witness: 'scene_witness',
    last: 'scene_last',
    climb: 'scene_climb',
    /** where an errand ends (quests.ts): no step of the way */
    tomb: 'scene_tomb',
    /** the wall that breaks on the way to it */
    tombWall: 'scene_tomb_wall',
} as const;

/** The room somebody waits in, and the scene's own name for him. */
export const WITNESS = { id: SCENES.witness, room: STORY.witness.room, object: 'Deosgracias' } as const;
/** Where the dried flowers are laid: the room asks for them, and has the prayer. */
export const TOMB = { id: SCENES.tomb, room: 'D02Z01S08', object: 'ACT_Offering' } as const;
/** Its cell of the game's map, which shows nothing there until it has been to (files.test.ts holds it). */
export const TOMB_CELL = { column: 38, row: 43 } as const;
export const TOMB_WALL = { id: SCENES.tombWall, room: 'D02Z01S04', object: 'GEO_DestroyableBlock (32x128)' } as const;

/* The last two fights are in a row, the second in a room on no map: they are pinned in the first's. The climb
 * is to the top of its room. Neither has a thing in it known to stand there, so each is the middle of
 * one of its room's highest cells. */
const AT_THE_TOP = [
    { id: SCENES.last, room: 'D07Z01S02' },
    { id: SCENES.climb, room: STORY.climb.room },
] as const;

const middleOf = (r: Rect): Point => [r.x + r.w / 2, r.y + r.h / 2];

function topOf(slots: readonly Slot[]): Point {
    const highest = slots.reduce((row, s) => Math.max(row, s.cell.row), -Infinity);
    const row = slots.filter(s => s.cell.row === highest).map(({ from }) => middleOf(from));
    const mean = row.reduce((sum, [x]) => sum + x, 0) / row.length;
    /* a row can have a gap in it, where there is no room: always one cell's own middle */
    const nearest = [...row].sort(([a], [b]) => Math.abs(a - mean) - Math.abs(b - mean))[0];
    return need(nearest, 'a room with no cells');
}

/** The places of the story in a room that only its cells tell. */
export const scenesAtTheTop = (
    room: string,
    slots: readonly Slot[],
): Array<{ kind: 'scene'; id: string; at: Point }> =>
    AT_THE_TOP.filter(s => s.room === room).map(({ id }) => ({ kind: 'scene', id, at: topOf(slots) }));

/** Each step's pin, on its region's map. */
export const STEP_PINS = {
    elderbrother: 'arena_boss_elderbrother',
    witness: SCENES.witness,
    piety: 'arena_boss_piety',
    anguish: 'arena_boss_anguish',
    burntface: 'arena_boss_burntface',
    esdras: 'arena_boss_esdras',
    bejeweled: 'arena_boss_bejeweled',
    blindbaby: 'arena_boss_blindbaby',
    quirce: 'arena_boss_quirce',
    /* the lift that the key from there runs */
    peaks: 'lift_D09Z01S06',
    crisanta: 'arena_boss_crisanta',
    last: SCENES.last,
    climb: SCENES.climb,
} as const;
export type StepName = keyof typeof STEP_PINS;

const PINNED: ReadonlySet<string> = new Set(Object.values(STEP_PINS));
export const isStepPin = (id: string): boolean => PINNED.has(id);
