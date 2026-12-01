import { describe, expect, it } from 'vitest';
import { getHeroCameraState } from './scrollProgress';

describe('getHeroCameraState', () => {
  it('starts close, facing the visitor, full idle spin at progress 0', () => {
    const s = getHeroCameraState(0);
    expect(s.z).toBeCloseTo(5.4, 5);
    expect(s.y).toBeCloseTo(0.1, 5);
    expect(s.rotY).toBeCloseTo(0, 5);
    expect(s.lift).toBeCloseTo(0, 5);
    expect(s.idleWeight).toBeCloseTo(1, 5);
  });

  it('ends pulled back, turned away, lifted, idle spin handed over at progress 1', () => {
    const s = getHeroCameraState(1);
    expect(s.z).toBeCloseTo(7.0, 5);
    expect(s.y).toBeCloseTo(0.35, 5);
    expect(s.rotY).toBeCloseTo(-0.85, 5);
    expect(s.lift).toBeCloseTo(0.35, 5);
    expect(s.idleWeight).toBeCloseTo(0, 5);
  });

  it('interpolates with smoothstep at the midpoint', () => {
    // smoothstep(0.5) = 0.5, so every channel sits halfway.
    const s = getHeroCameraState(0.5);
    expect(s.z).toBeCloseTo(6.2, 5);
    expect(s.rotY).toBeCloseTo(-0.425, 5);
    expect(s.idleWeight).toBeCloseTo(0.5, 5);
  });

  it('clamps out-of-range progress', () => {
    expect(getHeroCameraState(-2).z).toBeCloseTo(5.4, 5);
    expect(getHeroCameraState(99).z).toBeCloseTo(7.0, 5);
  });
});
