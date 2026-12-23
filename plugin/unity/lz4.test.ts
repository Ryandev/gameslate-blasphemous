import { describe, expect, it } from 'vitest';
import { lz4Decompress } from './lz4.js';

const bytes = (...b: Array<number | string>) =>
    Uint8Array.from(b.flatMap(x => (typeof x === 'string' ? [...Buffer.from(x)] : [x])));
const text = (b: Uint8Array) => Buffer.from(b).toString();

/* thirty, no two alike */
const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCD';

describe('lz4Decompress', () => {
    it.each([
        ['literals alone', bytes(0x50, 'hello'), 'hello'],
        ['a match further back', bytes(0x40, 'abcd', 4, 0, 0x10, '!'), 'abcdabcd!'],
        ['a match over what it writes (a run)', bytes(0x13, 'a', 1, 0, 0x10, 'b'), 'aaaaaaaab'],
        [
            'long literals and a long match',
            bytes(0xff, 5, 'abcdefghijklmnopqrst', 20, 0, 6, 0x10, '.'),
            'abcdefghijklmnopqrst'.repeat(2) + 'abcde.',
        ],
        [
            'a long match clear of what it writes',
            bytes(0xff, 15, LETTERS, 30, 0, 11, 0x10, '.'),
            `${LETTERS}${LETTERS}.`,
        ],
    ])('reads %s', (_, packed, whole) => {
        expect(text(lz4Decompress(packed, whole.length))).toBe(whole);
    });

    it.each([
        ['ends early', bytes(0x50, 'hel'), 5, /literals run past/],
        ['refers to before its start', bytes(0x10, 'a', 9, 0, 0), 9, /out of range/],
        ['refers nowhere', bytes(0x10, 'a', 0, 0, 0), 9, /out of range/],
        ['is shorter than promised', bytes(0x10, 'a'), 2, /1 bytes where 2/],
        ['stops inside a match', bytes(0x10, 'a', 1), 9, /ends early/],
    ])('refuses a block that %s', (_, packed, size, message) => {
        expect(() => lz4Decompress(packed, size)).toThrow(message);
    });
});
