// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { satteri } from '@astrojs/markdown-satteri';
import { embedsPlugin } from './src/lib/markdown-embeds.ts';
import { buildRedirects } from './src/lib/redirects.ts';
import { loadRouteSources, siteRoutes } from './src/lib/routes.ts';
import { SITE_REDIRECTS } from './src/data/site.ts';
import legacyRedirects from './src/data/redirects.json' with { type: 'json' };

// Throws (failing the build) when a legacy redirect targets a route the site no longer generates.
const { redirects, skipped } = buildRedirects(
  { ...legacyRedirects, ...SITE_REDIRECTS },
  siteRoutes(loadRouteSources(new URL('./src/content/', import.meta.url))),
);
for (const { from, to, reason } of skipped) console.warn(`[redirects] skipped ${from} -> ${to} (${reason})`);

export default defineConfig({
  site: 'https://alteraorbe.com',
  output: 'static',
  trailingSlash: 'always',
  redirects,
  integrations: [sitemap()],
  markdown: {
    processor: satteri({ hastPlugins: [embedsPlugin] }),
  },
});
