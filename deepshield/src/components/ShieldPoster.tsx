/**
 * Static poster: the same shield + gauge at 13.4%, no WebGL needed.
 * Kept in its own module (no three.js import) so the lazy-loaded 3D
 * scene stays in a separate chunk and never blocks first paint.
 */
export function ShieldPoster() {
  return (
    <div
      className="relative flex h-[340px] w-full items-center justify-center sm:h-[400px]"
      role="img"
      aria-label="Shield with a risk gauge at 13.4 percent"
    >
      <svg viewBox="0 0 400 400" className="h-full w-full max-w-[420px]" aria-hidden="true">
        <defs>
          <linearGradient id="shield-fill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0891b2" />
            <stop offset="100%" stopColor="#0e7490" />
          </linearGradient>
        </defs>
        <circle cx="200" cy="200" r="150" fill="none" stroke="#94a3b8" strokeOpacity="0.35" strokeWidth="5" />
        <circle
          cx="200"
          cy="200"
          r="150"
          fill="none"
          stroke="#059669"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray="126.3 816.2"
          transform="rotate(-90 200 200)"
        />
        <circle cx="200" cy="200" r="118" fill="#06b6d4" opacity="0.08" />
        <path
          d="M200 96 L292 96 C292 172 256 240 200 300 C144 240 108 172 108 96 Z"
          fill="url(#shield-fill)"
        />
        <path
          d="M158 200 L188 232 L254 156"
          fill="none"
          stroke="#ffffff"
          strokeWidth="17"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
