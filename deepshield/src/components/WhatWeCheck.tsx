import { motion } from 'motion/react';
import { ScanEye, AudioWaveform, Fingerprint, Lock } from 'lucide-react';
import { useInViewOnce } from './useInViewOnce';

const CHECKS = [
  {
    key: 'bitmind',
    icon: ScanEye,
    title: 'BitMind — image & video',
    status: 'Live',
    statusTone: 'live' as const,
    text: 'A deepfake detector trained on millions of images and videos. It returns one verdict per file: how likely the media is AI-generated, and how confident it is.',
    foot: 'Images + video · answers in under 2s',
  },
  {
    key: 'reality-defender',
    icon: AudioWaveform,
    title: 'Reality Defender — audio',
    status: 'Paused',
    statusTone: 'paused' as const,
    text: 'A multi-model audio ensemble that turns sound into a spectrogram picture and checks it for synthetic speech. Paused on this deployment: the free plan blocks audio uploads.',
    foot: 'Audio · needs a paid plan to resume',
  },
  {
    key: 'forensics',
    icon: Fingerprint,
    title: 'Local forensics — every image',
    status: 'Live',
    statusTone: 'live' as const,
    text: 'DeepShield\u2019s own on-server check: camera metadata (EXIF) plus error-level analysis, which re-saves the image and shows where compression differs — a hint of splicing or local edits.',
    foot: 'EXIF + ELA · 0 external calls',
  },
] as const;

const STATUS_STYLES = {
  live: 'bg-safe/10 text-safe border-safe/25',
  paused: 'bg-warning/10 text-warning-bright border-warning/30',
} as const;

export function WhatWeCheck() {
  const { ref, inView } = useInViewOnce();
  return (
    <section aria-label="What DeepShield checks" className="w-full max-w-5xl mx-auto mt-16 md:mt-20">
      <div className="text-center">
        <p className="ds-eyebrow">What we check</p>
        <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-900 md:text-3xl">
          Three lenses, not one black box
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600 md:text-base">
          A provider verdict, an audio ensemble, and our own file forensics —
          so the answer is evidence you can read, not a number you have to trust blind.
        </p>
      </div>

      <div ref={ref} className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
        {CHECKS.map((check, i) => {
          const Icon = check.icon;
          return (
            <motion.article
              key={check.key}
              initial={{ opacity: 0, y: 22 }}
              animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 22 }}
              transition={{ duration: 0.5, delay: i * 0.1, ease: 'easeOut' }}
              className="ds-card ds-card-hover flex flex-col px-5 py-6"
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-electric-blue/25 bg-cyan-accent/10 text-electric-blue">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${STATUS_STYLES[check.statusTone]}`}
                >
                  {check.statusTone === 'live' && (
                    <span className="ds-pulse-dot h-1.5 w-1.5 rounded-full bg-safe" aria-hidden="true" />
                  )}
                  {check.status}
                </span>
              </div>
              <h3 className="text-base font-bold text-slate-900">{check.title}</h3>
              <p className="mt-2 flex-grow text-sm leading-relaxed text-slate-600">
                {check.text}
              </p>
              <p className="mt-4 border-t border-slate-200/70 pt-3 text-xs font-semibold text-slate-500">
                {check.foot}
              </p>
            </motion.article>
          );
        })}
      </div>

      {/* Grad-CAM note — the locked card, explained in one line */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
        transition={{ duration: 0.5, delay: 0.15, ease: 'easeOut' }}
        className="ds-card mt-4 flex items-start gap-3 px-5 py-4"
      >
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-500/10 text-slate-500">
          <Lock className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-sm leading-relaxed text-slate-600">
          <span className="font-bold text-slate-900">Grad-CAM heatmaps are locked on this deployment.</span>{' '}
          The local model needs torch, 72.8&nbsp;MB of weights and at least 1&nbsp;GB of RAM —
          more than the free server has. They return when DeepShield moves to a bigger instance;
          until then we show the lock, never a fake heatmap.
        </p>
      </motion.div>
    </section>
  );
}
