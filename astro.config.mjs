// @ts-check
import { readdirSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { satteri } from '@astrojs/markdown-satteri';
import { embedsPlugin } from './src/lib/markdown-embeds.ts';
import { buildRedirects } from './src/lib/redirects.ts';
import legacyRedirects from './src/data/redirects.json' with { type: 'json' };

/** Content-backed routes known at config time (content collections are not loaded yet). */
function contentRoutes() {
  const routes = new Set(['/', '/catalog/', '/artists/', '/news/', '/links/', '/tags/']);
  for (const collection of ['releases', 'artists', 'news']) {
    const dir = new URL(`./src/content/${collection}/`, import.meta.url);
    for (const file of readdirSync(dir)) {
      if (file.endsWith('.md')) routes.add(`/${collection}/${file.slice(0, -3)}/`);
    }
  }
  return routes;
}

const { redirects } = buildRedirects(legacyRedirects, contentRoutes());

export default defineConfig({
  site: 'https://alteraorbe.es',
  output: 'static',
  trailingSlash: 'always',
  redirects,
  integrations: [sitemap()],
  markdown: {
    processor: satteri({ hastPlugins: [embedsPlugin] }),
  },
});
