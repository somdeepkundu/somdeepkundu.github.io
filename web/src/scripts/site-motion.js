// Site-wide motion: Lenis smooth scrolling and a reading-progress hairline.
// Plain scroll math instead of GSAP ScrollTrigger: same effect, far less start-up work on phones.
// Survives Astro's client-side page swaps (ClientRouter).
import Lenis from 'lenis';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
// touch screens already scroll smoothly; Lenis there would only add a per-frame loop
const touch = matchMedia('(hover: none), (pointer: coarse)').matches;
const subs = new Set();                       // per-page scroll listeners (cleared on navigation)
export const onScroll = (fn) => { subs.add(fn); fn(scrollY); };
const emit = () => { const y = scrollY; subs.forEach((f) => f(y)); };

let lenis = null;
if (!reduced && !touch) {
  lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 0.95 });
  lenis.on('scroll', emit);
  const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
  window.__lenis = lenis;
  document.addEventListener('click', (e) => {          // in-page links glide instead of jumping
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute('href').length < 2) return;
    const el = document.querySelector(a.getAttribute('href'));
    if (!el) return;
    e.preventDefault();
    lenis.scrollTo(el, { offset: -72, duration: 1.1 });
  });
} else {
  let queued = false;                                  // one update per frame while scrolling, nothing when still
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; emit(); }); } }, { passive: true });
}

function readingLine() {
  if (reduced) return;
  let bar = document.querySelector('.read-line');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'read-line';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
  }
  let max = 1;
  const measure = () => { max = Math.max(1, document.documentElement.scrollHeight - innerHeight); };
  measure(); addEventListener('resize', measure, { passive: true });
  new ResizeObserver(measure).observe(document.body);
  onScroll((y) => { bar.style.transform = `scaleX(${Math.min(1, y / max)})`; });
}

document.addEventListener('astro:before-preparation', () => lenis?.stop());   // let the router own the scroll position during the swap
document.addEventListener('astro:before-swap', () => subs.clear());
document.addEventListener('astro:page-load', () => {
  if (lenis) { lenis.start(); lenis.resize(); lenis.scrollTo(scrollY, { immediate: true, force: true }); }
  readingLine();
});
