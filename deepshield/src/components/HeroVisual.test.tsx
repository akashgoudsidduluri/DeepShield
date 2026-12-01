import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HeroVisual } from './HeroVisual';

/**
 * jsdom has no WebGL, so HeroVisual must render the static poster —
 * never a blank canvas — with the example card's real numbers intact.
 */
describe('HeroVisual', () => {
  it('renders the static shield poster without WebGL', () => {
    render(<HeroVisual />);
    expect(
      screen.getByRole('img', { name: /Shield with a risk gauge at 13\.4 percent/i }),
    ).toBeInTheDocument();
  });

  it('keeps the example result card with the real measured numbers', () => {
    render(<HeroVisual />);
    expect(screen.getByText(/LIKELY AUTHENTIC · Risk/i)).toBeInTheDocument();
    expect(screen.getByText('13.4')).toBeInTheDocument();
    expect(screen.getByText(/measured live in 0\.69s/i)).toBeInTheDocument();
    expect(screen.getByText('LOW')).toBeInTheDocument();
  });

  it('shows no pause button when the canvas is not rendered', () => {
    render(<HeroVisual />);
    expect(
      screen.queryByRole('button', { name: /Pause motion|Resume motion/i }),
    ).not.toBeInTheDocument();
  });
});
