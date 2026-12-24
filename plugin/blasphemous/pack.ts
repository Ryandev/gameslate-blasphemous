import { themeFromSeeds, type GamePack, type PinCategory } from '@gameslate/sdk';
import { BOSS_MISSIONS } from './bosses.js';
import { CHERUB_COUNTER, CHERUB_MISSION, CHERUB_SET } from './cherubs.js';
import { VITAL_COUNTERS, VITAL_LAYOUT } from './counters.js';
import { EXPLORED_SET } from './explored.js';
import {
    CARRIED_COUNTERS,
    CARRIED_ITEMS,
    CARRIED_LAYOUTS,
    CARRIED_SETS,
    ITEM_GUIDE,
} from './items.js';
import { LOGO_ICON_ID } from './logo.js';
import { PIN_CATEGORIES } from './pin-categories.js';

export const GAME_ID = 'blasphemous';

const pinCategories: PinCategory[] = [
    { id: PIN_CATEGORIES.prieDieus, label: 'Prie Dieus', shownByDefault: true, icon: 'start' },
    { id: PIN_CATEGORIES.items, label: 'Items', shownByDefault: true, icon: 'item', doneWord: 'Collected' },
    { id: PIN_CATEGORIES.cherubs, label: 'Children of Moonlight', shownByDefault: true, icon: 'npc', doneWord: 'Found' },
    { id: PIN_CATEGORIES.collectibles, label: 'Bones', shownByDefault: true, icon: 'powerup', doneWord: 'Collected' },
    { id: PIN_CATEGORIES.exits, label: 'Ways out', shownByDefault: true, icon: 'exit' },
];

export const pack: GamePack = {
    id: GAME_ID,
    title: 'Blasphemous',
    /* the Penitent One stands about two of the game's units tall */
    world: { unitsPerMeter: 1 },
    /* sampled from the main menu's background: the arch's dark stone, the sun behind it, and the
     * sky from its light to its shade */
    theme: {
        ...themeFromSeeds({ base: '#111516', accent: '#ffd488', page: ['#baad75', '#8a8563'] }),
        logo: LOGO_ICON_ID,
    },
    catalogue: {
        items: CARRIED_ITEMS,
        itemGuide: ITEM_GUIDE,
        counters: [...VITAL_COUNTERS, ...CARRIED_COUNTERS, CHERUB_COUNTER],
        flagSets: [EXPLORED_SET],
        inventoryLayouts: [VITAL_LAYOUT, ...CARRIED_LAYOUTS],
        missions: [...BOSS_MISSIONS, CHERUB_MISSION],
        collectibles: [...CARRIED_SETS, CHERUB_SET],
        reference: [],
        chips: [],
        pinRules: [],
        pinCategories,
    },
};
