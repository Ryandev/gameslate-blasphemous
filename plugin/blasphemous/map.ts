import {
    append,
    type FloorplanDrawingOutput,
    type LocationMeta,
    type MapLandmark,
    type MapLayer,
    type PlaceName,
} from '@mabelguide/sdk';
import { need } from '../unity/need.js';
import type { Point } from '../unity/scene.js';
import { regionPlaceId } from './areas.js';
import { CELL_HEIGHT, CELL_WIDTH, type Rect } from './cell-map.js';
import { isPlaceCovered } from './covered.js';
import { LOCATION_ID } from './game-id.js';
import { cellId, isExplored } from './explored.js';
import { type Fit, fitTo, VIEW } from './frame.js';
import { goalPin, regionPins, toWorld } from './pins.js';
import { groundOf, type RoomGround } from './room-ground.js';
import type { RoomShape, ShapeKind } from './rooms.js';
import { corners, cutTo, facing, grown, widened } from './shapes.js';
import { onMap, type Slot } from './slots.js';
import { isStepPin } from './step-places.js';
import type { Region, Room, World } from './world.js';

/*
 * The map's drawings: the whole world, and each region the game names on its own. One seamless
 * map can't be read on a phone: the world is many screens wide, so a screen of the game
 * would be a few pixels. Every map is drawn in the grid's units (slots.ts), so they line up.
 */

const WORLD_NAME = 'Cvstodia';
export const WHOLE_MAP_ID = 'whole-map';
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

const rounded = (n: number): string => String(Math.round(n * 10) / 10);

const pathOf = (fit: Fit, points: readonly Point[]): string =>
    `M${points
        .map(([x, y]) => `${rounded(x * fit.scale + fit.dx)} ${rounded(fit.dy - y * fit.scale)}`)
        .join('L')}Z`;

/** The shapes of one kind in one of a room's cells, moved to the cell's place on the map. */
export function cellPath(
    shapes: Iterable<RoomShape>,
    slot: Slot,
    { kind, fit }: { kind: ShapeKind; fit: Fit },
): string {
    const parts: string[] = [];
    for (const shape of shapes) {
        if (shape.kind !== kind) continue;
        const points = kind === 'ladder' ? widened(shape.points, LADDER_WIDTH) : shape.points;
        const cut = facing(cutTo(points, grown(slot.from, SEAM)));
        if (cut) parts.push(pathOf(fit, cut.map(p => onMap(slot, p))));
    }
    return parts.join('');
}

type PathIn = (room: Room, slot: Slot) => string;

/* a path for each cell that has one, so the map can hold back what isn't explored */
function cellPaths(rooms: readonly Room[], isWanted: (room: Room, slot: Slot) => boolean, pathIn: PathIn) {
    const drawn = rooms
        .flatMap(room =>
            room.slots
                .filter(slot => isWanted(room, slot))
                .map(slot => ({ slot, path: pathIn(room, slot) })),
        )
        .filter(({ path }) => path !== '');
    return {
        paths: drawn.map(({ path }) => path),
        cells: drawn.map(({ slot }) => cellId(slot.cell)),
    };
}

type GroundIn = (room: Room) => RoomGround;

function drawingOf(
    rooms: readonly Room[],
    { fit, isWhole, ground }: { fit: Fit; isWhole: boolean; ground: GroundIn },
): FloorplanDrawingOutput {
    const colours = isWhole ? WHOLE_MAP_COLOURS : REGION_COLOURS;
    const kinds = isWhole ? WHOLE_MAP_SHAPES : SHAPE_ORDER;
    const square: PathIn = (_, slot) => pathOf(fit, corners(grown(slot.to, SEAM)));
    const isOpen = (room: Room, slot: Slot) => !room.isHidden(slot);
    const shapes = kinds.map(kind => ({
        fill: colours[kind],
        ...cellPaths(rooms, isOpen, (room, slot) =>
            cellPath(ground(room).shapes, slot, { kind, fit }),
        ),
    }));
    /* A cell held back is still drawn at the middle spoiler level, as fog: a hidden one has a shape
     * nobody sees, which says only where the room's picture may show once it is found. */
    const hidden = cellPaths(rooms, (room, slot) => room.isHidden(slot), square);
    return {
        width: VIEW,
        height: VIEW,
        layers: [
            { fill: colours.room, ...cellPaths(rooms, isOpen, square) },
            ...shapes,
            ...(hidden.paths.length > 0 ? [hidden] : []),
        ],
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

/** What a region's drawing, its picture and its layer of the map are known by. */
export const regionMapId = ({ zone }: Pick<Region, 'zone'>): string => zone.toLowerCase();

/** `D03Z02` as the number a map layer lists its zones by: 302. */
export const zoneNumber = (zone: string): number =>
    Number(zone.slice(1, 3)) * 100 + Number(zone.slice(4, 6));

/* over the region's cell nearest its middle: the middle itself can fall outside it */
function placeName({ name, zone, rooms }: Region): PlaceName {
    const middles = rooms.flatMap(r =>
        r.slots.map((s): Point => [s.to.x + CELL_WIDTH / 2, s.to.y + CELL_HEIGHT / 2]),
    );
    const mean = (k: 0 | 1) => middles.reduce((sum, m) => sum + m[k], 0) / middles.length;
    const [x, y] = [mean(0), mean(1)];
    const far = (m: Point) => Math.hypot(m[0] - x, m[1] - y);
    const nearest = [...middles].sort((a, b) => far(a) - far(b))[0];
    return { label: name, world: toWorld(need(nearest, `${name} has no cells`)), area: regionPlaceId(zone) };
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
    /** where a player on it is, broadest first; none for the whole map, which nobody is on */
    readonly levels?: string[];
    /** the zones it is the map of, for finding the player's; the whole map is no zone's */
    readonly zones: readonly string[];
    readonly pins: readonly MapLandmark[];
    readonly ground: GroundIn;
    readonly placeNames?: PlaceName[];
}

function mapPart({ id, name, levels, rooms, zones, pins, ground, placeNames }: PartSpec): MapPart {
    const fit = fitTo(rooms.flatMap(r => r.slots.map(s => s.to)));
    const isWhole = zones.length === 0;
    return {
        id,
        drawing: drawingOf(rooms, { fit, isWhole, ground }),
        layer: {
            id,
            name,
            ...(levels ? { levels } : {}),
            priority: isWhole ? 0 : 1,
            rooms: zones.map(zoneNumber),
            svg: `maps/${id}.svg`,
            affine: [fit.scale, 0, fit.dx, 0, -fit.scale, fit.dy],
            headingOffsetDeg: 0,
            headingSign: 1,
            landmarks: withCorners(pins, fit, id),
            exploredWhen: Object.fromEntries(
                rooms.flatMap(r =>
                    r.slots.map(s => [
                        cellId(s.cell),
                        r.isHidden(s) ? { not: isPlaceCovered(s.cell) } : isExplored(s.cell),
                    ]),
                ),
            ),
            ...(placeNames ? { placeNames } : {}),
        },
    };
}

const isAnyOpen = (room: Room): boolean => room.slots.some(slot => !room.isHidden(slot));

export interface WorldMap {
    readonly drawings: ReadonlyArray<{ readonly id: string; readonly drawing: FloorplanDrawingOutput }>;
    readonly location: LocationMeta;
}

export function buildWorldMap(world: World): WorldMap {
    /* a room is on the whole map and on its region's, and its pins ask too */
    const grounds = new Map<Room, RoomGround>();
    const ground: GroundIn = room => {
        const held = grounds.get(room) ?? groundOf(room, world.ways);
        grounds.set(room, held);
        return held;
    };
    const regions = world.regions.map(region =>
        mapPart({
            id: regionMapId(region),
            name: region.name,
            levels: [WORLD_NAME, region.name],
            rooms: region.rooms,
            zones: [region.zone],
            pins: regionPins(region, world, ground),
            ground,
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
         * a phone, so it has only the place Next is at */
        pins: regions
            .flatMap(r => r.layer.landmarks)
            .filter(p => isStepPin(p.id))
            .map(p => goalPin(p, LOCATION_ID)),
        /* a name on bare paper would say that a region is hidden there */
        placeNames: bySize.filter(r => r.rooms.some(isAnyOpen)).map(placeName),
        ground,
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
