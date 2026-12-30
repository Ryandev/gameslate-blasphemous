import { guard } from '@mabelguide/sdk';

/*
 * LZ4 block decompression, written from the published block format: a token's high nibble is the
 * run of literals, its low nibble the match length less four, each extended by 255-byte steps.
 */

const MIN_MATCH = 4;
const NIBBLE_FULL = 15;
/* below this a byte loop beats a call into the typed array in QuickJS */
const LOOP_BYTES = 24;

function copyWithinOutput(out: Uint8Array, at: number, distance: number, length: number): void {
    if (length <= distance && length > LOOP_BYTES) {
        out.copyWithin(at, at - distance, at - distance + length);
        return;
    }
    /* a match may overlap what it writes (a run of one byte): it is copied byte by byte */
    for (let i = 0; i < length; i++) out[at + i] = out[at - distance + i] ?? 0;
}

/** The `size` bytes an LZ4 block holds. Throws when the block doesn't hold exactly that. */
export function lz4Decompress(src: Uint8Array, size: number): Uint8Array {
    const out = new Uint8Array(size);
    let s = 0;
    let d = 0;
    const next = (): number => {
        const b = src[s++];
        guard(b !== undefined, 'lz4: the block ends early');
        return b;
    };
    const extended = (nibble: number): number => {
        let n = nibble;
        if (nibble !== NIBBLE_FULL) return n;
        for (let b = 255; b === 255; ) {
            b = next();
            n += b;
        }
        return n;
    };
    while (s < src.length) {
        const token = next();
        const literals = extended(token >> 4);
        guard(s + literals <= src.length && d + literals <= size, 'lz4: literals run past the end');
        out.set(src.subarray(s, s + literals), d);
        s += literals;
        d += literals;
        if (s >= src.length) break;
        const distance = next() | (next() << 8);
        const length = extended(token & NIBBLE_FULL) + MIN_MATCH;
        guard(distance > 0 && distance <= d && d + length <= size, 'lz4: a match out of range');
        copyWithinOutput(out, d, distance, length);
        d += length;
    }
    guard(d === size, () => `lz4: ${d} bytes where ${size} were promised`);
    return out;
}
