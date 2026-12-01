import { motion } from 'motion/react';
import { Shield } from 'lucide-react';

interface AnalysisLoaderProps {
  mediaType?: string;
  fileName?: string;
}

function getStatusMessage(mediaType?: string): string {
  if (!mediaType) {
    return 'Submitting media for analysis...';
  }

  switch (mediaType.toLowerCase()) {
    case 'image':
      return 'Submitting image for analysis...';
    case 'video':
      return 'Submitting video for analysis...';
    case 'audio':
      return 'Waiting for audio detection results...';
    default:
      return 'Submitting media for analysis...';
  }
}

export function AnalysisLoader({ mediaType, fileName }: AnalysisLoaderProps) {
  return (
    <div className="w-full max-w-2xl mx-auto mt-16" role="status">
      <div className="text-center mb-10">
        <p className="ds-eyebrow mb-3">DeepShield Analysis</p>
        <h2 className="text-3xl font-bold text-slate-900 mb-3">
          Analyzing Your Media
        </h2>

        <p className="text-slate-600 text-lg">
          {getStatusMessage(mediaType)}
        </p>
      </div>

      <div className="ds-card p-8">
        {/* Animated shield spinner */}
        <div className="flex justify-center mb-8">
          <motion.div
            className="relative"
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, repeatType: 'loop' }}
          >
            <Shield className="h-16 w-16 text-electric-blue/30" aria-hidden="true" />
            <Shield className="h-16 w-16 text-electric-blue absolute inset-0 animate-pulse" aria-hidden="true" />
          </motion.div>
        </div>

        {/* Indeterminate progress shimmer */}
        <div className="relative h-1.5 rounded-full bg-slate-900/[0.07] overflow-hidden mb-8" aria-hidden="true">
          <div className="ds-shimmer-bar absolute inset-0" />
        </div>

        {/* File info if available */}
        {fileName && (
          <div className="text-center mb-6">
            <p className="text-sm text-slate-600 truncate max-w-md mx-auto">
              <span className="text-slate-500">File:</span>
              <span className="text-slate-700 ml-1">{fileName}</span>
            </p>

            {mediaType && (
              <p className="text-xs text-slate-500 mt-1 uppercase tracking-wider">
                {mediaType}
              </p>
            )}
          </div>
        )}

        {/* Honest status message */}
        <div className="text-center space-y-3">
          <p className="text-slate-600 text-sm leading-relaxed">
            DeepShield is waiting for the detection provider's result.
            Processing time depends on the media type and external provider.
          </p>

          <div className="flex justify-center gap-2 pt-2" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <motion.div
                key={i}
                className="w-2 h-2 rounded-full bg-electric-blue/60"
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 1.5, repeat: Infinity, repeatType: 'loop', delay: i * 0.2 }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
