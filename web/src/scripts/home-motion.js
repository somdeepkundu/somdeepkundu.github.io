// Small motion details for the home page.
// Lenis: smooth scrolling. GSAP: a few purposeful touches (no fade-in-on-scroll).
// Vanta TOPOLOGY: faint ink contour lines behind the hero, only on capable devices.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || navigator.connection?.saveData;
const dark = () => document.documentElement.dataset.mdColorScheme === 'slate' || document.body.dataset.mdColorScheme === 'slate';

function smoothScroll() {
  if (reduced) return;
  const lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 0.95 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  // in-page links glide instead of jumping
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute('href').length < 2) return;
    const el = document.querySelector(a.getAttribute('href'));
    if (!el) return;
    e.preventDefault();
    lenis.scrollTo(el, { offset: -72, duration: 1.1 });
  });
}

// a hairline of ink across the top that fills as you read
function readingLine() {
  const bar = document.createElement('div');
  bar.className = 'read-line';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);
  gsap.to(bar, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
}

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
  if (reduced) return;
  gsap.to('.hero-visual', { yPercent: 7, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
}

// faint contour lines behind the hero (Vanta TOPOLOGY, drawn with p5)
async function topology() {
  const box = document.querySelector('.hero-topo');   // static element in index.astro, outside React
  if (!box || reduced || weak || innerWidth < 760) return;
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
    fx?.destroy(); fx = make(); budget = 18000; settle(); box.classList.toggle('on-dark', dark());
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

smoothScroll();
readingLine();
magnetic('.hero-cta .btn, .connect-card .btn');
heroParallax();
setTimeout(portrait, 1200);   // after the photo's own entrance animation
const idle = window.requestIdleCallback || ((f) => setTimeout(f, 600));
idle(() => { cardDepth(); topology(); });
