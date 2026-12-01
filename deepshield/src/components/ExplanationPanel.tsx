import { Brain, Fingerprint, Info, Lightbulb, Minus } from 'lucide-react';
import { AnalysisExplanation, ImageForensics } from '../types/analysis';

interface ExplanationPanelProps {
  explanation?: AnalysisExplanation;
  forensics?: ImageForensics;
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

export function ExplanationPanel({ explanation, forensics }: ExplanationPanelProps) {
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

      {forensics && <ForensicsSection forensics={forensics} />}
    </div>
  );
}

// Local file forensics: DeepShield's own analysis, computed on the server
// with Pillow + numpy (EXIF/metadata + JPEG error-level analysis). Evidence
// only — it never changes the risk score or verdict, which still come from
// the provider above.
function ForensicsSection({ forensics }: { forensics: ImageForensics }) {
  const ela = forensics.ela;
  const exifTags = forensics.exif?.tags ?? {};
  const tagEntries = Object.entries(exifTags);
  const hotspotKeys = new Set(
    (ela?.hotspots ?? []).map((h) => `${h.row}:${h.col}`)
  );

  return (
    <div className="mt-6 border-t border-slate-200/80 pt-5">
      <div className="flex items-center gap-2.5 mb-4">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-electric-blue/25 bg-electric-blue/10">
          <Fingerprint className="h-4 w-4 text-electric-blue" aria-hidden="true" />
        </span>
        <h4 className="text-base font-semibold text-slate-900">
          Local file forensics
        </h4>
        <span className="ml-auto text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Computed locally
        </span>
      </div>

      {!forensics.available ? (
        <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-4 py-3">
          <p className="text-sm text-slate-600 leading-relaxed">
            Local forensics unavailable:{' '}
            {forensics.reason ?? 'this file could not be read locally.'}
          </p>
        </div>
      ) : (
        <>
          {/* File line is redundant when the evidence lines already
              state it (the first signal always does); show it only as a
              fallback when the backend sent no signals. */}
          {(!forensics.signals || forensics.signals.length === 0) &&
            forensics.format && forensics.width && forensics.height && (
              <p className="text-sm text-slate-700 leading-relaxed mb-4">
                {forensics.format} image, {forensics.width} × {forensics.height} pixels.
              </p>
            )}

          {tagEntries.length > 0 && (
            <div className="mb-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                File metadata (EXIF)
              </p>
              <dl className="divide-y divide-slate-200/70 rounded-lg border border-slate-200/60 bg-slate-50 px-3">
                {tagEntries.map(([label, value]) => (
                  <div key={label} className="flex gap-3 py-2 text-sm">
                    <dt className="w-32 shrink-0 font-medium text-slate-500">{label}</dt>
                    <dd className="text-slate-800 break-all">{value}</dd>
                  </div>
                ))}
                {forensics.exif?.gps_present && (
                  <div className="flex gap-3 py-2 text-sm">
                    <dt className="w-32 shrink-0 font-medium text-slate-500">GPS</dt>
                    <dd className="text-slate-800">
                      Location data present (coordinates not shown)
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {ela && (
            <div className="mb-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Error-level analysis
              </p>
              <p className="text-sm text-slate-700 leading-relaxed mb-3">
                Average pixel difference{' '}
                <span className="font-mono">{ela.mean.toFixed(2)}</span>
                {' '}· highest region average{' '}
                <span className="font-mono">{ela.grid_max.toFixed(1)}</span>
                {' '}· spread{' '}
                <span className="font-mono">{ela.std.toFixed(2)}</span>.
                {ela.hotspots.length > 0
                  ? ` ${ela.hotspots.length} block${ela.hotspots.length > 1 ? 's' : ''} compress${ela.hotspots.length > 1 ? '' : 'es'} very differently from the rest of the image.`
                  : ' No region stands out.'}
              </p>

              <div className="flex flex-col sm:flex-row gap-4 items-start">
                {ela.thumbnail && (
                  <figure className="shrink-0">
                    <img
                      src={ela.thumbnail}
                      alt="Error-level analysis: brighter areas differ more from a JPEG re-save at quality 90"
                      className="w-full sm:w-60 rounded-lg border border-slate-200/80"
                    />
                    <figcaption className="mt-1.5 text-xs text-slate-500 leading-relaxed max-w-60">
                      ELA image (amplified ×10). Brighter areas differ more
                      from a JPEG re-save.
                    </figcaption>
                  </figure>
                )}

                {ela.grid.length > 0 && (
                  <div>
                    <div
                      className="grid grid-cols-4 gap-1"
                      role="img"
                      aria-label={`Error-level grid, 4 by 4 blocks. ${ela.hotspots.length > 0 ? `${ela.hotspots.length} hotspot block${ela.hotspots.length > 1 ? 's' : ''} highlighted.` : 'No hotspot blocks.'}`}
                    >
                      {ela.grid.map((row, r) =>
                        row.map((value, c) => {
                          const isHotspot = hotspotKeys.has(`${r}:${c}`);
                          return (
                            <div
                              key={`${r}-${c}`}
                              title={`Row ${r + 1}, column ${c + 1} — mean ${value.toFixed(1)}${isHotspot ? ' (hotspot)' : ''}`}
                              className={`flex h-10 w-12 items-center justify-center rounded border font-mono text-[11px] ${
                                isHotspot
                                  ? 'border-amber-400 bg-amber-200 font-semibold text-amber-900'
                                  : 'border-slate-200 bg-slate-100 text-slate-600'
                              }`}
                            >
                              {value.toFixed(1)}
                            </div>
                          );
                        })
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500 leading-relaxed max-w-60">
                      Mean difference per block. Amber blocks are hotspots —
                      a hint of inconsistent compression, not proof of fakery.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {forensics.signals && forensics.signals.length > 0 && (
            <div className="mb-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                What was found in the file
              </p>
              <ul className="space-y-2">
                {forensics.signals.map((signal, index) => (
                  <li key={index} className="flex items-start gap-2 text-sm text-slate-700 leading-relaxed">
                    <span className="mt-2 h-1.5 w-1.5 rounded-full bg-electric-blue shrink-0" aria-hidden="true" />
                    <span>{signal}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-3 text-xs text-slate-500 leading-relaxed">
            Computed locally on this server with Pillow + numpy — no provider
            call, no extra cost. Forensics is evidence only: it does not
            change the risk score or verdict above.
          </p>
        </>
      )}
    </div>
  );
}
