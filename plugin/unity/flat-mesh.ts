import { guard } from '@mabelguide/sdk';
import type { ByteReader } from './byte-reader.js';
import type { Point } from './scene.js';

/*
 * A mesh of one flat colour, as a scene fills a big plain surface with: its triangles, seen from the
 * front, and its material's colour. Unity 2017.4's own fields.
 */

export type Triangle = readonly [Point, Point, Point];

/* a part of a mesh: where its triangles start, how many corners, their shape and its bounds */
const PART_BYTES = 48;
const TRIANGLES = 0;
/* its shapes for morphing (four lists), its bones (two), and its root bone */
const LISTS_BEFORE_INDICES = 6;
/* how it is packed, three flags, and the width of an index */
const FLAGS_BYTES = 4;
const WIDE_INDEX = 1;
/* a channel is its stream, its offset, its number format and how many of them */
const CHANNEL_BYTES = 4;
const FLOAT_FORMAT = 0;
const FLOAT_BYTES = 4;
const STREAM_ALIGN = 16;

export function readTriangles(r: ByteReader): Triangle[] {
    const name = r.string();
    const parts = Array.from({ length: r.i32() }, () => {
        const start = r.u32();
        const count = r.u32();
        guard(r.i32() === TRIANGLES, () => `${name}: a mesh that isn't triangles`);
        r.skip(PART_BYTES - 12);
        return { start, count };
    });
    for (let i = 0; i < LISTS_BEFORE_INDICES; i++)
        guard(r.i32() === 0, () => `${name}: a mesh with bones or shapes isn't read`);
    r.skip(4);
    const isPacked = r.u8() !== 0;
    guard(!isPacked, () => `${name}: a packed mesh isn't read`);
    r.skip(FLAGS_BYTES - 1);
    const isWide = r.i32() === WIDE_INDEX;
    const indices = r.take(r.i32());
    r.align();
    guard(r.i32() === 0, () => `${name}: a mesh that bends isn't read`);
    const corners = readCorners(r, name);
    const view = new DataView(indices.buffer, indices.byteOffset, indices.byteLength);
    const corner = (at: number): Point => {
        const point = corners[isWide ? view.getUint32(at * 4, true) : view.getUint16(at * 2, true)];
        guard(point !== undefined, () => `${name}: a triangle with no such corner`);
        return point;
    };
    return parts.flatMap(({ start, count }) => {
        const first = start / (isWide ? 4 : 2);
        return Array.from({ length: count / 3 }, (_, i): Triangle => {
            const at = first + i * 3;
            return [corner(at), corner(at + 1), corner(at + 2)];
        });
    });
}

/* every corner's x and y */
function readCorners(r: ByteReader, name: string): Point[] {
    r.i32();
    const count = r.u32();
    const channels = Array.from({ length: r.i32() }, () => r.take(CHANNEL_BYTES));
    const [place] = channels;
    guard(
        place?.[0] === 0 && place[1] === 0 && place[2] === FLOAT_FORMAT && (place[3] ?? 0) >= 2,
        () => `${name}: its corners aren't kept as plain numbers`,
    );
    const inFirst = channels.filter(c => c[0] === 0 && (c[3] ?? 0) > 0);
    guard(
        inFirst.every(c => c[2] === FLOAT_FORMAT),
        () => `${name}: its corners are mixed with packed numbers`,
    );
    const stride = inFirst.reduce((sum, c) => sum + (c[3] ?? 0) * FLOAT_BYTES, 0);
    const bytes = r.take(r.i32());
    guard(count * stride <= bytes.length + STREAM_ALIGN, () => `${name}: corners missing`);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return Array.from({ length: count }, (_, i): Point => [
        view.getFloat32(i * stride, true),
        view.getFloat32(i * stride + FLOAT_BYTES, true),
    ]);
}

/* a material keeps its pictures, its numbers, then its colours, each by name */
const REF_BYTES = 12;
const TILING_BYTES = 16;

export interface FlatMaterial {
    readonly name: string;
    /** its `_Color`, red, green, blue and alpha, 0 to 1; null without one */
    readonly colour: readonly [number, number, number, number] | null;
    /** whether it has a picture on it */
    readonly isPlain: boolean;
}

export function readMaterial(r: ByteReader): FlatMaterial {
    const name = r.string();
    r.skip(REF_BYTES);
    r.string();
    /* its light map flags, two padded flags, and where it is in the drawing order */
    r.skip(4 + 4 + 4);
    for (let n = 2 * r.i32(); n > 0; n--) r.string();
    for (let n = r.i32(); n > 0; n--) r.string();
    let isPlain = true;
    for (let n = r.i32(); n > 0; n--) {
        const slot = r.string();
        if (r.ref().id !== 0 && slot === '_MainTex') isPlain = false;
        r.skip(TILING_BYTES);
    }
    for (let n = r.i32(); n > 0; n--) {
        r.string();
        r.f32();
    }
    let colour: FlatMaterial['colour'] = null;
    for (let n = r.i32(); n > 0; n--) {
        const slot = r.string();
        const value = [r.f32(), r.f32(), r.f32(), r.f32()] as const;
        if (slot === '_Color') colour = value;
    }
    return { name, colour, isPlain };
}
