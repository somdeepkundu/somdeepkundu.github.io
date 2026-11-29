import { iconSvg } from './remark-mkdocs.mjs';
import { skills, social } from '../data/site.js';
// Pre-render the icons a React island needs (SVG strings), so no icon library ships to the browser.
export function iconMap() {
  const names = new Set([...skills.map((s) => s.icon), ...social.map((s) => s.icon)]);
  const out = { download: iconSvg('material-download') };
  names.forEach((n) => { out[n] = iconSvg(n); });
  return out;
}
