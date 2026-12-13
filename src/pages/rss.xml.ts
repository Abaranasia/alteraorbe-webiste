import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { getNews } from '../lib/content';
import { excerpt, markdownToPlainText } from '../lib/text';
import { SITE } from '../data/site';

export const GET: APIRoute = async (context) => {
  const news = await getNews();
  return rss({
    title: `${SITE.name} · News`,
    description: SITE.description,
    site: context.site ?? 'https://alteraorbe.com',
    trailingSlash: true,
    items: news.map((post) => ({
      title: post.data.title,
      pubDate: post.data.date,
      link: `/news/${post.id}/`,
      description: excerpt(markdownToPlainText(post.body ?? ''), 300),
      categories: post.data.tags,
    })),
    customData: `<language>${SITE.locale}</language>`,
  });
};
