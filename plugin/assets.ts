import type { PluginAssetsModule } from '@gameslate/sdk/plugin';
import { blasphemousExtractor } from './blasphemous/extractor.js';
import { GAME_ID } from './blasphemous/pack.js';

const assets: PluginAssetsModule = {
    id: 'blasphemous',
    extractors: new Map([[GAME_ID, blasphemousExtractor]]),
};
export default assets;
