import { motion } from 'motion/react';
import { UploadCloud, GitBranch, ShieldCheck } from 'lucide-react';
import { useInViewOnce } from './useInViewOnce';

const STEPS = [
  {
    n: '01',
    icon: UploadCloud,
    title: 'Upload the file',
    text: 'Drop in a suspicious image or video — up to 100 MB, straight from your browser. Nothing is stored.',
  },
  {
    n: '02',
    icon: GitBranch,
    title: 'Routed to the right detector',
    text: 'Images and video go to BitMind; audio goes to Reality Defender; every image also gets local on-server forensics.',
  },
  {
    n: '03',
    icon: ShieldCheck,
    title: 'One verdict + the evidence',
    text: 'A single 0–100 risk score with plain-language reasons — and the file evidence behind it, not just a number.',
  },
] as const;

export function HowItWorks() {
  const { ref, inView } = useInViewOnce();
  return (
    <section aria-label="How DeepShield works" className="w-full max-w-5xl mx-auto mt-16 md:mt-20">
      <div className="text-center">
        <p className="ds-eyebrow">How it works</p>
        <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-900 md:text-3xl">
          Three steps, one answer
        </h2>
      </div>

      <div ref={ref} className="relative mt-8">
        {/* Connecting line (desktop) */}
        <div
          className="absolute left-[16%] right-[16%] top-9 hidden h-px bg-gradient-to-r from-electric-blue/50 via-cyan-accent/60 to-electric-blue/50 lg:block"
          aria-hidden="true"
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {STEPS.map((step, i) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.n}
                initial={{ opacity: 0, y: 22 }}
                animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 22 }}
                transition={{ duration: 0.5, delay: i * 0.12, ease: 'easeOut' }}
                className="ds-card ds-card-hover relative px-5 py-6 text-center"
              >
                <span className="relative z-10 mx-auto mb-4 flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-2xl border border-electric-blue/30 bg-gradient-to-b from-cyan-accent/15 to-white shadow-[0_8px_28px_-8px_rgba(6,182,212,0.35)]">
                  <Icon className="h-7 w-7 text-electric-blue" aria-hidden="true" />
                </span>
                <span className="absolute right-4 top-4 text-xs font-black tracking-widest text-slate-300">
                  {step.n}
                </span>
                <h3 className="text-base font-bold text-slate-900">{step.title}</h3>
                <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-slate-600">
                  {step.text}
                </p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
