export interface AnalysisSignal {
  name: string;
  value: string;
  description: string;
}

// Per-provider outcome ledger. Present on multi-provider or partial-failure
// results; single-provider results may also carry a one-entry ledger.
export interface ProviderOutcome {
  provider: string;
  status: 'OK' | 'FAILED' | 'UNAVAILABLE';
  prediction?: string;
  riskScore?: number;
  message?: string;
}

// One detector's share of the final risk score, allocated proportionally to
// its evidence score so all points sum to riskScore (within rounding).
// kind "uncertainty" marks residual uncertainty (an authentic verdict with
// no manipulation evidence), which must never be presented as evidence.
export interface ExplanationContribution {
  name: string;
  value: string;
  score: number;
  points: number;
  kind?: 'evidence' | 'uncertainty';
}

export interface AnalysisExplanation {
  summary: string;
  reasons: string[];
  contributions: ExplanationContribution[];
  caveat?: string;
  // Residual uncertainty (0-100), present on authentic verdicts only.
  uncertainty?: number;
}

// Local Grad-CAM explanation from POST /explain. Deliberately separate from
// AnalysisResult: it describes the local model's own decision, never a
// provider verdict, and never feeds back into risk scores.
export interface VisualExplanation {
  modelId: string;
  modelSource: string;
  gradcamLayer: string;

  // The local model is a binary face classifier: FAKE vs REAL.
  localPrediction: 'FAKE' | 'REAL';

  // Probability of the predicted class from the model's own sigmoid. Raw and
  // uncalibrated — labelled as such in the UI.
  localConfidence: number;
  fakeProbability: number;

  // PNG data URIs. Both share the analysed image's frame.
  heatmap: string;
  overlay: string;

  imageWidth: number;
  imageHeight: number;
  overlayWidth: number;
  overlayHeight: number;

  processingTime: number;
  limitations: string[];
}

// Local file forensics from POST /analyze (images only). Computed on the
// server with Pillow + numpy — no provider, no extra cost. Evidence only:
// it never changes the risk score, verdict, or confidence.
export interface ForensicsExif {
  present: boolean;
  tags: Record<string, string>;
  gps_present: boolean;
}

export interface ForensicsElaHotspot {
  row: number;
  col: number;
  mean: number;
}

export interface ForensicsEla {
  mean: number;
  max: number;
  std: number;
  // 4x4 grid of per-block mean differences (0-255 scale).
  grid: number[][];
  grid_max: number;
  hotspot_threshold: number;
  hotspots: ForensicsElaHotspot[];
  // 'localized' = at least one block compresses very differently from the
  // rest (a hint of local editing/splicing, never proof). 'none' = even.
  signal: 'none' | 'localized';
  // Amplified ELA difference image (PNG data URI) or null.
  thumbnail: string | null;
}

export interface ImageForensics {
  available: boolean;
  // Short honest reason when available is false.
  reason?: string;
  format?: string;
  width?: number;
  height?: number;
  mode?: string;
  exif?: ForensicsExif;
  ela?: ForensicsEla;
  // Plain-language evidence lines, strictly true of what was measured.
  signals?: string[];
}

export interface AnalysisResult {
  riskScore: number;

  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';

  prediction: string;

  confidence: string;

  // Server-side processing time (backend `analysis_time`).
  analysisTime: number;

  // Full user-visible duration: from the moment the Analyze action starts
  // until the result state is committed, measured client-side. Includes
  // upload transit, backend wait, parsing, and state handling. The final
  // paint after the state commit is not part of this measurement.
  totalTime?: number;

  mediaType: string;

  signals: AnalysisSignal[];

  providers?: ProviderOutcome[];

  explanation?: AnalysisExplanation;

  // Local file forensics (images only). Absent for video/audio.
  forensics?: ImageForensics;

  recommendation: string;

  fileSize?: string;

  format?: string;

  duration?: number;
}
