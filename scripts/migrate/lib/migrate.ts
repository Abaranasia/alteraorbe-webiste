/**
 * Pure migration pipeline: SQL dump text in, planned output files + image copies + report out.
 * All filesystem access is injected (`lookupFile`) so the transform stays deterministic and testable.
 */
import { parseDump } from './sql.ts';
import { buildSite, type WpPost, type WpSite } from './wp.ts';
import { slugify, uniqueSlug } from './slug.ts';
import { toMarkdownFile, type Frontmatter } from './frontmatter.ts';
import { normalizeWpHtml, htmlToMarkdown } from './markdown.ts';
import { textContent } from './html.ts';
import { extractBandcamp, extractCover, extractTracklist, parseReleaseTitle, type Track } from './release.ts';
import { extractArtistLinks } from './artist.ts';
import { assetPathFor, relativeRef, resolveImage, urlToArchivePath } from './images.ts';
import { classifyHref, rewriteHtmlUrls } from './links.ts';
import { buildRedirects, pagePermalink, postPermalink, type RedirectConflict, type RedirectEntry } from './redirects.ts';

export const DEFAULT_PREFIX = '44Fwp_';

export type MigrateOptions = {
  sql: string;
  prefix?: string;
  /** Returns the on-disk (archive-relative) spelling of a file, or undefined if it does not exist. */
  lookupFile: (archivePath: string) => string | undefined;
};

export type OutputFile = { path: string; content: string };
export type Copy = { from: string; to: string };

export type Report = {
  counts: {
    releases: number;
    artists: number;
    news: number;
    pages: number;
    links: number;
    redirects: number;
    images: number;
  };
  skipped: { id: number; type: string; status: string; title: string }[];
  ignored: Record<string, number>;
  droppedPages: { id: number; slug: string; title: string; reason: string }[];
  uncategorized: { id: number; title: string; decision: string }[];
  releaseAnomalies: { slug: string; title: string; issues: string[] }[];
  unresolvedImages: { where: string; src: string }[];
  externalImages: { where: string; src: string }[];
  unresolvedLinks: { where: string; href: string }[];
  duplicateSlugs: { collection: string; base: string; assigned: string; title: string }[];
  redirectConflicts: RedirectConflict[];
  hiddenLinks: number;
  variantResolutions: { where: string; from: string; to: string }[];
  notes: string[];
};

export type MigrationResult = { files: OutputFile[]; copies: Copy[]; report: Report };

type Collection = 'releases' | 'artists' | 'news' | 'pages';
type Kind = 'release' | 'artist' | 'news' | 'page';

type Planned = {
  post: WpPost;
  kind: Kind;
  collection: Collection;
  slug: string;
  route: string;
  legacyUrl: string;
};

const SITE_ASSETS = ['images/AOR.png', 'images/bgimage.jpg'];

/** Legacy category archives (`/category/<slug>/`) and the new route that replaces each one. */
const CATEGORY_ROUTES: Record<string, string> = {
  blog: '/news/',
  catalog: '/catalog/',
  artists: '/artists/',
};
const MIGRATED_STATUSES = new Set(['publish']);
const REPORTED_SKIPS = new Set(['private', 'draft', 'pending', 'future']);

const COLLECTION_OF: Record<Kind, Collection> = {
  release: 'releases',
  artist: 'artists',
  news: 'news',
  page: 'pages',
};

function isCleanSlug(name: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) && !/^\d+$/.test(name);
}

function dateOnly(wpDate: string): string {
  return wpDate.slice(0, 10);
}

function plainText(html: string): string {
  return textContent(normalizeWpHtml(html)).replace(/\s+/g, ' ').trim();
}

function byText(a: string, b: string): number {
  return a.localeCompare(b, 'en');
}

export function migrate(options: MigrateOptions): MigrationResult {
  const site = buildSite(parseDump(options.sql, options.prefix ?? DEFAULT_PREFIX));
  const report: Report = {
    counts: { releases: 0, artists: 0, news: 0, pages: 0, links: 0, redirects: 0, images: 0 },
    skipped: [],
    ignored: {},
    droppedPages: [],
    uncategorized: [],
    releaseAnomalies: [],
    unresolvedImages: [],
    externalImages: [],
    unresolvedLinks: [],
    duplicateSlugs: [],
    redirectConflicts: [],
    hiddenLinks: 0,
    variantResolutions: [],
    notes: [],
  };

  const { planned, redirectEntries } = plan(site, report);
  const routes = new Map<string, string>();
  for (const p of planned) {
    routes.set(p.post.name.toLowerCase(), p.route);
    // Legacy Joomla links reference artists and posts by their slug.
    routes.set(p.slug, p.route);
  }
  for (const [category, route] of Object.entries(CATEGORY_ROUTES)) routes.set(`category/${category}`, route);

  const copies = new Map<string, string>(); // to -> from
  const files: OutputFile[] = [];

  const resolveAsset = (src: string, collection: string, mdPath: string, where: string): string | undefined => {
    const archivePath = urlToArchivePath(src);
    if (archivePath === null) {
      report.externalImages.push({ where, src });
      return undefined;
    }
    const resolved = resolveImage(archivePath, options.lookupFile);
    if (!resolved) {
      report.unresolvedImages.push({ where, src });
      return undefined;
    }
    if (
      resolved.fromVariant &&
      !report.variantResolutions.some((v) => v.where === where && v.from === archivePath)
    ) {
      report.variantResolutions.push({ where, from: archivePath, to: resolved.source });
    }
    const target = assetPathFor(collection, resolved.source);
    copies.set(target, resolved.source);
    return relativeRef(mdPath, target);
  };

  const renderBody = (html: string, collection: string, mdPath: string, where: string): string => {
    const rewritten = rewriteHtmlUrls(html, {
      image: (src) => resolveAsset(src, collection, mdPath, where),
      link: (href) => {
        const target = classifyHref(href, routes);
        if (target.kind === 'route') return { href: target.to };
        if (target.kind === 'external') return {};
        // Links to uploaded files or unknown legacy URLs cannot be served by the new site.
        report.unresolvedLinks.push({ where, href });
        return { unwrap: true };
      },
    });
    return htmlToMarkdown(rewritten);
  };

  for (const entry of planned) {
    const mdPath = `src/content/${entry.collection}/${entry.slug}.md`;
    const where = `${entry.collection}/${entry.slug}`;
    const html = normalizeWpHtml(entry.post.content);
    const tags = site
      .termsOf(entry.post.id, 'post_tag')
      .map((t) => t.name)
      .sort(byText);
    let data: Frontmatter;
    let bodyHtml: string;

    if (entry.kind === 'release') {
      const result = buildRelease(entry, html, tags, site, (src) => resolveAsset(src, entry.collection, mdPath, where));
      data = result.data;
      bodyHtml = result.bodyHtml;
      if (result.issues.length) {
        report.releaseAnomalies.push({ slug: entry.slug, title: entry.post.title, issues: result.issues });
      }
    } else if (entry.kind === 'artist') {
      const cover = extractCover(html);
      const photo = cover.src ? resolveAsset(cover.src, entry.collection, mdPath, where) : undefined;
      const { links, html: rest } = extractArtistLinks(cover.html);
      data = {
        name: textContent(entry.post.title),
        photo,
        links: links.map((l) => ({ label: l.label, url: l.url })),
        legacyUrl: entry.legacyUrl,
      };
      bodyHtml = rest;
    } else if (entry.kind === 'news') {
      const featured = site.featuredImageOf(entry.post.id);
      const firstImage = extractCover(html).src;
      const coverSrc = featured ?? firstImage;
      data = {
        title: textContent(entry.post.title),
        date: dateOnly(entry.post.date),
        tags,
        cover: coverSrc ? resolveAsset(coverSrc, entry.collection, mdPath, where) : undefined,
        legacyUrl: entry.legacyUrl,
      };
      bodyHtml = html;
    } else {
      data = { title: textContent(entry.post.title), legacyUrl: entry.legacyUrl };
      bodyHtml = html;
    }

    const body = renderBody(bodyHtml, entry.collection, mdPath, where);
    if (entry.kind === 'page' && body === '') report.notes.push(`Page "${where}" has no body content after cleanup.`);
    files.push({ path: mdPath, content: toMarkdownFile(data, body) });
    report.counts[entry.collection] += 1;
  }

  // Site-wide assets.
  for (const asset of SITE_ASSETS) {
    const found = options.lookupFile(asset);
    if (found) copies.set(assetPathFor('site', found), found);
    else report.unresolvedImages.push({ where: 'site', src: asset });
  }

  // Blogroll.
  const linkGroups = buildLinkGroups(site, report);
  files.push({ path: 'src/data/links.json', content: `${JSON.stringify(linkGroups, null, 2)}\n` });

  // Redirects.
  const redirects = buildRedirects(redirectEntries);
  report.redirectConflicts = redirects.conflicts;
  files.push({ path: 'src/data/redirects.json', content: `${JSON.stringify(redirects.map, null, 2)}\n` });

  report.counts.redirects = Object.keys(redirects.map).length;
  report.counts.images = copies.size;

  const copyList = [...copies.entries()]
    .map(([to, from]) => ({ from, to }))
    .sort((a, b) => byText(a.from, b.from) || byText(a.to, b.to));
  files.sort((a, b) => byText(a.path, b.path));
  return { files, copies: copyList, report };
}

// --- Planning ----------------------------------------------------------------

function plan(site: WpSite, report: Report): { planned: Planned[]; redirectEntries: RedirectEntry[] } {
  const frontPageId = Number(site.options.get('page_on_front') ?? 0);
  const pages = new Map(
    site.posts.filter((p) => p.type === 'page').map((p) => [p.id, { postName: p.name, parent: p.parent }]),
  );
  const frontPage = site.posts.find((p) => p.id === frontPageId);
  const frontText = frontPage ? plainText(frontPage.content) : '';

  const planned: Planned[] = [];
  const primary: RedirectEntry[] = [];
  const secondary: RedirectEntry[] = [];
  const used: Record<Collection, Set<string>> = {
    releases: new Set(),
    artists: new Set(),
    news: new Set(),
    pages: new Set(),
  };

  const assign = (post: WpPost, kind: Kind, base: string, suffix?: string): Planned => {
    const collection = COLLECTION_OF[kind];
    const slug = uniqueSlug(base, used[collection], suffix);
    if (slug !== base) {
      report.duplicateSlugs.push({ collection, base, assigned: slug, title: post.title });
    }
    const route = kind === 'page' ? pageRoute(slug) : `/${collection}/${slug}/`;
    const legacyUrl = kind === 'page' ? pagePermalink(post.id, pages) : postPermalink({ postDate: post.date, postName: post.name });
    return { post, kind, collection, slug, route, legacyUrl };
  };

  for (const post of site.posts) {
    if (post.type !== 'post' && post.type !== 'page') {
      const key = `${post.type}/${post.status}`;
      report.ignored[key] = (report.ignored[key] ?? 0) + 1;
      continue;
    }
    if (!MIGRATED_STATUSES.has(post.status)) {
      if (REPORTED_SKIPS.has(post.status)) {
        report.skipped.push({ id: post.id, type: post.type, status: post.status, title: post.title });
      } else {
        const key = `${post.type}/${post.status}`;
        report.ignored[key] = (report.ignored[key] ?? 0) + 1;
      }
      continue;
    }

    if (post.type === 'page') {
      const legacy = pagePermalink(post.id, pages);
      if (/<!--\s*wp:complianz\//.test(post.content)) {
        report.droppedPages.push({ id: post.id, slug: post.name, title: post.title, reason: 'Complianz cookie/privacy document' });
        primary.push({ from: legacy, to: '/' });
        continue;
      }
      let base = isCleanSlug(post.name) ? post.name : slugify(post.title);
      if (post.id === frontPageId) base = 'home';
      else if (post.name === 'blog') base = 'news';
      const entry = assign(post, 'page', base);
      planned.push(entry);
      primary.push({ from: legacy, to: entry.route });
      continue;
    }

    const categories = site.termsOf(post.id, 'category').map((c) => c.slug);
    let kind: Kind;
    if (categories.includes('catalog')) kind = 'release';
    else if (categories.includes('artists')) kind = 'artist';
    else if (categories.includes('blog')) kind = 'news';
    else {
      const text = plainText(post.content);
      if (frontText && text && (frontText === text || frontText.startsWith(text))) {
        report.uncategorized.push({
          id: post.id,
          title: post.title,
          decision: 'Skipped: duplicate of the front page content; old URL redirects to /',
        });
        primary.push({ from: postPermalink({ postDate: post.date, postName: post.name }), to: '/' });
        secondary.push({ from: `/${post.name}/`, to: '/' });
        continue;
      }
      report.uncategorized.push({ id: post.id, title: post.title, decision: 'Migrated as news' });
      kind = 'news';
    }

    let entry: Planned;
    if (kind === 'release') {
      const parsed = parseReleaseTitle(post.title);
      const base = parsed
        ? slugify(parsed.series === 'AORS' ? parsed.title : `${parsed.artists.join(' ')} ${parsed.title}`)
        : slugify(post.title);
      entry = assign(post, kind, base, parsed?.catalogNumber.toLowerCase());
    } else {
      entry = assign(post, kind, isCleanSlug(post.name) ? post.name : slugify(textContent(post.title)));
    }
    planned.push(entry);
    primary.push({ from: entry.legacyUrl, to: entry.route });
    secondary.push({ from: `/${post.name}/`, to: entry.route });
  }

  for (const [category, route] of Object.entries(CATEGORY_ROUTES)) {
    primary.push({ from: `/category/${category}/`, to: route });
  }
  return { planned, redirectEntries: [...primary, ...secondary] };
}

function pageRoute(slug: string): string {
  return slug === 'home' ? '/' : `/${slug}/`;
}

// --- Releases ----------------------------------------------------------------

function buildRelease(
  entry: Planned,
  html: string,
  tags: string[],
  site: WpSite,
  resolve: (src: string) => string | undefined,
): { data: Frontmatter; bodyHtml: string; issues: string[] } {
  const issues: string[] = [];
  const parsed = parseReleaseTitle(entry.post.title);
  if (!parsed) issues.push('Title does not match "Artist - Title [CATNO]"');

  const cover = extractCover(html);
  let coverSrc = cover.src;
  if (!coverSrc) {
    coverSrc = site.featuredImageOf(entry.post.id);
    if (!coverSrc) issues.push('No cover image found');
  }
  const coverRef = coverSrc ? resolve(coverSrc) : undefined;
  if (coverSrc && !coverRef) issues.push(`Cover image could not be resolved: ${coverSrc}`);

  const tracklist = extractTracklist(cover.html);
  let tracks: Track[] = [];
  let afterTracks = cover.html;
  if (tracklist) {
    tracks = tracklist.tracks;
    afterTracks = tracklist.html;
    issues.push(...tracklist.warnings.map((w) => `Tracklist: ${w}`));
  } else {
    issues.push('No tracklist table found');
  }

  const title = parsed?.title ?? textContent(entry.post.title);
  const bandcamp = extractBandcamp(afterTracks, title);
  if (!bandcamp.url) issues.push('No Bandcamp link found');
  if (bandcamp.extra.length) issues.push(`Additional Bandcamp links not kept in frontmatter: ${bandcamp.extra.join(', ')}`);
  if (bandcamp.mismatch) issues.push(`Bandcamp link does not seem to match the title: ${bandcamp.url}`);

  if (/^[a-z]/.test(plainText(bandcamp.html))) {
    issues.push('Description starts mid-sentence (text is probably missing in the original post)');
  }

  const data: Frontmatter = {
    title,
    catalogNumber: parsed?.catalogNumber,
    series: parsed?.series,
    artists: parsed?.artists ?? [],
    date: dateOnly(entry.post.date),
    cover: coverRef,
    tracks: tracks.map((t) => ({ ...t })),
    totalTime: tracklist?.totalTime,
    bandcampUrl: bandcamp.url,
    tags,
    legacyUrl: entry.legacyUrl,
  };
  return { data, bodyHtml: bandcamp.html, issues };
}

// --- Links -------------------------------------------------------------------

type LinkGroup = {
  category: string;
  slug: string;
  links: { name: string; url: string; description?: string }[];
};

function buildLinkGroups(site: WpSite, report: Report): LinkGroup[] {
  const groups = new Map<string, LinkGroup>();
  for (const link of site.links) {
    if (!link.visible) {
      report.hiddenLinks += 1;
      continue;
    }
    const categories = site.termsOf(link.id, 'link_category');
    const targets = categories.length ? categories : [{ name: 'Uncategorized', slug: 'uncategorized', taxonomy: 'link_category' }];
    for (const cat of targets) {
      const group = groups.get(cat.slug) ?? { category: textContent(cat.name), slug: cat.slug, links: [] };
      group.links.push({
        name: textContent(link.name),
        url: link.url,
        ...(link.description ? { description: textContent(link.description) } : {}),
      });
      groups.set(cat.slug, group);
    }
    report.counts.links += 1;
  }
  const sorted = [...groups.values()].sort((a, b) => byText(a.category, b.category));
  for (const group of sorted) group.links.sort((a, b) => byText(a.name, b.name) || byText(a.url, b.url));
  return sorted;
}
