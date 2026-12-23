import { z } from 'zod';
import type { MapCell } from '../../plugin/blasphemous/cell-map.js';

/*
 * A probe's log against the player's own map file: does what was read from the running game hold
 * together with what the file says? The two come from different places, so they agree only when
 * the reading is right.
 */

const SampleSchema = z.object({
    s: z.number(),
    position: z.tuple([z.number(), z.number()]).nullable(),
    room: z.string().nullable(),
    cell: z.string().nullable(),
    revealed: z.number().nullable(),
    added: z.array(z.string()),
    removed: z.array(z.string()),
});
const LineSchema = z.union([
    SampleSchema,
    z.object({ s: z.number(), trouble: z.string(), why: z.string() }),
    z.object({ s: z.number(), note: z.string() }),
]);
type LoggedSample = z.infer<typeof SampleSchema>;

/** How many samples passed a question, of those it could be asked of. */
export interface Score {
    readonly question: string;
    readonly passed: number;
    readonly asked: number;
}

/* a jump at a screen's edge stands a little outside it */
const EDGE = 1;

export const cellKey = (c: MapCell): string => `${c.column},${c.row}`;

const holds = ({ world: w }: MapCell, [x, y]: readonly [number, number]): boolean =>
    x >= w.x - EDGE && x <= w.x + w.w + EDGE && y >= w.y - EDGE && y <= w.y + w.h + EDGE;

export function readLog(text: string): { samples: LoggedSample[]; others: string[] } {
    const samples: LoggedSample[] = [];
    const others: string[] = [];
    for (const line of text.split('\n').filter(l => l !== '')) {
        const parsed = LineSchema.parse(JSON.parse(line));
        if ('position' in parsed) samples.push(parsed);
        else others.push(line);
    }
    return { samples, others };
}

export function compareLog(samples: readonly LoggedSample[], cells: readonly MapCell[]): Score[] {
    const byKey = new Map(cells.map(c => [cellKey(c), c]));
    const rooms = new Set(cells.map(c => c.room));
    const playing = samples.filter(s => s.position !== null && s.room !== null);
    const score = (
        question: string,
        of: readonly LoggedSample[],
        passes: (s: LoggedSample) => boolean,
    ): Score => ({ question, passed: of.filter(passes).length, asked: of.length });
    const inCell = playing.filter(s => s.cell !== null);
    const keysSeen = samples.filter(s => s.added.length > 0);
    /* the first line of a save lists all it had revealed; after that, only where the player goes */
    const later = keysSeen.filter(s => s.added.length < (s.revealed ?? 0) && s.cell !== null);
    return [
        score('the room is one of the map file’s', playing, s => rooms.has(s.room ?? '')),
        score('the player stands in a cell of the room they are said to be in', playing, s =>
            cells.some(c => c.room === s.room && s.position !== null && holds(c, s.position)),
        ),
        score('the player stands in the cell the game last saw them in', inCell, s => {
            const cell = byKey.get(s.cell ?? '');
            return cell !== undefined && s.position !== null && holds(cell, s.position);
        }),
        score('every revealed cell is one of the map file’s', keysSeen, s =>
            s.added.every(k => byKey.has(k)),
        ),
        score('a cell newly revealed is the one the player just entered', later, s =>
            s.added.includes(s.cell ?? ''),
        ),
    ];
}
