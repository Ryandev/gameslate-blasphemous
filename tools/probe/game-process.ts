import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { guard } from '@mabelguide/sdk';
import { readElf, type ElfLibrary } from './elf-symbols.js';
import type { Memory } from './mono.js';

/** The game among this program's own descendants, and its memory, opened for reading only. */

const GAME = 'Blasphemous.x86_64';
const LIBRARY = 'libmono.so';

const codeOf = (e: unknown): unknown => (e instanceof Error && 'code' in e ? e.code : undefined);
const GONE = new Set<unknown>(['ENOENT', 'ESRCH']);
const REFUSED = new Set<unknown>(['EACCES', 'EPERM']);

/* what a process says of itself, or null when it has just ended */
function tryRead<T>(read: () => T): T | null {
    try {
        return read();
    } catch (e) {
        /* Recovered: a process that ended has nothing to read; the caller looks at the next. */
        if (GONE.has(codeOf(e))) return null;
        throw e;
    }
}

function programOf(pid: number): string | null {
    try {
        return tryRead(() => fs.readlinkSync(`/proc/${pid}/exe`));
    } catch (e) {
        /* Recovered: a helper of Steam's that runs with rights of its own isn't the game. */
        if (REFUSED.has(codeOf(e))) return null;
        throw e;
    }
}

function parentOf(pid: number): number | null {
    const stat = tryRead(() => fs.readFileSync(`/proc/${pid}/stat`, 'utf8'));
    /* the program's name is in brackets and may hold spaces: the parent is the second word after */
    const parent = stat?.slice(stat.lastIndexOf(')') + 2).split(' ')[1];
    return parent === undefined ? null : Number(parent);
}

function descendsFrom(pid: number, ancestor: number): boolean {
    for (let at: number | null = pid; at !== null && at > 1; at = parentOf(at))
        if (at === ancestor) return true;
    return false;
}

export function findGame(ancestor: number, name = GAME): number | null {
    for (const entry of fs.readdirSync('/proc')) {
        const pid = Number(entry);
        if (!Number.isInteger(pid) || pid === ancestor || !descendsFrom(pid, ancestor)) continue;
        const program = programOf(pid);
        if (program !== null && path.basename(program) === name) return pid;
    }
    return null;
}

/* The offsets in mono.ts were found in this one library (Unity 2017.4.40f1's, in the Steam build
 * for Linux): with any other they'd be guesses. */
const KNOWN_LIBRARY = 'cbb478b2b5e3b677844549a13709c25ae4b12ae843c1c9bb2ee21727d4a12da3';

export type FoundLibrary =
    | { readonly kind: 'known'; readonly library: ElfLibrary; readonly base: number }
    | { readonly kind: 'unknown'; readonly sha256: string };

/** The game's Mono library: its file, and where it is loaded; null before the game loads it. */
export function findLibrary(
    pid: number,
    { name, sha256: known } = { name: LIBRARY, sha256: KNOWN_LIBRARY },
): FoundLibrary | null {
    const maps = tryRead(() => fs.readFileSync(`/proc/${pid}/maps`, 'utf8'));
    const line = maps?.split('\n').find(l => l.endsWith(`/${name}`));
    if (line === undefined) return null;
    /* by the game's own view of the disk: Steam may run it in a container */
    const file = `/proc/${pid}/root${line.slice(line.indexOf('/'))}`;
    const bytes = tryRead(() => fs.readFileSync(file));
    if (bytes === null) return null;
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (sha256 !== known) return { kind: 'unknown', sha256 };
    return { kind: 'known', library: readElf(bytes), base: parseInt(line, 16) };
}

export class ProcessMemory implements Memory {
    private readonly fd: number;

    constructor(pid: number) {
        this.fd = fs.openSync(`/proc/${pid}/mem`, 'r');
    }

    read(at: number, length: number): Buffer {
        const out = Buffer.alloc(length);
        guard(at > 0 && Number.isSafeInteger(at), 'an address that is none');
        const got = fs.readSync(this.fd, out, 0, length, at);
        guard(got === length, 'memory that is not there');
        return out;
    }

    close(): void {
        fs.closeSync(this.fd);
    }
}
