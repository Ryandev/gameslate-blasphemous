import type { Sample } from './game-reader.js';

/*
 * The probe's log: a line of JSON for each change. A line holds the sample's values and the time
 * since the probe started, and nothing else: no path, no name, no address.
 */

export type Trouble = 
    | 'no-game-found'
    | 'unknown-mono'
    | 'names-not-found'
    | 'reads-refused'
    | 'reads-failed';
export type Note = 'started' | 'game-found' | 'names-found' | 'game-ended' | 'log-full';

export type LogLine =
    | {
          readonly s: number;
          readonly position: Sample['position'];
          readonly room: string | null;
          readonly cell: string | null;
          readonly revealed: number | null;
          /** the cells revealed since the last line */
          readonly added: readonly string[];
          /** the cells no longer revealed: another save was loaded */
          readonly removed: readonly string[];
      }
    /** `why`: this program's own words, or a system error's code */
    | { readonly s: number; readonly trouble: Trouble; readonly why: string }
    | { readonly s: number; readonly note: Note };

/** Why a read failed, without the path a system error's message names. */
export function whyOf(error: unknown): string {
    if (!(error instanceof Error)) return 'unknown';
    if ('code' in error && typeof error.code === 'string') return error.code;
    return error.message;
}

/** Turns samples into lines: null for one that says nothing new. */
export class SampleLog {
    private last = '';
    private shown: ReadonlySet<string> = new Set();

    line(s: number, { position, room, cell, revealed }: Sample): LogLine | null {
        /* with no map loaded nothing is known of its cells: not that they are hidden again */
        const now = revealed === null ? this.shown : new Set(revealed);
        const added = [...now].filter(c => !this.shown.has(c));
        const removed = [...this.shown].filter(c => !now.has(c));
        const same = JSON.stringify([position, room, cell, revealed === null]);
        if (same === this.last && added.length === 0 && removed.length === 0) return null;
        this.last = same;
        this.shown = now;
        return { s, position, room, cell, revealed: revealed?.length ?? null, added, removed };
    }
}
