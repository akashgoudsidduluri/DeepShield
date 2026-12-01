import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ExplanationPanel } from './ExplanationPanel';
import type { AnalysisExplanation } from '../types/analysis';

const FULL: AnalysisExplanation = {
  summary: 'The BitMind detector flagged this image as AI-generated with 88.4% risk.',
  reasons: [
    'BitMind classified the file as AI-generated at 88.4% confidence.',
    'Largest contributor: AI Generation Detection (+88.4 of the risk score).',
  ],
  contributions: [
    { name: 'AI Generation Detection', value: 'AI-generated', score: 88.4, points: 88.4 },
    { name: 'Spectrogram Evidence', value: 'ANOMALOUS', score: 41.0, points: 0.1 },
  ],
  caveat: 'This verdict rests on a single detector output, so treat scores near the 30-70% band as inconclusive.',
};

describe('ExplanationPanel', () => {
  it('renders nothing when no explanation is provided', () => {
    const { container } = render(<ExplanationPanel />);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when explanation is undefined', () => {
    const { container } = render(<ExplanationPanel explanation={undefined} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders the summary text', () => {
    render(<ExplanationPanel explanation={FULL} />);

    expect(
      screen.getByText('The BitMind detector flagged this image as AI-generated with 88.4% risk.')
    ).toBeInTheDocument();
  });

  it('renders every reason in the Decision Rationale list', () => {
    render(<ExplanationPanel explanation={FULL} />);

    expect(screen.getByText('Decision Rationale')).toBeInTheDocument();
    for (const reason of FULL.reasons) {
      expect(screen.getByText(reason)).toBeInTheDocument();
    }
  });

  it('renders each contribution with its score and point allocation', () => {
    render(<ExplanationPanel explanation={FULL} />);

    expect(screen.getByText('Score Composition')).toBeInTheDocument();
    expect(screen.getByText('AI Generation Detection')).toBeInTheDocument();
    expect(screen.getByText('Spectrogram Evidence')).toBeInTheDocument();
    expect(screen.getByText('88.4% → +88.4')).toBeInTheDocument();
    expect(screen.getByText('41.0% → +0.1')).toBeInTheDocument();
  });

  it('labels the breakdown as evidence allocation, not causal proof', () => {
    render(<ExplanationPanel explanation={FULL} />);

    expect(
      screen.getByText(/proportional to each signal's evidence strength/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/evidence contributions, not definitive causal explanations/i)
    ).toBeInTheDocument();
  });

  it('renders the caveat inside a visible callout', () => {
    render(<ExplanationPanel explanation={FULL} />);

    expect(screen.getByText(FULL.caveat as string)).toBeInTheDocument();
  });

  it('omits the Rationale and Composition sections when arrays are empty', () => {
    render(
      <ExplanationPanel
        explanation={{
          summary: 'Only a summary was available.',
          reasons: [],
          contributions: [],
        }}
      />
    );

    expect(screen.getByText('Only a summary was available.')).toBeInTheDocument();
    expect(screen.queryByText('Decision Rationale')).not.toBeInTheDocument();
    expect(screen.queryByText('Score Composition')).not.toBeInTheDocument();
    expect(screen.queryByText(/evidence contributions/i)).not.toBeInTheDocument();
  });

  it('omits the caveat callout when no caveat is present', () => {
    render(
      <ExplanationPanel
        explanation={{
          summary: 'No caveats here.',
          reasons: ['A single reason.'],
          contributions: [
            { name: 'Signal', value: 'v', score: 10, points: 10 },
          ],
        }}
      />
    );

    expect(screen.queryByText(/treated as inconclusive/i)).not.toBeInTheDocument();
    expect(screen.getByText('A single reason.')).toBeInTheDocument();
  });
});

const FORENSICS = {
  available: true,
  format: 'JPEG',
  width: 800,
  height: 600,
  mode: 'RGB',
  exif: {
    present: true,
    tags: { Make: 'TestCamera', Model: 'TC-100', Software: 'TestSoft 1.0' },
    gps_present: false,
  },
  ela: {
    mean: 2.35,
    max: 34.67,
    std: 2.5,
    grid: [
      [2.5, 2.4, 4.0, 3.0],
      [1.6, 1.0, 5.0, 3.2],
      [2.2, 1.8, 0.8, 1.4],
      [2.5, 2.0, 1.7, 2.6],
    ],
    grid_max: 5.0,
    hotspot_threshold: 4.45,
    hotspots: [{ row: 1, col: 2, mean: 5.0 }],
    signal: 'localized' as const,
    thumbnail: 'data:image/png;base64,iVBORw0KGgo=',
  },
  signals: [
    'JPEG image, 800 × 600 pixels.',
    'Region(s) at row 2, column 3 compress very differently from the rest of the image — a hint of inconsistent compression (local editing or splicing), not proof of fakery.',
  ],
};

describe('ExplanationPanel local forensics', () => {
  it('renders nothing extra when forensics is undefined', () => {
    render(<ExplanationPanel explanation={FULL} />);

    expect(screen.queryByText('Local file forensics')).not.toBeInTheDocument();
  });

  it('renders EXIF tags, ELA stats, thumbnail and hotspot grid', () => {
    render(<ExplanationPanel explanation={FULL} forensics={FORENSICS} />);

    expect(screen.getByText('Local file forensics')).toBeInTheDocument();
    expect(screen.getByText('TestCamera')).toBeInTheDocument();
    expect(screen.getByText('TC-100')).toBeInTheDocument();
    expect(screen.getByText(/Average pixel difference/)).toBeInTheDocument();
    expect(screen.getByText('JPEG image, 800 × 600 pixels.')).toBeInTheDocument();

    const thumbnail = screen.getByAltText(/Error-level analysis/);
    expect(thumbnail).toHaveAttribute('src', 'data:image/png;base64,iVBORw0KGgo=');

    // Hotspot cell (row 2, col 3, mean 5.0) is highlighted amber.
    const hotspot = screen.getByTitle(/Row 2, column 3 — mean 5.0 \(hotspot\)/);
    expect(hotspot).toHaveClass('bg-amber-200');

    expect(
      screen.getByText(/Computed locally on this server/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/does not change the risk score or verdict/)
    ).toBeInTheDocument();
  });

  it('shows the honest unavailable reason when forensics failed', () => {
    render(
      <ExplanationPanel
        explanation={FULL}
        forensics={{
          available: false,
          reason: 'Local forensics could not read this file (unsupported or damaged image).',
        }}
      />
    );

    expect(screen.getByText('Local file forensics')).toBeInTheDocument();
    expect(
      screen.getByText(/Local forensics unavailable:/)
    ).toBeInTheDocument();
    expect(screen.queryByText('Error-level analysis')).not.toBeInTheDocument();
  });

  it('reports absent EXIF neutrally instead of inventing metadata', () => {
    render(
      <ExplanationPanel
        explanation={FULL}
        forensics={{
          ...FORENSICS,
          exif: { present: false, tags: {}, gps_present: false },
          signals: [
            'No EXIF metadata found in this file. That is common for AI-generated images and for images whose metadata was stripped, and on its own it proves nothing.',
          ],
        }}
      />
    );

    expect(screen.queryByText('File metadata (EXIF)')).not.toBeInTheDocument();
    expect(screen.getByText(/No EXIF metadata found/)).toBeInTheDocument();
  });
});
