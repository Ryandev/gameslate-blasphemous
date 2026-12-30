import { extent } from '@mabelguide/sdk';
import type { Point } from '../unity/scene.js';
import type { Rect } from './cell-map.js';

/*
 * The part of a room the player can walk into: a flood from its doors over a fine grid, stopped by
 * the walls and by what covers a hidden place. The rest is rock, space behind the walls, or a place
 * still to be found, and the map draws them all alike.
 */

/** A square of the grid, in the game's units: a passage is two or more wide, a cover one thick. */
export const SQUARE = 0.25;
const PER_UNIT = 1 / SQUARE;
/* a door stands past the edge of the room, or in its frame: the open ground is this near */
const DOOR_REACH = 4;

const OUTSIDE = 0;
const FREE = 1;
const BLOCKED = 2;
const REACHED = 3;

type Shape = readonly Point[];

export interface GroundSpec {
    /** the parts of the world that are the room's; two may not touch */
    readonly parts: readonly Rect[];
    readonly walls: readonly Shape[];
    readonly doors: readonly Point[];
}

export class Ground {
    private readonly x: number;
    private readonly y: number;
    private readonly wide: number;
    private readonly high: number;
    private readonly squares: Uint8Array;

    constructor({ parts, walls, doors }: GroundSpec) {
        const none = 'a room with no ground';
        const across = extent(parts.flatMap(p => [p.x, p.x + p.w]), none);
        const up = extent(parts.flatMap(p => [p.y, p.y + p.h]), none);
        this.x = across.min;
        this.y = up.min;
        this.wide = Math.ceil((across.max - this.x) * PER_UNIT);
        this.high = Math.ceil((up.max - this.y) * PER_UNIT);
        this.squares = new Uint8Array(this.wide * this.high);
        for (const { x, y, w, h } of parts)
            this.fill([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], OUTSIDE, FREE);
        for (const wall of walls) this.fill(wall, FREE, BLOCKED);
        for (const door of doors) this.flood(door);
    }

    get isAnyReached(): boolean {
        return this.squares.includes(REACHED);
    }

    /** Whether the player can stand within `reach` of a point. */
    isReached(point: Point, reach: number): boolean {
        return this.nearest(point, reach, REACHED) !== null;
    }

    /** The ground nobody walks into, as boxes that run a square into the walls round them. */
    unreached(): Rect[] {
        const isRest = (i: number) => this.squares[i] === FREE;
        const open: Array<{ x: number; w: number; y: number; h: number }> = [];
        const done: typeof open = [];
        for (let row = 0; row < this.high; row++) {
            const runs = this.runs(row, isRest);
            for (let i = open.length - 1; i >= 0; i--) {
                const box = open[i];
                const same = box ? runs.findIndex(r => r.x === box.x && r.w === box.w) : -1;
                if (!box) continue;
                if (same < 0) {
                    done.push(box);
                    open.splice(i, 1);
                } else {
                    box.h++;
                    runs.splice(same, 1);
                }
            }
            for (const run of runs) open.push({ ...run, y: row, h: 1 });
        }
        return [...done, ...open].map(b => ({
            x: this.x + (b.x - 1) * SQUARE,
            y: this.y + (b.y - 1) * SQUARE,
            w: (b.w + 2) * SQUARE,
            h: (b.h + 2) * SQUARE,
        }));
    }

    private runs(row: number, wanted: (i: number) => boolean): Array<{ x: number; w: number }> {
        const out: Array<{ x: number; w: number }> = [];
        let start = -1;
        for (let x = 0; x <= this.wide; x++) {
            const is = x < this.wide && wanted(row * this.wide + x);
            if (is && start < 0) start = x;
            if (!is && start >= 0) {
                out.push({ x: start, w: x - start });
                start = -1;
            }
        }
        return out;
    }

    /* the squares whose middle is in the shape */
    private fill(shape: Shape, from: number, to: number): void {
        for (let row = 0; row < this.high; row++) {
            const y = this.y + (row + 0.5) * SQUARE;
            const cuts: number[] = [];
            shape.forEach(([x, py], i) => {
                const [bx, by] = shape.at(i - 1) ?? [x, py];
                if (py > y !== by > y) cuts.push(x + ((y - py) * (bx - x)) / (by - py));
            });
            cuts.sort((a, b) => a - b);
            for (let i = 0; i + 1 < cuts.length; i += 2) {
                const first = Math.ceil(((cuts[i] ?? 0) - this.x) * PER_UNIT - 0.5);
                const last = Math.ceil(((cuts[i + 1] ?? 0) - this.x) * PER_UNIT - 0.5);
                for (let x = Math.max(0, first); x < Math.min(this.wide, last); x++) {
                    const at = row * this.wide + x;
                    if (this.squares[at] === from) this.squares[at] = to;
                }
            }
        }
    }

    private flood(door: Point): void {
        const start = this.nearest(door, DOOR_REACH, FREE);
        if (start === null) return;
        const left = [start];
        this.squares[start] = REACHED;
        for (let at = left.pop(); at !== undefined; at = left.pop()) {
            const x = at % this.wide;
            if (x > 0) this.step(at - 1, left);
            if (x < this.wide - 1) this.step(at + 1, left);
            if (at >= this.wide) this.step(at - this.wide, left);
            if (at + this.wide < this.squares.length) this.step(at + this.wide, left);
        }
    }

    private step(at: number, left: number[]): void {
        if (this.squares[at] !== FREE) return;
        this.squares[at] = REACHED;
        left.push(at);
    }

    private nearest([px, py]: Point, reach: number, wanted: number): number | null {
        const column = Math.floor((px - this.x) * PER_UNIT);
        const row = Math.floor((py - this.y) * PER_UNIT);
        const most = Math.ceil(reach * PER_UNIT);
        let best: number | null = null;
        let least = Infinity;
        for (let y = Math.max(0, row - most); y <= Math.min(this.high - 1, row + most); y++)
            for (let x = Math.max(0, column - most); x <= Math.min(this.wide - 1, column + most); x++) {
                const off = Math.hypot(x - column, y - row);
                const at = y * this.wide + x;
                if (off > most || off >= least || this.squares[at] !== wanted) continue;
                [best, least] = [at, off];
            }
        return best;
    }
}
