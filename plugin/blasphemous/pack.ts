import { themeFromSeeds, type Catalogue, type GamePack, type PinCategory } from '@mabelguide/sdk';
import { REACHED_SET } from './areas.js';
import { BOSS_MISSIONS, BOSS_SECTION } from './boss-missions.js';
import { CHIPS } from './chips.js';
import { describeSave } from './facts.js';
import { CHERUB_COUNTER, CHERUB_SET } from './cherubs.js';
import { VITAL_COUNTERS, VITAL_LAYOUT } from './counters.js';
import { COVERED_SET } from './covered.js';
import { ENEMY_LIST } from './enemy-list.js';
import { EXPLORED_SET } from './explored.js';
import {
    CARRIED_COUNTERS,
    CARRIED_ITEMS,
    CARRIED_LAYOUTS,
    CARRIED_SETS,
    ITEM_GUIDE,
} from './items.js';
import { GAME_ID } from './game-id.js';
import { MANUAL, MANUAL_PAGES } from './manual.js';
import { LOGO_ICON_ID } from './logo.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { QUEST_SECTIONS, QUESTS } from './quests.js';
import { WALKTHROUGH } from './walkthrough.js';

const pinCategories: PinCategory[] = [
    { id: PIN_CATEGORIES.prieDieus, label: 'Prie Dieus', shownByDefault: true, icon: 'start' },
    { id: PIN_CATEGORIES.people, label: 'People', shownByDefault: true, icon: 'npc', doneWord: 'Found' },
    { id: PIN_CATEGORIES.shrines, label: 'Shrines', shownByDefault: true, icon: 'powerup', doneWord: 'Activated' },
    { id: PIN_CATEGORIES.bosses, label: 'Bosses', shownByDefault: true, icon: 'enemy', doneWord: 'Beaten' },
    { id: PIN_CATEGORIES.gates, label: 'Gates and lifts', shownByDefault: true, icon: 'door', doneWord: 'Opened' },
    { id: PIN_CATEGORIES.items, label: 'Items', shownByDefault: true, icon: 'item', doneWord: 'Collected' },
    { id: PIN_CATEGORIES.cherubs, label: 'Children of Moonlight', shownByDefault: true, icon: 'bonus', doneWord: 'Found' },
    { id: PIN_CATEGORIES.collectibles, label: 'Bones', shownByDefault: true, icon: 'secret', doneWord: 'Collected' },
    { id: PIN_CATEGORIES.exits, label: 'Ways out', shownByDefault: true, icon: 'exit' },
];

const catalogue: Catalogue = {
    items: CARRIED_ITEMS,
    itemGuide: ITEM_GUIDE,
    counters: [...VITAL_COUNTERS, ...CARRIED_COUNTERS, CHERUB_COUNTER],
    flagSets: [EXPLORED_SET, COVERED_SET, REACHED_SET],
    inventoryLayouts: [VITAL_LAYOUT, ...CARRIED_LAYOUTS],
    missions: [...QUESTS, ...BOSS_MISSIONS],
    missionSections: [...QUEST_SECTIONS, BOSS_SECTION],
    walkthrough: WALKTHROUGH,
    collectibles: [...CARRIED_SETS, CHERUB_SET],
    reference: [...MANUAL],
    manual: MANUAL_PAGES,
    actorNotes: ENEMY_LIST,
    chips: CHIPS,
    pinRules: [],
    pinCategories,
};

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
    catalogue,
    describeState: state => describeSave(state, catalogue),
};
