import { readUnityPlaces, type MonoFound, type UnityPlace } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { need } from '../unity/need.js';
import type { Point } from '../unity/scene.js';
import { MOST_UNITS } from './running.js';
import { sightOf, type Sight } from './sight.js';

/*
 * Where each enemy stands, and whether it can be seen. The engine keeps both for everything in a
 * room, in its own memory, and the core reads them there. What a controller walks has its place in the
 * game's fields too: that one stands in where the engine's can't be read.
 */

/** An enemy to place. */
export interface Placeable {
    /** its own for as long as it lives */
    readonly key: string;
    readonly kind: string;
    readonly object: bigint;
    /** its sprite's renderer (0 with none), or null where that doesn't say whether it is in sight */
    readonly sprite: bigint | null;
    /** where the controller that walks it last noted it; null for one with none */
    readonly walked: Point | null;
}

/** Where one stands, and what the engine says of whether it is drawn. */
export interface Standing {
    readonly at: Point;
    readonly sight: Sight;
}

/* in the game's units, a tile each: past any step between two frames */
const STEP = 2;
/* polls an enemy is left where it was while its place can't be read: half a second */
const MOST_MISSED = 3;
/* polls it stays in sight, or out of it, while the engine doesn't say */
const MOST_UNSEEN = 2;
/* objects asked for in one call, well inside what the core reads in one */
const MOST_AT_ONCE = 120;

const NO_SPRITE: UnityPlace = { kind: 'destroyed' };

interface Held {
    readonly at: Point;
    readonly missed: number;
    readonly sight: Sight;
    readonly unseen: number;
}

export class FoePlaces {
    private held: ReadonlyMap<string, Held> = new Map();
    /* what the log has said: each kind's line once, and that the engine isn't known */
    private readonly told = new Set<string>();

    constructor(
        private readonly memory: GameMemory,
        private readonly native: MonoFound['native'],
    ) {}

    /** In the same order; null for one that is gone, or can't be placed. */
    of(foes: readonly Placeable[]): Array<Standing | null> {
        const drawn = foes.flatMap(({ key, sprite }) => (sprite ? [{ key, sprite }] : []));
        const places = this.ask([...foes.map(f => f.object), ...drawn.map(d => d.sprite)]);
        if (!places) return foes.map(f => f.walked && { at: f.walked, sight: 'unknown' });
        /* memory the game has asked for since the last look isn't on the list of what can be read */
        if (places.some(p => p.kind === 'unread')) this.memory.refreshMappings();
        const sprites = new Map(drawn.map((f, i) => [f.key, places[foes.length + i]]));
        const held = new Map<string, Held>();
        const standing = foes.map((foe, i): Standing | null => {
            const place = need(places[i], 'an enemy with no answer');
            if (place.kind === 'destroyed') return null;
            const now = this.placed(foe, place);
            if (!now) return null;
            const sprite = foe.sprite === null ? null : (sprites.get(foe.key) ?? NO_SPRITE);
            const seen = this.seen(foe, sightOf(place, sprite));
            held.set(foe.key, { ...now, ...seen });
            return { at: now.at, sight: seen.sight };
        });
        this.held = held;
        return standing;
    }

    /* null where the core doesn't know this engine */
    private ask(objects: readonly bigint[]): UnityPlace[] | null {
        const places: UnityPlace[] = [];
        for (let from = 0; from < objects.length; from += MOST_AT_ONCE) {
            const answer = readUnityPlaces(
                this.memory,
                this.native,
                objects.slice(from, from + MOST_AT_ONCE),
            );
            if (answer.kind === 'refused') {
                this.say('refused', answer.reason);
                return null;
            }
            for (const place of answer.places) places.push(place);
        }
        return places;
    }

    /* one whose place can't be read now: a moment's miss doesn't take a boss's bar away */
    private placed(foe: Placeable, place: UnityPlace): Pick<Held, 'at' | 'missed'> | null {
        const at: Point | null = place.kind === 'at' ? [place.at[0], place.at[1]] : null;
        if (at && isInWorld(at)) {
            this.compare(foe, at);
            return { at, missed: 0 };
        }
        if (foe.walked) return { at: foe.walked, missed: 0 };
        const last = this.held.get(foe.key);
        return last && last.missed < MOST_MISSED ? { at: last.at, missed: last.missed + 1 } : null;
    }

    private seen({ key }: Placeable, sight: Sight): Pick<Held, 'sight' | 'unseen'> {
        const last = this.held.get(key);
        if (sight === 'unknown' && last && last.unseen < MOST_UNSEEN)
            return { sight: last.sight, unseen: last.unseen + 1 };
        return { sight, unseen: 0 };
    }

    private say(what: string, line: string): void {
        if (this.told.has(what)) return;
        this.told.add(what);
        this.memory.log?.(line);
    }

    private compare({ kind, walked }: Placeable, at: Point): void {
        if (!walked) return;
        const off = Math.hypot(at[0] - walked[0], at[1] - walked[1]);
        if (off <= STEP) return;
        this.say(kind, `${kind} stands ${off.toFixed(1)} from where its controller has it`);
    }
}

const isInWorld = (at: Point): boolean => at.every(n => Math.abs(n) <= MOST_UNITS);
