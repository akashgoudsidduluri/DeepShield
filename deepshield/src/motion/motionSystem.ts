import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

// Registered lazily inside initMotion (after the reduced-motion / test
// guards) — never at module import time, so importing this module in
// jsdom (no matchMedia) or on the server cannot throw.
let gsapReady = false;

function ensureGsap() {
  if (gsapReady) return;
  gsap.registerPlugin(ScrollTrigger);
  gsap.defaults({ ease: 'power3.out', duration: 0.8 });
  gsapReady = true;
}

/**
 * The one motion system for the homepage (cinematic-gsap-lenis-motion-system,
 * restrained to a single language).
 *
 * ONE reveal, everywhere: fade + 14px rise, power3.out, 0.8s, staggered
 * 0.07s inside groups, trigger "top 85%", once. No blur, no scale, no
 * masked lines, no pops, no magnetic hover, no custom cursor — the
 * previous version's cartoon layer (3D shield, sparkles, cursor) was
 * rejected by the user, and this system is deliberately the quiet one:
 * the page reads as a serious security instrument.
 *
 * One scroll source: Lenis drives the scroll, ScrollTrigger reads it.
 * Initial hidden states are set by GSAP only — never by CSS — so with
 * JavaScript off, reduced motion on, or in tests, every element is
 * visible in its final state (modern-web-guidance `motion`: "Keep the
 * final state ... so content isn't left hidden").
 *
 * Reduced motion or test mode: no Lenis, no GSAP initial states, no
 * smooth-scroll hijack. Cleanup is a full revert (StrictMode-safe):
 * gsap.context().revert() kills every tween/trigger, Lenis is destroyed,
 * and the scroll-behavior override is restored.
 */
export function initMotion(root: HTMLElement): () => void {
  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // jsdom has no layout: ScrollTrigger positions are all zero and reveals
  // can never fire, so motion stays off and content stays visible.
  const isTest = import.meta.env.MODE === 'test';
  if (reduceMotion || isTest) return () => {};

  ensureGsap();
  ScrollTrigger.config({ ignoreMobileResize: true });
  document.documentElement.classList.add('has-motion');

  // Lenis owns smooth scrolling; the CSS `scroll-behavior: smooth` rule
  // would fight it, so it is neutralised while Lenis is alive.
  const previousScrollBehavior = document.documentElement.style.scrollBehavior;
  document.documentElement.style.scrollBehavior = 'auto';

  const lenis = new Lenis({
    lerp: 0.09,
    smoothWheel: true,
    wheelMultiplier: 0.9,
    anchors: true,
  });
  lenis.on('scroll', ScrollTrigger.update);
  const lenisTick = (time: number) => lenis.raf(time * 1000);
  gsap.ticker.add(lenisTick);
  gsap.ticker.lagSmoothing(0);

  const ctx = gsap.context(() => {
    initHeroIntro();
    initHeroScroll();
    initScrollReveals();
    initParallax();
  }, root);

  const onLoad = () => ScrollTrigger.refresh();
  window.addEventListener('load', onLoad);
  // Layout settles after fonts; one late refresh keeps trigger positions true.
  const refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 600);

  return () => {
    window.removeEventListener('load', onLoad);
    window.clearTimeout(refreshTimer);
    ctx.revert();
    gsap.ticker.remove(lenisTick);
    lenis.destroy();
    document.documentElement.style.scrollBehavior = previousScrollBehavior;
    document.documentElement.classList.remove('has-motion');
  };
}

/* ------------------------------------------------------------------ */
/* The one reveal: fade + 14px rise. Used by the hero intro and by     */
/* every section below it — same from-state, same ease, same trigger.  */
/* ------------------------------------------------------------------ */

const REVEAL_FROM = { y: 14, autoAlpha: 0 } as const;
const REVEAL_TO = { y: 0, autoAlpha: 1 } as const;
const REVEAL_TRIGGER = 'top 85%';

function initHeroIntro() {
  const visual = document.querySelector('[data-hero-visual]');
  const fades = gsap.utils.toArray<HTMLElement>('[data-hero-fade]');
  const card = document.querySelector('[data-hero-card]');
  const gaugeBar = document.querySelector('[data-gauge-bar]');
  if (!visual && !fades.length) return;

  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

  if (visual) {
    tl.fromTo(visual, REVEAL_FROM, { ...REVEAL_TO, duration: 0.8 }, 0.05);
  }
  if (fades.length) {
    tl.fromTo(
      fades,
      REVEAL_FROM,
      { ...REVEAL_TO, duration: 0.8, stagger: 0.08 },
      0.2,
    );
  }
  if (card) {
    tl.fromTo(
      card,
      REVEAL_FROM,
      { ...REVEAL_TO, duration: 0.8 },
      0.55,
    );
  }
  // The gauge bar fills once, slowly, like a meter reading — not a pop.
  if (gaugeBar) {
    tl.fromTo(
      gaugeBar,
      { width: '0%' },
      { width: '13.4%', duration: 1.0, ease: 'power3.out' },
      0.6,
    );
  }
}

/* ------------------------------------------------------------------ */
/* Hero scroll: copy drifts up and fades slightly as the scanner       */
/* arrives; the visual sinks a touch slower, so the layers separate    */
/* with depth. Small distances only — the hero stays readable.         */
/* ------------------------------------------------------------------ */

function initHeroScroll() {
  const hero = document.querySelector('#ds-hero');
  if (!hero) return;

  gsap.to('[data-hero-copy]', {
    y: -24,
    autoAlpha: 0.5,
    ease: 'none',
    scrollTrigger: {
      trigger: hero,
      start: 'top top',
      end: 'bottom top',
      scrub: 1,
    },
  });
  gsap.to('[data-hero-visual]', {
    y: 20,
    ease: 'none',
    scrollTrigger: {
      trigger: hero,
      start: 'top top',
      end: 'bottom top',
      scrub: 1,
    },
  });
}

/* ------------------------------------------------------------------ */
/* Scroll reveals: the same fade + 14px rise for every section.        */
/* ------------------------------------------------------------------ */

function initScrollReveals() {
  gsap.utils.toArray<HTMLElement>('[data-reveal-group]').forEach((group) => {
    const items = group.querySelectorAll('[data-reveal-item]');
    if (!items.length) return;
    gsap.fromTo(
      items,
      REVEAL_FROM,
      {
        ...REVEAL_TO,
        duration: 0.8,
        ease: 'power3.out',
        stagger: 0.07,
        scrollTrigger: { trigger: group, start: REVEAL_TRIGGER, once: true },
      },
    );
  });

  gsap.utils
    .toArray<HTMLElement>('[data-reveal]:not([data-reveal-item])')
    .forEach((el) => {
      gsap.fromTo(el, REVEAL_FROM, {
        ...REVEAL_TO,
        duration: 0.8,
        ease: 'power3.out',
        delay: Number(el.dataset.revealDelay ?? 0),
        scrollTrigger: { trigger: el, start: REVEAL_TRIGGER, once: true },
      });
    });
}

/* ------------------------------------------------------------------ */
/* Parallax: background layers move slower than content (transform      */
/* only, per modern-web-guidance `motion` — compositor thread only).    */
/* ------------------------------------------------------------------ */

function initParallax() {
  gsap.utils.toArray<HTMLElement>('[data-parallax-layer]').forEach((layer) => {
    const speed = Number(layer.dataset.parallaxSpeed ?? 0.1);
    gsap.to(layer, {
      y: () => window.innerHeight * speed * -1,
      ease: 'none',
      scrollTrigger: {
        trigger: document.body,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 1.2,
        invalidateOnRefresh: true,
      },
    });
  });
}
