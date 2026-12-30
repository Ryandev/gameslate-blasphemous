import { getMonoStatic, type Bytes, type MonoFound, type MonoQuery } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { LIST, LIST_CLASS, NO_OBJECT, Objects, Unread } from '../unity/objects.js';
import { finished, unfinished, type Look } from '../unity/steady.js';
import { behind, GAME, managers } from './running.js';

/*
 * How the player is doing, from the running game: what its own bars, flasks and counters draw.
 * Asked for apart from the rest, so that one that can't be read leaves the others.
 */

/* a stat: what is left of it now, and the two numbers its most is made of */
const STAT_PARTS = { _currentValue: 4, _maxValue: 4, _finalValue: 4 };
const STATS = ['Life', 'Fervour', 'Flask', 'Purge'] as const;
type Stat = (typeof STATS)[number];

export const VITALS_QUERY: MonoQuery = {
    core: { ...managers('Core'), statics: ['Logic', 'GuiltManager', 'LevelManager'].map(behind) },
    levels: { ...managers('LevelManager'), fields: [behind('InsideChangeLevel')] },
    logic: { ...managers('LogicManager'), fields: [behind('Penitent')] },
    player: {
        assembly: GAME,
        namespace: 'Gameplay.GameControllers.Penitent',
        name: 'Penitent',
        fields: ['Stats', 'm_CachedPtr'],
    },
    stats: {
        assembly: GAME,
        namespace: 'Gameplay.GameControllers.Entities',
        name: 'EntityStats',
        fields: STATS.map(behind),
    },
    stat: {
        assembly: GAME,
        namespace: 'Framework.FrameworkCore.Attributes.Logic',
        name: 'VariableAttribute',
        fields: Object.keys(STAT_PARTS),
    },
    guilt: {
        ...managers('GuiltManager'),
        fields: ['guiltDrops', 'DropSingleGuilt', 'guiltConfig'],
    },
    guiltConfig: {
        assembly: GAME,
        namespace: 'Tools.DataContainer',
        name: 'GuiltConfigData',
        fields: ['maxDeathsDrops'],
    },
    [LIST]: LIST_CLASS,
};

/* The boss rush fills the purse with the biggest number there is, and hides its counter: past this,
 * no player has earned them. */
const MOST_TEARS = 1e9;
/* well past the game's own seven, and far short of a misread number */
const MOST_GUILT = 1000;

interface StatNow {
    readonly current: number;
    /** the stat's most before the game's bonuses are capped, and the cap */
    readonly final: number;
    readonly max: number;
}

/** The counters of the catalogue this part of the game gives (counters.ts). */
export interface VitalsNow {
    readonly health: number;
    readonly healthMax: number;
    readonly fervour: number;
    readonly fervourMax: number;
    readonly flasks: number;
    readonly flasksMax: number;
    /** left out where the game shows none */
    readonly tears?: number;
    readonly guilt: number;
}

export class Vitals {
    private readonly objects: Objects;
    private readonly statics: readonly bigint[];
    private last: VitalsNow | null = null;

    constructor(memory: GameMemory, classes: MonoFound) {
        this.objects = new Objects(memory, classes);
        this.statics = ['Logic', 'GuiltManager', 'LevelManager'].map(name =>
            getMonoStatic(classes, 'core', behind(name)),
        );
    }

    /** Null with nobody to play: the menu, or a save not loaded yet. */
    read(): Look<VitalsNow> {
        const [logic, guilt, levels] = this.objects
            .at(this.statics, 8)
            .map(b => b.readBigUInt64LE());
        if (!logic || !guilt || !levels) return finished<VitalsNow>(null);
        /* The game keeps what the player has when it leaves a room, makes a new player in the next
         * and gives it back to them last of all, before it says the change is done. Until then the
         * player is gone, or as new; what they had is what they will have. */
        const [change] = this.objects.each([levels], 'levels', behind('InsideChangeLevel'), 1);
        if (change?.readUInt8() !== 0) return unfinished(this.last);
        this.last = this.now(logic, guilt);
        return finished(this.last);
    }

    private now(logic: bigint, guilt: bigint): VitalsNow | null {
        const player = this.objects.followOne(logic, 'logic', behind('Penitent'));
        if (player === NO_OBJECT) return null;
        /* a destroyed Unity object stays in memory with its last values */
        if (this.objects.followOne(player, 'player', 'm_CachedPtr') === NO_OBJECT) return null;
        const stats = this.objects.followOne(player, 'player', 'Stats');
        if (stats === NO_OBJECT) return null;
        const { Life, Fervour, Flask, Purge } = this.stats(stats);
        return {
            health: Life.current,
            healthMax: Life.final,
            fervour: Fervour.current,
            /* the whole bar, with what guilt blocks of it, as the game draws it */
            fervourMax: Math.min(Fervour.final, Fervour.max),
            flasks: Math.trunc(Flask.current),
            flasksMax: Math.trunc(Flask.final),
            ...(Purge.current < MOST_TEARS ? { tears: Math.trunc(Purge.current) } : {}),
            guilt: this.guilt(guilt),
        };
    }

    private stats(stats: bigint): Record<Stat, StatNow> {
        const objects = STATS.map(name => this.objects.followOne(stats, 'stats', behind(name)));
        if (objects.includes(NO_OBJECT)) throw new Unread('a player whose stats are not made yet');
        const once = this.values(objects);
        /* the game works a stat's most out again every frame, adding its bonuses one by one: a
         * second look that agrees was not taken part of the way through */
        const again = this.values(objects);
        if (once.some((stat, i) => stat.final !== again[i]?.final))
            throw new Unread('stats being worked out');
        const [Life, Fervour, Flask, Purge] = again;
        if (!Life || !Fervour || !Flask || !Purge) throw new Unread('stats missing');
        return { Life, Fervour, Flask, Purge };
    }

    private values(objects: readonly bigint[]): StatNow[] {
        const { at, read } = this.objects.parts(objects, 'stat', STAT_PARTS);
        const number = (bytes: Bytes, field: keyof typeof STAT_PARTS): number => {
            const value = bytes.readFloatLE(at(field));
            if (!Number.isFinite(value)) throw new Unread(`a stat of ${value}`);
            return value;
        };
        return read.map(bytes => ({
            current: number(bytes, '_currentValue'),
            final: number(bytes, '_finalValue'),
            max: number(bytes, '_maxValue'),
        }));
    }

    /* the fragments left where the player died; with the penitence that leaves only one, that one
     * weighs as much as the most there can be */
    private guilt(manager: bigint): number {
        const drops = this.objects.held(
            this.objects.followOne(manager, 'guilt', 'guiltDrops'),
            MOST_GUILT,
        ).count;
        const [isSingle] = this.objects.each([manager], 'guilt', 'DropSingleGuilt', 1);
        if (drops === 0 || isSingle?.readUInt8() !== 1) return drops;
        const config = this.objects.followOne(manager, 'guilt', 'guiltConfig');
        const [most] = this.objects.each([config], 'guiltConfig', 'maxDeathsDrops', 4);
        const weight = most?.readInt32LE() ?? -1;
        if (weight < 0 || weight > MOST_GUILT) throw new Unread(`guilt of ${weight}`);
        return weight;
    }
}
