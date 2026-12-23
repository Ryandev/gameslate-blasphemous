import { expect, it } from 'vitest';
import { ByteWriter, fakeSerializedFile, inputOf, fakeArchive } from './archive.fixtures.js';
import { UnityArchive } from './bundle.js';
import { SerializedFile } from './serialized-file.js';
import { readTexture } from './texture.js';

const PIXELS = [1, 1, 1, 255, 2, 2, 2, 255, 3, 3, 3, 255, 4, 4, 4, 255];
const TOP_FIRST = [3, 3, 3, 255, 4, 4, 4, 255, 1, 1, 1, 255, 2, 2, 2, 255];

const head = (format = 4) =>
    new ByteWriter()
        .string('logo')
        .i32(0, 0, 2, 2, 16, format, 1, 0)
        .bytes(new Uint8Array(40));
const read = (data: ByteWriter) => {
    const files = new Map([
        ['a.assets', fakeSerializedFile([{ id: 1, classId: 28, data: data.done() }])],
        ['a.assets.resS', Uint8Array.of(0, 0, ...PIXELS)],
    ]);
    const archive = new UnityArchive(inputOf('data.unity3d', fakeArchive(files)));
    return readTexture({ file: new SerializedFile(archive, 'a.assets'), id: 1 });
};

it.each([
    ['in the file', head().i32(16).bytes(PIXELS)],
    ['in its stream', head().i32(0).u32(2).u32(16).string('archive:/x/a.assets.resS')],
])('reads a picture kept %s, top row first', (_, data) => {
    expect(read(data)).toEqual({
        name: 'logo',
        width: 2,
        height: 2,
        pixels: Uint8Array.from(TOP_FIRST),
    });
});

it('reads a stream past 2 GB (BLAS-01)', () => {
    const far = 0x9000_0000;
    const data = head().i32(0).u32(far).u32(16).string('archive:/x/a.assets.resS');
    const file = fakeSerializedFile([{ id: 1, classId: 28, data: data.done() }]);
    const store = {
        sizeOf: () => file.length,
        read: (name: string, offset: number, length: number) => {
            if (name === 'a.assets') return file.slice(offset, offset + length);
            expect(offset).toBe(far);
            return Uint8Array.from(PIXELS);
        },
    };
    const { pixels } = readTexture({ file: new SerializedFile(store, 'a.assets'), id: 1 });
    expect(pixels).toEqual(Uint8Array.from(TOP_FIRST));
});

it('refuses a compressed picture', () => {
    expect(() => read(head(12).i32(16).bytes(PIXELS))).toThrow("format 12 isn't read");
});
