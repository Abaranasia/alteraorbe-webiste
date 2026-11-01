/** Site-wide constants. */

export const SITE = {
  name: 'Altera Orbe',
  tagline: 'Ambient Music Label',
  description:
    'Altera Orbe is an independent ambient music label run by Ran Kirlian & Landru, focused on space, electronic, tribal and dark ambient music.',
  locale: 'en',
} as const;

export const NAV = [
  { label: 'Home', href: '/' },
  { label: 'Catalog', href: '/catalog/' },
  { label: 'Artists', href: '/artists/' },
  { label: 'News', href: '/news/' },
  { label: 'Links', href: '/links/' },
] as const;

export const NEWS_BASE = '/news/';
export const NEWS_PAGE_SIZE = 10;
export const HOME_RELEASES = 10;
export const HOME_NEWS = 3;
