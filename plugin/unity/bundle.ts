import { guard, type InputFile } from '@mabelguide/sdk';
import { ByteReader } from './byte-reader.js';
import { lz4Decompress } from './lz4.js';
import { need } from './need.js';

/*
 * A UnityFS archive (`data.unity3d`): a list of blocks, each compressed on its own, holding the
 * game's files end to end. Files are read by range, a block at a time: the whole is gigabytes.
 */

const SIGNATURE = 'UnityFS';
const HEADER_BYTES = 256;
const INFO_HASH_BYTES = 16;
const COMPRESSION_MASK = 0x3f;
const INFO_AT_END = 0x80;
const CACHED_BLOCKS = 64;

interface Block {
    /** where its bytes go in the files laid end to end */
    readonly start: number;
    readonly size: number;
    /** where it is in the archive */
    readonly offset: number;
    readonly packedSize: number;
    readonly compression: number;
}

function unpack(raw: Uint8Array, size: number, compression: number): Uint8Array {
    if (compression === 0) return raw;
    /* 2 is LZ4, 3 LZ4HC: one format */
    guard(
        compression === 2 || compression === 3,
        () => `data.unity3d: compression ${compression} isn't read`,
    );
    return lz4Decompress(raw, size);
}

/** Whether a file starts as a Unity archive. */
export function isUnityArchive(file: InputFile): boolean {
    if (file.size < HEADER_BYTES) return false;
    const head = file.read(0, SIGNATURE.length + 1);
    return (
        head[SIGNATURE.length] === 0 &&
        [...SIGNATURE].every((c, i) => head[i] === c.charCodeAt(0))
    );
}

export class UnityArchive {
    readonly unityVersion: string;
    private readonly blocks: Block[] = [];
    private readonly files = new Map<string, { start: number; size: number }>();
    private readonly cache = new Map<number, Uint8Array>();

    constructor(private readonly input: InputFile) {
        guard(isUnityArchive(input), () => `${input.name} isn't a Unity archive`);
        const head = new ByteReader(input.read(0, HEADER_BYTES));
        head.cString();
        head.beU32();
        head.cString();
        this.unityVersion = head.cString();
        head.beU64();
        const packed = head.beU32();
        const size = head.beU32();
        const flags = head.beU32();
        guard((flags & INFO_AT_END) === 0, 'data.unity3d: its block list is at the end');
        const info = unpack(input.read(head.at, packed), size, flags & COMPRESSION_MASK);
        this.readInfo(new ByteReader(info, INFO_HASH_BYTES), head.at + packed);
    }

    private readInfo(info: ByteReader, firstBlock: number): void {
        let start = 0;
        let offset = firstBlock;
        for (let n = info.beU32(); n > 0; n--) {
            const size = info.beU32();
            const packedSize = info.beU32();
            const compression = info.beU16() & COMPRESSION_MASK;
            this.blocks.push({ start, size, offset, packedSize, compression });
            start += size;
            offset += packedSize;
        }
        for (let n = info.beU32(); n > 0; n--) {
            const fileStart = info.beU64();
            const size = info.beU64();
            info.beU32();
            this.files.set(info.cString(), { start: fileStart, size });
        }
    }

    has(name: string): boolean {
        return this.files.has(name);
    }
    sizeOf(name: string): number {
        return this.fileOf(name).size;
    }

    read(name: string, offset: number, length: number): Uint8Array {
        const file = this.fileOf(name);
        guard(
            offset >= 0 && length >= 0 && offset + length <= file.size,
            () => `${name}: ${length} bytes at ${offset} of ${file.size}`,
        );
        const out = new Uint8Array(length);
        let at = file.start + offset;
        for (let k = this.blockAt(at), done = 0; done < length; k++) {
            const from = at - this.blockOf(k).start;
            const part = this.unpacked(k).subarray(from, from + length - done);
            guard(part.length > 0, () => `${name}: the archive ends inside it`);
            out.set(part, done);
            done += part.length;
            at += part.length;
        }
        return out;
    }

    private fileOf(name: string): { start: number; size: number } {
        return need(this.files.get(name), () => `data.unity3d holds no ${name}`);
    }
    private blockOf(k: number): Block {
        return need(this.blocks[k], () => `data.unity3d has no block ${k}`);
    }

    /* the last block starting at or before `at` */
    private blockAt(at: number): number {
        let low = 0;
        let high = this.blocks.length;
        while (high - low > 1) {
            const middle = (low + high) >> 1;
            if (this.blockOf(middle).start <= at) low = middle;
            else high = middle;
        }
        return low;
    }

    private unpacked(k: number): Uint8Array {
        const held = this.cache.get(k);
        if (held) return held;
        const block = this.blockOf(k);
        const bytes = unpack(
            this.input.read(block.offset, block.packedSize),
            block.size,
            block.compression,
        );
        const oldest = this.cache.keys().next();
        if (this.cache.size >= CACHED_BLOCKS && !oldest.done) this.cache.delete(oldest.value);
        this.cache.set(k, bytes);
        return bytes;
    }
}
