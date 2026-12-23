import { getMonoStatic, type MonoFound, type MonoQuery } from '@gameslate/sdk';
import type { GameMemory } from '@gameslate/sdk/plugin';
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
    core: { ...managers('Core'), statics: [behind('InventoryManager'), behind('Events')] },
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
    return OWNED_FLAG.exec(flag)?.[1] ?? null;
}

/** The objects a save's finds are in: others are another save's. */
interface Save {
    readonly inventory: bigint;
    readonly events: bigint;
    readonly flags: bigint;
}

export class Finds {
    private readonly objects: Objects;
    private readonly statics: readonly bigint[];
    private save: Save | null = null;
    private found: readonly string[] | null = null;
    private readonly look = new InSteps(() => this.readFound());

    constructor(memory: GameMemory, classes: MonoFound) {
        this.objects = new Objects(memory, classes);
        this.statics = ['InventoryManager', 'Events'].map(name =>
            getMonoStatic(classes, 'core', behind(name)),
        );
    }

    /** The pin ids of what was found (pins.ts); null until it is read, for each save anew. */
    read(): Look<readonly string[]> {
        const [inventory, events] = this.objects.at(this.statics, 8).map(b => b.readBigUInt64LE());
        const save =
            inventory && events
                ? { inventory, events, flags: this.objects.followOne(events, 'events', 'flags') }
                : null;
        if (
            save?.inventory !== this.save?.inventory ||
            save?.events !== this.save?.events ||
            save?.flags !== this.save?.flags
        ) {
            this.found = null;
            this.look.restart();
        }
        this.save = save;
        if (!save || save.flags === NO_OBJECT) return finished<readonly string[]>(null);
        const whole = this.look.step();
        if (!whole) return unfinished(this.found);
        this.found = whole.value;
        return finished(this.found);
    }

    /* The game sets a flag when an item is first picked up, and keeps it when the item is given
     * away; quest items get none, so those are known only while they are held. */
    private *readFound(): Generator<undefined, string[]> {
        const { save } = this;
        if (!save) return [];
        const held = this.held(save.inventory);
        const found = new Set(held);
        const flags = this.flags(save.flags);
        for (const some of pieces(this.objects.array(flags.items, flags.count), FLAGS_A_POLL)) {
            yield;
            /* a flag was added: these may no longer be its places */
            if (!isSame(flags, this.flags(save.flags))) throw new Unread('flags that keep changing');
            for (const flag of this.setFlags(some)) {
                const pin = pinOfFlag(flag);
                if (pin !== null) found.add(pin);
            }
        }
        /* another save may be loaded into the very same objects */
        if (this.held(save.inventory).join() !== held.join())
            throw new Unread('items that keep changing');
        return [...found];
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
