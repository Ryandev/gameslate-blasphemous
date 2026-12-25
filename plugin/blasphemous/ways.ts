import type { GameCell } from './cell-map.js';
import { cellId, type Place } from './explored.js';

/*
 * The ways through the game's map as they are before the player opens any. The map says for every
 * cell where it has a wall and where a door; a way to be found first (a wall to break, a floor to
 * break through, a lift to start) stands there as a wall. So what hangs together over open doors
 * is the world anyone can walk through, and a cell cut off from it is a hidden place.
 */

/* a cell's sides as the game numbers them, up, down, left and right, and the side facing each */
const SIDES = [
    { step: [0, 1], facing: 1 },
    { step: [0, -1], facing: 0 },
    { step: [-1, 0], facing: 3 },
    { step: [1, 0], facing: 2 },
] as const;

export class Ways {
    private readonly cells: ReadonlyMap<string, GameCell>;
    private readonly joined: ReadonlySet<string>;

    constructor(cells: readonly GameCell[]) {
        this.cells = new Map(cells.map(c => [cellId(c), c]));
        this.joined = this.biggestPart();
    }

    /** Whether no open way leads to the cell. */
    isHidden(place: Place): boolean {
        return !this.joined.has(cellId(place));
    }

    /** What shows that the way from a place to a room is there: having been in any one cell of each
     * of these groups. None for a way open from the start. */
    provenBy(place: Place, toRoom: string): Place[][] {
        const from = this.cells.get(cellId(place));
        const own = this.isHidden(place) ? [[place]] : [];
        if (!from) return own;
        const beside = this.beside(from).filter(n => n.cell.room === toRoom);
        if (beside.some(n => n.isOpen && !this.isHidden(n.cell))) return own;
        if (beside.length > 0) return [...own, beside.map(n => n.cell)];
        /* a way to somewhere else on the map (a bridge, a lift): hidden when all of that room is */
        const there = [...this.cells.values()].filter(c => c.room === toRoom);
        const isHiddenAway = there.length > 0 && there.every(c => this.isHidden(c));
        return isHiddenAway ? [...own, there] : own;
    }

    private beside(cell: GameCell): Array<{ cell: GameCell; isOpen: boolean }> {
        return [...SIDES.entries()].flatMap(([side, { step, facing }]) => {
            const next = this.cells.get(
                cellId({ column: cell.column + step[0], row: cell.row + step[1] }),
            );
            if (!next) return [];
            const doors = Number(cell.doors[side]) + Number(next.doors[facing]);
            const isOpen =
                doors === 2 ||
                (doors === 0 &&
                    cell.room === next.room &&
                    !cell.walls[side] &&
                    !next.walls[facing]);
            return [{ cell: next, isOpen }];
        });
    }

    private biggestPart(): Set<string> {
        let biggest = new Set<string>();
        const seen = new Set<string>();
        for (const [start, first] of this.cells) {
            if (seen.has(start)) continue;
            const part = new Set([start]);
            const left = [first];
            for (let cell = left.pop(); cell; cell = left.pop())
                for (const next of this.beside(cell)) {
                    const id = cellId(next.cell);
                    if (!next.isOpen || part.has(id)) continue;
                    part.add(id);
                    left.push(next.cell);
                }
            for (const id of part) seen.add(id);
            if (part.size > biggest.size) biggest = part;
        }
        return biggest;
    }
}
