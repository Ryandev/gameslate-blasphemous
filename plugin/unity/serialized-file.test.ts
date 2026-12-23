import { describe, expect, it } from 'vitest';
import { fakeSerializedFile } from './archive.fixtures.js';
import { SerializedFile, type FileStore } from './serialized-file.js';

const store = (bytes: Uint8Array): FileStore => ({
    sizeOf: () => bytes.length,
    read: (_, offset, length) => bytes.slice(offset, offset + length),
});
const objects = [
    { id: 1, classId: 1, data: Uint8Array.of(9, 8, 7) },
    { id: 5, classId: 114, data: Uint8Array.of(1), script: { file: 2, id: 33 } },
    { id: 6, classId: 114, data: Uint8Array.of(2), script: null },
];
const bytes = fakeSerializedFile(objects, ['scripts.assets', 'more.assets']);

describe('SerializedFile', () => {
    it.each([
        ['by range', new SerializedFile(store(bytes), 'level0')],
        ['whole', new SerializedFile(store(bytes), 'level0').loadWhole()],
    ])('reads its objects %s', (_, file) => {
        expect([...file.idsOf(114)]).toEqual([5, 6]);
        expect(file.data(1)).toEqual(Uint8Array.of(9, 8, 7));
        expect(file.data(6)).toEqual(Uint8Array.of(2));
        expect(file.classOf(5)).toBe(114);
        expect(() => file.data(7)).toThrow('level0: no object 7');
    });

    it("names a script's file, and knows a missing script", () => {
        const file = new SerializedFile(store(bytes), 'level0');
        expect(file.scriptOf(5)).toEqual({ file: 2, id: 33 });
        expect(file.scriptOf(6)).toBeNull();
        expect(file.fileName({ file: 2, id: 33 })).toBe('more.assets');
        expect(file.fileName({ file: 0, id: 1 })).toBe('level0');
        expect(() => file.fileName({ file: 3, id: 1 })).toThrow('names no file 3');
    });

    it('reads an object past 2 GB, where a signed offset would be negative (BLAS-01)', () => {
        const far = 0x9000_0000;
        const table = fakeSerializedFile([{ id: 4, classId: 1, data: Uint8Array.of(42) }]);
        const view = new DataView(table.buffer);
        const dataStart = view.getUint32(12);
        /* the object's row ends the table but for two empty lists: offset, size, type */
        const offsetAt = dataStart - 20;
        expect(view.getUint32(offsetAt + 4, true)).toBe(1);
        view.setUint32(offsetAt, far, true);
        const asked: number[] = [];
        const file = new SerializedFile(
            {
                sizeOf: () => far * 1.5,
                read: (_, offset, length) => {
                    if (offset < far) return table.slice(offset, offset + length);
                    asked.push(offset);
                    return Uint8Array.of(42);
                },
            },
            'resources.assets',
        );
        expect(file.data(4)).toEqual(Uint8Array.of(42));
        expect(asked).toEqual([dataStart + far]);
    });

    it('refuses another format', () => {
        const other = bytes.slice();
        other[11] = 22;
        expect(() => new SerializedFile(store(other), 'level0')).toThrow('format 22, not 17');
    });
});
