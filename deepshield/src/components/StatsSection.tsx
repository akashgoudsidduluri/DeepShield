import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Timer, Layers, FileCheck, Globe } from 'lucide-react';
import { useInViewOnce } from './useInViewOnce';

/**
 * Homepage stats — ONLY real, verified numbers. Nothing here is invented:
 * - 0.69–1.45s: image verdict time measured live (test photo, repeated runs).
 * - 100: BitMind free tier, requests per month.
 * - 3: media formats the product accepts (image, video, audio).
 * - 0: external calls made by local forensics (EXIF + error-level analysis).
 */

function useCountUp(target: number, started: boolean, durationMs = 1200) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!started) return;
    if (typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [started, target, durationMs]);
  return value;
}

const STATS = [
  {
    key: 'time',
    icon: Timer,
    big: '0.69–1.45s',
    label: 'Image verdict, measured live',
    sub: 'Test photo, repeated live runs on the deployed backend',
    countUp: null as number | null,
  },
  {
    key: 'free',
    icon: Globe,
    big: '100',
    label: 'Free detection requests / month',
    sub: 'BitMind free tier — no card required',
    countUp: 100,
  },
  {
    key: 'formats',
    icon: Layers,
    big: '3',
    label: 'Media formats accepted',
    sub: 'Image, video and audio',
    countUp: 3,
  },
  {
    key: 'calls',
    icon: FileCheck,
    big: '0',
    label: 'External calls for local forensics',
    sub: 'EXIF + error-level analysis run on-server',
    countUp: 0,
  },
] as const;

function StatCard({ stat, started, index }: {
  stat: (typeof STATS)[number];
  started: boolean;
  index: number;
  key?: string;
}) {
  const counted = useCountUp(stat.countUp ?? 0, started);
  const Icon = stat.icon;
  const display = stat.countUp === null ? stat.big : String(counted);
  return (
    <motion.div
      initial={{ opacity: 0, y: 22 }}
      animate={started ? { opacity: 1, y: 0 } : { opacity: 0, y: 22 }}
      transition={{ duration: 0.55, delay: index * 0.09, ease: 'easeOut' }}
      className="ds-card ds-card-hover relative overflow-hidden px-5 py-6"
    >
      <div
        className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-cyan-accent/10 blur-xl"
        aria-hidden="true"
      />
      <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-electric-blue/25 bg-cyan-accent/10 text-electric-blue">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="text-3xl font-black tracking-tight text-slate-900 tabular-nums md:text-4xl">
        {display}
        {stat.key === 'time' && (
          <span className="sr-only">seconds</span>
        )}
      </p>
      <p className="mt-1.5 text-sm font-semibold text-slate-800">{stat.label}</p>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">{stat.sub}</p>
    </motion.div>
  );
}

export function StatsSection() {
  const { ref, inView } = useInViewOnce();
  return (
    <section aria-label="DeepShield in numbers" className="w-full max-w-5xl mx-auto mt-16 md:mt-20">
      <div ref={ref}>
        <div className="text-center">
          <p className="ds-eyebrow">DeepShield in numbers</p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-900 md:text-3xl">
            Measured, not marketed
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600 md:text-base">
            Every number below is something we actually ran or read off the
            provider&apos;s published plan — no inflated totals.
          </p>
        </div>
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STATS.map((stat, i) => (
            <StatCard key={stat.key} stat={stat} started={inView} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}
