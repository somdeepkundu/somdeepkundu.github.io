// Makes MkDocs-Material flavoured Markdown work in Astro:
//  - :material-x: / :fontawesome-brands-x: / :fontawesome-solid-x: icons -> inline SVG
//  - attr_list: [link](url){ .md-button }, ![img](src){ .cls }, # Heading { .cls }, :icon:{ .lg }
//  - links to other .md files -> clean page URLs, relative asset paths -> absolute
import { visit } from 'unist-util-visit';
import { getIconData, iconToSVG, iconToHTML, replaceIDs } from '@iconify/utils';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const sets = {
  material: require('@iconify-json/mdi/icons.json'),
  'fontawesome-brands': require('@iconify-json/fa6-brands/icons.json'),
  'fontawesome-solid': require('@iconify-json/fa6-solid/icons.json'),
};

export function iconSvg(name, cls = '') {
  const m = name.match(/^(material|fontawesome-brands|fontawesome-solid)-(.+)$/);
  if (!m) return null;
  const data = getIconData(sets[m[1]], m[2]);
  if (!data) return null;
  const r = iconToSVG(data, { height: '1em' });
  return iconToHTML(replaceIDs(r.body), { ...r.attributes, class: `twemoji ${cls}`.trim(), 'aria-hidden': 'true' });
}

const ICON = /:((?:material|fontawesome-brands|fontawesome-solid)-[a-z0-9-]+):(\{[^}]*\})?/g;
const ATTR = /^\{\s*((?:(?:[.#][\w-]+|[\w-]+="[^"]*")\s*)+)\}/;
const classesOf = (s) => s.replace(/"[^"]*"/g, '').match(/(?:^|\s)\.[\w-]+/g)?.map((c) => c.trim().slice(1)) ?? [];
const DOCS = path.resolve(process.cwd(), '../docs');

function fixUrl(url, fileDir) {
  if (!url || /^([a-z]+:|#|\/)/i.test(url)) return url;
  const [p, hash = ''] = url.split('#');
  let abs = path.posix.normalize(path.posix.join(fileDir, p));
  if (abs.endsWith('.md')) {
    abs = abs.replace(/\.md$/, '').replace(/(^|\/)index$/, '');
    abs = abs ? abs + '/' : '';
  }
  return '/' + abs + (hash ? '#' + hash : '');
}

const addClass = (node, cls) => {
  node.data ??= {};
  node.data.hProperties ??= {};
  const prev = node.data.hProperties.className ?? [];
  node.data.hProperties.className = [...prev, ...cls];
};

export default function remarkMkdocs() {
  return (tree, file) => {
    const src = file.path || file.history?.[0] || '';
    const fileDir = path.relative(DOCS, path.dirname(src)).split(path.sep).join('/');

    // 1. icons in text -> html nodes
    visit(tree, 'text', (node, i, parent) => {
      if (!parent || !ICON.test(node.value)) return;
      ICON.lastIndex = 0;
      const out = [];
      let last = 0;
      for (const m of node.value.matchAll(ICON)) {
        if (m.index > last) out.push({ type: 'text', value: node.value.slice(last, m.index) });
        const svg = iconSvg(m[1], classesOf(m[2] ?? '').join(' '));
        out.push(svg ? { type: 'html', value: svg } : { type: 'text', value: m[0] });
        last = m.index + m[0].length;
      }
      if (last < node.value.length) out.push({ type: 'text', value: node.value.slice(last) });
      parent.children.splice(i, 1, ...out);
      return i + out.length;
    });

    // 2. attr_list after links / images
    visit(tree, (node) => {
      if (!node.children) return;
      const kids = node.children;
      for (let i = 1; i < kids.length; i++) {
        const k = kids[i];
        if (k.type !== 'text') continue;
        const m = k.value.match(ATTR);
        const prev = kids[i - 1];
        if (!m || !['link', 'image'].includes(prev.type)) continue;
        addClass(prev, classesOf(m[1]));
        for (const [, k2, v] of m[1].matchAll(/([\w-]+)="([^"]*)"/g)) {
          prev.data.hProperties[k2] = v;
          if (k2 === 'target' && v === '_blank') prev.data.hProperties.rel = 'noopener';
        }
        k.value = k.value.slice(m[0].length);
      }
    });

    // 3. headings: "# Title { .cls }"
    visit(tree, 'heading', (node) => {
      const t = node.children.at(-1);
      if (t?.type !== 'text') return;
      const m = t.value.match(/\s*\{\s*((?:[.#][\w-]+\s*)+)\}\s*$/);
      if (!m) return;
      t.value = t.value.slice(0, m.index);
      addClass(node, classesOf(m[1]));
    });

    // 4. urls
    visit(tree, ['link', 'image', 'definition'], (node) => {
      node.url = fixUrl(node.url, fileDir);
    });
  };
}
