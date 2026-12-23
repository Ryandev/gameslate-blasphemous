import { expect, it } from 'vitest';
import { ByteWriter } from './archive.fixtures.js';
import { ByteReader } from './byte-reader.js';
import { readOdin } from './odin.js';

const name = (w: ByteWriter, s: string) => w.u8(0).i32(s.length).bytes(Buffer.from(s));
const read = (w: ByteWriter) => readOdin(new ByteReader(w.done()), w.length);

it('reads nodes, arrays, names and values', () => {
    const w = new ByteWriter();
    /* cells: a new node of a new type, holding an array of two structs */
    name(w.u8(1), 'cells');
    name(w.u8(47).i32(0), 'Some.Type').i32(7);
    w.u8(6).i64(2);
    w.u8(4).u8(48).i32(0).u8(24).i32(-3).u8(5);
    w.u8(4).u8(46);
    name(w.u8(31), 'x').f32(1.5);
    name(w.u8(43), 'on').u8(1);
    w.u8(5).u8(7).u8(5);
    name(w.u8(39), 'wide').u8(1).i32(2).bytes([0x41, 0, 0xac, 0x20]);
    name(w.u8(45), 'none');
    name(w.u8(9), 'again').i32(7);
    name(w.u8(27), 'big').i64(2 ** 40);
    w.u8(49);
    const cells = { '#0': [{ '#0': -3 }, { x: 1.5, on: true }] };
    expect(read(w)).toEqual({ cells, wide: 'A€', none: null, again: cells, big: 2 ** 40 });
});

it('reads an array of plain bytes', () => {
    expect(read(new ByteWriter().u8(8).i32(2, 2).bytes([1, 2, 3, 4]))).toEqual({
        '#0': Uint8Array.of(1, 2, 3, 4),
    });
});

it.each([
    ['an entry it does not know', new ByteWriter().u8(200), /entry 199/],
    ['a reference to nothing', new ByteWriter().u8(10).i32(3), /no node 3/],
])('refuses %s', (_, w, message) => {
    expect(() => read(w)).toThrow(message);
});
