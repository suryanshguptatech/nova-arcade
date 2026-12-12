/** Vector mascot avatars — drawn with SVG so they look identical on every device. */
import type { ReactElement, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const box = ({ size = 32, ...rest }: P) => ({
  width: size,
  height: size,
  viewBox: '0 0 64 64',
  ...rest,
});

const designs: Record<string, (p: P) => ReactElement> = {
  rocket: (p) => (
    <svg {...box(p)}>
      <circle cx="32" cy="32" r="30" fill="#0f2733" stroke="#00e5ff" strokeWidth="2" />
      <path d="M32 10c7 6 10 15 10 24l-5 6H27l-5-6c0-9 3-18 10-24z" fill="#f1f5f9" />
      <circle cx="32" cy="28" r="5.5" fill="#00e5ff" stroke="#0891b2" strokeWidth="1.5" />
      <path d="M22 36l-6 8 8-1M42 36l6 8-8-1" fill="#ff2d95" />
      <path d="M27 41h10l-2 5H29z" fill="#94a3b8" />
      <path d="M30 47c0 5 1 8 2 10 1-2 2-5 2-10z" fill="#ffb020" />
      <path d="M31.3 47c0 3 .5 5 .7 6 .3-1 .7-3 .7-6z" fill="#fff7d6" />
    </svg>
  ),
  ufo: (p) => (
    <svg {...box(p)}>
      <circle cx="32" cy="32" r="30" fill="#1a1033" stroke="#a855f7" strokeWidth="2" />
      <ellipse cx="32" cy="36" rx="22" ry="9" fill="#a3a3a3" />
      <path d="M18 33c0-10 6-17 14-17s14 7 14 17z" fill="#67e8f9" opacity="0.85" />
      <circle cx="32" cy="26" r="6" fill="#3b0764" />
      <circle cx="30" cy="25" r="1.5" fill="#a3ff12" />
      <circle cx="34" cy="25" r="1.5" fill="#a3ff12" />
      <circle cx="16" cy="37" r="2" fill="#a3ff12" />
      <circle cx="26" cy="41" r="2" fill="#ff2d95" />
      <circle cx="38" cy="41" r="2" fill="#a3ff12" />
      <circle cx="48" cy="37" r="2" fill="#ff2d95" />
    </svg>
  ),
  robot: (p) => (
    <svg {...box(p)}>
      <circle cx="32" cy="32" r="30" fill="#0f1b2d" stroke="#00e5ff" strokeWidth="2" />
      <rect x="17" y="20" width="30" height="26" rx="7" fill="#cbd5e1" />
      <rect x="22" y="26" width="20" height="11" rx="4" fill="#0f172a" />
      <circle cx="28" cy="31.5" r="2.6" fill="#00e5ff" />
      <circle cx="36" cy="31.5" r="2.6" fill="#00e5ff" />
      <rect x="27" y="40" width="10" height="2.5" rx="1.25" fill="#64748b" />
      <path d="M32 20v-6" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="12" r="3" fill="#ff2d95" />
      <circle cx="14" cy="32" r="3" fill="#94a3b8" />
      <circle cx="50" cy="32" r="3" fill="#94a3b8" />
    </svg>
  ),
  ghost: (p) => (
    <svg {...box(p)}>
      <circle cx="32" cy="32" r="30" fill="#15152e" stroke="#e2e8f0" strokeWidth="2" />
      <path d="M18 52V30c0-9 6-15 14-15s14 6 14 15v22l-4.7-4-4.6 4-4.7-4-4.7 4-4.6-4z" fill="#f1f5f9" />
      <ellipse cx="26.5" cy="31" rx="3.2" ry="4.2" fill="#1e1b4b" />
      <ellipse cx="37.5" cy="31" rx="3.2" ry="4.2" fill="#1e1b4b" />
      <path d="M29 40c2-2 4-2 6 0" stroke="#64748b" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="22" cy="38" r="2.5" fill="#fda4af" opacity="0.7" />
      <circle cx="42" cy="38" r="2.5" fill="#fda4af" opacity="0.7" />
    </svg>
  ),
  diamond: (p) => (
    <svg {...box(p)}>
      <circle cx="32" cy="32" r="30" fill="#160f2e" stroke="#c084fc" strokeWidth="2" />
      <path d="M20 18h24l10 13-22 18-22-18z" fill="#c084fc" stroke="#4c1d95" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M10 31h44M20 18l7 13 5 18 5-18 7-13M27 31h10" fill="none" stroke="#f3e8ff" strokeWidth="1.4" opacity="0.8" />
      <path d="M23 24l3 3" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
  ninja: (p) => (
    <svg {...box(p)}>
      <circle cx="32" cy="32" r="30" fill="#111827" stroke="#f43f5e" strokeWidth="2" />
      <circle cx="32" cy="33" r="17" fill="#e4b896" />
      <path d="M15 30c0-11 7-18 17-18s17 7 17 18l-5 3H20z" fill="#1f2937" />
      <path d="M20 30h24l-2 6H22z" fill="#111827" />
      <path d="M44 22l10-6-6 9M48 27l9 1-7 4" fill="#f43f5e" />
      <ellipse cx="26" cy="33.5" rx="2.2" ry="1.6" fill="#0b1220" />
      <ellipse cx="38" cy="33.5" rx="2.2" ry="1.6" fill="#0b1220" />
    </svg>
  ),
  cat: (p) => (
    <svg {...box(p)}>
      <circle cx="32" cy="32" r="30" fill="#2a1a06" stroke="#ffb020" strokeWidth="2" />
      <path d="M17 24l3-12 10 8M47 24l-3-12-10 8" fill="#fb923c" />
      <path d="M19 20l1.5-5 4.5 3.5M45 20l-1.5-5-4.5 3.5" fill="#ff2d95" />
      <circle cx="32" cy="36" r="18" fill="#fb923c" />
      <ellipse cx="25" cy="34" rx="2.4" ry="3.4" fill="#1f2937" />
      <ellipse cx="39" cy="34" rx="2.4" ry="3.4" fill="#1f2937" />
      <path d="M30 41l2 2 2-2z" fill="#ff2d95" />
      <path d="M32 43v4M26 43l-8-2M26 46l-8 1M38 43l8-2M38 46l8 1" stroke="#7c2d12" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  ),
  alien: (p) => (
    <svg {...box(p)}>
      <circle cx="32" cy="32" r="30" fill="#0b2a12" stroke="#a3ff12" strokeWidth="2" />
      <path d="M32 12c12 0 18 9 18 18 0 10-9 22-18 22S14 40 14 30c0-9 6-18 18-18z" fill="#86efac" />
      <ellipse cx="25" cy="33" rx="4" ry="6" transform="rotate(18 25 33)" fill="#052e16" />
      <ellipse cx="39" cy="33" rx="4" ry="6" transform="rotate(-18 39 33)" fill="#052e16" />
      <path d="M27 45c3 2 7 2 10 0" stroke="#14532d" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  ),
  skull: (p) => (
    <svg {...box(p)}>
      <circle cx="32" cy="32" r="30" fill="#1c1917" stroke="#e7e5e4" strokeWidth="2" />
      <path d="M32 12c11 0 18 8 18 18 0 6-3 10-6 12v8H20v-8c-3-2-6-6-6-12 0-10 7-18 18-18z" fill="#f5f5f4" />
      <ellipse cx="25" cy="32" rx="5" ry="6" fill="#0c0a09" />
      <ellipse cx="39" cy="32" rx="5" ry="6" fill="#0c0a09" />
      <path d="M32 39l-3 5h6z" fill="#0c0a09" />
      <path d="M25 46v4M29 46v4M35 46v4M39 46v4" stroke="#78716c" strokeWidth="1.6" />
      <circle cx="24" cy="31" r="1.4" fill="#ff2d95" />
      <circle cx="38" cy="31" r="1.4" fill="#ff2d95" />
    </svg>
  ),
};

export const AVATAR_IDS = Object.keys(designs);

export function Avatar({ id, size = 32, className }: { id: string; size?: number; className?: string }) {
  const draw = designs[id] ?? designs.rocket;
  return draw({ size, className });
}
