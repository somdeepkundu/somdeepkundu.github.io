// Small motion details for the home page.
// Lenis: smooth scrolling. GSAP: a few purposeful touches (no fade-in-on-scroll).
// Vanta TOPOLOGY: faint ink contour lines behind the hero, only on capable devices.
import gsap from 'gsap';
import { onScroll } from './site-motion.js';


const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || navigator.connection?.saveData;
const dark = () => document.documentElement.dataset.mdColorScheme === 'slate' || document.body.dataset.mdColorScheme === 'slate';

// the two hero buttons lean a little toward the cursor, then settle back
function magnetic(sel) {
  if (!finePointer || reduced) return;
  document.querySelectorAll(sel).forEach((el) => {
    const x = gsap.quickTo(el, 'x', { duration: 0.45, ease: 'power3' });
    const y = gsap.quickTo(el, 'y', { duration: 0.45, ease: 'power3' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      x((e.clientX - (r.left + r.width / 2)) * 0.22);
      y((e.clientY - (r.top + r.height / 2)) * 0.32);
    });
    el.addEventListener('pointerleave', () => { x(0); y(0); });
  });
}

// project thumbnails drift slightly with the pointer, like looking through a window
function cardDepth() {
  if (!finePointer || reduced) return;
  document.querySelectorAll('.pcard').forEach((card) => {
    const img = card.querySelector('.pcard-media img');
    if (!img) return;
    gsap.set(img, { scale: 1.06 });
    const x = gsap.quickTo(img, 'x', { duration: 0.6, ease: 'power3' });
    const y = gsap.quickTo(img, 'y', { duration: 0.6, ease: 'power3' });
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      x(((e.clientX - r.left) / r.width - 0.5) * -10);
      y(((e.clientY - r.top) / r.height - 0.5) * -8);
    });
    card.addEventListener('pointerleave', () => { x(0); y(0); });
  });
}

// the field map sinks a touch slower than the page as you scroll past the hero
function heroParallax() {
  const vis = document.querySelector('.hero-visual'), hero = document.querySelector('.hero');
  if (reduced || !vis || !hero) return;
  const setY = gsap.quickSetter(vis, 'yPercent');
  onScroll((y) => { const h = hero.offsetHeight || 1; if (y <= h) setY(7 * y / h); });
}

// faint contour lines behind the hero (Vanta TOPOLOGY, drawn with p5)
async function topology() {
  const box = document.querySelector('.hero-topo');   // static element in index.astro, outside React
  // real desktops only: phones in "desktop site" mode report big screens and many cores, but choke on a full-width p5 canvas
  const touch = navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches;
  if (!box || box.dataset.on || reduced || weak || touch || !finePointer || innerWidth < 760) return;
  box.dataset.on = '1';
  const [{ default: p5 }] = await Promise.all([import('p5')]);
  window.p5 = p5;
  const { default: TOPOLOGY } = await import('vanta/dist/vanta.topology.min.js');
  const make = () => TOPOLOGY({
    el: box, p5, mouseControls: false, touchControls: false, gyroControls: false,
    scale: 1, scaleMobile: 1,
    color: dark() ? 0xcdbb9c : 0x6b5236,
    backgroundColor: dark() ? 0x000000 : 0xffffff,
  });
  let fx = make();
  fx?.p5?.pixelDensity(1);   // contours are soft texture; 1x is plenty and 4-9x cheaper on high-DPI screens
  document.addEventListener('astro:before-swap', () => { fx?.destroy(); fx = null; }, { once: true });
  box.classList.toggle('on-dark', dark());
  requestAnimationFrame(() => box.classList.add('ready'));
  // stop drawing when the hero is off screen or the tab is hidden
  // let the contours etch in for a few seconds, then hold still: a texture, not a screensaver
  const p = () => fx?.p5;
  let budget = 18000, timer = 0;                    // total ms of drawing allowed, so lines never pile up into smudges
  const run = (ms) => {
    ms = Math.min(ms, budget); if (ms <= 0) return;
    budget -= ms; clearTimeout(timer); p()?.loop();
    timer = setTimeout(() => p()?.noLoop(), ms);
  };
  const settle = () => run(6000);
  settle();
  // hovering the hero wakes the contours for a few seconds, then they hold still again
  const hero = document.querySelector('.hero');
  let last = 0;
  hero?.addEventListener('pointerenter', () => {
    const now = performance.now(); if (now - last < 1500) return; last = now;
    run(4000);
  });
  // follow the theme toggle
  new MutationObserver(() => {
    if (box.classList.contains('on-dark') === dark()) return;
    fx?.destroy(); fx = make(); fx?.p5?.pixelDensity(1); budget = 18000; settle(); box.classList.toggle('on-dark', dark());
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-md-color-scheme'] });
}

// the round portrait grows when you hover it (desktop) or tap it (phone), quick and smooth
function portrait() {
  const img = document.querySelector('.hero-photo');
  if (!img) return;
  let big = false;
  const set = (on) => {
    big = on;
    img.classList.toggle('is-big', on);
    gsap.to(img, { scale: on ? 1.9 : 1, duration: reduced ? 0 : (on ? 0.38 : 0.32), ease: on ? 'power3.out' : 'power2.inOut', overwrite: 'auto',
      transformOrigin: innerWidth < 600 ? '100% 40%' : '50% 45%' });
  };
  if (finePointer) {
    img.addEventListener('pointerenter', () => set(true));
    img.addEventListener('pointerleave', () => set(false));
  } else {
    img.addEventListener('click', (e) => { e.stopPropagation(); set(!big); });
    document.addEventListener('click', () => big && set(false));
    addEventListener('scroll', () => big && set(false), { passive: true });
  }
}

// run on first load and every time the router brings us back to the home page
document.addEventListener('astro:page-load', () => {
  if (location.pathname !== '/') return;
  magnetic('.hero-cta .btn, .connect-card .btn');
  heroParallax();
  setTimeout(portrait, 1200);   // after the photo's own entrance animation
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 600));
  idle(() => { cardDepth(); topology(); });
});
