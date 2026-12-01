import { useEffect, useRef, useState } from 'react';

/**
 * Observe an element once and report when it enters the viewport.
 * Falls back to "in view" when IntersectionObserver is unavailable
 * (jsdom, old browsers), so scroll-reveal animations never crash tests.
 */
export function useInViewOnce(threshold = 0.25) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold },
    );
    observer.observe(el);
    // Safety net: if the observer never reports (headless/virtual-time
    // quirks, or a browser that swallows the first notification), reveal
    // once the element is actually in the viewport — a section must never
    // stay invisible. Below-fold sections stay hidden until scrolled to.
    const timer = window.setTimeout(() => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 1.1 && rect.bottom > -100) {
        setInView(true);
      }
    }, 1500);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [threshold]);
  return { ref, inView };
}
