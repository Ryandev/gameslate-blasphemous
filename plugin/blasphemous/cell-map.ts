import { guard, type InputFile } from '@mabelguide/sdk';
import { z } from 'zod';
import type { UnityGame } from '../unity/game-files.js';
import { readOdin } from '../unity/odin.js';

/*
 * The game's own map: a grid of screen-sized cells, each naming its room and the part of the
 * room's world it stands for. The game ships one per set of downloadable chapters and keeps every
 * room in the largest, which is the one read here.
 */

export const DATA_FILE = 'data.unity3d';
/** The game's name for it, in lower case. */
export const DATA_MAP_NAME = 'cvstodiadlc3';
const CELL_MAP = `new maps/${DATA_MAP_NAME}`;

/** A cell's size in the game's world, and so its size on the map: one screen. */
export const CELL_WIDTH = 20;
export const CELL_HEIGHT = 11;

/* what the game calls a cell's kind (EditorMapCellData.CellType) */
const PRIE_DIEU_CELL = 1;

export interface Rect {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
}

export interface MapCell {
    /** its place on the grid, right and up */
    readonly column: number;
    readonly row: number;
    /** its room's scene, `D01Z02S03` */
    readonly room: string;
    readonly hasPrieDieu: boolean;
    /** the part of the room's world it shows */
    readonly world: Rect;
}

/** What a cell has on each side: up, down, left, right. */
export type Sides = readonly boolean[];

/** A cell as the game ships it: `walls` and `doors` as they are before the player opens any. */
export interface GameCell extends MapCell {
    readonly walls: Sides;
    readonly doors: Sides;
}

const SIDES = 4;
/* a list of a byte a side */
const CellSides = z.object({
    '#0': z.instanceof(Uint8Array).refine(sides => sides.length === SIDES, 'a cell has four sides'),
});

/* Odin keeps a dictionary as pairs and a struct with its own formatter as unnamed entries */
const CellPair = z.object({
    '#0': z.object({ X: z.number().int(), Y: z.number().int() }),
    '#1': z
        .object({
            ZoneId: z.object({ _district: z.string(), _zone: z.string(), _scene: z.string() }),
            Type: z.number().int(),
            Walls: CellSides,
            Doors: CellSides,
            CalculatedWorldBounding: z.object({
                '#0': z.number(),
                '#1': z.number(),
                '#2': z.number().positive(),
                '#3': z.number().positive(),
            }),
        })
        .nullable(),
});
const CellMapSchema = z.object({
    Cells: z.object({ CellsDict: z.object({ '#0': z.array(CellPair).min(1) }) }),
});

const ROOM = /^(D\d\dZ\d\d)S\d\d$/;

/** A room's zone: `D01Z02` of `D01Z02S03`. */
export function zoneOf(room: string): string {
    const zone = ROOM.exec(room)?.[1];
    guard(zone !== undefined, () => `${room} isn't a room of the map`);
    return zone;
}

export const isMapRoom = (room: string): boolean => ROOM.test(room);

export function readCellMap(game: UnityGame): GameCell[] {
    const r = game.fields(game.resource(CELL_MAP));
    /* Odin's format number, then its bytes */
    r.i32();
    return cellsOf(readOdin(r, r.i32()));
}

export function cellsOf(map: unknown): GameCell[] {
    return CellMapSchema.parse(map).Cells.CellsDict['#0'].flatMap(({ '#0': key, '#1': cell }) => {
        /* a place on the grid the developers left empty */
        if (cell === null) return [];
        const { _district, _zone, _scene } = cell.ZoneId;
        const b = cell.CalculatedWorldBounding;
        const room = `${_district}${_zone}${_scene}`;
        zoneOf(room);
        const sides = (each: { '#0': Uint8Array }): Sides => Array.from(each['#0'], v => v !== 0);
        return [
            {
                column: key.X,
                row: key.Y,
                room,
                hasPrieDieu: cell.Type === PRIE_DIEU_CELL,
                walls: sides(cell.Walls),
                doors: sides(cell.Doors),
                world: { x: b['#0'], y: b['#1'], w: b['#2'], h: b['#3'] },
            },
        ];
    });
}

export const gameFileIn = (inputs: readonly InputFile[]): InputFile | undefined =>
    inputs.find(f => f.name === DATA_FILE || f.name.endsWith(`/${DATA_FILE}`));
