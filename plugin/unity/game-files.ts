import { guard, type InputFile } from '@mabelguide/sdk';
import { UnityArchive } from './bundle.js';
import type { ByteReader, ObjectRef } from './byte-reader.js';
import { need } from './need.js';
import { CLASS, SerializedFile } from './serialized-file.js';

/** An object in a named file. */
export interface FoundObject {
    readonly file: SerializedFile;
    readonly id: number;
}

/* a MonoBehaviour starts with its GameObject, a padded enabled flag and its script */
const BEHAVIOUR_HEADER_BYTES = 28;
const HASH_BYTES = 16;

const GAME_MANAGERS = 'globalgamemanagers';

/** The game's files as Unity names them: scenes by path, resources by name, scripts by class. */
export class UnityGame {
    readonly archive: UnityArchive;
    /** every scene's path, by its level number */
    readonly scenes: readonly string[];
    private readonly files = new Map<string, SerializedFile>();
    private readonly resources = new Map<string, ObjectRef[]>();
    private readonly scriptNames = new Map<string, string>();

    constructor(input: InputFile) {
        this.archive = new UnityArchive(input);
        const managers = this.file(GAME_MANAGERS);
        this.scenes = readSceneList(managers);
        this.readResources(managers);
    }

    private readResources(managers: SerializedFile): void {
        const r = managers.reader(oneOf(managers, CLASS.resourceManager));
        for (let n = r.i32(); n > 0; n--) {
            const name = r.string();
            const held = this.resources.get(name);
            const ref = r.ref();
            if (held) held.push(ref);
            else this.resources.set(name, [ref]);
        }
    }

    /** A shared file, kept once opened. */
    file(name: string): SerializedFile {
        const held = this.files.get(name);
        if (held) return held;
        const file = new SerializedFile(this.archive, name);
        this.files.set(name, file);
        return file;
    }

    /** A scene's file, read whole and not kept: there are hundreds. */
    scene(level: number): SerializedFile {
        return new SerializedFile(this.archive, `level${level}`).loadWhole();
    }

    /** What the game loads by this name (`Resources.Load`, in lower case). */
    resource(name: string): FoundObject {
        const refs = need(this.resources.get(name), () => `the game has no resource "${name}"`);
        return this.follow(this.file(GAME_MANAGERS), need(refs[0], `no "${name}"`));
    }

    /** The names of what the game can load that start with `prefix`. */
    resourceNames(prefix: string): string[] {
        return [...this.resources.keys()].filter(name => name.startsWith(prefix));
    }

    follow(from: SerializedFile, ref: ObjectRef): FoundObject {
        return { file: ref.file === 0 ? from : this.file(from.fileName(ref)), id: ref.id };
    }

    /** The class a MonoBehaviour is, with its namespace: `Tools.Level.Interactables.Chest`;
     * null for a missing script. */
    scriptName(file: SerializedFile, id: number): string | null {
        const ref = file.scriptOf(id);
        if (ref === null) return null;
        const key = `${file.fileName(ref)}:${ref.id}`;
        const held = this.scriptNames.get(key);
        if (held !== undefined) return held;
        const script = this.follow(file, ref);
        const r = script.file.reader(script.id);
        r.string();
        r.skip(4 + HASH_BYTES);
        const className = r.string();
        const namespace = r.string();
        const name = namespace === '' ? className : `${namespace}.${className}`;
        this.scriptNames.set(key, name);
        return name;
    }

    /** A MonoBehaviour's own fields: past its header and its name. */
    fields(found: FoundObject): ByteReader {
        const r = found.file.reader(found.id);
        r.skip(BEHAVIOUR_HEADER_BYTES);
        r.string();
        return r;
    }

    /** The first component of a prefab whose class satisfies `wanted`. */
    component(prefab: FoundObject, wanted: (script: string | null) => boolean): FoundObject {
        for (const ref of componentsOf(prefab.file.reader(prefab.id))) {
            const c = this.follow(prefab.file, ref);
            if (c.file.classOf(c.id) !== CLASS.monoBehaviour) continue;
            if (wanted(this.scriptName(c.file, c.id))) return c;
        }
        throw new Error(`${prefab.file.name}: object ${prefab.id} has no such component`);
    }
}

/** A GameObject's components. */
export function componentsOf(r: ByteReader): ObjectRef[] {
    return Array.from({ length: r.i32() }, () => r.ref());
}

function oneOf(file: SerializedFile, classId: number): number {
    const [id, second] = file.idsOf(classId);
    guard(id !== undefined && second === undefined, `${file.name}: not one object of ${classId}`);
    return id;
}

function readSceneList(managers: SerializedFile): string[] {
    const r = managers.reader(oneOf(managers, CLASS.buildSettings));
    return Array.from({ length: r.i32() }, () => r.string());
}
