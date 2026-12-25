import { getMonoField, guardNotNull, type Bytes, type MonoFound } from '@gameslate/sdk';
import type { GameMemory } from '@gameslate/sdk/plugin';
import { need } from './need.js';

/*
 * A running Unity game's objects, followed from one to the next through the core's `readMany`. The
 * game changes them while they are read, so an address that can't be read ends the look with
 * `Unread`: the next poll looks again.
 */

/** The message says what couldn't be read or believed: a plugin's log shows it. */
export class Unread extends Error {}

/** `System.Collections.Generic.List`1`, as a query names it: laid out alike for every list of objects. */
export const LIST_CLASS = {
    assembly: 'mscorlib',
    namespace: 'System.Collections.Generic',
    name: 'List`1',
    fields: ['_items', '_size'],
};
/** The key a query gives `LIST_CLASS`. */
export const LIST = 'list';

export const NO_OBJECT = 0n;
const POINTER_BYTES = 8;
/* most strings here are ids, the longest of them a GUID: this much of each is read at once */
const STRING_BYTES = 96;

function textIn(bytes: Bytes, from: number, length: number): string {
    let text = '';
    for (let i = 0; i < length; i++) text += String.fromCharCode(bytes.readUInt16LE(from + i * 2));
    return text;
}

/** A list in the game, as it stood when it was read. */
export interface Held {
    readonly items: bigint;
    readonly count: number;
}
export const isSame = (a: Held, b: Held): boolean => a.items === b.items && a.count === b.count;

export class Objects {
    private readonly readMany: NonNullable<GameMemory['readMany']>;

    constructor(
        memory: GameMemory,
        private readonly classes: MonoFound,
    ) {
        const { readMany } = memory;
        guardNotNull(readMany, 'this GameSlate reads one address at a time: update it');
        this.readMany = readMany;
    }

    /** `bytes` bytes of the field, of each object. */
    each(objects: readonly bigint[], cls: string, field: string, bytes: number): Bytes[] {
        const at = BigInt(getMonoField(this.classes, cls, field));
        return this.at(
            objects.map(object => object + at),
            bytes,
        );
    }

    /** Several fields of each object, by their sizes, in one read of the piece that holds them
     * all: `at` says where a field starts in it. */
    parts<K extends string>(
        objects: readonly bigint[],
        cls: string,
        fields: Readonly<Record<K, number>>,
    ): { at: (field: K) => number; read: Bytes[] } {
        let [first, end] = [Infinity, 0];
        const places = new Map<string, number>();
        for (const [field, bytes] of Object.entries<number>(fields)) {
            const place = getMonoField(this.classes, cls, field);
            [first, end] = [Math.min(first, place), Math.max(end, place + bytes)];
            places.set(field, place);
        }
        const read = this.at(
            objects.map(object => object + BigInt(first)),
            end - first,
        );
        return { at: field => need(places.get(field), `${field} wasn't read`) - first, read };
    }

    at(addresses: readonly bigint[], bytes: number): Bytes[] {
        return this.readMany(addresses, bytes).map(read => {
            if (!read) throw new Unread('memory that is no longer there');
            return read;
        });
    }

    /** What the field points to, of each object. */
    follow(objects: readonly bigint[], cls: string, field: string): bigint[] {
        return this.each(objects, cls, field, POINTER_BYTES).map(b => b.readBigUInt64LE());
    }

    followOne(object: bigint, cls: string, field: string): bigint {
        return this.follow([object], cls, field)[0] ?? NO_OBJECT;
    }

    /** The objects in an array, its first `count` places. */
    array(array: bigint, count: number): bigint[] {
        if (count === 0) return [];
        const start = array + BigInt(this.classes.objects.arrayItems);
        const [places] = this.at([start], count * POINTER_BYTES);
        return Array.from({ length: count }, (_, i) =>
            places ? places.readBigUInt64LE(i * POINTER_BYTES) : NO_OBJECT,
        );
    }

    /** A `List<T>`'s array and length; more than `most` is a misread, not a list. */
    held(list: bigint, most: number): Held {
        const [size] = this.each([list], LIST, '_size', 4);
        const count = size?.readInt32LE() ?? -1;
        if (count < 0 || count > most) throw new Unread(`a list of ${count}`);
        return { items: this.followOne(list, LIST, '_items'), count };
    }

    /** What a static, or any place that holds one object, points to. */
    objectAt(address: bigint): bigint {
        return this.at([address], POINTER_BYTES)[0]?.readBigUInt64LE() ?? NO_OBJECT;
    }

    /** The objects of the `List<T>` a static points to; none before the game has made it. */
    listedAt(address: bigint, most: number): bigint[] {
        const list = this.objectAt(address);
        if (list === NO_OBJECT) return [];
        const { items, count } = this.held(list, most);
        return this.array(items, count).filter(object => object !== NO_OBJECT);
    }

    /** Each string of at most `most` characters; null for no string and for a longer one. */
    texts(strings: readonly bigint[], most: number): Array<string | null> {
        const { stringLength, stringChars } = this.classes.objects;
        const asked = strings.filter(at => at !== NO_OBJECT);
        const read = this.readMany(asked, STRING_BYTES);
        const texts = asked.map((at, i) => {
            const head = read[i];
            const length = head?.readInt32LE(stringLength);
            const isWhole = length !== undefined && stringChars + length * 2 <= STRING_BYTES;
            /* longer than its piece, or at the very end of the game's heap */
            if (!head || !isWhole) return this.text(at, most);
            return length < 0 || length > most ? null : textIn(head, stringChars, length);
        });
        let next = 0;
        return strings.map(at => (at === NO_OBJECT ? null : (texts[next++] ?? null)));
    }

    private text(string: bigint, most: number): string | null {
        const { stringLength, stringChars } = this.classes.objects;
        const [size] = this.at([string + BigInt(stringLength)], 4);
        const length = size?.readInt32LE() ?? 0;
        if (length < 0 || length > most) return null;
        if (length === 0) return '';
        const [chars] = this.at([string + BigInt(stringChars)], length * 2);
        return chars ? textIn(chars, 0, length) : null;
    }
}
