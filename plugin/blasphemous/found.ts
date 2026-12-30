import { getMonoStatic, guard, type MonoFound, type MonoQuery } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { InSteps, pieces } from '../unity/in-steps.js';
import { finished, unfinished, type Look } from '../unity/steady.js';
import {
    isSame,
    LIST,
    LIST_CLASS,
    NO_OBJECT,
    Objects,
    Unread,
    type Held,
} from '../unity/objects.js';
import { ARENAS, bossOfFlag } from './bosses.js';
import { enemyOfFlag } from './enemies.js';
import { GATES, gatesOfFlag } from './gates.js';
import { PEOPLE, STANDS } from './people.js';
import { SAVE_MARKS } from './quest-marks.js';
import { SHRINES, shrineOfFlag } from './shrines.js';
import { behind, GAME, managers, NAME_CHARS } from './running.js';

/*
 * What the player has found, from the running game: what they hold, and the flags the game sets.
 * Asked for apart from the place and the map (running.ts), whose classes a new game may use sooner.
 */

/* what the player holds, a list for each kind of item */
export const OWNED = [
    'ownRellics',
    'ownBeads',
    'ownQuestItems',
    'ownPrayers',
    'ownCollectibleItems',
    'ownSwords',
];

export const FOUND_QUERY: MonoQuery = {
    core: {
        ...managers('Core'),
        statics: [behind('InventoryManager'), behind('Events'), behind('GameModeManager')],
    },
    modes: { ...managers('GameModeManager'), fields: ['currentMode'] },
    inventory: { ...managers('InventoryManager'), fields: OWNED },
    events: { ...managers('EventManager'), fields: ['flags'] },
    flag: { assembly: GAME, name: 'FlagObject', fields: ['id', 'value'] },
    item: {
        assembly: GAME,
        namespace: 'Framework.Inventory',
        name: 'BaseInventoryObject',
        fields: ['id'],
    },
    [LIST]: LIST_CLASS,
    dictionary: {
        assembly: 'mscorlib',
        namespace: 'System.Collections.Generic',
        name: 'Dictionary`2',
        fields: ['valueSlots', 'touchedSlots'],
    },
};

/* well past the game's own, and far short of a misread number */
const MOST_FLAGS = 4000;
const MOST_ITEMS = 500;
/* a piece of the flags a poll, as of the map's cells (running.ts) */
const FLAGS_A_POLL = 100;

/* an item's id, as `readItem` finds it in a room: two letters and a number */
const ITEM_ID = /^[A-Z]{2}\d{1,3}$/;
const OWNED_FLAG = /^([A-Z]{2}\d{1,3})_OWNED$/;
const CHERUB_FLAG = /^RESCUED_CHERUB_(\d{1,3})$/;

/** The pin id a set flag stands for; null for any other flag. */
export function pinOfFlag(flag: string): string | null {
    const cherub = CHERUB_FLAG.exec(flag)?.[1];
    if (cherub !== undefined) return `cherub_${cherub}`;
    return OWNED_FLAG.exec(flag)?.[1] ?? shrineOfFlag(flag);
}

/** What the save says of the player's finds. */
export interface Found {
    /** false in the main menu, where the lists are empty or the last game's: what isn't in them
     * isn't known to be missing */
    readonly isPlaying: boolean;
    /** the pin ids of what was found (pins.ts), given away since or not; and in play, of the gates
     * opened and the shrines used */
    readonly pins: readonly string[];
    /** the ids of the items held */
    readonly held: readonly string[];
    /** the ids of the bosses beaten (bosses.ts) */
    readonly beaten: readonly string[];
    /** the enemies killed, a kind once (enemies.ts) */
    readonly killed: readonly string[];
    /** the people talked to (people.ts) */
    readonly met: readonly string[];
    /** the points reached of the story (story.ts) and of people's errands (quest-marks.ts) */
    readonly story: readonly string[];
    /** the places where somebody who comes and goes is standing now (people.ts), and those where a
     * fight that comes late can (bosses.ts) */
    readonly stands: readonly string[];
}

/* what the save marks for good, and a menu's leftovers would tick */
const USED: ReadonlySet<string> = new Set([...GATES, ...SHRINES].map(({ id }) => id));

/* GameModeManager/GAME_MODES: the main menu, and the last of the ways to play */
const MENU = 0;
const NEW_GAME_PLUS = 2;
const LAST_MODE = 4;

/** The objects a save's finds are in: others are another save's. */
interface Save {
    readonly isPlaying: boolean;
    readonly isPlus: boolean;
    readonly inventory: bigint;
    readonly events: bigint;
    readonly flags: bigint;
}

export class Finds {
    private readonly objects: Objects;
    private readonly statics: readonly bigint[];
    private save: Save | null = null;
    private found: Found | null = null;
    private readonly look = new InSteps(() => this.readFound());

    constructor(memory: GameMemory, classes: MonoFound) {
        this.objects = new Objects(memory, classes);
        this.statics = ['InventoryManager', 'Events', 'GameModeManager'].map(name =>
            getMonoStatic(classes, 'core', behind(name)),
        );
    }

    /** Null until it is read, for each save anew. */
    read(): Look<Found> {
        const save = this.saveNow();
        if (
            save?.inventory !== this.save?.inventory ||
            save?.events !== this.save?.events ||
            save?.flags !== this.save?.flags ||
            save?.isPlaying !== this.save?.isPlaying ||
            save?.isPlus !== this.save?.isPlus
        ) {
            this.found = null;
            this.look.restart();
        }
        this.save = save;
        if (!save || save.flags === NO_OBJECT) return finished<Found>(null);
        const whole = this.look.step();
        if (!whole) return unfinished(this.found);
        this.found = whole.value;
        return finished(this.found);
    }

    private saveNow(): Save | null {
        const [inventory, events, modes] = this.objects
            .at(this.statics, 8)
            .map(b => b.readBigUInt64LE());
        if (!inventory || !events || !modes) return null;
        const [read] = this.objects.each([modes], 'modes', 'currentMode', 4);
        const mode = read?.readInt32LE() ?? -1;
        if (mode < MENU || mode > LAST_MODE) throw new Unread(`a game mode of ${mode}`);
        return {
            inventory,
            events,
            flags: this.objects.followOne(events, 'events', 'flags'),
            isPlaying: mode !== MENU,
            isPlus: mode === NEW_GAME_PLUS,
        };
    }

    /* The game sets a flag when an item is first picked up, and keeps it when the item is given
     * away; quest items get none, so those are known only while they are held. */
    private *readFound(): Generator<undefined, Found> {
        const { save } = this;
        guard(save !== null, 'no save to look in');
        const held = this.held(save.inventory);
        const found = new Set(held);
        const beaten = new Set<string>();
        const killed = new Set<string>();
        const told = new Set<string>();
        const flags = this.flags(save.flags);
        for (const some of pieces(this.objects.array(flags.items, flags.count), FLAGS_A_POLL)) {
            yield;
            /* a flag was added: these may no longer be its places */
            if (!isSame(flags, this.flags(save.flags))) throw new Unread('flags that keep changing');
            for (const flag of this.setFlags(some)) {
                told.add(flag);
                const pin = pinOfFlag(flag);
                if (pin !== null) found.add(pin);
                for (const gate of gatesOfFlag(flag)) found.add(gate);
                const boss = bossOfFlag(flag);
                if (boss !== null) beaten.add(boss);
                const enemy = enemyOfFlag(flag);
                if (enemy !== null) killed.add(enemy);
            }
        }
        /* another save may be loaded into the very same objects */
        if (this.held(save.inventory).join() !== held.join())
            throw new Unread('items that keep changing');
        const now = {
            has: (flag: string) => told.has(flag),
            holds: (item: string) => held.includes(item),
            isPlus: save.isPlus,
        };
        return {
            isPlaying: save.isPlaying,
            pins: [...found].filter(id => save.isPlaying || !USED.has(id)),
            held,
            beaten: [...beaten],
            killed: [...killed],
            met: PEOPLE.filter(p => p.met !== null && told.has(p.met)).map(p => p.id),
            story: SAVE_MARKS.filter(m => told.has(m.flag)).map(m => m.id),
            /* the menu's flags are nobody's, or the last game's */
            stands: save.isPlaying
                ? [
                      ...STANDS.filter(s => s.here?.(now)),
                      ...ARENAS.filter(a => a.opens !== undefined && told.has(a.opens)),
                  ].map(s => s.id)
                : [],
        };
    }

    private held(inventory: bigint): string[] {
        const items = OWNED.flatMap(kind => {
            const list = this.objects.followOne(inventory, 'inventory', kind);
            const from = this.objects.held(list, MOST_ITEMS);
            return this.objects.array(from.items, from.count);
        });
        return this.objects
            .texts(this.objects.follow(items, 'item', 'id'), NAME_CHARS)
            .filter((id): id is string => id !== null && ITEM_ID.test(id));
    }

    private flags(dictionary: bigint): Held {
        const [used] = this.objects.each([dictionary], 'dictionary', 'touchedSlots', 4);
        const count = used?.readInt32LE() ?? -1;
        if (count < 0 || count > MOST_FLAGS) throw new Unread(`${count} flags`);
        return { items: this.objects.followOne(dictionary, 'dictionary', 'valueSlots'), count };
    }

    private setFlags(slots: readonly bigint[]): string[] {
        /* a place in the dictionary emptied again */
        const all = slots.filter(flag => flag !== NO_OBJECT);
        const values = this.objects.each(all, 'flag', 'value', 1);
        const set = all.filter((_, i) => values[i]?.readUInt8() === 1);
        return this.objects
            .texts(this.objects.follow(set, 'flag', 'id'), NAME_CHARS)
            .filter(id => id !== null);
    }
}
