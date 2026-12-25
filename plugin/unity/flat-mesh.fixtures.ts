import { ByteWriter } from './archive.fixtures.js';

type Corner = readonly [number, number];

export interface FakeMesh {
    /** 2 is a strip of lines */
    readonly topology?: number;
    readonly packed?: boolean;
    readonly wide?: boolean;
    /** a second part, of the first three corners */
    readonly bones?: number;
}

/** A mesh of these triangles, by the numbers of their corners. */
export function meshOf(corners: readonly Corner[], triangles: readonly number[], look: FakeMesh = {}) {
    const { topology = 0, packed = false, wide = false, bones = 0 } = look;
    const w = new ByteWriter().string('Quad').i32(1);
    w.u32(0).u32(triangles.length).i32(topology).bytes(new Uint8Array(36));
    /* no shapes, no bones, then what it is packed with */
    w.i32(bones, 0, 0, 0, 0, 0).i32(0);
    w.u8(packed ? 1 : 0).bytes([1, 0, 0]).i32(wide ? 1 : 0);
    const indices = new ByteWriter();
    for (const t of triangles) {
        if (wide) indices.i32(t);
        else indices.i16(t);
    }
    w.i32(indices.length).bytes(indices.done()).align();
    w.i32(0).i32(0).u32(corners.length);
    /* a corner is its place, then where it is on a picture */
    w.i32(2).bytes([0, 0, 0, 3]).bytes([0, 12, 0, 2]);
    w.i32(corners.length * 20);
    for (const [x, y] of corners) w.f32(x, y, 0, 0.5, 0.5);
    return w.done();
}

/** A material of one colour; `picture` is the texture on it, or 0. */
export function materialOf(colour: readonly [number, number, number, number], picture = 0) {
    const w = new ByteWriter().string('backgroundColor').ref(0, 1).string('').i32(0, 0, 0);
    w.i32(1).string('RenderType').string('Opaque').i32(1).string('ALWAYS');
    w.i32(1).string('_MainTex').ref(0, picture).f32(1, 1, 0, 0);
    w.i32(1).string('_Metallic').f32(0);
    return w.i32(2).string('_Color').f32(...colour).string('_EmissionColor').f32(0, 0, 0, 1).done();
}
