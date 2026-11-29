import { motion } from 'motion/react';

// Neutral at rest; on hover the card picks up the project's own colour.
export default function ProjectCard({ p, size = 'md', index = 0 }) {
  const main = p.links.find((l) => l.primary) ?? p.links[0];
  const ext = (h) => /^https?:/.test(h);
  return (
    <motion.article
      layout
      className={`pcard pcard-${size}`}
      style={{ '--accent': p.accent }}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      exit={{ opacity: 0, scale: .97 }}
      transition={{ duration: .5, delay: Math.min(index, 6) * .06, ease: [.2, .8, .2, 1] }}
    >
      <a className="pcard-media" href={p.links[0].href} tabIndex={-1} aria-hidden="true" target={ext(p.links[0].href) ? '_blank' : undefined} rel="noopener">
        <img src={p.image} alt="" loading="lazy" decoding="async" />
      </a>
      <div className="pcard-body">
        <h3>
          <a href={p.links[0].href} target={ext(p.links[0].href) ? '_blank' : undefined} rel="noopener">{p.title}</a>
          {p.subtitle && <span lang="bn" className="pcard-sub">{p.subtitle}</span>}
        </h3>
        <p className="pcard-blurb">{p.blurb}</p>
        <ul className="pcard-tags" aria-label="Tools and topics">
          {p.tags.map((t) => <li key={t}>{t}</li>)}
        </ul>
        <div className="pcard-links">
          {p.links.map((l) => (
            <a key={l.href} href={l.href} className={l === main ? 'go primary' : 'go'} target={ext(l.href) ? '_blank' : undefined} rel="noopener">
              {l.label}<span className="arrow" aria-hidden="true">{ext(l.href) ? '↗' : '→'}</span>
            </a>
          ))}
        </div>
      </div>
    </motion.article>
  );
}
