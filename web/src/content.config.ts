import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Markdown pages kept from the MkDocs site. The home page and the projects
// index are now React pages (src/pages), so they are left out here.
const pages = defineCollection({
  loader: glob({
    base: '../docs',
    pattern: ['*.md', 'projects/*.md', '!index.md', '!projects/index.md', '!projects/sample-project.md'],
  }),
  schema: z.object({
    title: z.string().optional(),
    description: z.string().optional(),
    og: z.object({ image: z.string().optional(), image_alt: z.string().optional() }).optional(),
  }).passthrough(),
});

export const collections = { pages };
