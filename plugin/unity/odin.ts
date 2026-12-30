import { guard } from '@mabelguide/sdk';
import type { ByteReader } from './byte-reader.js';
import { need } from './need.js';

/*
 * Odin Serializer's binary format, which the game keeps its map in (Unity's own serializer has no
 * dictionaries). A stream of tagged entries: a node holds entries up to its end tag, an odd tag up
 * to 45 carries the entry's name and the even one after it is the same entry without one.
 */

export type OdinValue =
    | number
    | string
    | boolean
    | null
    | Uint8Array
    | readonly OdinValue[]
    | { readonly [key: string]: OdinValue };

const TAG = {
    referenceNode: 1,
    structNode: 3,
    endOfNode: 5,
    startOfArray: 6,
    endOfArray: 7,
    primitiveArray: 8,
    internalReference: 9,
    externalIndex: 11,
    sbyte: 15,
    byte: 17,
    short: 19,
    ushort: 21,
    int: 23,
    uint: 25,
    long: 27,
    ulong: 29,
    float: 31,
    double: 33,
    string: 39,
    boolean: 43,
    null: 45,
    noType: 46,
    newType: 47,
    knownType: 48,
    endOfStream: 49,
} as const;

/** An entry with no name of its own in a node, by its place: `#0`, `#1`. */
const unnamed = (i: number) => `#${i}`;

interface Entry {
    readonly name: string | null;
    readonly value: OdinValue;
}

class OdinReader {
    private readonly references = new Map<number, OdinValue>();

    constructor(
        private readonly r: ByteReader,
        private readonly end: number,
    ) {}

    top(): { [key: string]: OdinValue } {
        return this.node({});
    }

    private node(into: { [key: string]: OdinValue }): { [key: string]: OdinValue } {
        let count = 0;
        for (let e = this.entry(); e; e = this.entry()) into[e.name ?? unnamed(count++)] = e.value;
        return into;
    }

    private array(): OdinValue[] {
        this.r.i64();
        const out: OdinValue[] = [];
        for (let e = this.entry(); e; e = this.entry()) out.push(e.value);
        return out;
    }

    /* null: the node, the array or the stream ends here */
    private entry(): Entry | null {
        if (this.r.at >= this.end) return null;
        const tag = this.r.u8();
        switch (tag) {
            case TAG.endOfNode:
            case TAG.endOfArray:
            case TAG.endOfStream:
                return null;
            case TAG.startOfArray:
                return { name: null, value: this.array() };
            case TAG.primitiveArray:
                return { name: null, value: this.r.take(this.r.i32() * this.r.i32()) };
            default: {
                const named = tag % 2 === 1;
                const name = named ? this.text() : null;
                return { name, value: this.value(named ? tag : tag - 1) };
            }
        }
    }

    private value(tag: number): OdinValue {
        switch (tag) {
            case TAG.referenceNode: {
                this.typeName();
                const node: { [key: string]: OdinValue } = {};
                this.references.set(this.r.i32(), node);
                return this.node(node);
            }
            case TAG.structNode:
                this.typeName();
                return this.node({});
            case TAG.internalReference: {
                const id = this.r.i32();
                return need(this.references.get(id), () => `odin: no node ${id} to refer to`);
            }
            case TAG.string:
                return this.text();
            case TAG.boolean:
                return this.r.bool();
            case TAG.null:
                return null;
            default:
                return this.number(tag);
        }
    }

    private number(tag: number): number {
        switch (tag) {
            case TAG.externalIndex:
            case TAG.int:
                return this.r.i32();
            case TAG.sbyte:
            case TAG.byte:
                return this.r.u8();
            case TAG.short:
                return this.r.i16();
            case TAG.ushort:
                return this.r.u16();
            case TAG.uint:
                return this.r.u32();
            case TAG.long:
            case TAG.ulong:
                return this.r.i64();
            case TAG.float:
                return this.r.f32();
            case TAG.double:
                return this.r.f64();
            default:
                throw new Error(`odin: entry ${tag} at ${this.r.at} isn't read`);
        }
    }

    /* what a node is: named the first time, by number after; nothing here needs it */
    private typeName(): void {
        const tag = this.r.u8();
        if (tag === TAG.noType) return;
        guard(tag === TAG.newType || tag === TAG.knownType, () => `odin: ${tag} where a type goes`);
        this.r.i32();
        if (tag === TAG.newType) this.text();
    }

    private text(): string {
        const wide = this.r.bool();
        const length = this.r.i32();
        let text = '';
        for (let i = 0; i < length; i++)
            text += String.fromCharCode(wide ? this.r.u16() : this.r.u8());
        return text;
    }
}

/** The `length` bytes of Odin data the reader stands at. */
export function readOdin(r: ByteReader, length: number): { readonly [key: string]: OdinValue } {
    return new OdinReader(r, r.at + length).top();
}
