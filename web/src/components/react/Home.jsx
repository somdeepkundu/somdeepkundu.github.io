import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Layers from './Layers.jsx';
import ProjectCard from './ProjectCard.jsx';

const ease = [.2, .8, .2, 1];
const reveal = {
  initial: { opacity: 0, y: 22 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: .7, ease },
};
const Icon = ({ svg, className }) => <span className={`ic ${className ?? ''}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;

function Hero({ site, icons }) {
  const name = site.name.split(' ');
  return (
    <section className="hero wrap">
      <div className="hero-text">
        <motion.p className="label" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .6 }}>
          Field notebook · Powai, Mumbai
        </motion.p>
        <div className="hero-head">
        <h1 className="hero-name">
          {name.map((w, i) => (
            <span className="line" key={w}>
              <motion.span initial={{ y: '105%' }} animate={{ y: 0 }} transition={{ duration: .9, delay: .1 + i * .12, ease }}>{w}</motion.span>
            </span>
          ))}
        </h1>
        <motion.img className="hero-photo" src="/assets/images/profile.png" alt="Portrait of Somdeep Kundu"
          width="150" height="150" decoding="async"
          initial={{ opacity: 0, scale: .85 }} animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: .9, delay: .35, ease }} />
        </div>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, delay: .45, ease }}>
          <p className="hero-role"><span>{site.role}</span> <span className="sep">/</span> <span>{site.lab}</span></p>
          <p className="hero-lede">
            I work on agriculture and rural water management: reading the land from satellites,
            then checking it on the ground with the farmers who live with the rain.
          </p>
          <p className="hero-motto"><em>{site.motto}</em></p>
          <div className="hero-cta">
            <a className="btn primary" href="/projects/">See my projects <span className="arrow" aria-hidden="true">→</span></a>
            <a className="btn" href="/assets/Somdeep-Kundu-CV.pdf"><Icon svg={icons.download} /> Download CV</a>
          </div>
        </motion.div>
      </div>
      <motion.div className="hero-visual" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: .2 }}>
        <Layers />
      </motion.div>
    </section>
  );
}

function NowLive() {
  return (
    <motion.section className="wrap live" aria-label="Latest launches" {...reveal}>
      <p className="live-label"><span>Now live</span></p>
      <div className="live-row">
        <a className="live-card live-road" href="/projects/road-check/">
          <img src="/assets/images/road-check-icon.png" alt="" width="46" height="46" />
          <span className="live-body">
            <span className="live-tag">New · field app</span>
            <span className="live-title">Road Check</span>
            <span className="live-sub">Ride a road and map how rough it is, every 20 m. Works offline.</span>
          </span>
          <span className="live-arrow" aria-hidden="true">→</span>
        </a>
        <a className="live-card live-flood" href="/projects/floodview/">
          <img src="/assets/images/floodview-icon.png" alt="" width="46" height="46" />
          <span className="live-body">
            <span className="live-tag">Launched on DRR Day</span>
            <span className="live-title">FloodView</span>
            <span className="live-sub">A free field camera for flood ground truthing</span>
          </span>
          <span className="live-arrow" aria-hidden="true">→</span>
        </a>
      </div>
    </motion.section>
  );
}

function SectionHead({ n, kicker, title, children }) {
  return (
    <motion.header className="shead" {...reveal}>
      <p className="label">Plot {String(n).padStart(2, '0')} · {kicker}</p>
      <h2>{title}</h2>
      {children && <p className="shead-sub">{children}</p>}
    </motion.header>
  );
}

function Work({ projects }) {
  const featured = projects.filter((p) => p.featured);
  return (
    <section className="wrap block" id="work">
      <SectionHead n={1} kicker="Selected work" title="Tools I built for the field, and maps for the city">
        Each one has its own colours. Hover a card to see them.
      </SectionHead>
      <div className="work-grid">
        {featured.map((p, i) => <ProjectCard key={p.slug} p={p} index={i} size={i < 2 ? 'lg' : 'md'} />)}
      </div>
      <motion.div className="work-more" {...reveal}>
        <a className="btn" href="/projects/">All {projects.length} projects <span className="arrow" aria-hidden="true">→</span></a>
      </motion.div>
    </section>
  );
}

function About({ icons }) {
  const facts = [
    ['Based at', 'C-TARA, IIT Bombay'],
    ['Working with', 'Smallholder farmers, rural Maharashtra'],
    ['Reads the land with', 'NISAR, Sentinel, and old agrometeorology'],
    ['Checks it with', 'CropView, built in-house'],
  ];
  return (
    <section className="wrap block about">
      <SectionHead n={2} kicker="About" title="From site engineer to the soil of rural Maharashtra" />
      <div className="about-grid">
        <motion.div className="about-copy" {...reveal}>
          <p>
            I am a PhD Scholar at the Centre for Technology Alternatives for Rural Areas (C-TARA) at Indian Institute of
            Technology, Bombay, and part of the RuDRA (Rural Data Research Analysis) Lab. Building on my background in Civil
            Engineering and a PG diploma in Disaster Management with Remote Sensing &amp; GIS from IIRS, ISRO, my work addresses
            agricultural water optimization for rural Maharashtra, especially for small holding farmers in this extreme times of
            rainfall vulnerability.
          </p>
          <p>
            My methodology centers on field-operationalizable approaches, learning from bottom up, need assessment then implement
            hydrological modeling rather than purely theoretical machine learning. By integrating ancient agrometeorology with
            multimodal satellite data (such as NISAR and Sentinel) and multi-temporal ground-truthing from inhouse built CropView
            v2.0 app, I utilize Python, QGIS, and Google Earth Engine to translate complex geospatial data into actionable rural
            applications.
          </p>
          <dl className="facts">
            {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
        </motion.div>
        <motion.figure className="about-photo" {...reveal} transition={{ ...reveal.transition, delay: .1 }}>
          <img src="/assets/images/about.png" alt="Somdeep presenting a research poster" loading="lazy" />
          <figcaption>
            <a href="/assets/files/IndiaAI-ImpactSummit-Somdeep.pdf" target="_blank" rel="noopener">View IndiaAI Summit poster <span aria-hidden="true">↗</span></a>
          </figcaption>
        </motion.figure>
      </div>
    </section>
  );
}

function Skills({ skills, icons }) {
  const [active, setActive] = useState(skills[0].id);
  const cur = skills.find((s) => s.id === active);
  return (
    <section className="wrap block">
      <SectionHead n={3} kicker="Toolkit" title="What I work with" />
      <motion.div className="skills" {...reveal}>
        <div className="skills-tabs" role="tablist" aria-label="Skill areas" aria-orientation="vertical">
          {skills.map((s) => (
            <button key={s.id} role="tab" id={`tab-${s.id}`} aria-selected={active === s.id} aria-controls="skills-panel"
              className="skills-tab" onClick={() => setActive(s.id)}>
              {active === s.id && <motion.span layoutId="skill-bg" className="skills-tab-bg" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
              <Icon svg={icons[s.icon]} />
              <span>{s.label}</span>
              <small>{s.items.length}</small>
            </button>
          ))}
        </div>
        <div className="skills-panel" id="skills-panel" role="tabpanel" aria-labelledby={`tab-${active}`}>
          <AnimatePresence mode="wait">
            <motion.ul key={active} initial="out" animate="in" exit="out"
              variants={{ in: { transition: { staggerChildren: .045 } }, out: {} }}>
              {cur.items.map((it) => (
                <motion.li key={it} variants={{ out: { opacity: 0, x: -10 }, in: { opacity: 1, x: 0 } }} transition={{ duration: .35, ease }}>
                  {it}
                </motion.li>
              ))}
            </motion.ul>
          </AnimatePresence>
        </div>
      </motion.div>
    </section>
  );
}

function Connect({ social, icons }) {
  return (
    <section className="wrap block connect">
      <motion.div className="connect-card" {...reveal}>
        <p className="label">Plot 04 · Say hello</p>
        <h2>Working on rural water, crops or field data? Let’s talk.</h2>
        <a className="connect-mail" href="mailto:somdeepkundu@gmail.com">somdeepkundu@gmail.com</a>
        <div className="connect-links">
          {social.filter((s) => s.label !== 'Email').map((s) => (
            <a key={s.label} className="btn" href={s.href} target="_blank" rel="noopener"><Icon svg={icons[s.icon]} /> {s.label}</a>
          ))}
        </div>
      </motion.div>
    </section>
  );
}

export default function Home({ site, projects, skills, social, icons }) {
  return (
    <>
      <Hero site={site} icons={icons} />
      <NowLive />
      <Work projects={projects} />
      <About icons={icons} />
      <Skills skills={skills} icons={icons} />
      <Connect social={social} icons={icons} />
    </>
  );
}
