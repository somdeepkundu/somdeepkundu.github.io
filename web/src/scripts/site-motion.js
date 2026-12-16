// Site-wide motion: Lenis smooth scrolling and a reading-progress hairline.
// Survives Astro's client-side page swaps (ClientRouter).
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

let lenis = null;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 0.95 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  window.__lenis = lenis;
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

let line = null;
function readingLine() {
  if (reduced) return;
  line?.scrollTrigger?.kill(); line?.kill();
  let bar = document.querySelector('.read-line');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'read-line';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
  }
  gsap.set(bar, { scaleX: 0 });
  line = gsap.to(bar, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
}

// a new page arrived: Lenis must forget the old page's height, triggers must re-measure
document.addEventListener('astro:before-preparation', () => lenis?.stop());   // let the router own the scroll position during the swap
document.addEventListener('astro:before-swap', () => ScrollTrigger.getAll().forEach((t) => t.kill()));
document.addEventListener('astro:page-load', () => {
  if (lenis) { lenis.start(); lenis.resize(); lenis.scrollTo(scrollY, { immediate: true, force: true }); }
  readingLine();
  ScrollTrigger.refresh();
});
