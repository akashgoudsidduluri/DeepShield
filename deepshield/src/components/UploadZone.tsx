import React, { useCallback, useState } from 'react';
import { UploadCloud, FileImage, FileVideo, AlertTriangle, Lock } from 'lucide-react';

interface UploadZoneProps {
  onFileSelect: (file: File) => void;
}

// Must match the backend cap (MAX_UPLOAD_MB, default 100). Checked here so a
// user never waits through a long upload only to get a 413 from the server.
const MAX_FILE_MB = 100;

// Mirrors the backend's audio extensions, so an audio file with an empty or
// unhelpful MIME type is still blocked while Reality Defender is unavailable.
const AUDIO_EXTENSIONS = [
  '.mp3',
  '.wav',
  '.m4a',
  '.aac',
  '.ogg',
  '.flac',
  '.alac',
  '.mp2',
  '.mpeg',
];

export function UploadZone({ onFileSelect }: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validate = (file: File): string | null => {
    // Audio analysis is routed to Reality Defender, whose quota and
    // credentials are unresolved. Audio uploads are disabled here so users
    // never submit a file that is guaranteed to fail; the backend still
    // validates every media type and returns a sanitized 424 for audio.
    const name = file.name.toLowerCase();

    if (
      file.type.startsWith('audio/') ||
      AUDIO_EXTENSIONS.some((extension) => name.endsWith(extension))
    ) {
      return 'Audio analysis is temporarily unavailable. Please upload an image or video.';
    }

    const isValidFileType =
      file.type.startsWith('image/') ||
      file.type.startsWith('video/');

    if (!isValidFileType) {
      return 'Unsupported file type. Please upload an image or video file.';
    }

    if (file.size === 0) {
      return 'That file appears to be empty.';
    }

    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
      return `File is too large (${sizeMB} MB). The maximum is ${MAX_FILE_MB} MB.`;
    }

    return null;
  };

  const trySelect = useCallback((file: File) => {
    const problem = validate(file);

    if (problem) {
      setError(problem);
      return;
    }

    setError(null);
    onFileSelect(file);
  }, [onFileSelect]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      trySelect(e.dataTransfer.files[0]);
    }
  }, [trySelect]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      trySelect(e.target.files[0]);
    }

    // Allow re-selecting the same file after fixing an error.
    e.target.value = '';
  }, [trySelect]);

  return (
    <div className="w-full max-w-2xl mx-auto mt-10">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`ds-card ds-card-hover group relative overflow-hidden rounded-3xl border-2 border-dashed flex flex-col items-center justify-center p-8 sm:p-12 text-center
          ${isDragging
            ? 'border-electric-blue bg-cyan-accent/[0.08] shadow-[0_0_50px_rgba(6,182,212,0.25)] scale-[1.01]'
            : error
            ? 'border-danger/50'
            : 'border-slate-300'
          }`}
      >
        {/* Glow wash that lights up on hover / drag */}
        <div
          className={`pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(6,182,212,0.14),transparent_70%)] transition-opacity duration-300 ${isDragging ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
          aria-hidden="true"
        />

        {/* Scanning line — purely decorative, the "scanner" feel */}
        <div className="ds-scanline" aria-hidden="true" />

        <div className="relative z-10 flex h-20 w-20 items-center justify-center rounded-2xl border border-electric-blue/30 bg-gradient-to-b from-cyan-accent/15 to-white/60 shadow-[0_8px_28px_-8px_rgba(6,182,212,0.35)] mb-6">
          <UploadCloud className="h-9 w-9 text-electric-blue" aria-hidden="true" />
        </div>

        <h2 className="text-2xl font-bold text-slate-900 mb-3 relative z-10">
          {isDragging ? 'Drop to analyze' : 'Analyze Suspicious Media'}
        </h2>
        <p className="text-slate-600 mb-7 max-w-md relative z-10 leading-relaxed">
          Upload an image or video to assess potential AI manipulation risk.
        </p>

        <div className="flex flex-wrap justify-center gap-2.5 mb-7 relative z-10">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm">
            <FileImage className="h-3.5 w-3.5 text-electric-blue" aria-hidden="true" /> Images
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm">
            <FileVideo className="h-3.5 w-3.5 text-electric-blue" aria-hidden="true" /> Videos
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-500 shadow-sm">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Audio — locked for now
          </span>
        </div>

        <p className="mb-7 text-xs text-slate-500 relative z-10">
          Audio analysis is temporarily unavailable.
        </p>

        <label
          data-magnetic="0.25"
          data-cursor-label="Browse"
          className="ds-btn-primary relative z-10 cursor-pointer"
        >
          <span>Choose File</span>
          <input
            type="file"
            className="hidden"
            accept="image/*,video/*"
            onChange={handleFileInput}
          />
        </label>

        <p className="mt-4 text-xs text-slate-500 relative z-10">
          or drag and drop your file here · max {MAX_FILE_MB} MB
        </p>

        {error && (
          <div
            role="alert"
            className="relative z-10 mt-6 flex items-start gap-2.5 max-w-md text-left rounded-xl border border-danger/30 bg-danger/[0.06] px-4 py-3"
          >
            <AlertTriangle className="h-4 w-4 text-danger shrink-0 mt-0.5" aria-hidden="true" />
            <span className="text-sm text-slate-800">{error}</span>
          </div>
        )}
      </div>
    </div>
  );
}
