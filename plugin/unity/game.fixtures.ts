import type { InputFile } from '@mabelguide/sdk';
import {
    ByteWriter,
    fakeArchive,
    fakeSerializedFile,
    inputOf,
    type FakeObject,
} from './archive.fixtures.js';

/** A made-up Unity game, built object by object: scenes, resources and the scripts they run. */

/* every file names the scripts' file first, then the resources' */
const SCRIPTS_FILE = 'globalgamemanagers.assets';
const RESOURCES_FILE = 'resources.assets';
const EXTERNALS = [SCRIPTS_FILE, RESOURCES_FILE];

type Component = { readonly classId: number; readonly body: (gameObject: number) => Uint8Array } & {
    readonly script?: string | null;
};

export interface FakeThing {
    readonly name?: string;
    readonly at?: readonly [number, number];
    /** how far behind it stands */
    readonly depth?: number;
    readonly scale?: readonly [number, number];
    /** turned half round about y, as Unity objects are mirrored */
    readonly mirrored?: boolean;
    /** a turn about z, in degrees */
    readonly turn?: number;
    readonly layer?: number;
    readonly off?: boolean;
    readonly components?: readonly Component[];
    readonly children?: readonly FakeThing[];
}

/** A script with its own fields after the header every MonoBehaviour has. */
export const script = (name: string | null, fields = new ByteWriter()): Component => ({
    classId: 114,
    script: name,
    body: gameObject =>
        new ByteWriter()
            .ref(0, gameObject)
            .i32(1)
            .ref(0, 0)
            .string('')
            .bytes(fields.done())
            .done(),
});

/* its GameObject, enabled, density, material and three flags */
const colliderHead = (gameObject: number, enabled: boolean): ByteWriter =>
    new ByteWriter().ref(0, gameObject).i32(enabled ? 1 : 0).f32(1).ref(0, 0).i32(0);

export const box = (
    [w, h]: readonly [number, number],
    offset: readonly [number, number] = [0, 0],
    enabled = true,
): Component => ({
    classId: 61,
    body: go =>
        colliderHead(go, enabled)
            .f32(...offset)
            .bytes(new Uint8Array(52))
            .f32(w, h, 0)
            .done(),
});

type Path = ReadonlyArray<readonly [number, number]>;

export const polygon = (
    path: Path,
    offset: readonly [number, number] = [0, 0],
    more: readonly Path[] = [],
): Component => ({
    classId: 60,
    body: go => {
        const w = colliderHead(go, true).f32(...offset).bytes(new Uint8Array(52)).i32(0);
        w.i32(1 + more.length);
        for (const each of [path, ...more]) {
            w.i32(each.length);
            for (const p of each) w.f32(...p);
        }
        return w.done();
    },
});

/* flags, light maps, the one material, batching and anchors, then its place in the drawing order */
function rendererHead(gameObject: number, look: { material?: number; on?: boolean }, order: Order) {
    const w = new ByteWriter().ref(0, gameObject).u8(look.on === false ? 0 : 1).align();
    w.i32(0).bytes(new Uint8Array(36));
    w.i32(1).ref(RESOURCES, look.material ?? 0).bytes(new Uint8Array(44));
    return w.i16(order[0]).i16(order[1]);
}
type Order = readonly [layer: number, order: number];
/* the resources' file, as every scene numbers it */
export const RESOURCES = 2;

export interface FakeSprite {
    readonly order?: Order;
    readonly tint?: readonly [number, number, number, number];
    readonly flip?: readonly [x: boolean, y: boolean];
    readonly on?: boolean;
    /** 1 stretches the picture over `size`, 2 repeats it */
    readonly mode?: number;
    readonly size?: readonly [number, number];
}

/** A SpriteRenderer of a sprite among the resources (`FakeGame.object`). */
export const drawing = (sprite: number, look: FakeSprite = {}): Component => ({
    classId: 212,
    body: go => {
        const { order = [0, 0], tint = [1, 1, 1, 1], flip = [false, false] } = look;
        const w = rendererHead(go, look, order).ref(RESOURCES, sprite).f32(...tint);
        w.u8(flip[0] ? 1 : 0).u8(flip[1] ? 1 : 0).align();
        return w.i32(look.mode ?? 0).f32(...(look.size ?? [1, 1])).done();
    },
});

/** A mesh among the resources, with the material it is painted with. */
export const surface = (mesh: number, material: number): readonly Component[] => [
    { classId: 33, body: go => new ByteWriter().ref(0, go).ref(RESOURCES, mesh).done() },
    { classId: 23, body: go => rendererHead(go, { material }, [0, 0]).done() },
];

export class FakeGame {
    private readonly scenes: Array<{ path: string; objects: FakeObject[] }> = [];
    private readonly resources: FakeObject[] = [];
    private readonly resourceNames: Array<{ name: string; id: number }> = [];
    private readonly scriptIds = new Map<string, number>();
    private readonly extra = new Map<string, Uint8Array>();

    scene(path: string, things: readonly FakeThing[] = []): this {
        const objects: FakeObject[] = [];
        for (const t of things) this.add(objects, t, 0);
        this.scenes.push({ path, objects });
        return this;
    }

    get sceneCount(): number {
        return this.scenes.length;
    }

    /** What `Resources.Load(name)` gives: a prefab. */
    resource(name: string, thing: FakeThing): this {
        const id = this.add(this.resources, thing, 0).gameObject;
        this.resourceNames.push({ name, id });
        return this;
    }

    /** A prefab among the resources that no name loads: its object's id there. */
    prefab(components: readonly Component[]): number {
        return this.add(this.resources, { components }, 0).gameObject;
    }

    /** What `Resources.Load(name)` gives: a ScriptableObject. */
    asset(name: string, component: Component): this {
        const id = this.resources.length + 1;
        this.resources.push(this.behaviour(id, component, 0));
        this.resourceNames.push({ name, id });
        return this;
    }

    /** An object beside the resources, for them to name: its id there. */
    object(classId: number, data: Uint8Array): number {
        const id = this.resources.length + 1;
        this.resources.push({ id, classId, data });
        return id;
    }

    file(name: string, bytes: Uint8Array): this {
        this.extra.set(name, bytes);
        return this;
    }

    build(): InputFile {
        const files = new Map<string, Uint8Array>();
        const names = new ByteWriter().i32(this.resourceNames.length);
        for (const { name, id } of this.resourceNames) names.string(name).ref(2, id);
        const paths = new ByteWriter().i32(this.scenes.length);
        for (const { path } of this.scenes) paths.string(path);
        files.set(
            'globalgamemanagers',
            fakeSerializedFile(
                [
                    { id: 11, classId: 141, data: paths.done() },
                    { id: 12, classId: 147, data: names.i32(0).done() },
                ],
                EXTERNALS,
            ),
        );
        this.scenes.forEach(({ objects }, i) =>
            files.set(`level${i}`, fakeSerializedFile(objects, EXTERNALS)),
        );
        files.set(RESOURCES_FILE, fakeSerializedFile(this.resources, EXTERNALS));
        files.set(SCRIPTS_FILE, fakeSerializedFile(this.scriptObjects()));
        for (const [name, bytes] of this.extra) files.set(name, bytes);
        return inputOf('Blasphemous_Data/data.unity3d', fakeArchive(files));
    }

    private scriptObjects(): FakeObject[] {
        return [...this.scriptIds].map(([name, id]) => {
            const dot = name.lastIndexOf('.');
            const data = new ByteWriter().string('').i32(0).bytes(new Uint8Array(16));
            data.string(name.slice(dot + 1)).string(dot < 0 ? '' : name.slice(0, dot));
            return { id, classId: 115, data: data.done() };
        });
    }

    private behaviour(id: number, c: Component, gameObject: number): FakeObject {
        const data = c.body(gameObject);
        if (c.script === undefined || c.script === null)
            return { id, classId: c.classId, data, script: null };
        const known = this.scriptIds.get(c.script) ?? this.scriptIds.size + 1;
        this.scriptIds.set(c.script, known);
        return { id, classId: c.classId, data, script: { file: 1, id: known } };
    }

    /* the ids are handed out first, since a parent and its children name each other */
    private add(
        objects: FakeObject[],
        thing: FakeThing,
        parent: number,
    ): { gameObject: number; transform: number } {
        const { at = [0, 0], scale = [1, 1], turn = 0, components = [], children = [] } = thing;
        const gameObject = objects.length + 1;
        const transform = gameObject + 1;
        const ids = components.map((_, i) => transform + 1 + i);
        const half = (turn * Math.PI) / 360;
        const place = (kids: readonly number[]) => {
            const w = new ByteWriter().ref(0, gameObject);
            w.f32(...(thing.mirrored ? [0, 1, 0, 0] : [0, 0, Math.sin(half), Math.cos(half)])).f32(...at, thing.depth ?? 0).f32(...scale, 1);
            w.i32(kids.length);
            for (const k of kids) w.ref(0, k);
            return w.ref(0, parent).done();
        };
        const head = new ByteWriter().i32(1 + ids.length).ref(0, transform);
        for (const id of ids) head.ref(0, id);
        head.u32(thing.layer ?? 0).string(thing.name ?? 'thing').i16(0).u8(thing.off ? 0 : 1);
        objects.push({ id: gameObject, classId: 1, data: head.done() });
        objects.push({ id: transform, classId: 4, data: place([]) });
        components.forEach((c, i) =>
            objects.push(this.behaviour(ids[i] ?? 0, c, gameObject)),
        );
        const kids = children.map(c => this.add(objects, c, transform).transform);
        objects[transform - 1] = { id: transform, classId: 4, data: place(kids) };
        return { gameObject, transform };
    }
}
