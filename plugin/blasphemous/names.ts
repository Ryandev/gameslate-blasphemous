import type { UnityGame } from '../unity/game-files.js';
import { readTerms } from '../unity/localization.js';
import { need } from '../unity/need.js';

/** The game's own names, in English, from its translation tables. */
export interface GameNames {
    /** a zone's (`D01Z02`) */
    readonly zone: (zone: string) => string;
    /** an item's, by its kind and id */
    readonly item: (kind: ItemKind, id: string) => string;
    /** a boss's, by the game's own word for it (`PIETY`) */
    readonly boss: (term: string) => string;
}

/* Framework.Managers.InventoryManager/ItemType, in its order; each is also the name of the
 * item's class, which its terms start with */
export const ITEM_KINDS = [
    'Relic',
    'Prayer',
    'RosaryBead',
    'QuestItem',
    'CollectibleItem',
    'Sword',
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

const MENU_TERMS = 'i2languages';
const ITEM_TERMS = 'inventory/languages';

export function readNames(game: UnityGame): GameNames {
    const menus = readTerms(game, game.resource(MENU_TERMS));
    const items = readTerms(game, game.resource(ITEM_TERMS));
    const term = (table: ReadonlyMap<string, string>, key: string) =>
        need(table.get(key), () => `the game has no English for "${key}"`);
    return {
        zone: zone => term(menus, `Map/${zone.slice(0, 3)}_${zone.slice(3)}`),
        item: (kind, id) => term(items, `${kind}/${id}_CAPTION`),
        boss: boss => term(menus, `Bosses/${boss}_NAME`),
    };
}
