import { guard } from '@gameslate/sdk';
import type { ByteReader } from './byte-reader.js';
import { componentsOf, type UnityGame } from './game-files.js';
import { need } from './need.js';
import { CLASS, type SerializedFile } from './serialized-file.js';

/*
 * A scene's objects in the world: where each GameObject stands once its parents are applied,
 * whether it is switched on, its 2D colliders and its scripts. Depth (z) is dropped.
 */

export type Point = readonly [x: number, y: number];

/** x' = a·x + b·y + e, y' = c·x + d·y + f */
interface Affine {
    readonly a: number;
    readonly b: number;
    readonly c: number;
    readonly d: number;
    readonly e: number;
    readonly f: number;
}

interface TransformRow {
    readonly gameObject: number;
    readonly local: Affine;
    readonly parent: number;
}
interface GameObjectRow {
    readonly layer: number;
    readonly on: boolean;
    /** Unity keeps every GameObject's Transform as its first component */
    readonly transform: number;
}

interface Place {
    readonly at: Affine;
    readonly on: boolean;
}

export interface Collider {
    readonly layer: number;
    readonly points: readonly Point[];
}

export interface SceneScript {
    readonly id: number;
    readonly gameObject: number;
    readonly script: string;
    readonly at: Point;
    /** false: its object, or one it hangs from, starts switched off */
    readonly on: boolean;
}

const REF_BYTES = 12;
/* a 2D collider starts with its GameObject, a padded enabled flag, its density, its material and
 * three padded flags; its offset follows */
const COLLIDER_OFFSET_AT = 36;
/* a box's size is before its edge radius, at the end */
const BOX_SIZE_FROM_END = 12;
/* the sprite tiling a polygon's paths follow */
const SPRITE_TILING_BYTES = 52;

const apply = (m: Affine, [x, y]: Point): Point => [
    m.a * x + m.b * y + m.e,
    m.c * x + m.d * y + m.f,
];

const within = (outer: Affine, m: Affine): Affine => {
    const [e, f] = apply(outer, [m.e, m.f]);
    return {
        a: outer.a * m.a + outer.b * m.c,
        b: outer.a * m.b + outer.b * m.d,
        c: outer.c * m.a + outer.d * m.c,
        d: outer.c * m.b + outer.d * m.d,
        e,
        f,
    };
};

/* the x and y rows of a rotation (a quaternion), a scale and a move */
function readTransform(r: ByteReader): TransformRow {
    const gameObject = r.ref().id;
    const [qx, qy, qz, qw] = [r.f32(), r.f32(), r.f32(), r.f32()];
    const [e, f] = [r.f32(), r.f32()];
    r.f32();
    const [sx, sy] = [r.f32(), r.f32()];
    r.f32();
    r.skip(REF_BYTES * r.i32());
    const local = {
        a: (1 - 2 * (qy * qy + qz * qz)) * sx,
        b: 2 * (qx * qy - qz * qw) * sy,
        c: 2 * (qx * qy + qz * qw) * sx,
        d: (1 - 2 * (qx * qx + qz * qz)) * sy,
        e,
        f,
    };
    return { gameObject, local, parent: r.ref().id };
}

function readGameObject(r: ByteReader): GameObjectRow {
    const [first] = componentsOf(r);
    const layer = r.u32();
    /* its name */
    r.string();
    r.u16();
    return { layer, on: r.bool(), transform: need(first, 'a GameObject with no components').id };
}

/** Reads only what is asked for: a scene holds thousands of objects a map never needs. */
export class Scene {
    private readonly gameObjects = new Map<number, GameObjectRow>();
    private readonly placed = new Map<number, Place>();

    constructor(private readonly file: SerializedFile) {}

    /** The colliders on `layers` that are switched on when the scene loads, in the world. */
    colliders(layers: ReadonlySet<number>): Collider[] {
        const out: Collider[] = [];
        for (const classId of [CLASS.boxCollider, CLASS.polygonCollider])
            for (const id of this.file.idsOf(classId)) {
                const r = this.file.reader(id);
                const gameObject = r.ref().id;
                const { layer } = this.gameObject(gameObject);
                if (!layers.has(layer) || !r.bool()) continue;
                const { at, on } = this.place(gameObject);
                if (!on) continue;
                r.at = COLLIDER_OFFSET_AT;
                const paths = classId === CLASS.boxCollider ? [boxCorners(r)] : polygonPaths(r);
                for (const path of paths)
                    out.push({ layer, points: path.map(p => apply(at, p)) });
            }
        return out;
    }

    /** The MonoBehaviours whose class is in `wanted`. */
    scripts(game: UnityGame, wanted: ReadonlySet<string>): SceneScript[] {
        const out: SceneScript[] = [];
        for (const id of this.file.idsOf(CLASS.monoBehaviour)) {
            const script = game.scriptName(this.file, id);
            if (script === null || !wanted.has(script)) continue;
            const gameObject = this.file.reader(id).ref().id;
            const { at, on } = this.place(gameObject);
            out.push({ id, gameObject, script, at: [at.e, at.f], on });
        }
        return out;
    }

    private gameObject(id: number): GameObjectRow {
        const held = this.gameObjects.get(id);
        if (held) return held;
        const row = readGameObject(this.file.reader(id));
        this.gameObjects.set(id, row);
        return row;
    }

    private place(gameObject: number): Place {
        return this.placeOf(this.gameObject(gameObject).transform);
    }

    private placeOf(transform: number): Place {
        const held = this.placed.get(transform);
        if (held) return held;
        const row = readTransform(this.file.reader(transform));
        const self = this.gameObject(row.gameObject).on;
        const parent = row.parent === 0 ? undefined : this.placeOf(row.parent);
        const place = parent
            ? { at: within(parent.at, row.local), on: self && parent.on }
            : { at: row.local, on: self };
        this.placed.set(transform, place);
        return place;
    }
}

function boxCorners(r: ByteReader): Point[] {
    const [x, y] = [r.f32(), r.f32()];
    r.at = r.bytes.length - BOX_SIZE_FROM_END;
    const [w, h] = [r.f32() / 2, r.f32() / 2];
    return [
        [x - w, y - h],
        [x + w, y - h],
        [x + w, y + h],
        [x - w, y + h],
    ];
}

function polygonPaths(r: ByteReader): Point[][] {
    const [x, y] = [r.f32(), r.f32()];
    r.skip(SPRITE_TILING_BYTES);
    r.bool();
    r.align();
    const paths = Array.from({ length: r.i32() }, () =>
        Array.from({ length: r.i32() }, (): Point => [r.f32() + x, r.f32() + y]),
    );
    guard(r.at === r.bytes.length, 'a polygon collider with bytes left over');
    return paths;
}
