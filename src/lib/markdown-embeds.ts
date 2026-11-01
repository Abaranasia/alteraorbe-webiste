/** Sätteri hast plugin: applies `enhanceEmbeds` to raw HTML nodes (legacy iframes in Markdown bodies). */
import type { satteri } from '@astrojs/markdown-satteri';
import { enhanceEmbeds } from './embeds.ts';

type HastPluginEntry = NonNullable<NonNullable<Parameters<typeof satteri>[0]>['hastPlugins']>[number];

type RawNode = { type: 'raw'; value: string };

export const embedsPlugin = {
  name: 'altera-orbe-embeds',
  raw(node: Readonly<RawNode>) {
    const value = enhanceEmbeds(node.value);
    if (value !== node.value) return { ...node, value };
  },
} satisfies HastPluginEntry;
