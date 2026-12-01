import { lazy, Suspense, useMemo, useState } from 'react';
import { ShieldCheck, Pause, Play } from 'lucide-react';
import { ShieldPoster } from './ShieldPoster';

/**
 * Hero 3D visual — a real Three.js shield (R3F, lazy-loaded so it never
 * blocks first paint) ringed by a risk gauge that fills to the example
 * result. The example card assembles with it: ring sweep, bar fill,
 * number counting to 13.4, LOW badge pop — all driven by the GSAP hero
 * timeline in motionSystem (data-* hooks below).
 *
 * The numbers on the card are the real measured live result for the test
 * photo (LIKELY_AUTHENTIC, risk 13.4, confidence 86.6) — labelled as an
 * example, never presented as a live scan of the visitor's file.
 *
 * Reduced motion or no WebGL: a static poster, same shield and gauge.
 * Under 640px the canvas renders one static frame (no loop, no tilt).
 * The Pause motion button stops the 3D loop and the ambient CSS motion
 * (modern-web-guidance `motion`: a visible pause control for motion
 * that runs longer than five seconds).
 */

const ShieldScene = lazy(() =>
  import('./ShieldScene').then((m) => ({ default: m.ShieldScene })),
);

function useMedia(query: string): boolean {
  return useMemo(() => {
    if (typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(query).matches;
  }, [query]);
}

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      canvas.getContext('webgl2') || canvas.getContext('webgl')
    );
  } catch {
    return false;
  }
}

export function HeroVisual() {
  const [paused, setPaused] = useState(false);
  const reducedMotion = useMedia('(prefers-reduced-motion: reduce)');
  const smallScreen = useMedia('(max-width: 639px)');
  const webglOk = useMemo(() => webglAvailable(), []);

  const showCanvas = !reducedMotion && webglOk;

  const togglePause = () => {
    setPaused((was) => {
      const next = !was;
      document.documentElement.classList.toggle('ds-motion-paused', next);
      return next;
    });
  };

  return (
    <div className="relative mx-auto w-full max-w-[520px]">
      <div data-hero-visual className="relative">
        {/* Glow bed */}
        <div
          className="absolute inset-[8%] rounded-full bg-[radial-gradient(circle,rgba(6,182,212,0.22),rgba(139,124,255,0.10)_55%,transparent_75%)] blur-2xl"
          aria-hidden="true"
        />
        {showCanvas ? (
          <div className="relative h-[340px] w-full sm:h-[400px]">
            <Suspense fallback={<ShieldPoster />}>
              <ShieldScene paused={paused} staticPose={smallScreen} />
            </Suspense>
          </div>
        ) : (
          <ShieldPoster />
        )}

        {/* Floating example-result card (real measured numbers).
            Positioning lives on this plain wrapper: GSAP writes its own
            transform on the inner element. */}
        <div className="absolute -bottom-2 left-1/2 w-[86%] max-w-[340px] -translate-x-1/2 sm:left-2 sm:translate-x-0">
          <div data-hero-card className="ds-card px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-safe/10 text-safe">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-bold leading-snug text-slate-900 sm:text-sm">
                  LIKELY AUTHENTIC · Risk{' '}
                  <span data-gauge-number className="tabular-nums">13.4</span>
                </p>
                <p className="text-xs text-slate-500">
                  Example result — test photo, measured live in 0.69s
                </p>
              </div>
              <span
                data-hero-badge
                className="ml-auto shrink-0 rounded-full bg-safe/10 px-2 py-0.5 text-[11px] font-bold text-safe"
              >
                LOW
              </span>
            </div>
            <div
              className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-200"
              role="img"
              aria-label="Risk gauge at 13.4 out of 100"
            >
              <div
                data-gauge-bar
                className="h-full rounded-full bg-gradient-to-r from-safe to-cyan-accent"
                style={{ width: '13.4%' }}
              />
            </div>
          </div>
        </div>
      </div>

      {showCanvas && (
        <button
          type="button"
          onClick={togglePause}
          aria-pressed={paused}
          className="ds-btn-ghost mt-3 !px-3 !py-1.5 !text-xs"
        >
          {paused ? (
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {paused ? 'Resume motion' : 'Pause motion'}
        </button>
      )}
    </div>
  );
}
