import { describe, expect, it } from 'vitest';
import { initMotion } from './motionSystem';

describe('initMotion', () => {
  it('is a no-op in the test environment: no classes, no errors, cleanup is safe', () => {
    const root = document.createElement('div');
    root.innerHTML =
      '<h1><span data-hero-line>Can You Trust</span></h1>' +
      '<section data-reveal-group><article data-reveal-item>card</article></section>';
    document.body.appendChild(root);

    let cleanup: (() => void) | undefined;
    expect(() => {
      cleanup = initMotion(root);
    }).not.toThrow();
    expect(typeof cleanup).toBe('function');
    expect(document.documentElement.classList.contains('has-motion')).toBe(false);
    expect(() => cleanup?.()).not.toThrow();

    document.body.removeChild(root);
  });
});
