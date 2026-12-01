import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { heroScroll, heroGauge } from './scrollProgress';

// Registered lazily inside initMotion (after the reduced-motion / test
// guards) — never at module import time, so importing this module in
// jsdom (no matchMedia) or on the server cannot throw.
let gsapReady = false;

function ensureGsap() {
  if (gsapReady) return;
  gsap.registerPlugin(ScrollTrigger);
  gsap.defaults({ ease: 'power3.out', duration: 0.85 });
  gsapReady = true;
}

/**
 * The one motion system for the homepage (cinematic-gsap-lenis-motion-system).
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
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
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
    initTextReveals();
    initScrollReveals();
    initParallax();
    // Magnetic hover + custom cursor are fine-pointer only: on touch the
    // pointermove pull would fight scrolling on the buttons.
    if (!coarsePointer) {
      initMagnetic();
      initCursor();
    }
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
/* Hero intro: background first, headline lines second, copy third,    */
/* CTA/card last — then the example result assembles itself.           */
/* ------------------------------------------------------------------ */

function initHeroIntro() {
  const lines = gsap.utils.toArray<HTMLElement>('[data-hero-line]');
  const fades = gsap.utils.toArray<HTMLElement>('[data-hero-fade]');
  const visual = document.querySelector('[data-hero-visual]');
  const card = document.querySelector('[data-hero-card]');
  const gaugeBar = document.querySelector('[data-gauge-bar]');
  const gaugeNumber = document.querySelector('[data-gauge-number]');
  const badge = document.querySelector('[data-hero-badge]');
  if (!lines.length && !visual) return;

  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });

  if (visual) {
    tl.fromTo(
      visual,
      { autoAlpha: 0, scale: 0.94, y: 24 },
      { autoAlpha: 1, scale: 1, y: 0, duration: 1.1 },
      0.1,
    );
  }
  if (lines.length) {
    tl.fromTo(
      lines,
      { yPercent: 110, autoAlpha: 0, filter: 'blur(8px)' },
      {
        yPercent: 0,
        autoAlpha: 1,
        filter: 'blur(0px)',
        duration: 1,
        stagger: 0.11,
      },
      0.25,
    );
  }
  if (fades.length) {
    tl.fromTo(
      fades,
      { y: 18, autoAlpha: 0 },
      { y: 0, autoAlpha: 1, duration: 0.8, stagger: 0.08 },
      0.55,
    );
  }
  if (card) {
    tl.fromTo(
      card,
      { y: 16, autoAlpha: 0 },
      { y: 0, autoAlpha: 1, duration: 0.7, ease: 'power3.out' },
      0.9,
    );
  }

  // The example result assembles: the 3D gauge ring sweeps, the DOM bar
  // fills, the number counts to 13.4, then the LOW badge pops.
  const counter = { v: 0 };
  tl.to(
    heroGauge,
    { value: 0.134, duration: 1.1, ease: 'power3.inOut' },
    1.0,
  );
  if (gaugeBar) {
    tl.fromTo(
      gaugeBar,
      { width: '0%' },
      { width: '13.4%', duration: 1.1, ease: 'power3.inOut' },
      1.0,
    );
  }
  if (gaugeNumber) {
    tl.to(
      counter,
      {
        v: 13.4,
        duration: 1.1,
        ease: 'power3.inOut',
        onUpdate: () => {
          gaugeNumber.textContent = counter.v.toFixed(1);
        },
      },
      1.0,
    );
  }
  if (badge) {
    tl.fromTo(
      badge,
      { scale: 0.6, autoAlpha: 0 },
      { scale: 1, autoAlpha: 1, duration: 0.45, ease: 'power3.out' },
      1.95,
    );
  }
}

/* ------------------------------------------------------------------ */
/* Hero scroll story: ONE scroll source feeding the 3D scene.          */
/* ------------------------------------------------------------------ */

function initHeroScroll() {
  const hero = document.querySelector('#ds-hero');
  if (!hero) return;

  ScrollTrigger.create({
    trigger: hero,
    start: 'top top',
    end: () => `+=${window.innerHeight * 0.8}`,
    scrub: 1.2,
    onUpdate: (self) => {
      heroScroll.value = self.progress;
    },
  });

  // Hero copy drifts up and fades as the scanner arrives; the visual
  // sinks slightly slower, so the two layers separate with depth.
  gsap.to('[data-hero-copy]', {
    y: -48,
    autoAlpha: 0.25,
    ease: 'none',
    scrollTrigger: {
      trigger: hero,
      start: 'top top',
      end: 'bottom top',
      scrub: 1,
    },
  });
  gsap.to('[data-hero-visual]', {
    y: 36,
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
/* Scroll reveals: every section, start "top 82%", once.               */
/* ------------------------------------------------------------------ */

const revealPresets: Record<string, gsap.TweenVars> = {
  'fade-up': { y: 32, autoAlpha: 0 },
  'blur-in': { y: 18, autoAlpha: 0, filter: 'blur(10px)' },
  scale: { scale: 0.96, autoAlpha: 0 },
};

function initTextReveals() {
  // Section headings use the masked-line treatment only where the markup
  // already splits lines; everywhere else the fade-up reveal applies.
  gsap.utils.toArray<HTMLElement>("[data-motion-text='lines']").forEach((el) => {
    const lines = el.querySelectorAll('.motion-line');
    if (!lines.length) return;
    gsap.fromTo(
      lines,
      { yPercent: 100, autoAlpha: 0, filter: 'blur(8px)' },
      {
        yPercent: 0,
        autoAlpha: 1,
        filter: 'blur(0px)',
        duration: 1,
        ease: 'power4.out',
        stagger: 0.11,
        scrollTrigger: { trigger: el, start: 'top 84%', once: true },
      },
    );
  });
}

function initScrollReveals() {
  gsap.utils.toArray<HTMLElement>('[data-reveal-group]').forEach((group) => {
    const items = group.querySelectorAll('[data-reveal-item]');
    if (!items.length) return;
    gsap.fromTo(
      items,
      { y: 36, autoAlpha: 0, filter: 'blur(8px)' },
      {
        y: 0,
        autoAlpha: 1,
        filter: 'blur(0px)',
        duration: 0.95,
        ease: 'power4.out',
        stagger: 0.075,
        scrollTrigger: { trigger: group, start: 'top 82%', once: true },
      },
    );
  });

  gsap.utils
    .toArray<HTMLElement>('[data-reveal]:not([data-reveal-item])')
    .forEach((el) => {
      const preset = revealPresets[el.dataset.reveal ?? ''] ?? revealPresets['fade-up'];
      gsap.fromTo(el, preset, {
        y: 0,
        autoAlpha: 1,
        filter: 'blur(0px)',
        scale: 1,
        duration: 0.9,
        ease: 'power4.out',
        delay: Number(el.dataset.revealDelay ?? 0),
        scrollTrigger: { trigger: el, start: 'top 84%', once: true },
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

/* ------------------------------------------------------------------ */
/* Magnetic hover (fine pointers only) + custom cursor.                */
/* ------------------------------------------------------------------ */

function initMagnetic() {
  gsap.utils.toArray<HTMLElement>('[data-magnetic]').forEach((el) => {
    const strength = Number(el.dataset.magnetic ?? 0.18);
    const xTo = gsap.quickTo(el, 'x', { duration: 0.45, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.45, ease: 'power3.out' });
    el.addEventListener('pointermove', (event) => {
      const rect = el.getBoundingClientRect();
      xTo((event.clientX - rect.left - rect.width / 2) * strength);
      yTo((event.clientY - rect.top - rect.height / 2) * strength);
    });
    el.addEventListener('pointerleave', () => {
      xTo(0);
      yTo(0);
    });
  });
}

function initCursor() {
  const cursor = document.querySelector<HTMLElement>('[data-cursor]');
  if (!cursor) return;
  const label = cursor.querySelector<HTMLElement>('[data-cursor-label]');
  const xTo = gsap.quickTo(cursor, 'x', { duration: 0.35, ease: 'power3.out' });
  const yTo = gsap.quickTo(cursor, 'y', { duration: 0.35, ease: 'power3.out' });
  document.addEventListener('pointermove', (event) => {
    xTo(event.clientX);
    yTo(event.clientY);
  });
  gsap.utils
    .toArray<HTMLElement>('[data-cursor-label]')
    .filter((target) => !cursor.contains(target))
    .forEach((target) => {
      target.addEventListener('pointerenter', () => {
        if (label) label.textContent = target.dataset.cursorLabel ?? '';
        gsap.to(cursor, { scale: 1.75, duration: 0.35, ease: 'power3.out' });
      });
      target.addEventListener('pointerleave', () => {
        if (label) label.textContent = '';
        gsap.to(cursor, { scale: 1, duration: 0.35, ease: 'power3.out' });
      });
    });
}
