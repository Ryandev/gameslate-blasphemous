import type { PluginModule } from '@gameslate/sdk/plugin';
import { pack } from './blasphemous/pack.js';
import { source } from './blasphemous/source.js';

const plugin: PluginModule = { id: 'blasphemous', packs: [pack], sources: [source] };
export default plugin;
