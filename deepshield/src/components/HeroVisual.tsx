import { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { ShieldCheck } from 'lucide-react';

/**
 * Hero 3D visual — a rotating wireframe shield-core rendered on canvas
 * with a hand-rolled 3D projection (no new dependency), an orbiting scan
 * ring, and a floating example-result card.
 *
 * The numbers on the card are the real measured live result for the test
 * photo (LIKELY_AUTHENTIC, risk 13.4, confidence 86.6) — labelled as an
 * example, never presented as a live scan of the visitor's file.
 */

// Icosahedron vertices: permutations of (0, ±1, ±φ), φ = golden ratio.
const PHI = (1 + Math.sqrt(5)) / 2;
const VERTICES: Array<[number, number, number]> = [
  [0, 1, PHI], [0, 1, -PHI], [0, -1, PHI], [0, -1, -PHI],
  [1, PHI, 0], [1, -PHI, 0], [-1, PHI, 0], [-1, -PHI, 0],
  [PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, 1], [-PHI, 0, -1],
];

// Edges: every pair of vertices at the icosahedron edge distance (2).
const EDGES: Array<[number, number]> = [];
for (let i = 0; i < VERTICES.length; i++) {
  for (let j = i + 1; j < VERTICES.length; j++) {
    const [ax, ay, az] = VERTICES[i];
    const [bx, by, bz] = VERTICES[j];
    const d = Math.hypot(ax - bx, ay - by, az - bz);
    if (Math.abs(d - 2) < 0.01) EDGES.push([i, j]);
  }
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
) {
  ctx.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.36;

  // --- Orbit ring (tilted ellipse) + travelling scan dot ---
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.42);
  ctx.strokeStyle = 'rgba(8, 145, 178, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.45, radius * 0.52, 0, 0, Math.PI * 2);
  ctx.stroke();
  const orbitAngle = t * 0.9;
  const ox = Math.cos(orbitAngle) * radius * 1.45;
  const oy = Math.sin(orbitAngle) * radius * 0.52;
  ctx.fillStyle = '#0891b2';
  ctx.beginPath();
  ctx.arc(ox, oy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(6, 182, 212, 0.25)';
  ctx.beginPath();
  ctx.arc(ox, oy, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // --- Rotating wireframe icosahedron with perspective ---
  const rotY = t * 0.45;
  const rotX = 0.45 + Math.sin(t * 0.22) * 0.18;
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);

  const projected = VERTICES.map(([x, y, z]) => {
    // Rotate around Y, then X.
    const x1 = x * cosY + z * sinY;
    const z1 = -x * sinY + z * cosY;
    const y1 = y * cosX - z1 * sinX;
    const z2 = y * sinX + z1 * cosX;
    // Perspective divide.
    const scale = radius / (2.6 + z2 * 0.55);
    return {
      x: cx + x1 * scale,
      y: cy + y1 * scale,
      depth: z2,
    };
  });

  ctx.lineWidth = 1.25;
  for (const [a, b] of EDGES) {
    const pa = projected[a];
    const pb = projected[b];
    const depth = (pa.depth + pb.depth) / 2;
    const alpha = 0.28 + ((depth + 1.6) / 3.2) * 0.55;
    ctx.strokeStyle = `rgba(8, 145, 178, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  // Vertices glow.
  for (const p of projected) {
    const alpha = 0.5 + ((p.depth + 1.6) / 3.2) * 0.5;
    ctx.fillStyle = `rgba(6, 182, 212, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- Radar sweep arc around the core ---
  const sweep = (t * 0.7) % (Math.PI * 2);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.18, sweep, sweep + 0.9);
  ctx.stroke();
  ctx.restore();
}

export function HeroVisual() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasOk, setCanvasOk] = useState(true);

  // Mouse parallax: spring-smoothed tilt, disabled for reduced motion.
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [7, -7]), { stiffness: 120, damping: 18 });
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-9, 9]), { stiffness: 120, damping: 18 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCanvasOk(false);
      return;
    }
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let raf = 0;
    let start: number | null = null;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(resize)
        : null;
    observer?.observe(canvas);

    const frame = (now: number) => {
      if (start === null) start = now;
      const t = (now - start) / 1000;
      const rect = canvas.getBoundingClientRect();
      drawFrame(ctx, rect.width, rect.height, t);
      if (!reduced) raf = requestAnimationFrame(frame);
    };

    if (reduced) {
      const rect = canvas.getBoundingClientRect();
      drawFrame(ctx, rect.width, rect.height, 0.6);
    } else {
      raf = requestAnimationFrame(frame);
    }

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, []);

  return (
    <div
      className="relative mx-auto w-full max-w-[520px] [perspective:1100px]"
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - rect.left) / rect.width - 0.5);
        my.set((e.clientY - rect.top) / rect.height - 0.5);
      }}
      onMouseLeave={() => {
        mx.set(0);
        my.set(0);
      }}
    >
      <motion.div
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="relative"
      >
        {/* Glow bed */}
        <div
          className="absolute inset-[8%] rounded-full bg-[radial-gradient(circle,rgba(6,182,212,0.22),rgba(139,124,255,0.10)_55%,transparent_75%)] blur-2xl"
          aria-hidden="true"
        />
        {canvasOk ? (
          <canvas
            ref={canvasRef}
            className="relative h-[340px] w-full sm:h-[400px]"
            role="img"
            aria-label="Animated 3D shield core with an orbiting scan ring"
          />
        ) : (
          <div className="relative flex h-[340px] w-full items-center justify-center sm:h-[400px]" aria-hidden="true">
            <span className="flex h-40 w-40 items-center justify-center rounded-full border-2 border-electric-blue/40 bg-cyan-accent/10">
              <ShieldCheck className="h-16 w-16 text-electric-blue" />
            </span>
          </div>
        )}

        {/* Floating example-result card (real measured numbers).
            Positioning lives on this plain wrapper: motion writes its own
            transform on the inner element, which would clobber Tailwind's
            -translate-x-1/2 if the classes sat on the motion element. */}
        <div className="absolute -bottom-2 left-1/2 w-[86%] max-w-[340px] -translate-x-1/2 sm:left-2 sm:translate-x-0">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.6, ease: 'easeOut' }}
            className="ds-card px-4 py-3"
          >
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-safe/10 text-safe">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-bold leading-snug text-slate-900 sm:text-sm">
                LIKELY AUTHENTIC · Risk 13.4
              </p>
              <p className="text-xs text-slate-500">
                Example result — test photo, measured live in 0.69s
              </p>
            </div>
            <span className="ml-auto shrink-0 rounded-full bg-safe/10 px-2 py-0.5 text-[11px] font-bold text-safe">
              LOW
            </span>
          </div>
          <div
            className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-200"
            role="img"
            aria-label="Risk gauge at 13.4 out of 100"
          >
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-safe to-cyan-accent"
              initial={{ width: 0 }}
              animate={{ width: '13.4%' }}
              transition={{ delay: 0.8, duration: 0.9, ease: 'easeOut' }}
            />
          </div>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
