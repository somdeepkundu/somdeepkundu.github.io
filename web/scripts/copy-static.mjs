// After `astro build`: docs/ was copied into dist/ as the public folder.
// Remove the Markdown/notebook sources that MkDocs used to turn into pages,
// so only the built pages, images, files and web apps are published.
import { rm } from 'node:fs/promises';
import { glob } from 'node:fs/promises';
const dist = new URL('../dist/', import.meta.url).pathname;
const junk = ['*.md', 'projects/*.md', 'projects/*.ipynb', '.meta.yml'];
let n = 0;
for (const pattern of junk) {
  for await (const f of glob(pattern, { cwd: dist })) { await rm(dist + f); n++; }
}
console.log(`copy-static: removed ${n} source files from dist/`);
