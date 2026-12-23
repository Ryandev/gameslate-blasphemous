import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSync } from 'esbuild';
import { beforeAll, describe, expect, it } from 'vitest';
import { readElf } from './elf-symbols.js';
import { findGame, findLibrary, ProcessMemory } from './game-process.js';

/* it bundles and starts programs: room for a loaded machine, not a budget */
const PROGRAMS_TIMEOUT_MS = 60_000;

describe('the probe as a program', () => {
    let probe = '';
    beforeAll(() => {
        probe = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'blasphemous-probe-')), 'p.mjs');
        buildSync({
            entryPoints: [path.join(__dirname, 'main.ts')],
            bundle: true,
            platform: 'node',
            format: 'esm',
            outfile: probe,
        });
    }, PROGRAMS_TIMEOUT_MS);

    const run = (home: string, ...command: string[]) =>
        spawnSync(process.execPath, [probe, ...command], {
            env: { ...process.env, HOME: home },
            encoding: 'utf8',
        });

    it(
        'runs the game with its arguments, ends as it ends, and logs what it saw',
        () => {
            const home = path.dirname(probe);
            const { status, stdout } = run(home, 'sh', '-c', 'echo "$1"; exit 3', 'sh', 'a b');
            expect({ status, stdout }).toEqual({ status: 3, stdout: 'a b\n' });
            const folder = path.join(home, '.local/share/gameslate-dev/blasphemous-probe');
            const [log = ''] = fs.readdirSync(folder);
            const lines = fs.readFileSync(path.join(folder, log), 'utf8').trim().split('\n');
            expect(lines.map(l => l.replace(/"s":[\d.]+,/, ''))).toEqual([
                '{"note":"started"}',
                '{"trouble":"no-game-found","why":"no process, or no Mono"}',
                '{"note":"game-ended"}',
            ]);
            expect(fs.statSync(path.join(folder, log)).mode & 0o777).toBe(0o600);
        },
        PROGRAMS_TIMEOUT_MS,
    );

    it(
        'ends as a game that crashed or never started does',
        () => {
            const home = path.dirname(probe);
            expect(run(home, 'sh', '-c', 'kill -9 $$').status).toBe(128 + 9);
            expect(run(home, path.join(home, 'no-such-game')).status).toBe(127);
        },
        PROGRAMS_TIMEOUT_MS,
    );

    it(
        'passes Steam’s Stop on to the game, and ends with it',
        async () => {
            const game = ['sh', '-c', 'echo ready; exec sleep 600'];
            const child = spawn(process.execPath, [probe, ...game], {
                env: { ...process.env, HOME: path.dirname(probe) },
            });
            const ended = new Promise(resolve => child.once('exit', resolve));
            await new Promise(resolve => child.stdout.once('data', resolve));
            child.kill('SIGTERM');
            /* it ends only once the game has */
            expect(await ended).toBe(128 + 15);
        },
        PROGRAMS_TIMEOUT_MS,
    );

    it(
        'runs the game all the same when it can write no log',
        () => {
            /* a file where the folder should go */
            expect(run(probe, 'sh', '-c', 'exit 4').status).toBe(4);
        },
        PROGRAMS_TIMEOUT_MS,
    );
});

it(
    'finds only a game it started',
    async () => {
        const name = path.basename(fs.realpathSync(process.execPath));
        const child = spawn(process.execPath, ['-e', 'console.log(1); setInterval(() => {}, 1e3)']);
        try {
            await new Promise(resolve => child.stdout.once('data', resolve));
            expect(findGame(process.pid, 'no-such-game')).toBeNull();
            expect(findGame(process.pid, name)).toBe(child.pid);
            expect(findGame(child.pid ?? 0, name)).toBeNull();
        } finally {
            child.kill();
        }
    },
    PROGRAMS_TIMEOUT_MS,
);

it('takes a library it knows, where it is loaded, and refuses another build of it', () => {
    /* any library this program has loaded stands in for the game's */
    const line = fs
        .readFileSync('/proc/self/maps', 'utf8')
        .split('\n')
        .find(l => /\/libc\.so\.6$/.test(l));
    const file = line?.slice(line.indexOf('/')) ?? '';
    const name = path.basename(file);
    const sha256 = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    expect(findLibrary(process.pid, { name, sha256: 'another' })).toEqual({
        kind: 'unknown',
        sha256,
    });
    const found = findLibrary(process.pid, { name, sha256 });
    if (found?.kind !== 'known') throw new Error('the library was not taken');
    expect(found.base).toBe(parseInt(line ?? '', 16));
    expect(found.library.symbols.has('malloc')).toBe(true);
    expect(findLibrary(process.pid)).toBeNull();
});

it('reads a program’s memory, and fails on what is not there', () => {
    const maps = fs.readFileSync('/proc/self/maps', 'utf8').split('\n');
    const program = fs.realpathSync(process.execPath);
    const base = parseInt(maps.find(l => l.endsWith(program)) ?? '', 16);
    const memory = new ProcessMemory(process.pid);
    try {
        expect([...memory.read(base, 4)]).toEqual([0x7f, 0x45, 0x4c, 0x46]);
        expect(() => memory.read(0, 4)).toThrow('an address that is none');
        expect(() => memory.read(64, 4)).toThrow();
    } finally {
        memory.close();
    }
});

describe('a library’s exports', () => {
    it('are where its table says, without the functions it only calls', () => {
        const b = Buffer.alloc(0x400);
        b.writeUInt32BE(0x7f454c46);
        b.writeBigUInt64LE(0x200n, 0x28);
        b.writeUInt16LE(64, 0x3a);
        b.writeUInt16LE(3, 0x3c);
        const section = (i: number, type: number, at: number, size: number, link: number) => {
            const row = 0x200 + i * 64;
            b.writeUInt32LE(type, row + 4);
            b.writeBigUInt64LE(BigInt(at), row + 24);
            b.writeBigUInt64LE(BigInt(size), row + 32);
            b.writeUInt32LE(link, row + 40);
        };
        section(1, 11, 0x100, 48, 2);
        section(2, 3, 0x180, 32, 0);
        b.write('\0mine\0called\0', 0x180, 'latin1');
        const symbol = (i: number, name: number, home: number, value: number) => {
            b.writeUInt32LE(name, 0x100 + i * 24);
            b.writeUInt16LE(home, 0x100 + i * 24 + 6);
            b.writeBigUInt64LE(BigInt(value), 0x100 + i * 24 + 8);
        };
        symbol(0, 1, 5, 0x1234);
        symbol(1, 6, 0, 0);
        expect([...readElf(b).symbols]).toEqual([['mine', 0x1234]]);
    });

    it('are refused of anything else', () => {
        expect(() => readElf(Buffer.alloc(100))).toThrow('not an ELF file');
    });
});
