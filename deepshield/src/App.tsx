import { useEffect, useRef, useState } from 'react';
import { Navbar } from './components/Navbar';
import { UploadZone } from './components/UploadZone';
import { FilePreview } from './components/FilePreview';
import { AnalysisLoader } from './components/AnalysisLoader';
import { RiskMeter } from './components/RiskMeter';
import { ResultSummary } from './components/ResultSummary';
import { ExplanationPanel } from './components/ExplanationPanel';
import { VisualExplanation } from './components/VisualExplanation';
import { ProviderStatusStrip } from './components/ProviderStatusStrip';
import { SecurityRecommendation } from './components/SecurityRecommendation';
import { AnalysisDetails } from './components/AnalysisDetails';
import { MediaDetails } from './components/MediaDetails';
import { ErrorMessage } from './components/ErrorMessage';
import { analyzeMedia } from './services/analysisService';
import { AnalysisResult } from './types/analysis';
import { motion } from 'motion/react';
import { HeroVisual } from './components/HeroVisual';
import { CustomCursor } from './components/CustomCursor';
import { initMotion } from './motion/motionSystem';
import { StatsSection } from './components/StatsSection';
import { LiveStatusStrip } from './components/LiveStatusStrip';
import { HowItWorks } from './components/HowItWorks';
import { WhatWeCheck } from './components/WhatWeCheck';
import { RefreshCcw, FileImage, FileVideo, Lock, ShieldCheck } from 'lucide-react';

type AppState =
| 'UPLOAD'
| 'ANALYZING'
| 'RESULTS'
| 'ERROR';

export default function App() {
  const [appState, setAppState] =
  useState<AppState>('UPLOAD');

  const [selectedFile, setSelectedFile] =
  useState<File | null>(null);

  const [result, setResult] =
  useState<AnalysisResult | null>(null);

  const [error, setError] =
  useState<string | null>(null);

  // Use ref for synchronous duplicate submission prevention
  // React state updates are async, so isAnalyzing state alone
  // doesn't prevent rapid double-submissions before re-render
  const isAnalyzingRef = useRef(false);

  const handleFileSelect = (file: File) => {
    setSelectedFile(file);
    setError(null);
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setError(null);
  };

  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // The one motion system (GSAP + Lenis). Re-initialised whenever the
  // page state changes, because the hero unmounts outside UPLOAD and the
  // trigger positions change with the layout. Cleanup is a full revert.
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    return initMotion(root);
  }, [appState]);

  const handleAnalyze = async () => {
    // Check ref first for immediate synchronous guard
    if (!selectedFile || isAnalyzingRef.current) return;

    // Set both ref and state to prevent duplicate submissions
    isAnalyzingRef.current = true;
    setIsAnalyzing(true);
    setAppState('ANALYZING');
    setError(null);

    try {
      // Total user-visible analysis duration is measured here so the UI can
      // distinguish it from the backend's server-processing metric.
      const totalStart = performance.now();
      const analysisResult =
      await analyzeMedia(selectedFile);
      analysisResult.totalTime =
      Math.round(performance.now() - totalStart);

      setResult(analysisResult);
      setAppState('RESULTS');
    } catch (err: unknown) {
      console.error(
        'Analysis failed:',
        err
      );

      const message =
      err instanceof Error
      ? err.message
      : 'An unexpected error occurred during analysis.';

      setError(message);
      setAppState('ERROR');
    } finally {
      isAnalyzingRef.current = false;
      setIsAnalyzing(false);
    }
  };

  const handleReset = () => {
    setAppState('UPLOAD');
    setSelectedFile(null);
    setResult(null);
    setError(null);
  };

  return (
    <div ref={rootRef} className="min-h-screen flex flex-col bg-ink selection:bg-electric-blue/20 text-slate-900 overflow-x-clip">

      {/* Layered background: light gradient + soft pastel aurora + grid + noise.
          The orbs and grid carry data-parallax-layer so they drift at
          different speeds from the content (transform only). */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_55%_at_50%_-10%,rgba(6,182,212,0.14),transparent_70%),radial-gradient(ellipse_60%_45%_at_85%_110%,rgba(139,124,255,0.12),transparent_70%),linear-gradient(180deg,#ffffff_0%,#f3f6fb_55%,#e9eef6_100%)]" />
        <div data-parallax-layer data-parallax-speed="0.06" className="ds-orb-a absolute top-[-12%] left-[-8%] w-[42%] h-[42%] rounded-full bg-cyan-accent/20 blur-[130px]" />
        <div data-parallax-layer data-parallax-speed="-0.05" className="ds-orb-b absolute bottom-[-12%] right-[-8%] w-[38%] h-[38%] rounded-full bg-violet-glow/15 blur-[130px]" />
        <div data-parallax-layer data-parallax-speed="0.12" className="ds-bg-grid absolute -inset-y-[10%] inset-x-0" />
        <div className="ds-bg-noise absolute inset-0" />
      </div>

      <CustomCursor />

      <Navbar />

      <main className="flex-grow container mx-auto px-4 py-8 flex flex-col items-center relative z-10">

        {/* =========================
          STATE: UPLOAD
          ========================= */}
        {appState === 'UPLOAD' && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className="w-full flex flex-col items-center mt-8 md:mt-12"
          >
            {/* Hero: copy + 3D visual side by side on desktop */}
            <div id="ds-hero" className="grid w-full max-w-6xl grid-cols-1 items-center gap-8 px-4 lg:grid-cols-2 lg:gap-4">
              <div data-hero-copy className="text-center lg:text-left">
                <p data-hero-fade className="inline-flex items-center gap-2 rounded-full border border-electric-blue/30 bg-cyan-accent/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-accent-deep">
                  <span className="ds-pulse-dot h-1.5 w-1.5 rounded-full bg-electric-blue" aria-hidden="true" />
                  AI-Powered Deepfake Detection
                </p>

                <h1 className="mt-6 text-4xl md:text-5xl lg:text-6xl font-black text-slate-900 tracking-tight leading-[1.05] mb-6">
                  <span className="motion-line-mask">
                    <span className="motion-line" data-hero-line>Can You Trust</span>
                  </span>{' '}
                  <span className="motion-line-mask">
                    <span
                      className="motion-line text-transparent bg-clip-text bg-gradient-to-r from-accent-deep via-cyan-accent to-violet-500"
                      data-hero-line
                    >
                      What You See?
                    </span>
                  </span>
                </h1>

                <p data-hero-fade className="text-lg md:text-xl text-slate-600 max-w-2xl mx-auto leading-relaxed lg:mx-0">
                  Analyze suspicious images and videos for potential
                  AI-generated or manipulated content before you trust,
                  share, or act on them.
                </p>

                <ul data-hero-fade className="mt-7 flex flex-wrap items-center justify-center gap-2.5 text-xs font-medium text-slate-700 lg:justify-start">
                  <li className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 shadow-sm">
                    <FileImage className="h-3.5 w-3.5 text-electric-blue" aria-hidden="true" />
                    Images
                  </li>
                  <li className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 shadow-sm">
                    <FileVideo className="h-3.5 w-3.5 text-electric-blue" aria-hidden="true" />
                    Videos
                  </li>
                  <li className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 shadow-sm">
                    <ShieldCheck className="h-3.5 w-3.5 text-safe" aria-hidden="true" />
                    Up to 100 MB
                  </li>
                  <li className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 shadow-sm text-slate-500">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Audio — temporarily unavailable
                  </li>
                </ul>
              </div>

              <HeroVisual />
            </div>

            {/* Scanner anchor — the live site links here as /#scanner */}
            <section id="scanner" data-reveal="fade-up" className="w-full scroll-mt-24" aria-label="Scanner">
              {!selectedFile ? (
                <UploadZone onFileSelect={handleFileSelect} />
              ) : (
                <FilePreview
                  file={selectedFile}
                  onRemove={handleRemoveFile}
                  onAnalyze={handleAnalyze}
                />
              )}
            </section>

            <StatsSection />
            <LiveStatusStrip />
            <HowItWorks />
            <WhatWeCheck />

            <p className="mt-16 mb-4 max-w-lg text-center text-xs leading-relaxed text-slate-500">
              DeepShield provides an automated risk assessment and
              should not be considered definitive proof of
              authenticity or manipulation.
            </p>
          </motion.div>
        )}

        {/* =========================
          STATE: ANALYZING
          ========================= */}
        {appState === 'ANALYZING' && (
          <AnalysisLoader
            mediaType={selectedFile?.type?.split('/')[0]}
            fileName={selectedFile?.name}
          />
        )}

        {/* =========================
          STATE: ERROR
          ========================= */}
        {appState === 'ERROR' && error && (
          <ErrorMessage
            message={error}
            onRetry={handleReset}
          />
        )}

        {/* =========================
          STATE: RESULTS
          ========================= */}
        {appState === 'RESULTS' && result && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="w-full max-w-4xl mx-auto mt-8 mb-16"
          >
            <div className="ds-card p-6 md:p-10">
              <div className="text-center mb-2">
                <h2 className="ds-eyebrow">
                  AI Manipulation Risk Assessment
                </h2>
              </div>

              {/* Main verdict + risk score */}
              <RiskMeter
                score={result.riskScore}
                level={result.riskLevel}
                prediction={result.prediction}
              />

              {/* Human-readable explanation */}
              <ResultSummary
                score={result.riskScore}
                prediction={result.prediction}
              />

              {/* How the score was computed (honest, single-number) */}
              <ExplanationPanel
                explanation={result.explanation}
                forensics={result.forensics}
              />
              {/* Per-provider outcome ledger (partial failure/multi-provider) */}
              <ProviderStatusStrip
                providers={result.providers}
              />

              {/* Security advice */}
              <SecurityRecommendation
                score={result.riskScore}
                recommendation={result.recommendation}
              />

              <div className="mt-8 grid grid-cols-1 gap-8">
                {/* Individual detection signals */}
                <AnalysisDetails
                  signals={result.signals}
                />

                {/* File and analysis metadata */}
                <MediaDetails
                  result={result}
                />
              </div>

              {/* Optional local Grad-CAM explanation. Images only: the local
                  model is a face classifier and has no video/audio path.
                  On this deployment the model is not installed, so the
                  panel renders as a locked state — never a fake heatmap. */}
              {result.mediaType === 'image' && selectedFile && (
                <VisualExplanation file={selectedFile} />
              )}

              <div className="mt-12 flex flex-col items-center gap-6">
                <button
                  onClick={handleReset}
                  className="ds-btn-ghost"
                >
                  <RefreshCcw className="h-4 w-4" aria-hidden="true" />
                  Analyze Another File
                </button>

                <p className="text-xs text-slate-500 text-center max-w-lg leading-relaxed">
                  DeepShield provides an automated risk assessment and
                  should not be considered definitive proof of
                  authenticity or manipulation.
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </main>

      <footer className="relative z-10 border-t border-slate-200/70 py-5">
        <p className="text-center text-xs text-slate-500">
          DeepShield — Verify Before You Trust. Automated risk assessment, not proof.
        </p>
      </footer>
    </div>
  );
}
