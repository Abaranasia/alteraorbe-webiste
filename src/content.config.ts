import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** Root-relative legacy WordPress permalink, e.g. "/2019/08/16/landru-facets/". */
const legacyUrl = z.string().regex(/^\/.*\/$/, 'legacyUrl must be a root-relative path ending in "/"');
const duration = z.string().regex(/^(?:\d+:)?\d+:[0-5]\d$/, 'Duration must look like "m:ss" or "h:mm:ss"');
const tags = z.array(z.string().min(1));

const releases = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/releases' }),
  schema: ({ image }) =>
    z
      .strictObject({
        title: z.string().min(1),
        catalogNumber: z.string().regex(/^(AOR\d{4}|AOREP\d{3}|AORS\d{3})$/),
        series: z.enum(['AOR', 'AOREP', 'AORS']),
        artists: z.array(z.string().min(1)).min(1),
        year: z.number().int().min(1990).max(2100).nullable(),
        cover: image(),
        tracks: z
          .array(
            z.strictObject({
              disc: z.number().int().positive().optional(),
              number: z.number().int().positive(),
              title: z.string().min(1),
              duration,
            }),
          )
          .min(1),
        totalTime: duration,
        bandcampUrl: z.url().optional(),
        tags,
        legacyUrl,
      })
      .refine((r) => r.catalogNumber.startsWith(r.series) && /^\d+$/.test(r.catalogNumber.slice(r.series.length)), {
        message: 'catalogNumber does not belong to series',
        path: ['catalogNumber'],
      }),
});

const artists = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/artists' }),
  schema: ({ image }) =>
    z.strictObject({
      name: z.string().min(1),
      photo: image().optional(),
      links: z.array(z.strictObject({ label: z.string().min(1), url: z.url() })),
      legacyUrl,
    }),
});

const news = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/news' }),
  schema: ({ image }) =>
    z.strictObject({
      title: z.string().min(1),
      date: z.coerce.date(),
      tags,
      cover: image().optional(),
      legacyUrl,
    }),
});

const pages = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/pages' }),
  schema: z.strictObject({
    title: z.string().min(1),
    legacyUrl,
  }),
});

export const collections = { releases, artists, news, pages };
