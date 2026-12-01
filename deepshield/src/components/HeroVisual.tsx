import { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck, Pause, Play } from 'lucide-react';

/**
 * Hero visual — a detection instrument, not a mascot.
 *
 * A plain 2D canvas draws a fine wireframe icosahedron (thin teal lines,
 * low opacity) inside a faint measurement ring, with a slow vertical scan
 * line sweeping across it. It turns once a minute and drifts a few pixels
 * toward the pointer (damped, fine pointers only). No 3D library, no
 * sparkles, no orbiting dots, no check-mark character — the shape reads
 * as a scanned object under inspection, which is what the product does.
 *
 * The example card below it carries the real measured live result for the
 * test photo (LIKELY_AUTHENTIC, risk 13.4, confidence 86.6) — labelled as
 * an example, never presented as a live scan of the visitor's file.
 *
 * Reduced motion, paused, or under 640px: one static frame is drawn and
 * the loop stops. The Pause motion button stops the canvas loop and the
 * ambient CSS motion (modern-web-guidance `motion`: a visible pause
 * control for motion that runs longer than five seconds).
 */

const PHI = (1 + Math.sqrt(5)) / 2;

// Icosahedron vertices and edges (30 edges, 12 vertices).
const VERTICES: ReadonlyArray<readonly [number, number, number]> = [
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
];
const EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 11], [0, 5], [0, 1], [0, 7], [0, 10],
  [1, 5], [1, 9], [1, 8], [1, 7],
  [2, 10], [2, 3], [2, 4], [2, 6], [2, 11],
  [3, 9], [3, 4], [3, 6], [3, 8],
  [4, 5], [4, 9], [4, 11],
  [5, 11],
  [6, 7], [6, 8], [6, 10],
  [7, 8],
  [8, 9],
  [10, 11],
];

function useMedia(query: string): boolean {
  return useMemo(() => {
    if (typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(query).matches;
  }, [query]);
}

export function HeroVisual() {
  const [paused, setPaused] = useState(false);
  const reducedMotion = useMedia('(prefers-reduced-motion: reduce)');
  const smallScreen = useMedia('(max-width: 639px)');
  const coarsePointer = useMedia('(pointer: coarse)');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const animated = !reducedMotion && !smallScreen && !paused;

  const togglePause = () => {
    setPaused((was) => {
      const next = !was;
      document.documentElement.classList.toggle('ds-motion-paused', next);
      return next;
    });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return; // jsdom / no 2D context: the card still renders.

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let raf = 0;
    let width = 0;
    let height = 0;
    let inView = true;
    // Pointer parallax target, damped toward the pointer each frame.
    const pointer = { x: 0, y: 0 };
    const drift = { x: 0, y: 0 };

    // One full turn per minute; the scan line crosses in ~9 seconds.
    const ROT_SPEED = (Math.PI * 2) / 60;
    const SCAN_PERIOD_MS = 9000;
    const TILT_X = 0.32;
    // Rest angle chosen so the static frame is composed, not mid-turn.
    const REST_ANGLE = 0.6;

    const isStatic = () => pausedRef.current || reducedMotion || smallScreen;

    const viewObserver =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(
            (entries) => {
              inView = entries[0]?.isIntersecting ?? true;
            },
            { threshold: 0 },
          )
        : null;
    viewObserver?.observe(wrap);

    const onPointerMove = (event: PointerEvent) => {
      if (coarsePointer || pausedRef.current) return;
      const rect = wrap.getBoundingClientRect();
      pointer.x = (event.clientX - rect.left - rect.width / 2) / rect.width;
      pointer.y = (event.clientY - rect.top - rect.height / 2) / rect.height;
    };
    const onPointerLeave = () => {
      pointer.x = 0;
      pointer.y = 0;
    };
    wrap.addEventListener('pointermove', onPointerMove);
    wrap.addEventListener('pointerleave', onPointerLeave);

    const draw = (now: number) => {
      const t = now / 1000;
      const angle = pausedRef.current ? REST_ANGLE : t * ROT_SPEED;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Damped pointer drift: at most 7px sideways, 5px vertical.
      drift.x += (pointer.x * 7 - drift.x) * 0.06;
      drift.y += (pointer.y * 5 - drift.y) * 0.06;
      const cx = width / 2 + drift.x;
      const cy = height / 2 + drift.y;
      const radius = Math.min(width, height) * 0.36;

      // Faint depth grid behind the object: a few hairlines.
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.05)';
      ctx.lineWidth = 1;
      for (let i = -2; i <= 2; i += 1) {
        const y = cy + i * radius * 0.55;
        ctx.beginPath();
        ctx.moveTo(cx - radius * 1.5, y);
        ctx.lineTo(cx + radius * 1.5, y);
        ctx.stroke();
      }

      // Measurement ring: a tilted ellipse with four tick marks.
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.28, radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(8, 145, 178, 0.55)';
      for (const [tx, ty] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
        const px = tx * radius * 1.28;
        const py = ty * radius * 0.42;
        ctx.beginPath();
        if (tx === 0) {
          ctx.moveTo(px - 5, py);
          ctx.lineTo(px + 5, py);
        } else {
          ctx.moveTo(px, py - 5);
          ctx.lineTo(px, py + 5);
        }
        ctx.stroke();
      }
      ctx.restore();

      // Wireframe icosahedron: rotate around Y, fixed X tilt, orthographic.
      const cosY = Math.cos(angle);
      const sinY = Math.sin(angle);
      const cosX = Math.cos(TILT_X);
      const sinX = Math.sin(TILT_X);
      const projected = VERTICES.map(([x, y, z]) => {
        const xr = x * cosY + z * sinY;
        const zr = -x * sinY + z * cosY;
        const yr = y * cosX - zr * sinX;
        const zr2 = y * sinX + zr * cosX;
        return { x: cx + xr * radius, y: cy - yr * radius, z: zr2 };
      });
      ctx.strokeStyle = 'rgba(8, 145, 178, 0.30)';
      ctx.lineWidth = 1;
      for (const [a, b] of EDGES) {
        const pa = projected[a];
        const pb = projected[b];
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(8, 145, 178, 0.45)';
      for (const p of projected) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Scan sweep: a thin vertical line crossing the canvas with a soft
      // trailing gradient. Static (mid-canvas) when paused.
      const scanX = pausedRef.current
        ? cx
        : ((now % SCAN_PERIOD_MS) / SCAN_PERIOD_MS) * width;
      const trail = ctx.createLinearGradient(scanX - 70, 0, scanX, 0);
      trail.addColorStop(0, 'rgba(34, 211, 238, 0)');
      trail.addColorStop(1, 'rgba(34, 211, 238, 0.10)');
      ctx.fillStyle = trail;
      ctx.fillRect(scanX - 70, 0, 70, height);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(scanX, 0);
      ctx.lineTo(scanX, height);
      ctx.stroke();
    };

    // Setting canvas.width/height clears the canvas, so only touch the
    // backing store when the size actually changed — and repaint the
    // static frame right away, or the ResizeObserver's initial callback
    // would wipe a freshly drawn static frame with nothing to redraw it.
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      const sizeChanged = canvas.width !== pw || canvas.height !== ph;
      width = w;
      height = h;
      if (sizeChanged) {
        canvas.width = pw;
        canvas.height = ph;
        if (isStatic()) draw(performance.now());
      }
    };
    resize();

    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(resize)
        : null;
    observer?.observe(wrap);

    const loop = (now: number) => {
      if (inView) draw(now);
      if (!pausedRef.current) raf = requestAnimationFrame(loop);
    };

    if (pausedRef.current || reducedMotion || smallScreen) {
      // Static frame: draw once at the rest angle, no loop.
      draw(performance.now());
    } else {
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      viewObserver?.disconnect();
      wrap.removeEventListener('pointermove', onPointerMove);
      wrap.removeEventListener('pointerleave', onPointerLeave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animated]);

  return (
    <div className="relative mx-auto w-full max-w-[520px]">
      <div data-hero-visual className="relative">
        {/* Soft glow bed under the instrument */}
        <div
          className="absolute inset-[8%] rounded-full bg-[radial-gradient(circle,rgba(6,182,212,0.16),rgba(148,163,184,0.08)_55%,transparent_75%)] blur-2xl"
          aria-hidden="true"
        />
        <div ref={wrapRef} className="relative h-[340px] w-full sm:h-[400px]">
          <canvas
            ref={canvasRef}
            data-testid="hero-instrument"
            className="h-full w-full"
            aria-hidden="true"
          />
        </div>

        {/* Example-result card (real measured numbers).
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
    </div>
  );
}
