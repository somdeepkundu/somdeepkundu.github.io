// Astro + React version of somdeepkundu.github.io
// Content (Markdown pages, images, files and the web apps) still lives in ../docs,
// exactly where MkDocs had it, so URLs do not change.
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import remarkMkdocs from './src/lib/remark-mkdocs.mjs';

export default defineConfig({
  site: 'https://somdeepkundu.github.io',
  trailingSlash: 'always',
  build: { format: 'directory' },
  // Everything in docs/ (apps, images, PDFs) is served as-is.
  // The leftover .md sources are removed from the build by scripts/copy-static.mjs.
  publicDir: '../docs',
  integrations: [react(), sitemap()],
  markdown: {
    remarkPlugins: [remarkMkdocs],
    smartypants: false, // MkDocs didn't do it, and it breaks { .md-button--primary }
    syntaxHighlight: 'shiki',
    shikiConfig: { themes: { light: 'github-light', dark: 'github-dark' } },
  },
  vite: { server: { fs: { allow: ['..'] } } },
});
