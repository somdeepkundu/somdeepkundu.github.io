// Project cards for the home page and /projects/.
// To add a project: add an object here (newest first) and, if it has its own
// page, a Markdown file in docs/projects/.
// kind: 'field' | 'maps' | 'data' | 'talks'
export const kinds = [
  { id: 'all', label: 'Everything' },
  { id: 'field', label: 'Field apps' },
  { id: 'maps', label: 'Maps & models' },
  { id: 'data', label: 'Data & statistics' },
  { id: 'talks', label: 'Talks & play' },
];

export const projects = [
  {
    slug: 'road-check', title: 'Road Check', kind: 'field', featured: true, accent: '#1f4d3a',
    image: '/assets/images/road-check-card.webp',
    blurb: 'Ride a road and see how rough it is. The phone’s shake becomes a score for every 20 m, with sharp bumps and a coloured map. Validated in rural Bengal and Mumbai, with Delhi–Noida under way. Built for road planners and engineers: an LLM-ready export and it works offline.',
    tags: ['PWA', 'Accelerometer', 'GPS', 'Road roughness', 'Leaflet', 'LLM-ready'],
    links: [{ label: 'View project', href: '/projects/road-check/' }, { label: 'Launch app', href: 'https://somdeepkundu.github.io/geo-dev-skills-bysomdeep/apps/road-check/', primary: true }],
  },
  {
    slug: 'epidemic-sim', title: 'Mumbai Epidemic Simulator', kind: 'maps', featured: true, accent: '#9b2c2c',
    image: '/assets/images/epidemic-sim-card.webp',
    blurb: 'An epidemic spreading person by person across the real map of Mumbai, Thane and Navi Mumbai. Agent-based SIR on 2011 Census population, with commuting, arriving travellers, vaccination and Monte Carlo runs, checked against the SIR equations, with a semivariogram and Moran’s I for spatial clustering.',
    tags: ['Agent-based model', 'SIR', 'Census 2011', 'Gravity model', 'Semivariogram', 'Leaflet'],
    links: [{ label: 'View project', href: '/projects/epidemic-sim/' }, { label: 'Open simulator', href: '/epidemic-sim/', primary: true }],
  },
  {
    slug: 'pujo-map', title: 'Mumbai Durga Pujo Map', subtitle: 'মুম্বাই পুজো পরিক্রমা', kind: 'maps', featured: true, accent: '#b3261e',
    image: '/assets/images/pujo-map-card.webp',
    blurb: '115 Durga Pujos across Mumbai, Thane and Navi Mumbai, sorted nearest to you, with a walking compass, directions and a pandal-hopping route. In English and বাংলা, light or dark.',
    tags: ['Leaflet', 'deck.gl', 'Compass', 'Geocoding', 'Bilingual', 'Durga Puja'],
    links: [{ label: 'View project', href: '/projects/pujo-map/' }, { label: 'Open map', href: '/pujo-map/', primary: true }],
  },
  {
    slug: 'floodview', title: 'FloodView', kind: 'field', featured: true, accent: '#1d4ed8',
    image: '/assets/images/floodview-card.webp',
    blurb: 'A field camera for flood ground truthing. One tap saves a photo labelled flooded, waterlogged or dry, with water depth, flow and the spot under the crosshair, so the waterline can be traced from dry ground. Works offline.',
    tags: ['PWA', 'Flood mapping', 'Ground truth', 'GPS', 'Compass', 'Leaflet'],
    links: [{ label: 'View project', href: '/projects/floodview/' }, { label: 'Launch app', href: 'https://somdeepkundu.github.io/floodview/', primary: true }],
  },
  {
    slug: 'cropview', title: 'CropView', kind: 'field', featured: true, accent: '#4d7c0f',
    image: '/assets/images/cropview-card.webp',
    blurb: 'A field capture app that turns every photo into a mapped ground footprint, with its location, look direction and tilt. Works offline on web and Android.',
    tags: ['PWA', 'Android', 'GPS', 'Compass', 'Leaflet'],
    links: [{ label: 'View project', href: '/projects/cropview/' }, { label: 'Launch app', href: 'https://somdeepkundu.github.io/cropview-v3/', primary: true }],
  },
  {
    slug: 'ibrd-debt-visualization', title: 'IBRD Debt Visualization', kind: 'data', accent: '#334155',
    image: '/assets/images/ibrd-debt-preview.svg',
    blurb: 'Interactive exploration of World Bank debt trajectories (1946–2025) with slope-weighted visualizations, regional groupings, and multi-currency support (USD / ₹ Lakh-Crore). Touch-responsive, data-driven design.',
    tags: ['D3.js', 'Data Visualization', 'Economics', 'Interactive', 'Responsive'],
    links: [{ label: 'Explore', href: '/projects/ibrd-debt-visualization/', primary: true }, { label: 'GitHub', href: 'https://github.com/somdeepkundu/ibrd-debt-visualization' }],
  },
  {
    slug: 'bombay-asteroids-gallery', title: 'Bombay Asteroids', kind: 'talks', accent: '#6d28d9',
    image: '/assets/images/bombay-asteroids-preview.webp',
    blurb: 'A high-octane arcade shooter with procedural difficulty scaling. Pilot your spaceship above Mumbai, dodge and destroy asteroids with real-time leaderboard tracking!',
    tags: ['HTML5', 'Canvas', 'Web Audio', 'Firestore', 'PWA'],
    links: [{ label: 'View project', href: '/projects/bombay-asteroids-gallery/', primary: true }],
  },
  {
    slug: 'india-ai-summit', title: 'India AI Impact Summit 2026', kind: 'talks', accent: '#c2410c',
    image: '/assets/images/india-ai-impact-summit.webp',
    blurb: 'Participated in 3 pre-summit events. Selected for HSBC Pune’s Deccan Digital Dialogue on AI, Talent, and the GCC Ascent. Presented research poster at IIT Bombay on Conclave for AI in Science (Jan 8, 2026).',
    tags: ['AI Research', 'India AI', 'HSBC', 'IIT Bombay'],
    links: [{ label: 'View poster', href: '/assets/files/IndiaAI-ImpactSummit-Somdeep.pdf', primary: true }],
  },
  {
    slug: 'alok-kriti', title: 'Alok Kriti 2.0', kind: 'maps', accent: '#a16207',
    image: '/assets/images/alok-kriti-techconnect.webp',
    blurb: 'A geospatial app for night lights analysis using Google Earth Engine. Compare years, generate GIF animations of urban growth, and visualize global luminosity changes over time. Presented at TechConnect, IIT Bombay.',
    tags: ['Google Earth Engine', 'JavaScript', 'Geospatial', 'Remote Sensing'],
    links: [{ label: 'Launch app', href: 'https://ee-kundusomdeeo.projects.earthengine.app/view/alokkriti20', primary: true }, { label: 'Slides', href: '/assets/files/Alok-Kriti-2.0.pptx' }],
  },
  {
    slug: 'nfhs-analysis', title: 'NFHS Spatio-Temporal Data Analysis', kind: 'data', accent: '#0f766e',
    image: 'https://github.com/user-attachments/assets/de6b3637-2caf-42c2-9252-329435c065c0',
    blurb: 'Local and Global Moran’s I analysis on NFHS (NSS 77th round) data to uncover spatial autocorrelation and clustering patterns in health and socioeconomic indicators across India.',
    tags: ['Python', 'LISA', 'Moran’s I', 'Spatial Statistics', 'NFHS'],
    links: [{ label: 'View on GitHub', href: 'https://github.com/somdeepkundu/lisa-moran-nss77', primary: true }],
  },
  {
    slug: 'spatial-modelling', title: 'Spatial Process Modelling', kind: 'data', accent: '#4338ca',
    image: 'https://opengraph.githubassets.com/1/somdeepkundu/space-time-statistics',
    blurb: 'Exploration of space-time statistical methods including variogram modelling, kriging, and spatial regression for analysing geospatial processes across temporal dimensions.',
    tags: ['R', 'Python', 'Spatial Statistics', 'Geostatistics', 'Space-Time'],
    links: [{ label: 'View on GitHub', href: 'https://github.com/somdeepkundu/space-time-statistics', primary: true }],
  },
];
