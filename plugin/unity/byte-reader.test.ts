import { expect, it } from 'vitest';
import { utf8 } from './byte-reader.js';

it.each(['plain', 'Ñoño', '’', '日本', '🗝 key'])('reads %s as UTF-8', text => {
    expect(utf8(Buffer.from(text))).toBe(text);
});

it.each([
    ['cut short', [0xe2, 0x80]],
    ['starting mid-letter', [0x80, 0x41]],
    ['a letter broken off by another', [0xc3, 0x41]],
])('refuses text %s', (_, bytes) => {
    expect(() => utf8(Uint8Array.from(bytes))).toThrow('not UTF-8');
});
