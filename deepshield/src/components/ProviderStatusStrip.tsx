import { AlertTriangle, ShieldCheck, ShieldX } from 'lucide-react';
import { ProviderOutcome } from '../types/analysis';

interface ProviderStatusStripProps {
  providers?: ProviderOutcome[];
}

// Renders the per-provider outcome ledger when the result carries more than
// one provider, or when any single provider did not succeed. Single-provider
// all-OK results need no extra chrome beyond the existing UI.
export function ProviderStatusStrip({ providers }: ProviderStatusStripProps) {
  const needsStrip =
    providers &&
    providers.length > 0 &&
    (providers.length > 1 || providers.some((p) => p.status !== 'OK'));

  if (!needsStrip) return null;

  return (
    <div className="ds-card mt-6 w-full p-5">
      <p className="ds-eyebrow mb-3">
        Provider Results
      </p>

      <ul className="space-y-2">
        {providers.map((outcome) => {
          const ok = outcome.status === 'OK';
          const icon = ok ? ShieldCheck : outcome.status === 'FAILED' ? ShieldX : AlertTriangle;
          const Icon = icon;

          return (
            <li
              key={outcome.provider}
              className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 bg-slate-50 border border-slate-200/60 rounded-lg px-3 py-2.5"
            >
              <Icon
                className={`${ok ? 'text-safe-bright' : 'text-warning'} w-4 h-4 shrink-0`}
                aria-hidden
              />

              <div className="flex flex-col sm:flex-row sm:flex-1 sm:items-center gap-1 sm:gap-3 min-w-0">
                <span className="text-sm font-semibold text-slate-800 shrink-0">
                  {outcome.provider}
                </span>

                {ok ? (
                  <span className="text-xs text-slate-500 truncate">
                    {outcome.prediction || 'Result available'}
                    {typeof outcome.riskScore === 'number'
                      ? ` • ${outcome.riskScore.toFixed(1)}% risk`
                      : ''}
                  </span>
                ) : (
                  <span className="text-xs text-warning truncate">
                    {outcome.status.toLowerCase()}
                    {outcome.message ? ` — ${outcome.message}` : ''}
                  </span>
                )}
              </div>

              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  ok
                    ? 'bg-safe/15 text-safe-bright border border-safe/30'
                    : 'bg-warning/15 text-warning border border-warning/30'
                }`}
              >
                {outcome.status}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
