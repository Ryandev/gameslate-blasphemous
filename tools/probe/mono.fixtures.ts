import type { ElfLibrary } from './elf-symbols.js';
import type { Memory } from './mono.js';

/*
 * A made-up Mono: a library whose accessors load from places picked here (none of them the real
 * one's, so nothing can pass by knowing them), and a heap of objects of the game's class names.
 */

export const BASE = 0x10_0000;
const HEAP = 0x7f00_0000_0000;
/* where this Mono keeps each thing */
const AT = { name: 0x48, namespace: 0x50, parent: 0x30, count: 0x94, table: 0xa8 };
const FIELD = { name: 0x08, offset: 0x18 };
const IMAGE = 0x58;
const STATICS = 0x90;
const LIST = 0x5000;

const load = (disp: number, wide = true) => {
    const d = Buffer.alloc(4);
    d.writeInt32LE(disp);
    return Buffer.from([...(wide ? [0x48] : []), 0x8b, 0x87, ...d, 0xc3]);
};
const short = (disp: number) => Buffer.from([0x48, 0x8b, 0x47, disp, 0xc3]);

export function fakeLibrary(changes: Readonly<Record<string, Buffer>> = {}): ElfLibrary {
    const walk = Buffer.alloc(0x60);
    walk.set([0x48, 0x8b, 0x83], 9);
    walk.writeInt32LE(AT.table, 12);
    const each = Buffer.alloc(120);
    each.set([0x48, 0x8b, 0x3d], 20);
    const functions: Record<string, Buffer> = {
        mono_class_get_name: short(AT.name),
        mono_class_get_namespace: short(AT.namespace),
        mono_class_get_parent: short(AT.parent),
        mono_class_num_fields: load(AT.count, false),
        mono_field_get_name: short(FIELD.name),
        mono_field_get_offset: Buffer.from([0x8b, 0x47, FIELD.offset, 0xc3]),
        mono_assembly_get_image: short(IMAGE),
        mono_vtable_get_static_field_data: load(STATICS),
        mono_class_get_fields: walk,
        mono_assembly_foreach: each,
        ...changes,
    };
    const bytes = Buffer.alloc(0x2000);
    const symbols = new Map<string, number>();
    let at = 0x100;
    for (const [name, code] of Object.entries(functions)) {
        if (name === 'mono_assembly_foreach' && code === each)
            each.writeInt32LE(LIST - (at + 20 + 7), 23);
        bytes.set(code, at);
        symbols.set(name, at);
        at += 0x100;
    }
    return { bytes, symbols };
}

export class FakeMemory implements Memory {
    private readonly words = new Map<number, number>();
    private next = HEAP;

    reserve(length: number): number {
        const at = this.next;
        this.next += Math.ceil(length / 16) * 16 + 16;
        for (let i = 0; i < length; i++) this.words.set(at + i, 0);
        return at;
    }
    write(at: number, bytes: Uint8Array): void {
        bytes.forEach((b, i) => this.words.set(at + i, b));
    }
    pointer(at: number, to: number): void {
        const b = Buffer.alloc(8);
        b.writeBigUInt64LE(BigInt(to));
        this.write(at, b);
    }
    int(at: number, value: number): void {
        const b = Buffer.alloc(4);
        b.writeInt32LE(value);
        this.write(at, b);
    }
    text(value: string): number {
        const at = this.reserve(value.length + 128);
        this.write(at, Buffer.from(value));
        return at;
    }
    read(at: number, length: number): Buffer {
        const out = Buffer.alloc(length);
        for (let i = 0; i < length; i++) {
            const byte = this.words.get(at + i);
            if (byte === undefined) throw new Error('memory that is not there');
            out[i] = byte;
        }
        return out;
    }
}

interface FakeClass {
    readonly at: number;
    readonly table: number;
    readonly fields: ReadonlyMap<string, number>;
    readonly size: number;
}

/** The classes of an image, and objects of them. */
export class FakeMono {
    readonly memory = new FakeMemory();
    private readonly rows = new Map<string, FakeClass[]>();
    private readonly made = new Map<string, FakeClass>();

    /** Fields in order, each eight bytes, after the parent's. */
    cls(image: string, fullName: string, fields: readonly string[], parent?: string): void {
        const m = this.memory;
        const at = m.reserve(0x110);
        const dot = fullName.lastIndexOf('.');
        m.pointer(at + AT.name, m.text(fullName.slice(dot + 1)));
        m.pointer(at + AT.namespace, m.text(dot < 0 ? '' : fullName.slice(0, dot)));
        const from = parent === undefined ? undefined : this.of(parent);
        m.pointer(at + AT.parent, from?.at ?? 0);
        const offsets = new Map(from?.fields);
        let size = from?.size ?? 0x10;
        const table = m.reserve(fields.length * 0x20);
        fields.forEach((name, i) => {
            offsets.set(name, size);
            m.pointer(table + i * 0x20 + FIELD.name, m.text(name));
            m.int(table + i * 0x20 + FIELD.offset, size);
            size += 8;
        });
        m.int(at + AT.count, fields.length);
        m.pointer(at + AT.table, table);
        const vtable = m.reserve(STATICS + 8);
        m.pointer(vtable, at);
        const made = { at, table: vtable, fields: offsets, size };
        this.made.set(fullName, made);
        this.rows.set(image, [...(this.rows.get(image) ?? []), made]);
    }

    private of(name: string): FakeClass {
        const cls = this.made.get(name);
        if (!cls) throw new Error(`no class ${name}`);
        return cls;
    }

    object(cls: string, values: Readonly<Record<string, number>> = {}): number {
        const { table, size } = this.of(cls);
        const at = this.memory.reserve(size);
        this.memory.pointer(at, table);
        for (const [name, value] of Object.entries(values)) this.set(cls, at, name, value);
        return at;
    }
    set(cls: string, object: number, name: string, value: number): void {
        const offset = this.of(cls).fields.get(name);
        if (offset === undefined) throw new Error(`${cls} has no ${name}`);
        this.memory.pointer(object + offset, value);
    }
    /** Lists a class as Mono does before it lays out its fields; the call returned lays them out. */
    unready(cls: string): () => void {
        const { at } = this.of(cls);
        const table = Number(this.memory.read(at + AT.table, 8).readBigUInt64LE(0));
        this.memory.pointer(at + AT.table, 0);
        return () => this.memory.pointer(at + AT.table, table);
    }
    /** Makes a class the next one after itself in its row. */
    loop(cls: string): void {
        this.memory.pointer(this.of(cls).at + 0x100, this.of(cls).at);
    }
    /** Where a class's statics are, from now on. */
    use(cls: string): number {
        const { at, table, size } = this.of(cls);
        const statics = this.memory.reserve(size);
        const info = this.memory.reserve(16);
        this.memory.pointer(info + 8, table);
        this.memory.pointer(table + STATICS, statics);
        this.memory.pointer(at + 0xf8, info);
        return statics;
    }
    text(value: string): number {
        const at = this.memory.reserve(0x14 + value.length * 2);
        this.memory.int(at + 0x10, value.length);
        this.memory.write(at + 0x14, Buffer.from(value, 'utf16le'));
        return at;
    }
    list(objects: readonly number[]): number {
        const items = this.memory.reserve(0x20 + objects.length * 8);
        objects.forEach((o, i) => this.memory.pointer(items + 0x20 + i * 8, o));
        return this.object('List', { _items: items, _size: objects.length });
    }

    /** Links the images, two classes to a row: what the library's list leads to. */
    done(): FakeMemory {
        const m = this.memory;
        let next = 0;
        for (const [name, classes] of this.rows) {
            const image = m.reserve(0x400);
            const size = Math.ceil(classes.length / 2);
            const table = m.reserve(size * 8);
            classes.forEach((c, i) => {
                if (i % 2 === 0) m.pointer(table + (i / 2) * 8, c.at);
                else m.pointer((classes[i - 1]?.at ?? 0) + 0x100, c.at);
            });
            m.int(image + 0x3d0 + 0x18, size);
            m.pointer(image + 0x3d0 + 0x20, table);
            const assembly = m.reserve(IMAGE + 8);
            m.pointer(assembly + 0x10, m.text(name));
            m.pointer(assembly + IMAGE, image);
            const row = m.reserve(16);
            m.pointer(row, assembly);
            m.pointer(row + 8, next);
            next = row;
        }
        m.reserve(0);
        m.pointer(BASE + LIST, next);
        return m;
    }
}
