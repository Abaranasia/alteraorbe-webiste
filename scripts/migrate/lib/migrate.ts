/**
 * Pure migration pipeline: SQL dump text in, planned output files + image copies + report out.
 * All filesystem access is injected (`lookupFile`) so the transform stays deterministic and testable.
 */
import { parseDump } from './sql.ts';
import { buildSite, type WpPost, type WpSite } from './wp.ts';
import { slugify, uniqueSlug } from './slug.ts';
import { toMarkdownFile, type Frontmatter } from './frontmatter.ts';
import { normalizeWpHtml, htmlToMarkdown } from './markdown.ts';
import { getAttr, textContent } from './html.ts';
import {
  demoteLinkedHeadings,
  extractBandcamp,
  extractCover,
  extractTracklist,
  parseReleaseTitle,
  type Track,
} from './release.ts';
import { EMPTY_OVERRIDES, aliasNames, applyTextReplacements, type Overrides } from './overrides.ts';
import { extractReleaseYear, sentencesOf, yearsInListItem, type YearResult } from './years.ts';
import { extractArtistLinks, normalizeArtistBio } from './artist.ts';
import { assetPathFor, relativeRef, resolveImage, urlToArchivePath } from './images.ts';
import { classifyHref, rewriteHtmlUrls } from './links.ts';
import { buildRedirects, pagePermalink, postPermalink, type RedirectConflict, type RedirectEntry } from './redirects.ts';
import { createLinkPolicy, type LinkLog, type LinkPolicy } from './link-policy.ts';

export const DEFAULT_PREFIX = '44Fwp_';

export type MigrateOptions = {
  sql: string;
  prefix?: string;
  /** Returns the on-disk (archive-relative) spelling of a file, or undefined if it does not exist. */
  lookupFile: (archivePath: string) => string | undefined;
  /** Hand-maintained corrections; they win over extracted values. */
  overrides?: Overrides;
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
  /** One row per release: where its year came from. */
  releaseYears: ReleaseYearRow[];
  /** Hints for releases without a year. Never applied automatically. */
  yearSuggestions: { catalogNumber: string; slug: string; hints: YearHint[] }[];
  overridesApplied: { catalogNumber: string; field: string; from: string | number | null; to: string | number | null }[];
  /** Catalog numbers present in the overrides file but not in the dump. */
  unknownOverrides: string[];
  /** Release artist names with no matching artist file (guests, typos or missing aliases). */
  unmatchedArtists: { name: string; releases: string[] }[];
  /** Social menu entries left out of social.json (e.g. links to dropped pages). */
  skippedMenuItems: { id: number; label: string; reason: string }[];
  /** `linkReplacements` overrides applied, one row per place. */
  linkReplacementsApplied: LinkLog['replaced'];
  /** `deadLinks` overrides applied, one row per place. */
  deadLinksRemoved: LinkLog['removed'];
  /** `linkReplacements` / `deadLinks` entries that matched no URL. */
  unusedLinkOverrides: string[];
};

export type ReleaseYearRow = {
  catalogNumber: string;
  slug: string;
  year: number | null;
  source: 'text' | 'override' | 'missing';
  sentence?: string;
};

export type YearHint = { year: number; source: string };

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
    releaseYears: [],
    yearSuggestions: [],
    overridesApplied: [],
    unknownOverrides: [],
    unmatchedArtists: [],
    skippedMenuItems: [],
    linkReplacementsApplied: [],
    deadLinksRemoved: [],
    unusedLinkOverrides: [],
  };
  const overrides = options.overrides ?? EMPTY_OVERRIDES;
  const aliases = overrides.artistNameAliases;
  const linkPolicy = createLinkPolicy(overrides, { replaced: report.linkReplacementsApplied, removed: report.deadLinksRemoved });
  const releaseInfos: ReleaseInfo[] = [];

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
        if (target.kind === 'external') {
          const action = linkPolicy.check(href, where, 'link');
          if (action.kind === 'replace') return { href: action.url };
          // Dead links lose the anchor but keep their text.
          return action.kind === 'dead' ? { unwrap: true } : {};
        }
        // The old /download/ files are not carried over: drop the link (and a bare "Download X" line).
        if (target.kind === 'download') return { remove: true };
        // Links to uploaded files or unknown legacy URLs cannot be served by the new site.
        report.unresolvedLinks.push({ where, href });
        return { unwrap: true };
      },
      embed: (src) => {
        const action = linkPolicy.check(src, where, 'embed');
        if (action.kind === 'replace') return { src: action.url };
        return action.kind === 'dead' ? { remove: true } : {};
      },
    });
    return htmlToMarkdown(rewritten);
  };

  for (const entry of planned) {
    const mdPath = `src/content/${entry.collection}/${entry.slug}.md`;
    const where = `${entry.collection}/${entry.slug}`;
    const html = normalizeWpHtml(entry.post.content);
    const tags = aliasNames(
      site.termsOf(entry.post.id, 'post_tag').map((t) => t.name),
      aliases,
    ).sort(byText);
    let data: Frontmatter;
    let bodyHtml: string;
    let catalogNumber: string | undefined;

    if (entry.kind === 'release') {
      const result = buildRelease(entry, html, tags, site, overrides, linkPolicy, report, (src) =>
        resolveAsset(src, entry.collection, mdPath, where),
      );
      data = result.data;
      bodyHtml = result.bodyHtml;
      if (result.info) releaseInfos.push(result.info);
      catalogNumber = result.info?.catalogNumber;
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
        links: links.flatMap((l) => {
          const action = linkPolicy.check(l.url, where, 'artist link');
          if (action.kind === 'dead') return [];
          return [{ label: l.label, url: action.kind === 'replace' ? action.url : l.url }];
        }),
        legacyUrl: entry.legacyUrl,
      };
      bodyHtml = normalizeArtistBio(rest);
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

    let body = renderBody(bodyHtml, entry.collection, mdPath, where);
    const textReplacements = catalogNumber ? overrides.releases[catalogNumber]?.textReplacements : undefined;
    if (catalogNumber && textReplacements) {
      body = applyTextReplacements(body, textReplacements, `${catalogNumber} (${where})`);
      for (const { find, replace } of textReplacements) {
        report.overridesApplied.push({ catalogNumber, field: 'textReplacements', from: find, to: replace });
      }
    }
    if (entry.kind === 'page' && body === '') report.notes.push(`Page "${where}" has no body content after cleanup.`);
    files.push({ path: mdPath, content: toMarkdownFile(data, body) });
    report.counts[entry.collection] += 1;
  }

  finishReleaseReport(report, releaseInfos, planned, routes, overrides);

  // Site-wide assets.
  for (const asset of SITE_ASSETS) {
    const found = options.lookupFile(asset);
    if (found) copies.set(assetPathFor('site', found), found);
    else report.unresolvedImages.push({ where: 'site', src: asset });
  }

  // Blogroll.
  const linkGroups = buildLinkGroups(site, linkPolicy, report);
  files.push({ path: 'src/data/links.json', content: `${JSON.stringify(linkGroups, null, 2)}\n` });

  // Social menu.
  const social = buildSocialMenu(site, planned, linkPolicy, report);
  files.push({ path: 'src/data/social.json', content: `${JSON.stringify(social, null, 2)}\n` });

  report.unusedLinkOverrides = linkPolicy.unused();
  report.linkReplacementsApplied.sort((a, b) => byText(a.from, b.from) || byText(a.where, b.where));
  report.deadLinksRemoved.sort((a, b) => byText(a.url, b.url) || byText(a.where, b.where));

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

type ReleaseInfo = {
  catalogNumber: string;
  slug: string;
  route: string;
  artists: string[];
  bandcampUrl?: string;
  year: YearResult;
  yearOverridden: boolean;
};

function buildRelease(
  entry: Planned,
  html: string,
  tags: string[],
  site: WpSite,
  overrides: Overrides,
  linkPolicy: LinkPolicy,
  report: Report,
  resolve: (src: string) => string | undefined,
): { data: Frontmatter; bodyHtml: string; issues: string[]; info?: ReleaseInfo } {
  const issues: string[] = [];
  const parsed = parseReleaseTitle(entry.post.title);
  if (!parsed) issues.push('Title does not match "Artist - Title [CATNO]"');
  const override = parsed ? overrides.releases[parsed.catalogNumber] : undefined;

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
  // A missing Bandcamp link is intended (never released there, or retired), so it is not an issue.
  const bandcamp = extractBandcamp(afterTracks, title);
  let bandcampUrl = bandcamp.url;
  if (bandcamp.extra.length) issues.push(`Additional Bandcamp links not kept in frontmatter: ${bandcamp.extra.join(', ')}`);
  if (parsed && override?.bandcampUrl !== undefined) {
    if (override.bandcampUrl !== (bandcampUrl ?? null)) {
      report.overridesApplied.push({
        catalogNumber: parsed.catalogNumber,
        field: 'bandcampUrl',
        from: bandcampUrl ?? null,
        to: override.bandcampUrl,
      });
    }
    bandcampUrl = override.bandcampUrl ?? undefined;
  } else {
    if (bandcamp.mismatch) issues.push(`Bandcamp link does not seem to match the title: ${bandcamp.url}`);
    // An explicit per-release bandcampUrl override wins over the site-wide link overrides.
    if (bandcampUrl) {
      const action = linkPolicy.check(bandcampUrl, `releases/${entry.slug}`, 'bandcampUrl');
      if (action.kind === 'dead') bandcampUrl = undefined;
      if (action.kind === 'replace') bandcampUrl = action.url;
    }
  }

  const bodyHtml = demoteLinkedHeadings(bandcamp.html);
  if (/^[a-z]/.test(plainText(bodyHtml))) {
    issues.push('Description starts mid-sentence (text is probably missing in the original post)');
  }

  const yearResult = extractReleaseYear(sentencesOf(bodyHtml), title);
  let year = yearResult.year;
  const yearOverridden = override?.year !== undefined;
  if (parsed && override?.year !== undefined) {
    if (override.year !== year) {
      report.overridesApplied.push({ catalogNumber: parsed.catalogNumber, field: 'year', from: year, to: override.year });
    }
    year = override.year;
  }

  const artists = aliasNames(parsed?.artists ?? [], overrides.artistNameAliases);
  const data: Frontmatter = {
    title,
    catalogNumber: parsed?.catalogNumber,
    series: parsed?.series,
    artists,
    year,
    cover: coverRef,
    tracks: tracks.map((t) => ({ ...t })),
    totalTime: tracklist?.totalTime,
    bandcampUrl,
    tags,
    legacyUrl: entry.legacyUrl,
  };
  const info: ReleaseInfo | undefined = parsed
    ? {
        catalogNumber: parsed.catalogNumber,
        slug: entry.slug,
        route: entry.route,
        artists,
        bandcampUrl,
        year: { ...yearResult, year },
        yearOverridden,
      }
    : undefined;
  return { data, bodyHtml, issues, info };
}

// --- Release report: years, suggestions, artists, overrides -------------------

const VARIOUS_ARTISTS = 'Various Artists';

function hrefsOf(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*>/gi)].map((m) => getAttr(m[0], 'href') ?? '').filter(Boolean);
}

function sameUrl(a: string, b: string): boolean {
  const norm = (u: string): string => u.trim().toLowerCase().replace(/^http:/, 'https:').replace(/\/+$/, '');
  return norm(a) === norm(b);
}

function yearHints(info: ReleaseInfo, artistPosts: Planned[], newsPosts: Planned[], routes: Map<string, string>): YearHint[] {
  const hints: YearHint[] = [];
  const add = (year: number, source: string): void => {
    if (!hints.some((h) => h.year === year && h.source === source)) hints.push({ year, source });
  };

  // Own text that mentions a release but was deliberately not applied.
  for (const rejected of info.year.rejected) {
    for (const year of yearsInListItem(rejected.sentence)) {
      add(year, `own text, not applied (${rejected.reason}): "${rejected.sentence}"`);
    }
  }

  // Discography lists in artist bios, matched by catalog number or Bandcamp link.
  const catalog = info.catalogNumber.toLowerCase();
  for (const artist of artistPosts) {
    for (const li of normalizeWpHtml(artist.post.content).matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
      const text = textContent(li[1]).replace(/\s+/g, ' ');
      const byCatalog = text.toLowerCase().replace(/\s+/g, '').includes(catalog);
      const byLink = info.bandcampUrl !== undefined && hrefsOf(li[1]).some((h) => sameUrl(h, info.bandcampUrl as string));
      if (!byCatalog && !byLink) continue;
      for (const year of yearsInListItem(text)) add(year, `artist bio "${textContent(artist.post.title)}": ${text}`);
    }
  }

  // News posts that link to the release page or to its Bandcamp album.
  for (const news of newsPosts) {
    const links = hrefsOf(news.post.content).some((href) => {
      const target = classifyHref(href, routes);
      if (target.kind === 'route' && target.to === info.route) return true;
      return info.bandcampUrl !== undefined && sameUrl(href, info.bandcampUrl);
    });
    if (links) {
      add(
        Number(news.post.date.slice(0, 4)),
        `news "${textContent(news.post.title)}" (${dateOnly(news.post.date)}) links to this release`,
      );
    }
  }
  return hints;
}

function finishReleaseReport(
  report: Report,
  infos: ReleaseInfo[],
  planned: Planned[],
  routes: Map<string, string>,
  overrides: Overrides,
): void {
  const sorted = [...infos].sort((a, b) => byText(a.catalogNumber, b.catalogNumber));
  const artistPosts = planned.filter((p) => p.kind === 'artist');
  const newsPosts = planned
    .filter((p) => p.kind === 'news')
    .sort((a, b) => byText(a.post.date, b.post.date) || a.post.id - b.post.id);

  for (const info of sorted) {
    const source = info.yearOverridden ? 'override' : info.year.year === null ? 'missing' : 'text';
    const row: ReleaseYearRow = { catalogNumber: info.catalogNumber, slug: info.slug, year: info.year.year, source };
    if (source === 'text' && info.year.sentence) row.sentence = info.year.sentence;
    report.releaseYears.push(row);
    if (info.year.year === null) {
      report.yearSuggestions.push({
        catalogNumber: info.catalogNumber,
        slug: info.slug,
        hints: yearHints(info, artistPosts, newsPosts, routes),
      });
    }
  }

  const artistNames = new Set(artistPosts.map((a) => textContent(a.post.title)));
  const unmatched = new Map<string, string[]>();
  for (const info of sorted) {
    for (const name of info.artists) {
      if (name === VARIOUS_ARTISTS || artistNames.has(name)) continue;
      unmatched.set(name, [...(unmatched.get(name) ?? []), info.catalogNumber]);
    }
  }
  report.unmatchedArtists = [...unmatched.entries()]
    .sort(([a], [b]) => byText(a, b))
    .map(([name, releases]) => ({ name, releases }));

  const known = new Set(infos.map((i) => i.catalogNumber));
  report.unknownOverrides = Object.keys(overrides.releases)
    .filter((c) => !known.has(c))
    .sort(byText);
  report.overridesApplied.sort((a, b) => byText(a.catalogNumber, b.catalogNumber) || byText(a.field, b.field));
}

// --- Social menu -------------------------------------------------------------

const SOCIAL_MENU = 'social';

function buildSocialMenu(
  site: WpSite,
  planned: Planned[],
  linkPolicy: LinkPolicy,
  report: Report,
): { label: string; url: string }[] {
  const byId = new Map(planned.map((p) => [p.post.id, p]));
  const titleOf = (id: number): string => textContent(site.posts.find((p) => p.id === id)?.title ?? '');
  const items: { label: string; url: string }[] = [];
  for (const item of site.menuItems(SOCIAL_MENU)) {
    if (item.type === 'post_type') {
      const label = textContent(item.title) || titleOf(item.objectId);
      const target = byId.get(item.objectId);
      if (!target) {
        report.skippedMenuItems.push({ id: item.id, label, reason: `target #${item.objectId} was not migrated` });
        continue;
      }
      items.push({ label, url: target.route });
    } else if (item.url) {
      const action = linkPolicy.check(item.url, 'social.json', 'social');
      if (action.kind === 'dead') continue;
      items.push({ label: textContent(item.title), url: action.kind === 'replace' ? action.url : item.url });
    } else {
      report.skippedMenuItems.push({
        id: item.id,
        label: textContent(item.title),
        reason: `unsupported "${item.type}" item without a URL`,
      });
    }
  }
  return items;
}

// --- Links -------------------------------------------------------------------

type LinkGroup = {
  category: string;
  slug: string;
  links: { name: string; url: string; description?: string }[];
};

function buildLinkGroups(site: WpSite, linkPolicy: LinkPolicy, report: Report): LinkGroup[] {
  const groups = new Map<string, LinkGroup>();
  for (const link of site.links) {
    if (!link.visible) {
      report.hiddenLinks += 1;
      continue;
    }
    const action = linkPolicy.check(link.url, 'links.json', 'blogroll');
    if (action.kind === 'dead') continue;
    const url = action.kind === 'replace' ? action.url : link.url;
    const categories = site.termsOf(link.id, 'link_category');
    const targets = categories.length ? categories : [{ name: 'Uncategorized', slug: 'uncategorized', taxonomy: 'link_category' }];
    for (const cat of targets) {
      const group = groups.get(cat.slug) ?? { category: textContent(cat.name), slug: cat.slug, links: [] };
      group.links.push({
        name: textContent(link.name),
        url,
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
