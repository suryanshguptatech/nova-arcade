/** Arcade game card with a real gameplay screenshot, live high score and badge. */
import { Link } from 'react-router-dom';
import type { GameDefinition } from '../types/game';
import { CATEGORY_LABELS } from '../types/game';
import { usePlayerStore } from '../store/usePlayerStore';
import { IconFlame, IconPlay } from './Icons';
import { formatNumber } from '../engine/utils';

export const thumbFor = (id: string) => `/thumbs/${id}.jpg`;

export function GameCard({ def }: { def: GameDefinition }) {
  const best = usePlayerStore((s) => s.bestScores[def.id] ?? 0);

  return (
    <Link
      to={`/play/${def.id}`}
      className="group relative block overflow-hidden rounded-2xl border border-white/10 bg-panel transition hover:-translate-y-0.5 hover:border-white/30"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-black/40">
        <img
          src={thumbFor(def.id)}
          alt={`${def.title} gameplay`}
          width={390}
          height={844}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover brightness-125 saturate-125 transition duration-300 group-hover:scale-105"
          style={{ objectPosition: `${def.thumbFocus?.[0] ?? 50}% ${def.thumbFocus?.[1] ?? 45}%` }}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-panel to-transparent" />
        {def.badge && (
          <span
            className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${
              def.badge === 'NEW' ? 'bg-neon-lime text-void' : 'bg-neon-pink text-white'
            }`}
          >
            {def.badge}
          </span>
        )}
        <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white/80 backdrop-blur">
          {CATEGORY_LABELS[def.category]}
        </span>
        <span
          className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full text-void shadow-lg transition group-hover:scale-110"
          style={{ background: def.accent }}
          aria-hidden
        >
          <IconPlay size={17} />
        </span>
      </div>
      <div className="relative p-3 pt-1.5">
        <h3 className="line-clamp-2 font-display text-base leading-tight text-white">{def.title}</h3>
        <p className="mt-0.5 truncate text-[11px] text-white/50">{def.tagline}</p>
        <div className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-white/40">
          {best > 0 ? (
            <>
              <IconFlame size={11} className="text-neon-amber" /> Best {formatNumber(best)}
            </>
          ) : (
            'Not played yet'
          )}
        </div>
      </div>
    </Link>
  );
}
