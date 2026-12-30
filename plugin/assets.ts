import type { PluginAssetsModule } from '@mabelguide/sdk/plugin';
import { blasphemousExtractor } from './blasphemous/extractor.js';
import { GAME_ID } from './blasphemous/game-id.js';

const assets: PluginAssetsModule = {
    id: 'blasphemous',
    extractors: new Map([[GAME_ID, blasphemousExtractor]]),
};
export default assets;
