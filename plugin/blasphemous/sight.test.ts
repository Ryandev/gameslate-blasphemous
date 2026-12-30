import type { UnityPlace } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { sightOf } from './sight.js';

type Seen = Extract<UnityPlace, { kind: 'at' }>['seen'];

const thing = (seen: Partial<Seen> = {}): UnityPlace => ({
    kind: 'at',
    at: [0, 0, 0],
    seen: { active: 'on', renderer: 'on', alpha: 1, ...seen },
});
const UNREAD: UnityPlace = { kind: 'unread', why: 'gone' };

describe('what the engine says of an enemy (BLAS-44)', () => {
    it.each<[string, UnityPlace, UnityPlace | null, string]>([
        ['all on', thing(), thing(), 'shown'],
        ['switched off', thing({ active: 'off' }), thing(), 'hidden'],
        ['its sprite’s object switched off', thing(), thing({ active: 'off' }), 'hidden'],
        ['its sprite not drawn', thing(), thing({ renderer: 'off' }), 'hidden'],
        ['faded', thing(), thing({ alpha: 0.5 }), 'hidden'],
        ['solid enough to be hit', thing(), thing({ alpha: 0.51 }), 'shown'],
        ['nothing of its sprite’s object', thing(), thing({ active: 'unknown' }), 'unknown'],
        ['nothing of its sprite', thing(), thing({ renderer: 'unknown', alpha: null }), 'unknown'],
        ['a sprite that can’t be read', thing(), UNREAD, 'unknown'],
        ['nothing at all', UNREAD, thing(), 'unknown'],
        ['on, its sprite not asked for', thing(), null, 'shown'],
        ['nothing, its sprite not asked for', thing({ active: 'unknown' }), null, 'unknown'],
    ])('%s', (_name, own, sprite, sight) => {
        expect(sightOf(own, sprite)).toBe(sight);
    });
});
