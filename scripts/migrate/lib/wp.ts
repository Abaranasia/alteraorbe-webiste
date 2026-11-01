/** Typed view of the WordPress tables needed by the migration. */
import type { Row } from './sql.ts';

export type WpPost = {
  id: number;
  type: string;
  status: string;
  date: string;
  name: string;
  title: string;
  content: string;
  parent: number;
  guid: string;
};

export type WpLink = {
  id: number;
  url: string;
  name: string;
  description: string;
  visible: boolean;
};

export type WpTerm = { name: string; slug: string; taxonomy: string };

/** A published nav_menu_item. `objectId` is the target post id for `post_type` items (0 otherwise). */
export type WpMenuItem = { id: number; order: number; title: string; type: string; url: string; objectId: number };

export type WpSite = {
  posts: WpPost[];
  options: Map<string, string>;
  links: WpLink[];
  /** Terms attached to an object (post or link) id, in term order. */
  termsOf: (objectId: number, taxonomy: string) => WpTerm[];
  /** Archive-relative path of the featured image, if any. */
  featuredImageOf: (postId: number) => string | undefined;
  /** Published items of the nav menu with the given slug, in menu order. */
  menuItems: (menuSlug: string) => WpMenuItem[];
};

const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const num = (v: unknown): number => Number(v ?? 0);

export function buildSite(tables: Map<string, Row[]>): WpSite {
  const rows = (name: string): Row[] => {
    const found = tables.get(name);
    if (!found) throw new Error(`Table "${name}" not found in dump`);
    return found;
  };

  const posts: WpPost[] = rows('posts')
    .map((r) => ({
      id: num(r.ID),
      type: str(r.post_type),
      status: str(r.post_status),
      date: str(r.post_date),
      name: str(r.post_name),
      title: str(r.post_title),
      content: str(r.post_content),
      parent: num(r.post_parent),
      guid: str(r.guid),
    }))
    .sort((a, b) => a.id - b.id);

  const options = new Map(rows('options').map((r) => [str(r.option_name), str(r.option_value)]));

  const terms = new Map(rows('terms').map((r) => [num(r.term_id), r]));
  const taxonomies = new Map(
    rows('term_taxonomy').map((r) => {
      const term = terms.get(num(r.term_id));
      return [num(r.term_taxonomy_id), { name: str(term?.name), slug: str(term?.slug), taxonomy: str(r.taxonomy) }];
    }),
  );
  const relations = new Map<number, { order: number; ttId: number }[]>();
  for (const r of rows('term_relationships')) {
    const list = relations.get(num(r.object_id)) ?? [];
    list.push({ order: num(r.term_order), ttId: num(r.term_taxonomy_id) });
    relations.set(num(r.object_id), list);
  }
  const termsOf = (objectId: number, taxonomy: string): WpTerm[] =>
    (relations.get(objectId) ?? [])
      .slice()
      .sort((a, b) => a.order - b.order || a.ttId - b.ttId)
      .map((rel) => taxonomies.get(rel.ttId))
      .filter((t): t is WpTerm => t !== undefined && t.taxonomy === taxonomy);

  const meta = new Map<string, string>();
  for (const r of rows('postmeta')) meta.set(`${num(r.post_id)}:${str(r.meta_key)}`, str(r.meta_value));
  const featuredImageOf = (postId: number): string | undefined => {
    const thumbId = meta.get(`${postId}:_thumbnail_id`);
    if (!thumbId) return undefined;
    const file = meta.get(`${Number(thumbId)}:_wp_attached_file`);
    return file ? `wp-content/uploads/${file}` : undefined;
  };

  const menuItems = (menuSlug: string): WpMenuItem[] =>
    rows('posts')
      .filter((r) => str(r.post_type) === 'nav_menu_item' && str(r.post_status) === 'publish')
      .filter((r) => termsOf(num(r.ID), 'nav_menu').some((t) => t.slug === menuSlug))
      .map((r) => {
        const id = num(r.ID);
        return {
          id,
          order: num(r.menu_order),
          title: str(r.post_title),
          type: meta.get(`${id}:_menu_item_type`) ?? '',
          url: meta.get(`${id}:_menu_item_url`) ?? '',
          objectId: Number(meta.get(`${id}:_menu_item_object_id`) ?? 0),
        };
      })
      .sort((a, b) => a.order - b.order || a.id - b.id);

  const links: WpLink[] = (tables.get('links') ?? [])
    .map((r) => ({
      id: num(r.link_id),
      url: str(r.link_url),
      name: str(r.link_name),
      description: str(r.link_description),
      visible: str(r.link_visible) !== 'N',
    }))
    .sort((a, b) => a.id - b.id);

  return { posts, options, links, termsOf, featuredImageOf, menuItems };
}
