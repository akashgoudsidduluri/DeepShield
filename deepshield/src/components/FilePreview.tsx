import { useEffect, useState } from 'react';
import { X, ShieldAlert, FileImage, FileVideo, Music } from 'lucide-react';

interface FilePreviewProps {
  file: File;
  onRemove: () => void;
  onAnalyze: () => void;
}

export function FilePreview({ file, onRemove, onAnalyze }: FilePreviewProps) {
  const [objectUrl, setObjectUrl] = useState<string>('');

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const isImage = file.type.startsWith('image/');
  const isVideo = file.type.startsWith('video/');
  const isAudio = file.type.startsWith('audio/');

  const formatSize = (bytes: number) => {
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  return (
    <div className="w-full max-w-3xl mx-auto mt-10">
      <div className="ds-card overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 p-4 border-b border-slate-200/70 bg-slate-50/80">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-electric-blue/30 bg-cyan-accent/10">
              {isImage ? (
                <FileImage className="h-5 w-5 text-electric-blue" aria-hidden="true" />
              ) : isVideo ? (
                <FileVideo className="h-5 w-5 text-electric-blue" aria-hidden="true" />
              ) : (
                <Music className="h-5 w-5 text-electric-blue" aria-hidden="true" />
              )}
            </span>
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-medium text-slate-900 truncate">{file.name}</span>
              <span className="text-xs text-slate-500">{formatSize(file.size)} • {file.type || 'Unknown Type'}</span>
            </div>
          </div>
          <button
            onClick={onRemove}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-full transition-colors shrink-0"
            title="Remove file"
            aria-label="Remove file"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Media Preview Area */}
        <div className="bg-slate-100/70 p-6 flex justify-center items-center min-h-[300px]">
          {isImage && (
            <img
              src={objectUrl}
              alt="Preview"
              className="max-w-full max-h-[500px] object-contain rounded-xl shadow-[0_20px_45px_-16px_rgba(15,23,42,0.35)] ring-1 ring-slate-900/10"
            />
          )}

          {isVideo && (
            <video
              src={objectUrl}
              controls
              className="max-w-full max-h-[500px] rounded-xl shadow-[0_20px_45px_-16px_rgba(15,23,42,0.35)] ring-1 ring-slate-900/10"
            />
          )}

          {isAudio && (
            <div className="w-full max-w-md p-8 bg-white rounded-xl border border-slate-200 flex flex-col items-center gap-6 shadow-lg">
              <div className="w-24 h-24 rounded-full bg-cyan-accent/10 border border-electric-blue/30 flex items-center justify-center">
                 <div className="flex items-center gap-1">
                   {[1, 2, 3, 4, 5].map((i) => (
                     <div key={i} className={`w-1.5 bg-electric-blue rounded-full animate-pulse`} style={{ height: `${Math.random() * 24 + 12}px`, animationDelay: `${i * 0.15}s` }} />
                   ))}
                 </div>
              </div>
              <audio src={objectUrl} controls className="w-full" />
            </div>
          )}
        </div>

        {/* Action Footer */}
        <div className="p-6 flex justify-center border-t border-slate-200/70 bg-white/60">
          <button
            onClick={onAnalyze}
            data-magnetic="0.2"
            data-cursor-label="Analyze"
            className="ds-btn-primary text-base"
          >
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            Analyze Media
          </button>
        </div>
      </div>
    </div>
  );
}
