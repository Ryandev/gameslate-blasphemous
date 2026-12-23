import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findGame, findLibrary, ProcessMemory } from './game-process.js';
import { GameReader } from './game-reader.js';
import { SampleLog, whyOf, type LogLine, type Note, type Trouble } from './log.js';
import { Mono } from './mono.js';

/*
 * Starts the game it is given and, beside it, writes down where the game says the player is:
 * docs/probe.md has the steps. The game comes first: whatever goes wrong here is a line in the
 * log, and the game runs on. It must start the game, since Linux lets a program read only the
 * memory of those it started.
 */

const PERIOD_MS = 200;
/* finding the names reads every class the game has loaded, so not five times a second */
const RESOLVE_PERIOD_MS = 1000;
const MOST_LOG_BYTES = 20 * 1024 * 1024;
const GAME_FAILED_TO_START = 127;

const folder = path.join(os.homedir(), '.local/share/gameslate-dev/blasphemous-probe');

class ProbeLog {
    private readonly started = performance.now();
    private readonly fd: number;
    private bytes = 0;
    private isDone = false;
    private readonly troubles = new Set<string>();

    constructor() {
        fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        this.fd = fs.openSync(path.join(folder, `run-${stamp}.jsonl`), 'wx', 0o600);
    }

    get seconds(): number {
        return Math.round((performance.now() - this.started) / 100) / 10;
    }
    write(line: LogLine): void {
        if (this.isDone) return;
        this.isDone = this.bytes > MOST_LOG_BYTES;
        const said: LogLine = this.isDone ? { s: this.seconds, note: 'log-full' } : line;
        const text = `${JSON.stringify(said)}\n`;
        this.bytes += text.length;
        try {
            fs.writeSync(this.fd, text);
        } catch (e) {
            /* Recovered: a full disk ends the log, never this program, which the game runs under. */
            this.isDone = true;
            console.error('blasphemous-probe: the log ended early:', whyOf(e));
        }
    }
    note(note: Note): void {
        this.write({ s: this.seconds, note });
    }
    /** Said once each: a read may fail five times a second. */
    trouble(trouble: Trouble, why: string): void {
        if (this.troubles.has(trouble + why)) return;
        this.troubles.add(trouble + why);
        this.write({ s: this.seconds, trouble, why });
    }
}

class Probe {
    private readonly samples = new SampleLog();
    private memory: ProcessMemory | null = null;
    private reader: GameReader | null = null;
    private gameFound = false;
    private namesFound = false;
    private nextTry = 0;

    constructor(private readonly log: ProbeLog) {}

    tick(): void {
        if (!this.namesFound && performance.now() < this.nextTry) return;
        this.nextTry = performance.now() + RESOLVE_PERIOD_MS;
        this.reader ??= this.open();
        if (this.reader === null) return;
        const sample = this.reader.sample();
        if (sample === null) return;
        if (!this.namesFound) this.log.note('names-found');
        this.namesFound = true;
        const line = this.samples.line(this.log.seconds, sample);
        if (line) this.log.write(line);
    }

    private open(): GameReader | null {
        const pid = findGame(process.pid);
        if (pid === null) return null;
        const found = findLibrary(pid);
        if (found === null) return null;
        if (!this.gameFound) this.log.note('game-found');
        this.gameFound = true;
        if (found.kind === 'unknown') {
            this.log.trouble('unknown-mono', found.sha256);
            return null;
        }
        /* a try before this one may have opened it and failed after */
        this.memory?.close();
        this.memory = this.openMemory(pid);
        if (this.memory === null) return null;
        return new GameReader(new Mono(this.memory, found.library, found.base));
    }

    private openMemory(pid: number): ProcessMemory | null {
        try {
            return new ProcessMemory(pid);
        } catch (e) {
            /* Recovered: the log says the system refused, and the next try may find it allowed. */
            this.log.trouble('reads-refused', whyOf(e));
            return null;
        }
    }

    end(): void {
        if (!this.gameFound) this.log.trouble('no-game-found', 'no process, or no Mono');
        else if (this.reader !== null && !this.namesFound)
            this.log.trouble('names-not-found', this.reader.waitingFor.join(', '));
        this.memory?.close();
    }
}

function watch(log: ProbeLog): () => void {
    const probe = new Probe(log);
    const timer = setInterval(() => {
        try {
            probe.tick();
        } catch (e) {
            /* Recovered: the game was loading or changing what was read; the next tick asks
             * again, and a log with this line and no samples says it never worked. */
            log.trouble('reads-failed', whyOf(e));
        }
    }, PERIOD_MS);
    return () => {
        clearInterval(timer);
        probe.end();
        log.note('game-ended');
    };
}

function startWatching(): () => void {
    try {
        const log = new ProbeLog();
        log.note('started');
        return watch(log);
    } catch (e) {
        /* Recovered: no log can be written, so there is nothing to watch for; the game runs. */
        console.error('blasphemous-probe: no log:', whyOf(e));
        return () => {};
    }
}

const [command, ...args] = process.argv.slice(2);
if (command === undefined) {
    console.error('usage: blasphemous-probe.mjs <the game’s command>');
    process.exitCode = GAME_FAILED_TO_START;
} else {
    /* Steam's Stop reaches this program: the game is told, and this ends when it does. Listened
     * for before the game starts: a Stop with no one listening ends this program and not the game.
     * One that comes meanwhile waits for this code to end, so there is a game by then. */
    for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const)
        process.on(signal, () => game.kill(signal));
    const game = spawn(command, args, { stdio: 'inherit' });
    const stop = startWatching();
    game.on('error', e => {
        console.error('blasphemous-probe: the game did not start:', whyOf(e));
        stop();
        process.exitCode = GAME_FAILED_TO_START;
    });
    game.on('exit', (code, signal) => {
        /* as a shell says it: 128 and the signal's number */
        process.exitCode = code ?? 128 + (signal ? os.constants.signals[signal] : 0);
        stop();
    });
}
