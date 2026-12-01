/**
 * Custom cursor follower (cinematic-gsap-lenis-motion-system).
 *
 * A small dot that grows over interactive elements and shows their
 * action label. Desktop fine-pointer only: CSS hides it on coarse
 * pointers and reduced motion, and the motion system never initialises
 * it there. It never receives pointer events.
 */
export function CustomCursor() {
  return (
    <div
      data-cursor
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[9999] flex items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold tracking-wide text-white mix-blend-difference"
      style={{ width: 12, height: 12, transform: 'translate3d(-50%, -50%, 0)' }}
    >
      <span data-cursor-label className="whitespace-nowrap px-1" />
    </div>
  );
}
