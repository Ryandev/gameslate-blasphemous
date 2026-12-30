import { guard, guardNotNull } from '@mabelguide/sdk';
import type { ElfLibrary } from './elf-symbols.js';

/*
 * Mono's objects read from outside, by class and field name. Where Mono keeps each thing is taken
 * from its own accessor functions (`mono_field_get_offset` is one load and a return); the five
 * places no accessor shows were found in Unity 2017.4's Mono on 2026-12-23, against a copy of it
 * that made objects of known values.
 */

export interface Memory {
    read(at: number, length: number): Buffer;
}

/* MonoImage: its table of loaded classes, and that table's size and rows */
const CLASS_CACHE = 0x3d0;
const TABLE_SIZE = 0x18;
const TABLE_ROWS = 0x20;
/* MonoClass: the next class in a row, and what the running program knows of it */
const NEXT_IN_ROW = 0x100;
const RUNTIME_INFO = 0xf8;
const CLASS_BYTES = NEXT_IN_ROW + 8;

const FIELD_BYTES = 0x20;
const ASSEMBLY_NAME = 0x10;
const STRING_LENGTH = 0x10;
const STRING_CHARS = 0x14;
const ARRAY_ITEMS = 0x20;
const POINTER = 8;

/* a chain or a list longer than this is a misread, not the game's */
const MOST_ASSEMBLIES = 500;
const MOST_CLASSES = 20_000;
const MOST_CHARS = 200;
const MOST_ITEMS = 20_000;

const ACCESSORS = {
    className: 'mono_class_get_name',
    namespace: 'mono_class_get_namespace',
    parent: 'mono_class_get_parent',
    fieldCount: 'mono_class_num_fields',
    fieldName: 'mono_field_get_name',
    fieldOffset: 'mono_field_get_offset',
    image: 'mono_assembly_get_image',
    statics: 'mono_vtable_get_static_field_data',
} as const;
type Offsets = Record<keyof typeof ACCESSORS | 'fields', number>;

/** An object's or a class's fields: how far into it each is, by name. */
export type Fields = ReadonlyMap<string, number>;

function codeOf(library: ElfLibrary, name: string, length: number): { at: number; code: Buffer } {
    const at = library.symbols.get(name);
    guardNotNull(at, `Mono has no ${name}`);
    return { at, code: library.bytes.subarray(at, at + length) };
}

/* `mov disp(%rdi),%rax; ret`: the displacement */
function loadedOffset(library: ElfLibrary, name: string): number {
    const { code } = codeOf(library, name, 12);
    const c = code[0] === 0x48 ? code.subarray(1) : code;
    guard(c[0] === 0x8b, `${name} isn't a plain load`);
    if (c[1] === 0x07 && c[2] === 0xc3) return 0;
    if (c[1] === 0x47 && c[3] === 0xc3) return c.readInt8(2);
    guard(c[1] === 0x87 && c[6] === 0xc3, `${name} isn't a plain load`);
    return c.readInt32LE(2);
}

function readOffsets(library: ElfLibrary): Offsets {
    const of = (name: string) => loadedOffset(library, name);
    /* the iterator's first step loads the class's field table: `mov disp(%rbx),%rax` */
    const { code } = codeOf(library, 'mono_class_get_fields', 0x60);
    const load = code.indexOf(Buffer.from([0x48, 0x8b, 0x83]));
    guard(load >= 0, 'mono_class_get_fields loads no field table');
    return {
        className: of(ACCESSORS.className),
        namespace: of(ACCESSORS.namespace),
        parent: of(ACCESSORS.parent),
        fieldCount: of(ACCESSORS.fieldCount),
        fieldName: of(ACCESSORS.fieldName),
        fieldOffset: of(ACCESSORS.fieldOffset),
        image: of(ACCESSORS.image),
        statics: of(ACCESSORS.statics),
        fields: code.readInt32LE(load + 3),
    };
}

/* `mov disp(%rip),%rdi`, once: the list of loaded assemblies */
function assemblyList(library: ElfLibrary): number {
    const { at, code } = codeOf(library, 'mono_assembly_foreach', 120);
    const load = Buffer.from([0x48, 0x8b, 0x3d]);
    const found = code.indexOf(load);
    guard(found >= 0 && code.indexOf(load, found + 1) < 0, 'no one list of assemblies');
    return at + found + 7 + code.readInt32LE(found + 3);
}

export class Mono {
    private readonly offsets: Offsets;
    private readonly listAt: number;
    private readonly known = new Map<number, Fields>();

    constructor(
        private readonly memory: Memory,
        library: ElfLibrary,
        base: number,
    ) {
        this.offsets = readOffsets(library);
        this.listAt = base + assemblyList(library);
    }

    pointer(at: number): number {
        return Number(this.memory.read(at, POINTER).readBigUInt64LE(0));
    }
    int(at: number): number {
        return this.memory.read(at, 4).readInt32LE(0);
    }
    floats(at: number, count: number): number[] {
        const b = this.memory.read(at, count * 4);
        return Array.from({ length: count }, (_, i) => b.readFloatLE(i * 4));
    }
    flag(at: number): boolean {
        return this.memory.read(at, 1)[0] !== 0;
    }
    /** A C# string. */
    text(at: number): string {
        if (at === 0) return '';
        const length = this.int(at + STRING_LENGTH);
        guard(length >= 0 && length <= MOST_CHARS, 'a string of no likely length');
        return this.memory.read(at + STRING_CHARS, length * 2).toString('utf16le');
    }

    private name(at: number): string {
        const parts: Buffer[] = [];
        for (let from = at; ; ) {
            guard(parts.length < 8, 'a name that does not end');
            /* never past a page's end: the next one may not be there */
            const part = this.memory.read(from, Math.min(64, 4096 - (from % 4096)));
            const end = part.indexOf(0);
            if (end >= 0) {
                parts.push(part.subarray(0, end));
                break;
            }
            parts.push(part);
            from += part.length;
        }
        return Buffer.concat(parts).toString('latin1');
    }

    /** The loaded assemblies' images, by name. */
    images(): Map<string, number> {
        const images = new Map<string, number>();
        let row = this.pointer(this.listAt);
        for (let n = 0; row !== 0; n++) {
            guard(n < MOST_ASSEMBLIES, 'the list of assemblies does not end');
            const assembly = this.pointer(row);
            const name = this.name(this.pointer(assembly + ASSEMBLY_NAME));
            images.set(name, this.pointer(assembly + this.offsets.image));
            row = this.pointer(row + POINTER);
        }
        return images;
    }

    /** Every class of an image the game has used so far, by `Namespace.Name`. */
    classes(image: number): Map<string, number> {
        const size = this.int(image + CLASS_CACHE + TABLE_SIZE);
        guard(size > 0 && size <= MOST_CLASSES, 'a class table of no likely size');
        const rows = this.memory.read(
            this.pointer(image + CLASS_CACHE + TABLE_ROWS),
            size * POINTER,
        );
        const found = new Map<string, number>();
        /* steps, not names: a misread chain can go round and round the same few */
        let steps = 0;
        for (let i = 0; i < size; i++) {
            let at = Number(rows.readBigUInt64LE(i * POINTER));
            while (at !== 0) {
                guard(steps++ < MOST_CLASSES, 'the class table does not end');
                const row = this.memory.read(at, CLASS_BYTES);
                const word = (offset: number) => Number(row.readBigUInt64LE(offset));
                const namespace = this.name(word(this.offsets.namespace));
                const name = this.name(word(this.offsets.className));
                found.set(namespace === '' ? name : `${namespace}.${name}`, at);
                at = word(NEXT_IN_ROW);
            }
        }
        return found;
    }

    /** Whether Mono has laid out a class's fields, and its parents': it lists a class before that. */
    isReady(cls: number): boolean {
        const count = this.int(cls + this.offsets.fieldCount);
        if (count > 0 && this.pointer(cls + this.offsets.fields) === 0) return false;
        const parent = this.pointer(cls + this.offsets.parent);
        return parent === 0 || this.isReady(parent);
    }

    /** A class's fields, its parents' among them. */
    fields(cls: number): Fields {
        const held = this.known.get(cls);
        if (held) return held;
        const parent = this.pointer(cls + this.offsets.parent);
        const fields = new Map(parent === 0 ? [] : this.fields(parent));
        const count = this.int(cls + this.offsets.fieldCount);
        const table = this.pointer(cls + this.offsets.fields);
        guard(count >= 0 && count <= MOST_ITEMS, 'a class of too many fields');
        /* not kept: Mono may list a class before it lays out its fields */
        guard(count === 0 || table !== 0, 'a class with no fields laid out yet');
        if (count > 0) {
            const rows = this.memory.read(table, count * FIELD_BYTES);
            for (let at = 0; at < rows.length; at += FIELD_BYTES) {
                const name = Number(rows.readBigUInt64LE(at + this.offsets.fieldName));
                fields.set(this.name(name), rows.readInt32LE(at + this.offsets.fieldOffset));
            }
        }
        this.known.set(cls, fields);
        return fields;
    }

    /** Where a class's static fields are, or null before the game has used it. */
    statics(cls: number): number | null {
        const info = this.pointer(cls + RUNTIME_INFO);
        if (info === 0) return null;
        const table = this.pointer(info + POINTER);
        return table === 0 ? null : this.pointer(table + this.offsets.statics);
    }

    /** How many objects a C# `List<T>` holds. */
    listSize(at: number): number {
        const count = this.int(at + fieldOf(this.fields(this.pointer(this.pointer(at))), '_size'));
        guard(count >= 0 && count <= MOST_ITEMS, 'a list of no likely length');
        return count;
    }
    /** The objects of a C# `List<T>`. */
    list(at: number): number[] {
        const fields = this.fields(this.pointer(this.pointer(at)));
        const count = this.listSize(at);
        const items = this.pointer(at + fieldOf(fields, '_items'));
        const rows = this.memory.read(items + ARRAY_ITEMS, count * POINTER);
        return Array.from({ length: count }, (_, i) => Number(rows.readBigUInt64LE(i * POINTER)));
    }
}

export function fieldOf(fields: Fields, name: string): number {
    const at = fields.get(name);
    guardNotNull(at, () => `no field ${name}`);
    return at;
}
