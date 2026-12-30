import { guard } from '@mabelguide/sdk';
import type { ByteReader, ObjectRef } from './byte-reader.js';

/** What every renderer starts with. */
export interface RendererRow {
    readonly gameObject: number;
    readonly enabled: boolean;
    readonly material: ObjectRef | null;
    /** drawn low first: by layer, then by order in it */
    readonly layer: number;
    readonly order: number;
}

/** What a SpriteRenderer draws, and in what order: Unity 2017.4's own fields. */
export interface SpriteRow extends RendererRow {
    readonly sprite: ObjectRef;
    /** red, green, blue and alpha, each 0 to 1: what the picture is multiplied by */
    readonly tint: readonly [number, number, number, number];
    readonly flipX: boolean;
    readonly flipY: boolean;
    readonly mode: DrawMode;
    /** in the renderer's own units, for a mode other than `whole` */
    readonly size: readonly [width: number, height: number];
}

export type DrawMode = 'whole' | 'stretched' | 'tiled';
/* SpriteDrawMode: Simple, Sliced, Tiled. A sliced one keeps its border's size: drawn as stretched. */
const MODES: readonly DrawMode[] = ['whole', 'stretched', 'tiled'];

/* seven flags, padded: enabled, how it casts and takes shadows, probes */
const FLAGS_END = 20;
/* its place in the light maps: two numbers and two tilings */
const LIGHT_MAP_BYTES = 4 + 32;
/* static batching, three anchors, then the sorting layer's own id */
const BEFORE_LAYER_BYTES = 4 + 12 * 3 + 4;

export function readRenderer(r: ByteReader): RendererRow {
    const gameObject = r.ref().id;
    const enabled = r.bool();
    r.at = FLAGS_END;
    r.skip(LIGHT_MAP_BYTES);
    const materials = Array.from({ length: r.i32() }, () => r.ref());
    r.skip(BEFORE_LAYER_BYTES);
    const layer = r.i16();
    const order = r.i16();
    const material = materials.find(m => m.id !== 0) ?? null;
    return { gameObject, enabled, material, layer, order };
}

export function readSpriteRenderer(r: ByteReader): SpriteRow {
    const row = readRenderer(r);
    const sprite = r.ref();
    const tint = [r.f32(), r.f32(), r.f32(), r.f32()] as const;
    const flipX = r.bool();
    const flipY = r.bool();
    r.align();
    const drawMode = r.i32();
    const mode = MODES[drawMode];
    guard(mode !== undefined, () => `a sprite drawn in mode ${drawMode}`);
    const size = [r.f32(), r.f32()] as const;
    return { ...row, sprite, tint, flipX, flipY, mode, size };
}
