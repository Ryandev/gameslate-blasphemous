import type { InputFile } from '@mabelguide/sdk';

/*
 * A small Unity archive written by hand for the tests, in the format `data.unity3d` has: no byte of
 * it is a game's.
 */

export class ByteWriter {
    private readonly out: number[] = [];

    get length(): number {
        return this.out.length;
    }
    done(): Uint8Array {
        return Uint8Array.from(this.out);
    }
    bytes(b: Iterable<number>): this {
        for (const x of b) this.out.push(x & 0xff);
        return this;
    }
    u8(v: number): this {
        return this.bytes([v]);
    }
    private number(size: number, write: (view: DataView) => void): this {
        const b = new Uint8Array(size);
        write(new DataView(b.buffer));
        return this.bytes(b);
    }
    i16(v: number): this {
        return this.number(2, d => d.setInt16(0, v, true));
    }
    i32(...vs: number[]): this {
        for (const v of vs) this.number(4, d => d.setInt32(0, v, true));
        return this;
    }
    u32(v: number): this {
        return this.number(4, d => d.setUint32(0, v, true));
    }
    f32(...vs: number[]): this {
        for (const v of vs) this.number(4, d => d.setFloat32(0, v, true));
        return this;
    }
    i64(v: number): this {
        return this.number(8, d => d.setBigInt64(0, BigInt(v), true));
    }
    beU16(v: number): this {
        return this.number(2, d => d.setUint16(0, v));
    }
    beU32(v: number): this {
        return this.number(4, d => d.setUint32(0, v));
    }
    beU64(v: number): this {
        return this.number(8, d => d.setBigUint64(0, BigInt(v)));
    }
    align(): this {
        while (this.out.length % 4 !== 0) this.out.push(0);
        return this;
    }
    cString(s: string): this {
        return this.bytes(Buffer.from(s)).u8(0);
    }
    string(s: string): this {
        const b = Buffer.from(s);
        return this.i32(b.length).bytes(b).align();
    }
    ref(file: number, id: number): this {
        return this.i32(file).i64(id);
    }
}

export const inputOf = (name: string, bytes: Uint8Array): InputFile => ({
    name,
    size: bytes.length,
    read: (offset, length) => bytes.slice(offset, offset + length),
});

/** LZ4 that only holds literals: valid, and no smaller. */
export function lz4Literals(src: Uint8Array): Uint8Array {
    const w = new ByteWriter();
    w.u8(Math.min(src.length, 15) << 4);
    if (src.length >= 15) {
        let left = src.length - 15;
        for (; left >= 255; left -= 255) w.u8(255);
        w.u8(left);
    }
    return w.bytes(src).done();
}

const BLOCK_BYTES = 1000;

export function fakeArchive(files: ReadonlyMap<string, Uint8Array>): Uint8Array {
    const all = new ByteWriter();
    const starts = [...files].map(([name, bytes]) => {
        const start = all.length;
        all.bytes(bytes);
        return { name, start, size: bytes.length };
    });
    const data = all.done();
    const blocks: Array<{ size: number; packed: Uint8Array }> = [];
    for (let at = 0; at < data.length; at += BLOCK_BYTES) {
        const part = data.subarray(at, at + BLOCK_BYTES);
        blocks.push({ size: part.length, packed: lz4Literals(part) });
    }
    const info = new ByteWriter().bytes(new Uint8Array(16)).beU32(blocks.length);
    for (const b of blocks) info.beU32(b.size).beU32(b.packed.length).beU16(3);
    info.beU32(starts.length);
    for (const f of starts) info.beU64(f.start).beU64(f.size).beU32(4).cString(f.name);
    const packedInfo = lz4Literals(info.done());
    const w = new ByteWriter().cString('UnityFS').beU32(6).cString('5.x.x').cString('2017.4.40f1');
    w.beU64(0).beU32(packedInfo.length).beU32(info.length).beU32(0x43).bytes(packedInfo);
    for (const b of blocks) w.bytes(b.packed);
    /* an archive is never shorter than the first read of its header */
    while (w.length < 256) w.u8(0);
    return w.done();
}

export interface FakeObject {
    readonly id: number;
    readonly classId: number;
    readonly data: Uint8Array;
    /** a MonoBehaviour's script: null for one the developers deleted */
    readonly script?: { file: number; id: number } | null;
}

/** A serialized file, format 17 with no type trees; each object gets a type row of its own. */
export function fakeSerializedFile(
    objects: readonly FakeObject[],
    externals: readonly string[] = [],
): Uint8Array {
    const scripts = objects.flatMap(o => (o.script ? [o.script] : []));
    const meta = new ByteWriter().bytes(new Uint8Array(20)).cString('2017.4.40f1').i32(24).u8(0);
    meta.i32(objects.length);
    for (const o of objects) {
        meta.i32(o.classId).u8(0).i16(o.script ? scripts.indexOf(o.script) : -1);
        meta.bytes(new Uint8Array(o.classId === 114 ? 32 : 16));
    }
    const data = new ByteWriter();
    meta.i32(objects.length);
    objects.forEach((o, i) => {
        meta.align().i64(o.id).u32(data.length).u32(o.data.length).i32(i);
        data.bytes(o.data).align();
    });
    meta.i32(scripts.length);
    for (const s of scripts) meta.i32(s.file).align().i64(s.id);
    meta.i32(externals.length);
    for (const name of externals) meta.cString('').bytes(new Uint8Array(20)).cString(name);
    const metaBytes = meta.align().done();
    const header = new ByteWriter()
        .beU32(metaBytes.length - 20)
        .beU32(metaBytes.length + data.length)
        .beU32(17)
        .beU32(metaBytes.length)
        .bytes([0, 0, 0, 0]);
    return new ByteWriter().bytes(header.done()).bytes(metaBytes.subarray(20)).bytes(data.done()).done();
}
