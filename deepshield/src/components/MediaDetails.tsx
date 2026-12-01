import { AnalysisResult } from '../types/analysis';
import {
  File,
  Clock,
  HardDrive,
  Type,
  ShieldCheck,
  Database,
} from 'lucide-react';

interface MediaDetailsProps {
  result: AnalysisResult;
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof File;
  label: string;
  value: string;
}) {
  return (
    <div className="ds-card ds-card-hover p-4 flex flex-col gap-2">
      <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </div>
      <span className="text-slate-800 capitalize font-medium">
        {value}
      </span>
    </div>
  );
}

export function MediaDetails({
  result,
}: MediaDetailsProps) {
  return (
    <div className="w-full mt-8">
      <div className="flex items-center gap-2.5 mb-4 border-b border-slate-200/80 pb-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-electric-blue/25 bg-electric-blue/10">
          <Database className="h-4 w-4 text-electric-blue" aria-hidden="true" />
        </span>
        <h3 className="text-lg font-semibold text-slate-900">
          Media Details
        </h3>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <StatCard icon={Type} label="Media Type" value={result.mediaType} />
        <StatCard icon={File} label="Format" value={result.format || 'Unknown'} />
        <StatCard icon={HardDrive} label="File Size" value={result.fileSize || 'N/A'} />
        <StatCard
          icon={Clock}
          label="Server Processing Time"
          value={
            typeof result.analysisTime === 'number'
              ? `${result.analysisTime.toFixed(2)}s`
              : 'N/A'
          }
        />
        <StatCard
          icon={Clock}
          label="Total Analysis Time"
          value={
            typeof result.totalTime === 'number'
              ? `${(result.totalTime / 1000).toFixed(2)}s`
              : 'N/A'
          }
        />
        <StatCard icon={ShieldCheck} label="Confidence" value={result.confidence || 'N/A'} />
        {result.duration !== undefined && (
          <StatCard icon={Clock} label="Duration" value={`${result.duration.toFixed(1)}s`} />
        )}
      </div>
    </div>
  );
}
