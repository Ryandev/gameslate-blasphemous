import {
    append,
    extent,
    type FloorplanDrawingOutput,
    type LocationMeta,
    type MapLandmark,
    type MapLayer,
    type PlaceName,
} from '@gameslate/sdk';
import { need } from '../unity/need.js';
import type { Point } from '../unity/scene.js';
import { CELL_HEIGHT, CELL_WIDTH, type Rect } from './cell-map.js';
import { cellId, isExplored } from './explored.js';
import { regionPins, toWorld } from './pins.js';
import type { ShapeKind } from './rooms.js';
import { corners, cutTo, facing, grown, widened } from './shapes.js';
import { onMap, type Slot } from './slots.js';
import type { Region, Room, World } from './world.js';

/*
 * The map's drawings: the whole world, and each region the game names on its own. One seamless
 * map can't be read on a phone: the world is many screens wide, so a screen of the game
 * would be a few pixels. Every map is drawn in the grid's units (slots.ts), so they line up.
 */

export const LOCATION_ID = 'cvstodia';
const WORLD_NAME = 'Cvstodia';
const WHOLE_MAP_ID = 'whole-map';
/* the drawing and every layer share one square, each fitted to it by its own scale */
const VIEW = 1000;
const PADDING = 30;
const HYSTERESIS_MS = 200;
const MIN_LANDMARKS = 3;

type Colours = Readonly<Record<ShapeKind | 'room', string>>;
export const REGION_COLOURS: Colours = {
    room: '#4a3d2c',
    solid: '#b5a278',
    platform: '#ff9f2e',
    ladder: '#8fd3e6',
};
/* at the whole world's size a wall is a pixel: the rooms themselves have to show */
export const WHOLE_MAP_COLOURS: Colours = { ...REGION_COLOURS, room: '#5e5036' };
/* bottom to top */
const SHAPE_ORDER: readonly ShapeKind[] = ['ladder', 'solid', 'platform'];
/* a platform or a ladder there is thinner than a pixel, and only speckles it */
const WHOLE_MAP_SHAPES: readonly ShapeKind[] = ['solid'];
/* neighbouring cells overlap by this much (of a screen's 20 units), or a hairline of the page shows
 * between them, like a gap in the wall */
const SEAM = 0.1;
/* a ladder's own shape is a sliver: this wide it can be seen on a phone */
const LADDER_WIDTH = 1.5;

interface Fit {
    readonly scale: number;
    readonly dx: number;
    readonly dy: number;
}

function fitTo(rooms: readonly Room[]): Fit {
    const places = rooms.flatMap(r => r.slots.map(s => s.to));
    const xs = extent(
        places.flatMap(p => [p.x, p.x + p.w]),
        'the map is empty',
    );
    const ys = extent(
        places.flatMap(p => [p.y, p.y + p.h]),
        'the map is empty',
    );
    const scale = (VIEW - 2 * PADDING) / Math.max(xs.max - xs.min, ys.max - ys.min);
    return {
        scale,
        dx: VIEW / 2 - (scale * (xs.min + xs.max)) / 2,
        dy: VIEW / 2 + (scale * (ys.min + ys.max)) / 2,
    };
}

const rounded = (n: number): string => String(Math.round(n * 10) / 10);

const pathOf = (fit: Fit, points: readonly Point[]): string =>
    `M${points
        .map(([x, y]) => `${rounded(x * fit.scale + fit.dx)} ${rounded(fit.dy - y * fit.scale)}`)
        .join('L')}Z`;

/** A room's shapes of one kind in one of its cells, moved to the cell's place on the map. */
export function cellPath(room: Room, slot: Slot, { kind, fit }: { kind: ShapeKind; fit: Fit }): string {
    const parts: string[] = [];
    for (const shape of room.shapes) {
        if (shape.kind !== kind) continue;
        const points = kind === 'ladder' ? widened(shape.points, LADDER_WIDTH) : shape.points;
        const cut = facing(cutTo(points, grown(slot.from, SEAM)));
        if (cut) parts.push(pathOf(fit, cut.map(p => onMap(slot, p))));
    }
    return parts.join('');
}

/* a layer with a path for each cell that has one, so the map can hold back what isn't explored */
function cellLayer(
    rooms: readonly Room[],
    fill: string,
    pathIn: (room: Room, slot: Slot) => string,
): FloorplanDrawingOutput['layers'][number] {
    const drawn = rooms
        .flatMap(room => room.slots.map(slot => ({ slot, path: pathIn(room, slot) })))
        .filter(({ path }) => path !== '');
    return {
        fill,
        paths: drawn.map(({ path }) => path),
        cells: drawn.map(({ slot }) => cellId(slot.cell)),
    };
}

function drawingOf(rooms: readonly Room[], fit: Fit, isWhole: boolean): FloorplanDrawingOutput {
    const colours = isWhole ? WHOLE_MAP_COLOURS : REGION_COLOURS;
    const kinds = isWhole ? WHOLE_MAP_SHAPES : SHAPE_ORDER;
    const floors = cellLayer(rooms, colours.room, (_, s) => pathOf(fit, corners(grown(s.to, SEAM))));
    const shapes = kinds.map(kind =>
        cellLayer(rooms, colours[kind], (room, slot) => cellPath(room, slot, { kind, fit })),
    );
    return {
        width: VIEW,
        height: VIEW,
        layers: [floors, ...shapes],
    };
}

/* a map layer needs three landmarks: a small region's own may be fewer */
function withCorners(pins: readonly MapLandmark[], fit: Fit, id: string): MapLandmark[] {
    const square: Rect = {
        x: -fit.dx / fit.scale,
        y: (fit.dy - VIEW) / fit.scale,
        w: VIEW / fit.scale,
        h: VIEW / fit.scale,
    };
    const all: MapLandmark[] = [...pins];
    const missing = Math.max(0, MIN_LANDMARKS - pins.length);
    const added = corners(square).slice(0, missing);
    append(
        all,
        added.map((at, i) => ({
            id: `corner_${id}_${i}`,
            label: 'Map corner',
            world: toWorld(at),
            kind: 'calibration' as const,
        })),
    );
    return all;
}

/** `D03Z02` as the number a map layer lists its zones by: 302. */
export const zoneNumber = (zone: string): number =>
    Number(zone.slice(1, 3)) * 100 + Number(zone.slice(4, 6));

/* over the region's cell nearest its middle: the middle itself can fall outside it */
function placeName({ name, rooms }: Region): PlaceName {
    const middles = rooms.flatMap(r =>
        r.slots.map((s): Point => [s.to.x + CELL_WIDTH / 2, s.to.y + CELL_HEIGHT / 2]),
    );
    const mean = (k: 0 | 1) => middles.reduce((sum, m) => sum + m[k], 0) / middles.length;
    const [x, y] = [mean(0), mean(1)];
    const far = (m: Point) => Math.hypot(m[0] - x, m[1] - y);
    const nearest = [...middles].sort((a, b) => far(a) - far(b))[0];
    return { label: name, world: toWorld(need(nearest, `${name} has no cells`)) };
}

interface MapPart {
    readonly id: string;
    readonly drawing: FloorplanDrawingOutput;
    readonly layer: MapLayer;
}

interface PartSpec {
    readonly id: string;
    readonly name: string;
    readonly rooms: readonly Room[];
    /** the zones it is the map of, for finding the player's; the whole map is no zone's */
    readonly zones: readonly string[];
    readonly pins: readonly MapLandmark[];
    readonly placeNames?: PlaceName[];
}

function mapPart({ id, name, rooms, zones, pins, placeNames }: PartSpec): MapPart {
    const fit = fitTo(rooms);
    const isWhole = zones.length === 0;
    return {
        id,
        drawing: drawingOf(rooms, fit, isWhole),
        layer: {
            id,
            name,
            priority: isWhole ? 0 : 1,
            rooms: zones.map(zoneNumber),
            svg: `maps/${id}.svg`,
            affine: [fit.scale, 0, fit.dx, 0, -fit.scale, fit.dy],
            headingOffsetDeg: 0,
            headingSign: 1,
            landmarks: withCorners(pins, fit, id),
            exploredWhen: Object.fromEntries(
                rooms.flatMap(r => r.slots.map(s => [cellId(s.cell), isExplored(s.cell)])),
            ),
            ...(placeNames ? { placeNames } : {}),
        },
    };
}

export interface WorldMap {
    readonly drawings: ReadonlyArray<{ readonly id: string; readonly drawing: FloorplanDrawingOutput }>;
    readonly location: LocationMeta;
}

export function buildWorldMap(world: World): WorldMap {
    const regions = world.regions.map(region =>
        mapPart({
            id: region.zone.toLowerCase(),
            name: region.name,
            rooms: region.rooms,
            zones: [region.zone],
            pins: regionPins(region, world),
        }),
    );
    /* where two names want one spot the app moves the later one aside: the biggest regions first */
    const cellCount = (r: Region) => r.rooms.reduce((sum, room) => sum + room.slots.length, 0);
    const bySize = [...world.regions].sort((a, b) => cellCount(b) - cellCount(a));
    const whole = mapPart({
        id: WHOLE_MAP_ID,
        name: 'Whole map',
        rooms: world.regions.flatMap(r => r.rooms),
        zones: [],
        /* it is for finding a region by its name: even the prie-dieus alone covered the names on
         * a phone */
        pins: [],
        placeNames: bySize.map(placeName),
    });
    /* the list of maps is how a player picks one: by name, not by the game's numbers */
    const byName = regions.sort((a, b) => (a.layer.name < b.layer.name ? -1 : 1));
    const parts = [whole, ...byName];
    return {
        drawings: parts.map(({ id, drawing }) => ({ id, drawing })),
        location: {
            name: WORLD_NAME,
            map: {
                viewBox: [VIEW, VIEW],
                hysteresisMs: HYSTERESIS_MS,
                layers: parts.map(p => p.layer),
            },
        },
    };
}
