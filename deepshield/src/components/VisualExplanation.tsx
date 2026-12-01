import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Fingerprint,
  Info,
  Layers,
  Loader2,
  Lock,
  ScanSearch,
  Sparkles,
} from 'lucide-react';
import { explainImage } from '../services/analysisService';
import { VisualExplanation as VisualExplanationResult } from '../types/analysis';

interface VisualExplanationProps {
  file: File;
}

// Required disclaimer, reproduced verbatim.
export const GRADCAM_DISCLAIMER =
  "Local model explanation: This heatmap highlights regions influencing the local model's prediction. It does not prove that those regions are manipulated and may not explain the verdict returned by an external detection provider.";

type Phase = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Optional Grad-CAM section for image results.
 *
 * It lives beside the provider verdict and never replaces it: its own model,
 * its own prediction, its own failure state. Nothing is fetched until the user
 * asks, and a failed generation renders no heatmap at all.
 */
export function VisualExplanation({ file }: VisualExplanationProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<VisualExplanationResult | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [opacity, setOpacity] = useState(60);
  const [layout, setLayout] = useState<'overlay' | 'compare'>('overlay');
  const [originalUrl, setOriginalUrl] = useState('');

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setOriginalUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [file]);

  // A new file resets the panel: an old heatmap must never be shown for a
  // different image.
  useEffect(() => {
    setPhase('idle');
    setResult(null);
    setError(null);
  }, [file]);

  const run = async () => {
    setPhase('loading');
    setError(null);
    setResult(null);

    try {
      const explanation = await explainImage(file);
      setResult(explanation);
      setPhase('ready');
    } catch (err) {
      setError({
        code: err && typeof err === 'object' && 'code' in err ? String(err.code) : 'unknown',
        message:
          err instanceof Error
            ? err.message
            : 'The visual explanation could not be generated.',
      });
      setPhase('error');
    }
  };

  return (
    <div className="ds-card mt-8 w-full p-6">
      <div className="flex flex-wrap items-center gap-2.5 mb-4 border-b border-slate-200/80 pb-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-electric-blue/25 bg-electric-blue/10">
          <ScanSearch className="h-4 w-4 text-electric-blue" aria-hidden="true" />
        </span>
        <h3 className="text-lg font-semibold text-slate-900">Visual Explanation</h3>
        <span className="ml-auto text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Local model &middot; Grad-CAM
        </span>
      </div>

      {phase === 'idle' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-700 leading-relaxed">
            Show which regions of this image influenced the prediction of a
            local EfficientNet-B4 deepfake detector. This runs separately from
            the BitMind analysis above and does not change its verdict or risk
            score.
          </p>

          <button
            onClick={run}
            className="ds-btn-primary"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Generate Visual Explanation
          </button>
        </div>
      )}

      {phase === 'loading' && (
        <div className="flex items-center gap-3 py-4 text-sm text-slate-700" role="status">
          <Loader2 className="h-4 w-4 animate-spin text-electric-blue" aria-hidden="true" />
          Running the local model and computing Grad-CAM&hellip;
        </div>
      )}

      {phase === 'error' && error && (
        error.code === 'model_unavailable' ? (
          /* Locked state: the local model is not installed on this
             deployment. No heatmap is faked, no retry is offered —
             retrying cannot succeed until the model is installed. */
          <div
            className="rounded-xl border border-slate-200 bg-slate-50 p-5 sm:p-6"
            role="alert"
          >
            <div className="flex flex-col items-center text-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-300 bg-white">
                <Lock className="h-5 w-5 text-slate-500" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Visual explanations locked on this deployment
                </p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed max-w-md">
                  {error.message}
                </p>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed max-w-md">
                This feature needs the local model installed on the server —
                PyTorch plus the 72.8 MB model weights and 1 GB+ of RAM —
                which this free deployment does not have. No heatmap is shown
                when generation fails. The provider result above is unaffected.
              </p>
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Locked · Requires local model
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-4" role="alert">
            <div className="flex items-start gap-3 bg-danger/[0.06] border border-danger/30 rounded-lg px-4 py-3">
              <AlertTriangle className="h-4 w-4 mt-0.5 text-danger shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm text-slate-800">{error.message}</p>
                <p className="text-xs text-slate-500">
                  No heatmap is shown when generation fails. The provider result
                  above is unaffected.
                </p>
              </div>
            </div>

            <button
              onClick={run}
              className="ds-btn-ghost"
            >
              Try again
            </button>
          </div>
        )
      )}

      {phase === 'ready' && result && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold tracking-wide ${
                result.localPrediction === 'FAKE'
                  ? 'bg-danger/15 text-danger border border-danger/30'
                  : 'bg-safe/15 text-safe border border-safe/30'
              }`}
            >
              Local model: {result.localPrediction}
            </span>

            <span className="text-xs text-slate-500">
              {result.localConfidence.toFixed(1)}% confidence
              <span className="text-slate-600"> · </span>
              {result.fakeProbability.toFixed(1)}% fake probability
            </span>

            <span className="text-xs text-slate-500 ml-auto font-mono">
              {result.processingTime.toFixed(2)}s
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Fingerprint className="h-3.5 w-3.5" />
            <span className="font-mono break-all">{result.modelId}</span>
            <span className="text-slate-600">·</span>
            <Layers className="h-3.5 w-3.5" />
            <span className="font-mono">{result.gradcamLayer}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setLayout('overlay')}
              aria-pressed={layout === 'overlay'}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                layout === 'overlay'
                  ? 'bg-electric-blue text-navy-900'
                  : 'bg-white text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              Overlay
            </button>
            <button
              onClick={() => setLayout('compare')}
              aria-pressed={layout === 'compare'}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                layout === 'compare'
                  ? 'bg-electric-blue text-navy-900'
                  : 'bg-white text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              Side by side
            </button>
          </div>

          {layout === 'overlay' ? (
            <div className="space-y-3">
              <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={originalUrl}
                  alt="Original upload"
                  className="w-full h-auto block"
                />
                <img
                  src={result.overlay}
                  alt="Grad-CAM heatmap blended over the original image"
                  className="absolute inset-0 w-full h-full object-fill"
                  style={{ opacity: opacity / 100 }}
                />
              </div>

              <label className="flex items-center gap-3 text-xs text-slate-500">
                <span className="shrink-0">Heatmap opacity</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={opacity}
                  aria-label="Heatmap opacity"
                  onChange={(event) => setOpacity(Number(event.target.value))}
                  className="w-full accent-electric-blue"
                />
                <span className="w-9 text-right font-mono text-slate-700">{opacity}%</span>
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { src: originalUrl, label: 'Original' },
                { src: result.heatmap, label: 'Grad-CAM heatmap' },
                { src: result.overlay, label: 'Overlay' },
              ].map((panel) => (
                <figure
                  key={panel.label}
                  className="rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
                >
                  <img src={panel.src} alt={panel.label} className="w-full h-auto block" />
                  <figcaption className="text-[10px] uppercase tracking-wider text-slate-500 px-2 py-1.5 border-t border-slate-200/80">
                    {panel.label}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}

          {result.limitations.length > 0 && (
            <ul className="space-y-1.5">
              {result.limitations.map((limitation) => (
                <li key={limitation} className="flex items-start gap-2 text-xs text-slate-500 leading-relaxed">
                  <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-slate-600" />
                  <span>{limitation}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <p className="mt-5 text-xs text-slate-500 leading-relaxed border-t border-slate-200/80 pt-4">
        {GRADCAM_DISCLAIMER}
      </p>
    </div>
  );
}
