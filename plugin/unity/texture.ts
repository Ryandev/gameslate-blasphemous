import { guard } from '@mabelguide/sdk';
import type { FoundObject } from './game-files.js';

/** A picture's texture, read as plain RGBA. */
export interface Texture {
    readonly name: string;
    readonly width: number;
    readonly height: number;
    /** RGBA, top row first */
    readonly pixels: Uint8Array;
}

/* TextureFormat.RGBA32: four bytes a pixel, uncompressed */
const RGBA32 = 4;
const PIXEL_BYTES = 4;

/* Unity keeps a picture bottom row first */
function topRowFirst(data: Uint8Array, width: number, height: number): Uint8Array {
    const rowBytes = width * PIXEL_BYTES;
    const out = new Uint8Array(rowBytes * height);
    for (let y = 0; y < height; y++)
        out.set(data.subarray(y * rowBytes, (y + 1) * rowBytes), (height - 1 - y) * rowBytes);
    return out;
}

export function readTexture({ file, id }: FoundObject): Texture {
    const r = file.reader(id);
    const name = r.string();
    r.i32();
    r.bool();
    r.align();
    const [width, height] = [r.i32(), r.i32()];
    r.i32();
    const format = r.i32();
    guard(format === RGBA32, () => `${name}: texture format ${format} isn't read`);
    /* mip levels, a padded readable flag, how many images and of what shape, its filtering and
     * wrapping (six words), its lightmap use and its colour space */
    r.skip(4);
    r.bool();
    r.align();
    r.skip(4 * 2 + 4 * 6 + 4 * 2);
    const held = r.i32();
    const size = width * height * PIXEL_BYTES;
    if (held > 0) return { name, width, height, pixels: topRowFirst(r.take(held), width, height) };
    /* kept beside the file, in its own stream */
    const offset = r.u32();
    const streamed = r.u32();
    guard(streamed >= size, () => `${name}: ${streamed} bytes for ${width}×${height}`);
    const stream = r.string().split('/').at(-1) ?? '';
    return {
        name,
        width,
        height,
        pixels: topRowFirst(file.readStream(stream, offset, size), width, height),
    };
}
