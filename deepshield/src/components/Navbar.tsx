import { Shield, ShieldCheck } from 'lucide-react';

export function Navbar() {
  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <a href="/" className="flex items-center gap-2.5" aria-label="DeepShield home">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-accent to-accent-glow shadow-[0_4px_16px_rgba(6,182,212,0.45)]">
              <Shield className="h-5 w-5 text-navy-900" aria-hidden="true" />
            </span>
            <span className="text-xl font-extrabold tracking-tight text-slate-900">
              Deep<span className="text-accent-deep">Shield</span>
            </span>
          </a>
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-cyan-accent/10 text-accent-deep border border-electric-blue/25">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              AI-Powered Security
            </span>
          </div>
        </div>
      </div>
      <div className="h-px bg-gradient-to-r from-transparent via-cyan-accent/50 to-transparent" aria-hidden="true" />
    </header>
  );
}
