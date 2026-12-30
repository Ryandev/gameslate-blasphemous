import { extent } from '@mabelguide/sdk';
import type { Rect } from './cell-map.js';

/** The square every drawing and picture of the map shares, and where the map's units go in it. */

export const VIEW = 1000;
const PADDING = 30;

export interface Fit {
    readonly scale: number;
    readonly dx: number;
    readonly dy: number;
}

/** The frame that holds these places, as large as they fit. */
export function fitTo(places: readonly Rect[]): Fit {
    const none = 'the map is empty';
    const xs = extent(
        places.flatMap(p => [p.x, p.x + p.w]),
        none,
    );
    const ys = extent(
        places.flatMap(p => [p.y, p.y + p.h]),
        none,
    );
    const scale = (VIEW - 2 * PADDING) / Math.max(xs.max - xs.min, ys.max - ys.min);
    return {
        scale,
        dx: VIEW / 2 - (scale * (xs.min + xs.max)) / 2,
        dy: VIEW / 2 + (scale * (ys.min + ys.max)) / 2,
    };
}
