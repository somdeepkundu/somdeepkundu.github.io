import { useMemo, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import ProjectCard from './ProjectCard.jsx';

export default function ProjectsGrid({ projects, kinds }) {
  const [kind, setKind] = useState('all');
  const counts = useMemo(() => Object.fromEntries(kinds.map((k) => [k.id, k.id === 'all' ? projects.length : projects.filter((p) => p.kind === k.id).length])), [projects, kinds]);
  const shown = kind === 'all' ? projects : projects.filter((p) => p.kind === kind);
  return (
    <LayoutGroup>
      <div className="filters" role="tablist" aria-label="Filter projects">
        {kinds.map((k) => (
          <button key={k.id} role="tab" aria-selected={kind === k.id} className="filter" onClick={() => setKind(k.id)}>
            {kind === k.id && <motion.span layoutId="filter-pill" className="filter-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="filter-text">{k.label}<small>{counts[k.id]}</small></span>
          </button>
        ))}
      </div>
      <motion.div layout className="pgrid">
        <AnimatePresence mode="popLayout">
          {shown.map((p, i) => <ProjectCard key={p.slug} p={p} index={i} />)}
        </AnimatePresence>
      </motion.div>
    </LayoutGroup>
  );
}
