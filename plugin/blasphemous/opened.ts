import { getMonoStatic, type MonoFound, type MonoQuery } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { InSteps, pieces } from '../unity/in-steps.js';
import { isSame, NO_OBJECT, Objects, Unread, type Held } from '../unity/objects.js';
import { finished, unfinished, type Look } from '../unity/steady.js';
import { GATES, type Gate } from './gates.js';
import { behind, GAME, managers, NAME_CHARS } from './running.js';

/*
 * The gates, ladders and levers opened that have no flag: the save remembers each thing of a room by
 * the room's name, in lower case, then by an id of its own. The game writes a room's part when the
 * player leaves it, or saves.
 */

export const OPENED_QUERY: MonoQuery = {
    core: { ...managers('Core'), statics: [behind('Persistence')] },
    persistence: { ...managers('PersistentManager'), fields: ['currentSnapshot'] },
    snapshot: { ...managers('PersistentManager/SnapShot'), fields: ['sceneElements'] },
    /* what a gate or a ladder is remembered by */
    opened: {
        assembly: GAME,
        namespace: 'Tools.Gameplay',
        name: 'BasicPersistence',
        fields: ['triggered'],
    },
    dictionary: {
        assembly: 'mscorlib',
        namespace: 'System.Collections.Generic',
        name: 'Dictionary`2',
        fields: ['keySlots', 'valueSlots', 'touchedSlots'],
    },
};

/** Apart from the rest: the game may not use it until the player has left a room with a lever. */
export const LEVERS_QUERY: MonoQuery = {
    lever: {
        assembly: GAME,
        namespace: 'Tools.Level.Interactables',
        name: 'Lever/LeverPersistenceData',
        fields: ['AlreadyUsed'],
    },
};

/** Whether each is open, by its pin's id; one the save doesn't settle isn't here. */
export type OpenedNow = ReadonlyMap<string, boolean>;

/* well past the game's own, and far short of a misread number */
const MOST_ROOMS = 2000;
const MOST_THINGS = 2000;
/* a piece of the look a poll, as of the map's cells (running.ts) */
const NAMES_A_POLL = 100;
const ROOMS_A_POLL = 4;

const REMEMBERED = GATES.filter(g => g.saved !== null);
const roomKey = (room: string): string => room.toLowerCase();
const ROOMS: ReadonlySet<string> = new Set(REMEMBERED.map(g => roomKey(g.room)));

/* a dictionary by text: its keys, how many places of them it has used, and the values beside them */
interface Kept extends Held {
    readonly values: bigint;
}
interface Place {
    readonly key: bigint;
    readonly value: bigint;
}

export class Opened {
    private readonly objects: Objects;
    private readonly persistence: bigint;
    private levers: Objects | null = null;
    private snapshot = NO_OBJECT;
    private opened: OpenedNow | null = null;
    private readonly look = new InSteps(() => this.readOpened(this.snapshot));

    constructor(
        private readonly memory: GameMemory,
        classes: MonoFound,
    ) {
        this.objects = new Objects(memory, classes);
        this.persistence = getMonoStatic(classes, 'core', behind('Persistence'));
    }

    get hasLevers(): boolean {
        return this.levers !== null;
    }

    findLevers(classes: MonoFound): void {
        this.levers = new Objects(this.memory, classes);
    }

    /** Null until it is read, for each save anew, and while nobody plays: the menu's is nobody's, or
     * the last game's. */
    read(isPlaying: boolean): Look<OpenedNow> {
        const snapshot = isPlaying ? this.snapshotNow() : NO_OBJECT;
        if (snapshot !== this.snapshot) {
            this.opened = null;
            this.look.restart();
        }
        this.snapshot = snapshot;
        if (snapshot === NO_OBJECT) return finished<OpenedNow>(null);
        const whole = this.look.step();
        if (!whole) return unfinished(this.opened);
        this.opened = whole.value;
        return finished(this.opened);
    }

    private snapshotNow(): bigint {
        const [keeper] = this.objects.at([this.persistence], 8).map(b => b.readBigUInt64LE());
        return keeper ? this.objects.followOne(keeper, 'persistence', 'currentSnapshot') : NO_OBJECT;
    }

    private *readOpened(snapshot: bigint): Generator<undefined, OpenedNow> {
        const scenes = this.objects.followOne(snapshot, 'snapshot', 'sceneElements');
        const all = this.kept(scenes, MOST_ROOMS);
        const rooms = new Map<string, bigint>();
        for (const some of pieces(this.places(all), NAMES_A_POLL)) {
            for (const [room, part] of this.named(some)) if (ROOMS.has(room)) rooms.set(room, part);
            yield;
        }
        const parts: Array<{ readonly part: bigint; readonly kept: Kept }> = [];
        const now = new Map<string, boolean>();
        for (const some of pieces([...rooms], ROOMS_A_POLL)) {
            for (const [room, part] of some) {
                const kept = this.kept(part, MOST_THINGS);
                parts.push({ part, kept });
                const things = this.named(this.places(kept));
                for (const gate of REMEMBERED.filter(g => roomKey(g.room) === room)) {
                    const isOpen = this.isOpen(gate, things);
                    if (isOpen !== null) now.set(gate.id, isOpen);
                }
            }
            yield;
        }
        /* a room's part being filled again has fewer things: it is looked at again */
        const isKept = parts.every(({ part, kept }) => isSame(kept, this.kept(part, MOST_THINGS)));
        /* rooms are added as the player goes, and are the next look's; fewer, or others, are another
         * game's */
        const isSameSave =
            this.objects.followOne(snapshot, 'snapshot', 'sceneElements') === scenes &&
            this.kept(scenes, MOST_ROOMS).count >= all.count;
        if (!isKept || !isSameSave) throw new Unread('rooms that keep changing');
        /* a room the save has nothing of is one the player hasn't left yet */
        for (const { id, room } of REMEMBERED) if (!rooms.has(roomKey(room))) now.set(id, false);
        return now;
    }

    /* null for a thing the save has nothing of, though it has its room */
    private isOpen({ kind, saved }: Gate, things: ReadonlyMap<string, bigint>): boolean | null {
        const data = saved === null ? undefined : things.get(saved);
        if (data === undefined || data === NO_OBJECT) return null;
        if (kind !== 'lever') return this.isMarked(this.objects, data, ['opened', 'triggered']);
        return this.levers && this.isMarked(this.levers, data, ['lever', 'AlreadyUsed']);
    }

    private isMarked(objects: Objects, data: bigint, [cls, field]: [string, string]): boolean {
        const [mark] = objects.each([data], cls, field, 1);
        return mark?.readUInt8() === 1;
    }

    private kept(dictionary: bigint, most: number): Kept {
        const [used] = this.objects.each([dictionary], 'dictionary', 'touchedSlots', 4);
        const count = used?.readInt32LE() ?? -1;
        if (count < 0 || count > most) throw new Unread(`a room or a save of ${count} things`);
        return {
            items: this.objects.followOne(dictionary, 'dictionary', 'keySlots'),
            values: this.objects.followOne(dictionary, 'dictionary', 'valueSlots'),
            count,
        };
    }

    private places({ items, values, count }: Kept): Place[] {
        const held = this.objects.array(values, count);
        return this.objects
            .array(items, count)
            .map((key, i) => ({ key, value: held[i] ?? NO_OBJECT }));
    }

    /* a place emptied again has no key */
    private named(places: readonly Place[]): Map<string, bigint> {
        const names = this.objects.texts(
            places.map(p => p.key),
            NAME_CHARS,
        );
        return new Map(
            places.flatMap(({ value }, i) => {
                const name = names[i];
                return name ? [[name, value] as const] : [];
            }),
        );
    }
}
