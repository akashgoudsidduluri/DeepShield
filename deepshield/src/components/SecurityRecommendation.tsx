import { ShieldAlert, ShieldCheck, AlertTriangle } from 'lucide-react';
import { getRiskColorText } from '../utils/riskUtils';

interface SecurityRecommendationProps {
  score: number;
  recommendation: string;
}

// Explicit literal classes per band (Tailwind only generates classes it
// can see in source — no dynamic bg-${color} construction).
const BAND_STYLES = {
  low: {
    text: 'text-safe-bright',
    ring: 'border-safe/30',
    tint: 'bg-safe/[0.07]',
    iconBg: 'bg-safe/15 border border-safe/30',
  },
  medium: {
    text: 'text-warning-bright',
    ring: 'border-warning/30',
    tint: 'bg-warning/[0.07]',
    iconBg: 'bg-warning/15 border border-warning/30',
  },
  high: {
    text: 'text-danger-bright',
    ring: 'border-danger/30',
    tint: 'bg-danger/[0.07]',
    iconBg: 'bg-danger/15 border border-danger/30',
  },
} as const;

export function SecurityRecommendation({ score, recommendation }: SecurityRecommendationProps) {
  const textColor = getRiskColorText(score);
  const band = score < 30 ? 'low' : score < 70 ? 'medium' : 'high';
  const styles = BAND_STYLES[band];

  const Icon = score < 30 ? ShieldCheck : score < 70 ? AlertTriangle : ShieldAlert;

  return (
    <div className={`mt-8 p-6 rounded-2xl border ${styles.ring} ${styles.tint} relative overflow-hidden`}>
      <div className="relative z-10 flex items-start gap-4">
        <div className={`p-3 rounded-xl ${styles.iconBg} shrink-0`}>
          <Icon className={`h-6 w-6 ${textColor}`} aria-hidden="true" />
        </div>
        <div>
          <h4 className={`text-sm font-bold uppercase tracking-widest mb-2 ${textColor}`}>
            Recommended Action
          </h4>
          <p className="text-slate-700 leading-relaxed text-sm md:text-base">
            {recommendation}
          </p>
        </div>
      </div>
    </div>
  );
}
