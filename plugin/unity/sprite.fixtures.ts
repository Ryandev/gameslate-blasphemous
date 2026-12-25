import { ByteWriter } from './archive.fixtures.js';

/** A texture kept in its own object, as RGBA with the bottom row first. */
export const textureOf = (name: string, width: number, height: number, pixels: Uint8Array) =>
    new ByteWriter()
        .string(name)
        .i32(0, 0, width, height, pixels.length, 4, 1, 0)
        .bytes(new Uint8Array(40))
        .i32(pixels.length)
        .bytes(pixels)
        .done();

type Rect = readonly [x: number, y: number, width: number, height: number];

/* pixels a unit, then the point of it that stands where its object does */
export type Hold = readonly [perUnit: number, x: number, y: number];

/** A sprite drawing that rectangle of a sheet beside it, its place counted from the bottom. */
export const spriteOn = (sheet: number, rect: Rect, atlas = 0, hold: Hold = [1, 0, 0], name = 'picture') =>
    new ByteWriter()
        .string(name)
        .f32(...rect)
        .bytes(new Uint8Array(24))
        .f32(...hold)
        .bytes(new Uint8Array(4))
        .i32(1)
        .bytes(new Uint8Array(24))
        .i32(1)
        .string('a tag')
        .ref(0, atlas)
        .ref(0, sheet)
        .ref(0, 0)
        .done();
