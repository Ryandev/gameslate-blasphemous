import { describe, expect, it } from 'vitest';
import { ByteWriter, fakeArchive, inputOf, lz4Literals } from './archive.fixtures.js';
import { isUnityArchive, UnityArchive } from './bundle.js';

/* longer than two of the fixture's blocks, so reads cross them */
const long = Uint8Array.from({ length: 2500 }, (_, i) => (i * 7) % 251);
const files = new Map([
    ['first', Uint8Array.of(1, 2, 3)],
    ['long', long],
]);
const archive = () => new UnityArchive(inputOf('data.unity3d', fakeArchive(files)));

describe('UnityArchive', () => {
    it('reads a file by range, across its blocks (BLAS-01)', () => {
        expect(archive().read('long', 0, 2500)).toEqual(long);
        expect(archive().read('long', 990, 1100)).toEqual(long.subarray(990, 2090));
        expect(archive().read('first', 1, 2)).toEqual(Uint8Array.of(2, 3));
    });

    it('unpacks only the blocks a read touches', () => {
        const whole = inputOf('data.unity3d', fakeArchive(files));
        const reads: number[] = [];
        const input = {
            ...whole,
            read: (at: number, n: number) => {
                reads.push(n);
                return whole.read(at, n);
            },
        };
        const opened = new UnityArchive(input);
        reads.length = 0;
        opened.read('long', 10, 20);
        opened.read('long', 30, 20);
        expect(reads).toHaveLength(1);
    });

    it('reads a file that starts past 4 GB (BLAS-01)', () => {
        /* two blocks of 3 GB that are only named, then one of five bytes */
        const big = 0xc000_0000;
        const info = new ByteWriter().bytes(new Uint8Array(16)).beU32(3);
        info.beU32(big).beU32(0).beU16(3).beU32(big).beU32(0).beU16(3);
        info.beU32(5).beU32(5).beU16(0).beU32(1);
        info.beU64(2 * big + 1).beU64(3).beU32(4).cString('far');
        const packed = lz4Literals(info.done());
        const w = new ByteWriter().cString('UnityFS').beU32(6).cString('5.x.x').cString('x');
        w.beU64(0).beU32(packed.length).beU32(info.length).beU32(0x43).bytes(packed);
        w.bytes([0, 7, 8, 9, 0]).bytes(new Uint8Array(256));
        const opened = new UnityArchive(inputOf('data.unity3d', w.done()));
        expect(opened.read('far', 0, 3)).toEqual(Uint8Array.of(7, 8, 9));
    });

    it('reads right once it holds more blocks than it keeps', () => {
        const wide = Uint8Array.from({ length: 80_000 }, (_, i) => (i * 7) % 251);
        const opened = new UnityArchive(
            inputOf('data.unity3d', fakeArchive(new Map([['wide', wide]]))),
        );
        for (const at of [0, 40_000, 79_000, 0])
            expect(opened.read('wide', at, 1000)).toEqual(wide.subarray(at, at + 1000));
        expect(opened.read('wide', 0, wide.length)).toEqual(wide);
        expect(opened.read('wide', 0, 1000)).toEqual(wide.subarray(0, 1000));
    });

    it('says which file or range it does not hold', () => {
        expect(() => archive().read('none', 0, 1)).toThrow('holds no none');
        expect(() => archive().read('first', 2, 2)).toThrow('first: 2 bytes at 2 of 3');
        expect(archive().has('first')).toBe(true);
        expect(archive().has('none')).toBe(false);
    });

    it('knows an archive from another file', () => {
        expect(isUnityArchive(inputOf('a', fakeArchive(files)))).toBe(true);
        expect(isUnityArchive(inputOf('a', new Uint8Array(300)))).toBe(false);
        expect(isUnityArchive(inputOf('a', new Uint8Array(3)))).toBe(false);
        expect(() => new UnityArchive(inputOf('x.bin', new Uint8Array(300)))).toThrow(
            "x.bin isn't a Unity archive",
        );
    });
});
