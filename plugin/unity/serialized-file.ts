import { guard } from '@mabelguide/sdk';
import { ByteReader, type ObjectRef } from './byte-reader.js';
import { need } from './need.js';

/*
 * One of the archive's serialized files (a scene's `level12`, `resources.assets`): its object
 * table, and the script each MonoBehaviour runs. Format 17 without type trees, as Unity 2017.4
 * builds a player.
 */

const FORMAT = 17;
const HEADER_BYTES = 20;
const HASH_BYTES = 16;
const NO_SCRIPT = -1;
/* the object, script and external tables follow the metadata size by less than this */
const TABLE_SLACK_BYTES = 36;

export const CLASS = {
    gameObject: 1,
    material: 21,
    meshRenderer: 23,
    texture: 28,
    meshFilter: 33,
    polygonCollider: 60,
    boxCollider: 61,
    animator: 95,
    monoBehaviour: 114,
    monoScript: 115,
    buildSettings: 141,
    resourceManager: 147,
    spriteRenderer: 212,
    sprite: 213,
} as const;

interface TypeRow {
    readonly classId: number;
    readonly scriptIndex: number;
}
interface ObjectRow {
    /** unsigned: `resources.assets` passes 2 GB, where a signed offset reads negative */
    readonly offset: number;
    readonly size: number;
    readonly type: TypeRow;
}

/** Where a file's bytes are read from: the archive. */
export interface FileStore {
    sizeOf(name: string): number;
    read(name: string, offset: number, length: number): Uint8Array;
}

export class SerializedFile {
    private readonly dataStart: number;
    private readonly objects = new Map<number, ObjectRow>();
    private readonly scripts: ObjectRef[] = [];
    /** the files its references name, by number less one */
    private readonly externals: string[] = [];
    private whole: Uint8Array | undefined;

    constructor(
        private readonly archive: FileStore,
        readonly name: string,
    ) {
        const head = new ByteReader(archive.read(name, 0, HEADER_BYTES));
        const metadataBytes = head.beU32();
        head.beU32();
        const format = head.beU32();
        guard(format === FORMAT, () => `${name}: serialized format ${format}, not ${FORMAT}`);
        this.dataStart = head.beU32();
        const tableBytes = Math.min(metadataBytes + TABLE_SLACK_BYTES, archive.sizeOf(name));
        const r = new ByteReader(archive.read(name, 0, tableBytes), HEADER_BYTES);
        r.cString();
        r.i32();
        guard(!r.bool(), () => `${name}: has a type tree, which a player's file doesn't`);
        const types = readTypes(r);
        this.readObjects(r, types);
        for (let n = r.i32(); n > 0; n--) {
            const file = r.i32();
            r.align();
            this.scripts.push({ file, id: r.i64() });
        }
        for (let n = r.i32(); n > 0; n--) {
            r.cString();
            r.skip(HASH_BYTES + 4);
            this.externals.push(r.cString());
        }
    }

    private readObjects(r: ByteReader, types: readonly TypeRow[]): void {
        for (let n = r.i32(); n > 0; n--) {
            r.align();
            const id = r.i64();
            const offset = r.u32();
            const size = r.u32();
            const type = need(types[r.i32()], () => `${this.name}: object ${id} has no type`);
            this.objects.set(id, { offset, size, type });
        }
    }

    /** Reads the file once, whole: a scene's objects are all wanted. */
    loadWhole(): this {
        this.whole = this.archive.read(this.name, 0, this.archive.sizeOf(this.name));
        return this;
    }

    has(id: number): boolean {
        return this.objects.has(id);
    }
    *idsOf(classId: number): Generator<number> {
        for (const [id, o] of this.objects) if (o.type.classId === classId) yield id;
    }
    classOf(id: number): number {
        return this.row(id).type.classId;
    }
    data(id: number): Uint8Array {
        const { offset, size } = this.row(id);
        const at = this.dataStart + offset;
        return this.whole ? this.whole.subarray(at, at + size) : this.archive.read(this.name, at, size);
    }
    reader(id: number): ByteReader {
        return new ByteReader(this.data(id));
    }
    /** The script a MonoBehaviour runs, or null where the developers deleted it (Unity keeps the
     * component, as "missing script"). */
    scriptOf(id: number): ObjectRef | null {
        const index = this.row(id).type.scriptIndex;
        if (index === NO_SCRIPT) return null;
        return need(this.scripts[index], () => `${this.name}: ${id} runs no script`);
    }
    /** The name of the file a reference points into. */
    fileName(ref: ObjectRef): string {
        if (ref.file === 0) return this.name;
        return need(
            this.externals[ref.file - 1],
            () => `${this.name}: names no file ${ref.file}`,
        );
    }

    /** Bytes of a stream kept beside this file (a texture's pixels). */
    readStream(name: string, offset: number, length: number): Uint8Array {
        return this.archive.read(name, offset, length);
    }

    private row(id: number): ObjectRow {
        return need(this.objects.get(id), () => `${this.name}: no object ${id}`);
    }
}

function readTypes(r: ByteReader): TypeRow[] {
    const types: TypeRow[] = [];
    for (let n = r.i32(); n > 0; n--) {
        const classId = r.i32();
        r.bool();
        const scriptIndex = r.i16();
        r.skip(classId === CLASS.monoBehaviour ? 2 * HASH_BYTES : HASH_BYTES);
        types.push({ classId, scriptIndex });
    }
    return types;
}
