import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatsSection } from './StatsSection';
import { LiveStatusStrip } from './LiveStatusStrip';
import { HowItWorks } from './HowItWorks';
import { WhatWeCheck } from './WhatWeCheck';
import { HeroVisual } from './HeroVisual';

describe('Homepage stats use only verified numbers', () => {
  it('shows the measured verdict time, free-tier allowance, formats and zero-call forensics', () => {
    render(<StatsSection />);
    expect(screen.getByText('0.69–1.45s')).toBeInTheDocument();
    expect(screen.getByText('Image verdict, measured live')).toBeInTheDocument();
    expect(screen.getByText('Free detection requests / month')).toBeInTheDocument();
    expect(screen.getByText('Media formats accepted')).toBeInTheDocument();
    expect(screen.getByText('External calls for local forensics')).toBeInTheDocument();
    // No invented totals anywhere on the section.
    expect(screen.queryByText(/10,000\+/)).not.toBeInTheDocument();
    expect(screen.queryByText(/99%/)).not.toBeInTheDocument();
  });
});

describe('Homepage live status is honest per format', () => {
  it('marks images and video live, audio paused and Grad-CAM locked', () => {
    render(<LiveStatusStrip />);
    expect(screen.getByText('Images')).toBeInTheDocument();
    expect(screen.getByText('Video')).toBeInTheDocument();
    expect(screen.getByText('Audio')).toBeInTheDocument();
    expect(screen.getByText('Grad-CAM heatmaps')).toBeInTheDocument();
    expect(screen.getAllByText('Live').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Paused')).toBeInTheDocument();
    expect(screen.getByText('Locked')).toBeInTheDocument();
    expect(
      screen.getByText(/Reality Defender free plan blocks audio uploads/)
    ).toBeInTheDocument();
  });
});

describe('How it works and what we check', () => {
  it('renders the three steps', () => {
    render(<HowItWorks />);
    expect(screen.getByText('Upload the file')).toBeInTheDocument();
    expect(screen.getByText('Routed to the right detector')).toBeInTheDocument();
    expect(screen.getByText('One verdict + the evidence')).toBeInTheDocument();
  });

  it('renders the three checks with honest statuses', () => {
    render(<WhatWeCheck />);
    expect(screen.getByText('BitMind — image & video')).toBeInTheDocument();
    expect(screen.getByText('Reality Defender — audio')).toBeInTheDocument();
    expect(screen.getByText('Local forensics — every image')).toBeInTheDocument();
    expect(screen.getByText(/never a fake heatmap/)).toBeInTheDocument();
  });
});

describe('Hero visual', () => {
  it('renders the example result card with the real measured numbers', () => {
    render(<HeroVisual />);
    // The risk number is its own element so the hero timeline can count
    // it up to 13.4; assert the two parts separately.
    expect(screen.getByText(/LIKELY AUTHENTIC · Risk/)).toBeInTheDocument();
    expect(screen.getByText('13.4')).toBeInTheDocument();
    expect(
      screen.getByText(/Example result — test photo, measured live in 0.69s/)
    ).toBeInTheDocument();
  });
});
