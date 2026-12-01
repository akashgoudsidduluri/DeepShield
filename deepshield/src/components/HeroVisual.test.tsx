import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { HeroVisual } from './HeroVisual';

/**
 * The hero visual is a dependency-free 2D canvas instrument (wireframe
 * icosahedron + measurement ring + scan sweep). In jsdom the canvas has
 * no 2D context, so drawing is a no-op — but the canvas element, the
 * example card's real numbers, and the Pause motion button must render.
 */
describe('HeroVisual', () => {
  it('renders the canvas instrument', () => {
    render(<HeroVisual />);
    expect(screen.getByTestId('hero-instrument')).toBeInTheDocument();
  });

  it('keeps the example result card with the real measured numbers', () => {
    render(<HeroVisual />);
    expect(screen.getByText(/LIKELY AUTHENTIC · Risk/i)).toBeInTheDocument();
    expect(screen.getByText('13.4')).toBeInTheDocument();
    expect(screen.getByText(/measured live in 0\.69s/i)).toBeInTheDocument();
    expect(screen.getByText('LOW')).toBeInTheDocument();
  });

  it('always shows the Pause motion button and toggles it', () => {
    render(<HeroVisual />);
    const button = screen.getByRole('button', { name: /Pause motion/i });
    expect(button).toBeInTheDocument();
    fireEvent.click(button);
    expect(
      screen.getByRole('button', { name: /Resume motion/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Resume motion/i }));
    expect(
      screen.getByRole('button', { name: /Pause motion/i }),
    ).toBeInTheDocument();
  });
});
