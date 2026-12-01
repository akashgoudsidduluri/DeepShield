import { Brain, Info, Lightbulb, Minus } from 'lucide-react';
import { AnalysisExplanation } from '../types/analysis';

interface ExplanationPanelProps {
  explanation?: AnalysisExplanation;
}

// Distinct segment colors for the contribution bar (navy theme safe).
const SEGMENT_CLASSES = [
  'bg-electric-blue',
  'bg-cyan-accent',
  'bg-safe',
  'bg-warning',
  'bg-purple-400',
  'bg-pink-400',
];

// The backend emits two tautological reasons when the whole score comes
// from a single detector: naming the only signal the "largest contributor",
// and restating the score as arithmetic ("X% confidence translates to
// X/100 risk"). Neither explains anything, so when there is only one
// contribution they are filtered out instead of being dressed up as
// causal explanation. With two or more contributions the comparison is
// real, so the reasons are kept.
const TAUTOLOGICAL_REASON_PATTERNS = [
  /largest contributor/i,
  /translate to .*\/100 risk/i,
];

// Honest line shown when a single-number result leaves nothing specific
// to explain. Never invent forensic detail to fill the space.
const SINGLE_NUMBER_NOTE =
  'BitMind returns a single confidence score and no per-region or per-artifact evidence, so there is nothing more specific to show for this file.';

export function ExplanationPanel({ explanation }: ExplanationPanelProps) {
  if (!explanation) return null;

  const { summary, reasons, contributions, caveat } = explanation;

  // Contributions are points on the 0-100 risk scale and sum to riskScore.
  const totalPoints = contributions.reduce((sum, item) => sum + item.points, 0);
  const singleSource = contributions.length === 1;

  const visibleReasons = singleSource
    ? reasons.filter(
        (reason) =>
          !TAUTOLOGICAL_REASON_PATTERNS.some((pattern) => pattern.test(reason))
      )
    : reasons;

  return (
    <div className="ds-card ds-card-hover mt-8 w-full p-6">
      <div className="flex items-center gap-2.5 mb-4 border-b border-slate-200/80 pb-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-electric-blue/25 bg-electric-blue/10">
          <Brain className="h-4 w-4 text-electric-blue" aria-hidden="true" />
        </span>
        <h3 className="text-lg font-semibold text-slate-900">
          How the score was computed
        </h3>
        <span className="ml-auto text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Explainable AI
        </span>
      </div>

      <p className="text-sm text-slate-700 leading-relaxed mb-5">{summary}</p>

      {contributions.length > 0 && (
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
            Score Composition
          </p>

          {/* Stacked contribution bar over the full 0-100 risk scale */}
          <div className="w-full h-3 rounded-full bg-slate-900/[0.06] overflow-hidden flex ring-1 ring-slate-900/10">
            {contributions.map((item, index) => (
              <div
                key={`${item.name}-${index}`}
                className={`h-full ${SEGMENT_CLASSES[index % SEGMENT_CLASSES.length]} transition-all duration-700`}
                style={{ width: `${Math.min(Math.max(item.points, 0), 100)}%` }}
                title={`${item.name}: +${item.points.toFixed(1)} pts`}
              />
            ))}
          </div>

          <div className="mt-3 space-y-2">
            {contributions.map((item, index) => (
              <div
                key={`${item.name}-row-${index}`}
                className="flex items-center gap-3 text-sm bg-slate-50 border border-slate-200/60 rounded-lg px-3 py-2.5"
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                    SEGMENT_CLASSES[index % SEGMENT_CLASSES.length]
                  }`}
                  aria-hidden="true"
                />

                <span className="text-slate-800 truncate">{item.name}</span>

                {item.kind === 'uncertainty' && (
                  <span className="shrink-0 rounded-full border border-slate-500/40 bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Uncertainty
                  </span>
                )}

                <span className="text-slate-500 text-xs truncate hidden sm:inline">
                  {item.value}
                </span>

                <span className="ml-auto font-mono text-xs text-slate-700 shrink-0">
                  {item.kind === 'uncertainty'
                    ? `${item.score.toFixed(1)}% → +${item.points.toFixed(1)} uncertainty`
                    : `${item.score.toFixed(1)}% → +${item.points.toFixed(1)}`}
                </span>
              </div>
            ))}
          </div>

          <p className="mt-2 text-xs text-slate-500 leading-relaxed">
            Detection scores allocated across the{' '}
            <span className="font-mono">{totalPoints.toFixed(1)}</span>-point risk
            score, proportional to each signal's evidence strength. These are
            evidence contributions, not definitive causal explanations: they
            show how the score was composed, not why the underlying models
            reached their verdicts. Uncertainty points are residual
            uncertainty, not detected manipulation.
          </p>

          {singleSource && (
            <p className="mt-2 text-xs text-slate-500 leading-relaxed">
              One detector, one number: the whole score comes from that single
              confidence value, so the bar above has only one segment.
            </p>
          )}
        </div>
      )}

      {visibleReasons.length > 0 ? (
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
            Decision Rationale
          </p>

          <ul className="space-y-2">
            {visibleReasons.map((reason, index) => (
              <li key={index} className="flex items-start gap-2 text-sm text-slate-700 leading-relaxed">
                <Lightbulb className="h-4 w-4 mt-0.5 text-cyan-accent shrink-0" aria-hidden="true" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        singleSource && (
          <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-slate-200/80 bg-white/[0.03] px-4 py-3">
            <Minus className="h-4 w-4 mt-0.5 text-slate-500 shrink-0" aria-hidden="true" />
            <p className="text-sm text-slate-600 leading-relaxed">{SINGLE_NUMBER_NOTE}</p>
          </div>
        )
      )}

      {caveat && (
        <div className="flex items-start gap-3 bg-warning/10 border border-warning/30 rounded-lg px-4 py-3">
          <Info className="h-4 w-4 mt-0.5 text-warning shrink-0" aria-hidden="true" />

          <p className="text-xs text-slate-600 leading-relaxed">{caveat}</p>
        </div>
      )}
    </div>
  );
}
