/**
 * DevSignature — the footer credit line plus a small "About the Dev" badge
 * with portfolio, GitHub, LinkedIn and email links.
 */
import { useEffect, useRef, useState } from 'react';
import { DEVELOPER } from '../developer';
import { IconGithub, IconGlobe, IconLinkedin, IconMail } from './Icons';

const links = [
  { label: 'Portfolio', href: DEVELOPER.portfolio, Icon: IconGlobe, color: '#00e5ff' },
  { label: 'GitHub', href: DEVELOPER.github, Icon: IconGithub, color: '#e2e8f0' },
  { label: 'LinkedIn', href: DEVELOPER.linkedin, Icon: IconLinkedin, color: '#7dd3fc' },
  { label: 'Email', href: `mailto:${DEVELOPER.email}`, Icon: IconMail, color: '#ffb020' },
];

export function DevSignature() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Close on Escape or when tapping anywhere outside the badge.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative flex flex-col items-center gap-2">
      {open && (
        <div
          role="dialog"
          aria-label="About the developer"
          className="absolute bottom-full z-40 mb-2 w-[min(20rem,calc(100vw-2.5rem))] animate-[pop_.25s_ease-out] overflow-hidden rounded-2xl border border-neon-cyan/30 bg-panel/95 p-4 text-left shadow-[0_12px_40px_rgba(0,0,0,.6)] backdrop-blur"
        >
          <div className="flex items-center gap-3">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-neon-cyan/10 font-display text-lg"
              style={{ color: '#00ffcc' }}
              aria-hidden
            >
              SG
            </span>
            <div className="min-w-0">
              <div className="font-display text-base leading-tight text-white">{DEVELOPER.displayName}</div>
              <div className="truncate text-xs text-neon-cyan/80">Software Engineer · Game Developer</div>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-white/55">
            12 Canvas games, one engine, zero assets. <span className="italic text-white/75">{DEVELOPER.tagline}</span>
          </p>
          <ul className="mt-3 space-y-1.5">
            {links.map(({ label, href, Icon, color }) => (
              <li key={label}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-white/75 transition hover:bg-white/5 hover:text-white"
                >
                  <Icon size={16} style={{ color }} className="shrink-0" />
                  <span className="w-16 shrink-0">{label}</span>
                  <span className="break-all text-white/40">{href.replace(/^mailto:/, '').replace(/^https?:\/\/(www\.)?/, '')}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-center text-xs text-white/35">
        Handcrafted with pure Code &amp; Canvas by{' '}
        <span className="font-bold text-white/60">{DEVELOPER.displayName}</span> © {DEVELOPER.year}
      </p>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="rounded-full border border-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-white/45 transition hover:border-neon-cyan/50 hover:text-neon-cyan"
      >
        About the Dev
      </button>
    </div>
  );
}
