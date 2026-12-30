import { guard } from '@mabelguide/sdk';

/** Reads Unity's little-endian data in order; the bundle's own header is big-endian (`be…`). */
export class ByteReader {
    private readonly view: DataView;

    constructor(
        readonly bytes: Uint8Array,
        public at = 0,
    ) {
        this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }

    u8(): number {
        return this.view.getUint8(this.at++);
    }
    bool(): boolean {
        return this.u8() !== 0;
    }
    u16(): number {
        return this.step(2, this.view.getUint16(this.at, true));
    }
    i16(): number {
        return this.step(2, this.view.getInt16(this.at, true));
    }
    i32(): number {
        return this.step(4, this.view.getInt32(this.at, true));
    }
    u32(): number {
        return this.step(4, this.view.getUint32(this.at, true));
    }
    f32(): number {
        return this.step(4, this.view.getFloat32(this.at, true));
    }
    f64(): number {
        return this.step(8, this.view.getFloat64(this.at, true));
    }
    /** A 64-bit integer as a number: Unity's object ids in these files are small. */
    i64(): number {
        const low = this.view.getUint32(this.at, true);
        const high = this.view.getInt32(this.at + 4, true);
        const value = high * 2 ** 32 + low;
        guard(Number.isSafeInteger(value), 'a 64-bit integer past 2^53');
        return this.step(8, value);
    }
    beU16(): number {
        return this.step(2, this.view.getUint16(this.at));
    }
    beU32(): number {
        return this.step(4, this.view.getUint32(this.at));
    }
    beU64(): number {
        return this.beU32() * 2 ** 32 + this.beU32();
    }

    skip(length: number): void {
        this.at += length;
    }
    align(): void {
        this.at = (this.at + 3) & ~3;
    }
    take(length: number): Uint8Array {
        guard(
            length >= 0 && this.at + length <= this.bytes.length,
            () => `${length} bytes at ${this.at} of ${this.bytes.length}`,
        );
        const out = this.bytes.subarray(this.at, this.at + length);
        this.at += length;
        return out;
    }

    /** A NUL-terminated string. */
    cString(): string {
        const end = this.bytes.indexOf(0, this.at);
        guard(end >= 0, 'a string with no end');
        const text = utf8(this.bytes.subarray(this.at, end));
        this.at = end + 1;
        return text;
    }
    /** A string with its length before it, padded to four bytes. */
    string(): string {
        const text = utf8(this.take(this.i32()));
        this.align();
        return text;
    }
    /** A reference to another object: which file (0 is this one) and its id there. */
    ref(): ObjectRef {
        return { file: this.i32(), id: this.i64() };
    }

    private step(length: number, value: number): number {
        this.at += length;
        return value;
    }
}

export interface ObjectRef {
    readonly file: number;
    readonly id: number;
}

/* the sandbox has no TextDecoder */
export function utf8(bytes: Uint8Array): string {
    let text = '';
    for (let i = 0; i < bytes.length; ) {
        const first = bytes[i++] ?? 0;
        const extra = first < 0x80 ? 0 : first < 0xe0 ? 1 : first < 0xf0 ? 2 : 3;
        guard(first < 0x80 || first >= 0xc0, 'text that is not UTF-8');
        let code = extra === 0 ? first : first & (0x3f >> extra);
        for (let k = 0; k < extra; k++) {
            const next = bytes[i++];
            guard(next !== undefined && (next & 0xc0) === 0x80, 'text that is not UTF-8');
            code = (code << 6) | (next & 0x3f);
        }
        guard(code <= 0x10ffff, 'text that is not UTF-8');
        text += String.fromCodePoint(code);
    }
    return text;
}
