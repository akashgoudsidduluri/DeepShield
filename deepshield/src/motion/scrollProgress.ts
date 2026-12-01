/**
 * Shared mutable motion state between the GSAP scroll system (which owns
 * the single scroll source) and the R3F hero scene (which reads it inside
 * its frame loop with damping — never in a scroll handler).
 *
 * `hero` is 0 at the top of the hero and 1 once the user has scrolled
 * into the scanner section. `gauge` is the example-result ring fill,
 * 0 → 0.134 (13.4% risk), driven by the hero assembly timeline.
 * `paused` is set by the hero's Pause motion button.
 */

export const heroScroll = { value: 0 };
export const heroGauge = { value: 0 };

export interface HeroCameraState {
  /** Camera distance from the shield. */
  z: number;
  /** Camera height. */
  y: number;
  /** Shield group rotation around Y (radians). */
  rotY: number;
  /** Shield group lift. */
  lift: number;
  /** Idle auto-rotation weight: 1 at the top, 0 once scrolled. */
  idleWeight: number;
}

/**
 * Keyframes table for the hero scroll story (threejs-scroll: write the
 * story as keyframes first, code follows the table).
 *
 * progress 0.00 — hero at rest: camera close, shield facing the visitor.
 * progress 1.00 — scanner reached: camera pulled back, shield turned
 *   away ~49°, lifted, idle spin fully handed over to the scroll.
 */
export function getHeroCameraState(progress: number): HeroCameraState {
  const p = Math.min(1, Math.max(0, progress));
  const ease = p * p * (3 - 2 * p); // smoothstep between keyframes
  return {
    z: 5.4 + ease * 1.6,
    y: 0.1 + ease * 0.25,
    rotY: ease * -0.85,
    lift: ease * 0.35,
    idleWeight: 1 - ease,
  };
}
