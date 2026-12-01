import { AnalysisSignal } from '../types/analysis';
import { Radar } from 'lucide-react';

interface AnalysisDetailsProps {
  signals: AnalysisSignal[];
}

export function AnalysisDetails({ signals }: AnalysisDetailsProps) {
  if (!signals || signals.length === 0) return null;

  return (
    <div className="w-full mt-8">
      <div className="flex items-center gap-2.5 mb-4 border-b border-slate-200/80 pb-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-electric-blue/25 bg-electric-blue/10">
          <Radar className="h-4 w-4 text-electric-blue" aria-hidden="true" />
        </span>
        <h3 className="text-lg font-semibold text-slate-900">
          Analysis Details
        </h3>
      </div>
      <div className="space-y-3">
        {signals.map((signal, index) => (
          <div
            key={index}
            className="ds-card ds-card-hover p-4"
          >
            <div className="flex justify-between items-start gap-3 mb-2">
              <span className="font-medium text-slate-800">{signal.name}</span>
              <span className="text-xs font-mono bg-electric-blue/10 border border-electric-blue/20 text-electric-blue px-2.5 py-1 rounded-md shrink-0">
                {signal.value}
              </span>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              {signal.description}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
