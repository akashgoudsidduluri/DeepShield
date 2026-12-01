import { motion } from 'motion/react';
import { FileImage, FileVideo, FileAudio, ScanFace } from 'lucide-react';
import { useInViewOnce } from './useInViewOnce';

/**
 * Honest live-status strip for the homepage. Each format shows its real
 * state on this deployment — live, paused, or locked — with the reason.
 */

const ITEMS = [
  {
    key: 'images',
    icon: FileImage,
    title: 'Images',
    status: 'Live',
    tone: 'live' as const,
    note: 'BitMind detection, answering in under 2s',
  },
  {
    key: 'video',
    icon: FileVideo,
    title: 'Video',
    status: 'Live',
    tone: 'live' as const,
    note: 'BitMind video detection',
  },
  {
    key: 'audio',
    icon: FileAudio,
    title: 'Audio',
    status: 'Paused',
    tone: 'paused' as const,
    note: 'Reality Defender free plan blocks audio uploads',
  },
  {
    key: 'gradcam',
    icon: ScanFace,
    title: 'Grad-CAM heatmaps',
    status: 'Locked',
    tone: 'locked' as const,
    note: 'Needs torch + model weights + a bigger instance',
  },
] as const;

const TONE_STYLES = {
  live: 'bg-safe/10 text-safe border-safe/25',
  paused: 'bg-warning/10 text-warning-bright border-warning/30',
  locked: 'bg-slate-500/10 text-slate-600 border-slate-400/30',
} as const;

const DOT_STYLES = {
  live: 'bg-safe',
  paused: 'bg-warning',
  locked: 'bg-slate-400',
} as const;

export function LiveStatusStrip() {
  const { ref, inView } = useInViewOnce();
  return (
    <section aria-label="Live service status" className="w-full max-w-5xl mx-auto mt-12 md:mt-14">
      <div className="text-center">
        <p className="ds-eyebrow">Live status</p>
        <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-900 md:text-3xl">
          What&apos;s working right now
        </h2>
      </div>
      <div ref={ref} className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS.map((item, i) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.key}
              initial={{ opacity: 0, y: 16 }}
              animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
              transition={{ duration: 0.45, delay: i * 0.07, ease: 'easeOut' }}
              className="ds-card ds-card-hover flex items-start gap-3 px-4 py-4"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-electric-blue/25 bg-cyan-accent/10 text-electric-blue">
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{item.title}</span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${TONE_STYLES[item.tone]}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[item.tone]} ${item.tone === 'live' ? 'ds-pulse-dot' : ''}`}
                      aria-hidden="true"
                    />
                    {item.status}
                  </span>
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                  {item.note}
                </span>
              </span>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
