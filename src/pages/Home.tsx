/** Arcade homepage — trending carousel, category filters, responsive grid, leaderboards. */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { GAMES, gamesByCategory } from '../engine/registry';
import { CATEGORY_LABELS, type GameCategory, type GameDefinition } from '../types/game';
import { GameCard, thumbFor } from '../components/GameCard';
import { StatBar } from '../components/StatBar';
import { Leaderboard } from '../components/Leaderboard';
import { DevSignature } from '../components/DevSignature';
import { IconFlame, IconPlay } from '../components/Icons';
import { usePlayerStore } from '../store/usePlayerStore';

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="32" r="30" fill="#0f2733" stroke="#00e5ff" strokeWidth="2.5" />
      <path d="M32 10c7 6 10 15 10 24l-5 6H27l-5-6c0-9 3-18 10-24z" fill="#f1f5f9" />
      <circle cx="32" cy="28" r="5.5" fill="#00e5ff" stroke="#0891b2" strokeWidth="1.5" />
      <path d="M22 36l-6 8 8-1M42 36l6 8-8-1" fill="#ff2d95" />
      <path d="M30 47c0 5 1 8 2 10 1-2 2-5 2-10z" fill="#ffb020" />
    </svg>
  );
}

function HeroCard({ def }: { def: GameDefinition }) {
  const best = usePlayerStore((s) => s.bestScores[def.id] ?? 0);
  return (
    <Link
      to={`/play/${def.id}`}
      className="group relative block aspect-[4/5] w-[78vw] max-w-[320px] shrink-0 snap-center overflow-hidden rounded-3xl border border-white/10 bg-panel transition hover:border-white/30 min-[380px]:w-[72vw]"
      style={{ scrollSnapAlign: 'center' }}
    >
      <img
        src={thumbFor(def.id)}
        alt={`${def.title} gameplay`}
        width={390}
        height={844}
        loading={def.id === GAMES.find((g) => g.trending)?.id ? 'eager' : 'lazy'}
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover brightness-110 saturate-125 transition duration-500 group-hover:scale-105"
        style={{ objectPosition: `${def.thumbFocus?.[0] ?? 50}% ${def.thumbFocus?.[1] ?? 40}%` }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-void via-void/55 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4">
        <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.25em] text-white/60">
          <IconFlame size={12} />
          {CATEGORY_LABELS[def.category]}
        </div>
        <h2 className="mt-1 font-display text-3xl leading-none" style={{ color: def.accent, textShadow: `0 2px 18px rgba(0,0,0,.8)` }}>
          {def.title}
        </h2>
        <p className="mt-1 line-clamp-1 text-xs text-white/75">{def.tagline}</p>
        <div className="mt-3 flex items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-black uppercase tracking-wider text-void transition group-hover:brightness-110"
            style={{ background: def.accent }}
          >
            <IconPlay size={13} /> Play now
          </span>
          <span className="hidden whitespace-nowrap text-xs font-bold text-white/55 min-[380px]:inline">
            {best > 0 ? `Best ${best.toLocaleString()}` : 'New for you'}
          </span>
        </div>
      </div>
    </Link>
  );
}

export function Home() {
  const [cat, setCat] = useState<'all' | GameCategory>('all');
  const streak = usePlayerStore((s) => s.streak.count);
  const cats = useMemo(() => {
    const present = new Set(GAMES.map((g) => g.category));
    return (Object.keys(CATEGORY_LABELS) as GameCategory[]).filter((c) => present.has(c));
  }, []);
  const games = useMemo(() => gamesByCategory(cat), [cat]);
  const trending = GAMES.filter((g) => g.trending).slice(0, 6);
  const fresh = GAMES.filter((g) => g.badge === 'NEW');

  return (
    <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col pb-10">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/5 bg-void/80 px-4 py-3 backdrop-blur">
        <Link to="/" className="flex items-center gap-2">
          <Logo />
          <span className="hidden font-display text-xl tracking-tight min-[376px]:inline">
            NOVA<span className="text-neon-cyan">ARCADE</span>
          </span>
        </Link>
        <StatBar />
      </header>

      <div className="px-4">
        <section className="mt-5 flex items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl leading-tight sm:text-4xl">
              Every genre.
              <br />
              <span className="text-neon-cyan">Zero loading.</span>
            </h1>
            <p className="mt-2 max-w-md text-sm text-white/50">
              {GAMES.length} handcrafted games — arcade, puzzle, sports, shooters and classics. Earn coins in every
              run and spend them on skins.
            </p>
          </div>
          {streak > 0 && (
            <div className="hidden shrink-0 rounded-2xl border border-neon-amber/30 bg-neon-amber/10 px-4 py-3 text-center sm:block">
              <IconFlame size={22} className="mx-auto text-neon-amber" />
              <div className="mt-1 text-xs font-black uppercase tracking-widest text-neon-amber">{streak} day streak</div>
            </div>
          )}
        </section>

        {/* Trending carousel */}
        <section className="mt-5">
          <h2 className="mb-3 flex items-center gap-2 font-display text-sm uppercase tracking-widest text-white/70">
            <IconFlame size={15} className="text-neon-pink" /> Trending now
          </h2>
          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: 'none' }}>
            {trending.map((g) => (
              <HeroCard key={g.id} def={g} />
            ))}
          </div>
        </section>

        {/* New games */}
        {fresh.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-3 font-display text-sm uppercase tracking-widest text-white/70">
              <span className="mr-2 rounded-full bg-neon-lime px-2 py-0.5 text-[10px] text-void">New</span>
              Just landed
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {fresh.map((g) => (
                <GameCard key={g.id} def={g} />
              ))}
            </div>
          </section>
        )}

        {/* Category filters */}
        <nav className="mt-8 flex gap-2 overflow-x-auto pb-1 [::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: 'none' }} aria-label="Game categories">
          {(['all', ...cats] as ('all' | GameCategory)[]).map((f) => (
            <button
              key={f}
              onClick={() => setCat(f)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-black uppercase tracking-wider transition ${
                cat === f ? 'bg-neon-cyan text-void' : 'border border-white/10 bg-white/5 text-white/60 hover:bg-white/10'
              }`}
            >
              {f === 'all' ? `All games (${GAMES.length})` : CATEGORY_LABELS[f]}
            </button>
          ))}
        </nav>

        {/* Grid */}
        <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {games.map((g) => (
            <GameCard key={g.id} def={g} />
          ))}
        </section>

        {/* Leaderboards */}
        <section className="mt-10 grid gap-4 md:grid-cols-2">
          {GAMES.slice(0, 6).map((g) => (
            <Leaderboard key={g.id} gameId={g.id} title={g.title} accent={g.accent} />
          ))}
        </section>

        <footer className="mt-10 flex flex-col items-center gap-3 border-t border-white/5 pt-5 text-center text-xs text-white/30">
          <span>NovaArcade · Built for speed · Your progress is saved on this device</span>
          <DevSignature />
        </footer>
      </div>
    </div>
  );
}
