// "Layers of a place": the three map layers from the social card, alive.
//   bottom  terrain + water   contour lines, a river, and a flood plain that fills in the monsoon
//   middle  crops + fields    irregular plots that go through kharif and rabi, each farmer a little
//                             early or late, with furrow lines in each plot
//   top     night lights      settlements and the roads between them
// The layers tilt with the pointer (or phone), and pull apart as the page scrolls.
// Everything is drawn on three small canvases; it pauses off screen and in a background tab,
// and holds still for prefers-reduced-motion.
import { useEffect, useRef, useState } from 'react';

const SEASONS = [
  { key: 'sow', name: 'Kharif sowing', months: 'Jun – Jul', rain: 1, water: .44 },
  { key: 'grow', name: 'Kharif, growing', months: 'Aug – Sep', rain: .35, water: .4 },
  { key: 'harvest', name: 'Kharif harvest', months: 'Oct – Nov', rain: 0, water: .33 },
  { key: 'rabi', name: 'Rabi, wheat & gram', months: 'Dec – Feb', rain: 0, water: .27 },
  { key: 'summer', name: 'Summer, fields rest', months: 'Mar – May', rain: 0, water: .21 },
];
// field colour at each season (young paddy, deep green, gold, rabi blue-green, straw/soil)
const CROP = [[143, 184, 90], [79, 122, 43], [217, 162, 60], [122, 160, 104], [196, 160, 110]];
const STAGE_MS = 5200;

// ---------- tiny deterministic noise ----------
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
const R = rng(20250611);
const P = Array.from({ length: 256 }, (_, i) => i).sort(() => R() - .5);
const hash = (x, y) => P[(P[x & 255] + y) & 255] / 255;
const fade = (t) => t * t * (3 - 2 * t);
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  const u = fade(xf), v = fade(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y) => vnoise(x, y) * .55 + vnoise(x * 2.1, y * 2.1) * .28 + vnoise(x * 4.3, y * 4.3) * .17;
const riverY = (x) => .52 + .16 * Math.sin(x * 3.1 + .6) + .04 * Math.sin(x * 9);
const height = (x, y) => Math.min(1, Math.abs(y - riverY(x)) * 1.7) * .62 + fbm(x * 3.2, y * 3.2) * .38;

// ---------- static geometry ----------
const N = 56; // terrain grid
const H = Array.from({ length: (N + 1) * (N + 1) }, (_, i) => height((i % (N + 1)) / N, Math.floor(i / (N + 1)) / N));

function makeParcels() {
  const r = rng(7), G = 6, pts = [];
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) {
    const edge = i === 0 || j === 0 || i === G || j === G;
    pts.push([(i + (edge ? 0 : (r() - .5) * .55)) / G, (j + (edge ? 0 : (r() - .5) * .55)) / G]);
  }
  const at = (i, j) => pts[j * (G + 1) + i];
  const out = [];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const poly = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    const cx = (i + .5) / G, cy = (j + .5) / G;
    const nearRiver = Math.abs(cy - riverY(cx)) < .07;
    const roll = r();
    out.push({
      poly, cx, cy,
      type: nearRiver ? 'river' : roll < .09 ? 'village' : roll < .17 ? 'orchard' : 'crop',
      lag: r() * .4, // some farmers sow a little later
      jitter: (r() - .5) * 18,
      angle: r() * Math.PI,
    });
  }
  return out;
}
const PARCELS = makeParcels();

function makeLights() {
  const r = rng(99), towns = [[.22, .25, 1], [.72, .3, .8], [.62, .78, 1.3], [.18, .76, .6], [.45, .5, .5]];
  const dots = [];
  towns.forEach(([x, y, s]) => {
    for (let k = 0; k < 26 * s; k++) {
      const a = r() * Math.PI * 2, d = Math.pow(r(), 1.8) * .11 * s;
      dots.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, b: .4 + r() * .6, tw: r() * 6.28, sp: .6 + r() * 1.6 });
    }
  });
  return { towns, dots };
}
const LIGHTS = makeLights();

// ---------- drawing ----------
const lerp = (a, b, t) => a + (b - a) * t;
const mixRGB = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));

function drawTerrain(ctx, S, t, dark, water) {
  ctx.clearRect(0, 0, S, S);
  const bg = dark ? '#211d17' : '#f3ead9';
  ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
  const c = S / N;
  // flood plain: cells under the water line
  ctx.fillStyle = dark ? 'rgba(96,150,220,.32)' : 'rgba(56,120,200,.22)';
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const h = (H[j * (N + 1) + i] + H[j * (N + 1) + i + 1] + H[(j + 1) * (N + 1) + i] + H[(j + 1) * (N + 1) + i + 1]) / 4;
    if (h < water) ctx.fillRect(i * c - .3, j * c - .3, c + .6, c + .6);
  }
  // contours (marching squares); levels drift slowly so the land seems to breathe
  const drift = Math.sin(t / 4000) * .012;
  ctx.lineWidth = Math.max(1, S / 420);
  for (let L = 1; L < 10; L++) {
    const lv = L / 10 + drift;
    ctx.strokeStyle = dark ? `rgba(211,154,106,${L % 5 === 0 ? .7 : .34})` : `rgba(138,90,54,${L % 5 === 0 ? .62 : .3})`;
    ctx.beginPath();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = H[j * (N + 1) + i], b = H[j * (N + 1) + i + 1], d = H[(j + 1) * (N + 1) + i], e = H[(j + 1) * (N + 1) + i + 1];
      const code = (a > lv) | ((b > lv) << 1) | ((e > lv) << 2) | ((d > lv) << 3);
      if (code === 0 || code === 15) continue;
      const x = i * c, y = j * c;
      const T = [x + c * (lv - a) / (b - a), y], Rr = [x + c, y + c * (lv - b) / (e - b)];
      const B = [x + c * (lv - d) / (e - d), y + c], Lf = [x, y + c * (lv - a) / (d - a)];
      const seg = (p, q) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
      switch (code) {
        case 1: case 14: seg(Lf, T); break; case 2: case 13: seg(T, Rr); break;
        case 3: case 12: seg(Lf, Rr); break; case 4: case 11: seg(Rr, B); break;
        case 6: case 9: seg(T, B); break; case 7: case 8: seg(Lf, B); break;
        case 5: seg(Lf, T); seg(Rr, B); break; case 10: seg(T, Rr); seg(Lf, B); break;
      }
    }
    ctx.stroke();
  }
  // the river
  ctx.beginPath();
  for (let k = 0; k <= 80; k++) { const x = k / 80; k ? ctx.lineTo(x * S, riverY(x) * S) : ctx.moveTo(0, riverY(0) * S); }
  ctx.strokeStyle = dark ? '#7fb0ee' : '#2c6bb8';
  ctx.lineWidth = S / 130 * (1 + (water - .2) * 3);
  ctx.lineCap = 'round'; ctx.stroke();
}

function drawFields(ctx, S, stage, dark) {
  ctx.clearRect(0, 0, S, S);
  PARCELS.forEach((p) => {
    if (p.type === 'river') return;
    let col;
    if (p.type === 'village') col = dark ? [92, 84, 74] : [178, 166, 150];
    else if (p.type === 'orchard') col = [52, 92, 50];
    else {
      const s = ((stage - p.lag) % 5 + 5) % 5, i = Math.floor(s), f = fade(Math.min(1, (s - i) * 1.6));
      col = mixRGB(CROP[i], CROP[(i + 1) % 5], f).map((v) => Math.max(0, Math.min(255, v + p.jitter)));
    }
    const inset = S * .006;
    ctx.save();
    ctx.beginPath();
    p.poly.forEach(([x, y], k) => {
      const X = lerp(x, p.cx, .04) * S, Y = lerp(y, p.cy, .04) * S;
      k ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
    });
    ctx.closePath();
    ctx.fillStyle = `rgba(${col},${dark ? .82 : .78})`;
    ctx.fill();
    ctx.lineWidth = inset; ctx.strokeStyle = dark ? 'rgba(0,0,0,.35)' : 'rgba(255,253,246,.9)'; ctx.stroke();
    // furrows
    if (p.type === 'crop') {
      ctx.clip();
      ctx.translate(p.cx * S, p.cy * S); ctx.rotate(p.angle);
      ctx.strokeStyle = 'rgba(0,0,0,.13)'; ctx.lineWidth = Math.max(1, S / 520);
      ctx.beginPath();
      for (let k = -S * .2; k < S * .2; k += S / 70) { ctx.moveTo(-S * .2, k); ctx.lineTo(S * .2, k); }
      ctx.stroke();
    } else if (p.type === 'orchard') {
      ctx.clip();
      ctx.fillStyle = 'rgba(25,55,25,.7)';
      for (let a = -.08; a < .08; a += .035) for (let b = -.08; b < .08; b += .035) {
        ctx.beginPath(); ctx.arc((p.cx + a) * S, (p.cy + b) * S, S / 170, 0, 6.28); ctx.fill();
      }
    }
    ctx.restore();
  });
}

function drawLights(ctx, S, t, dark) {
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = dark ? 'rgba(8,10,24,.42)' : 'rgba(60,44,30,.07)';
  ctx.fillRect(0, 0, S, S);
  // roads between towns
  const tw = LIGHTS.towns;
  ctx.strokeStyle = dark ? 'rgba(255,196,110,.32)' : 'rgba(150,90,30,.4)'; ctx.lineWidth = Math.max(1, S / 500);
  ctx.setLineDash([S / 90, S / 120]);
  ctx.beginPath();
  [[0, 4], [4, 1], [4, 2], [2, 3], [0, 3]].forEach(([a, b]) => { ctx.moveTo(tw[a][0] * S, tw[a][1] * S); ctx.lineTo(tw[b][0] * S, tw[b][1] * S); });
  ctx.stroke(); ctx.setLineDash([]);
  ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
  LIGHTS.dots.forEach((d) => {
    const b = d.b * (.75 + .25 * Math.sin(t / 1000 * d.sp + d.tw));
    const r = S / 160 * (1 + d.b);
    const g = ctx.createRadialGradient(d.x * S, d.y * S, 0, d.x * S, d.y * S, r * 3);
    if (dark) { g.addColorStop(0, `rgba(255,232,170,${b})`); g.addColorStop(.35, `rgba(255,180,80,${b * .45})`); g.addColorStop(1, 'rgba(255,150,40,0)'); }
    else { g.addColorStop(0, `rgba(214,120,20,${b})`); g.addColorStop(.3, `rgba(230,150,40,${b * .5})`); g.addColorStop(1, 'rgba(240,170,60,0)'); }
    ctx.fillStyle = g; ctx.fillRect(d.x * S - r * 3, d.y * S - r * 3, r * 6, r * 6);
  });
  ctx.globalCompositeOperation = 'source-over';
}

function drawRain(ctx, W, Hh, drops, amount, dt) {
  ctx.clearRect(0, 0, W, Hh);
  if (amount < .02) return;
  ctx.strokeStyle = 'rgba(90,130,190,.38)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
  ctx.beginPath();
  const n = Math.floor(drops.length * amount);
  for (let i = 0; i < n; i++) {
    const d = drops[i];
    d.y += d.v * dt; d.x -= d.v * dt * .18;
    if (d.y > Hh) { d.y = -20; d.x = Math.random() * W * 1.2; }
    ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 3, d.y - 13);
  }
  ctx.stroke();
}

export default function Layers() {
  const root = useRef(null);
  const stackRef = useRef(null);
  const cv = [useRef(null), useRef(null), useRef(null)];
  const rainRef = useRef(null);
  const [season, setSeason] = useState(0);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  useEffect(() => {
    const el = root.current, stack = stackRef.current;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const weak = (navigator.hardwareConcurrency || 8) <= 4 || navigator.connection?.saveData || (navigator.deviceMemory || 8) <= 4;
    const dpr = weak ? 1 : Math.min(2, devicePixelRatio || 1);
    const planes = [...stack.querySelectorAll('.plane')], labels = [...el.querySelectorAll('.plane-label')];
    let S = 0, raf = 0, visible = true, last = performance.now(), clock = STAGE_MS * 1.2, lastDraw = 0;
    const ctx = cv.map((r) => r.current.getContext('2d'));
    const rctx = rainRef.current.getContext('2d');
    let drops = [];
    const size = () => {
      S = Math.round(cv[0].current.clientWidth * dpr);
      cv.forEach((r) => { r.current.width = r.current.height = S; });
      const rc = rainRef.current;
      rc.width = rc.clientWidth; rc.height = rc.clientHeight;
      drops = Array.from({ length: 90 }, () => ({ x: Math.random() * rc.width * 1.2, y: Math.random() * rc.height, v: .5 + Math.random() * .4 }));
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(el);

    // pointer / scroll state, eased
    const target = { rx: 0, rz: 0, gap: 0 }, cur = { rx: 0, rz: 0, gap: 0 };
    let intro = reduce ? 1 : 0;
    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      target.rx = ((e.clientY - r.top) / r.height - .5) * -10;
      target.rz = ((e.clientX - r.left) / r.width - .5) * 14;
    };
    const onLeave = () => { target.rx = 0; target.rz = 0; };
    const onScroll = () => {
      const r = el.getBoundingClientRect();
      target.gap = Math.max(0, Math.min(1, -r.top / (r.height * .9) + .15));
    };
    if (!reduce) {
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerleave', onLeave);
      addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { rootMargin: '100px' });
    io.observe(el);

    let shownSeason = -1;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(60, now - last); last = now;
      if (!visible || document.hidden) return;
      if (!reduce && !pausedRef.current) clock += dt;
      intro = Math.min(1, intro + dt / 1400);
      for (const k of ['rx', 'rz', 'gap']) cur[k] += (target[k] - cur[k]) * Math.min(1, dt / 160);
      const e = 1 - Math.pow(1 - intro, 3);
      const gap = (58 + cur.gap * 64) * e;
      stack.style.setProperty('--rx', `${54 + cur.rx}deg`);
      stack.style.setProperty('--rz', `${-38 + cur.rz}deg`);
      stack.style.setProperty('--gap', `${gap}px`);
      const lo = Math.max(0, Math.min(1, (e - .6) * 2.5));
      const box = el.getBoundingClientRect();
      // labels: beside the middle plane, spaced by how far each layer is lifted on screen
      const mid = planes[1].getBoundingClientRect();
      const lift = gap * Math.sin((54 + cur.rx) * Math.PI / 180);
      const lx = Math.min(mid.right - box.left + 6, innerWidth - box.left - 168);
      labels.forEach((lab, k) => {
        lab.style.opacity = String(lo);
        lab.style.transform = `translate(${lx}px, ${mid.top - box.top + mid.height * .42 - (k - 1) * Math.max(lift, 46) - 10}px)`;
      });

      const stage = (clock / STAGE_MS) % 5;
      const si = Math.floor(stage);
      if (si !== shownSeason) { shownSeason = si; setSeason(si); }
      // smooth water level and rain between stages
      const f = fade(stage - si), next = (si + 1) % 5;
      const water = lerp(SEASONS[si].water, SEASONS[next].water, f);
      const rain = reduce ? 0 : lerp(SEASONS[si].rain, SEASONS[next].rain, f);
      drawRain(rctx, rainRef.current.width, rainRef.current.height, drops, rain, dt);

      if (now - lastDraw < (reduce ? 1e9 : 33) && lastDraw) return; // ~30 fps for the maps
      lastDraw = now;
      const dark = document.documentElement.getAttribute('data-md-color-scheme') === 'slate';
      drawTerrain(ctx[0], S, clock, dark, water);
      drawFields(ctx[1], S, stage, dark);
      drawLights(ctx[2], S, clock, dark);
    };
    raf = requestAnimationFrame(frame);
    const redraw = () => { lastDraw = 0; };
    const mo = new MutationObserver(redraw);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-md-color-scheme'] });
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect();
      el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerleave', onLeave);
      removeEventListener('scroll', onScroll);
    };
  }, []);

  const s = SEASONS[season];
  return (
    <div className="layers" ref={root}>
      <canvas className="rain" ref={rainRef} aria-hidden="true" />
      <div className="layers-stage" aria-hidden="true">
        <div className="layers-stack" ref={stackRef}>
          <div className="plane p0"><canvas ref={cv[0]} /></div>
          <div className="plane p1"><canvas ref={cv[1]} /></div>
          <div className="plane p2"><canvas ref={cv[2]} /></div>
        </div>
      </div>
      <div className="plane-labels" aria-hidden="true">
        <span className="plane-label"><b>Terrain + water</b>contours · river · flood plain</span>
        <span className="plane-label"><b>Crops + fields</b>plots · furrows · seasons</span>
        <span className="plane-label"><b>Night lights</b>settlements · roads</span>
      </div>
      <div className="season" role="status" aria-live="polite">
        <span className={`season-dot s-${s.key}`} />
        <span className="season-name">{s.name}</span>
        <span className="season-months">{s.months}</span>
        <button type="button" className="season-btn" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play the seasons' : 'Pause the seasons'}>
          {paused
            ? <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
            : <svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" /></svg>}
        </button>
      </div>
      <p className="sr-only">An illustration of three stacked map layers: terrain and rivers, crop fields changing with the seasons, and night lights of villages and towns.</p>
    </div>
  );
}
