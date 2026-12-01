import { AlertOctagon } from 'lucide-react';

interface ErrorMessageProps {
  message: string;
  onRetry: () => void;
}

export function ErrorMessage({ message, onRetry }: ErrorMessageProps) {
  return (
    <div className="w-full max-w-2xl mx-auto mt-16">
      <div className="ds-card p-8 text-center border-danger/30 bg-danger/[0.06]">
        <div className="flex justify-center mb-4">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-danger/30 bg-danger/10">
            <AlertOctagon className="h-8 w-8 text-danger" aria-hidden="true" />
          </span>
        </div>
        <h3 className="text-xl font-bold text-slate-900 mb-2">Analysis Failed</h3>
        <p className="text-slate-700 mb-8 leading-relaxed">{message}</p>
        <button
          onClick={onRetry}
          className="ds-btn-ghost"
        >
          Try Again
        </button>
      </div>
    </div>
  );
}
