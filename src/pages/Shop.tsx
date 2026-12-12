/** Item shop — themes & avatars. Coins come from every game run. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { THEMES, AVATARS, type Cosmetic } from '../store/catalog';
import { usePlayerStore } from '../store/usePlayerStore';
import { StatBar } from '../components/StatBar';
import { audio } from '../engine/audio';
import { Avatar } from '../components/Avatars';
import { CoinIcon, GemIcon } from '../components/Icons';
import { DevSignature } from '../components/DevSignature';

export function Shop() {
  const s = usePlayerStore();
  const [tab, setTab] = useState<'themes' | 'avatars'>('themes');
  const [name, setName] = useState(s.playerName);

  const buy = (kind: 'theme' | 'avatar', c: Cosmetic) => {
    audio.unlock();
    const ok = s.unlock(kind, c.id, c.price, c.currency);
    if (ok) {
      audio.play('power');
      s.equip(kind, c.id);
    } else audio.play('deny');
  };

  const items = tab === 'themes' ? THEMES : AVATARS;
  const owned = tab === 'themes' ? s.unlockedThemes : s.unlockedAvatars;
  const equipped = tab === 'themes' ? s.equippedTheme : s.equippedAvatar;

  return (
    <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 pb-10">
      <header className="sticky top-0 z-30 -mx-4 flex items-center justify-between border-b border-white/5 bg-void/80 px-4 py-3 backdrop-blur">
        <Link to="/" className="flex items-center gap-2 text-white/80 hover:text-white">
          <span className="text-xl">←</span>
          <span className="font-display text-lg">NOVA<span className="text-neon-cyan">ARCADE</span></span>
        </Link>
        <StatBar />
      </header>

      <h1 className="mt-5 font-display text-3xl">Item Shop</h1>
      <p className="mt-1 text-sm text-white/50">Every run pays coins. New bests pay gems.</p>

      {/* Player name */}
      <div className="mt-5 flex items-center gap-3 rounded-2xl border border-white/10 bg-panel p-3">
        <Avatar id={s.equippedAvatar} size={44} />
        <div className="flex-1">
          <div className="text-[10px] font-black uppercase tracking-widest text-white/40">Leaderboard name</div>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              s.setPlayerName(e.target.value);
            }}
            maxLength={14}
            className="w-full bg-transparent text-sm font-bold text-white outline-none"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex gap-2">
        {(['themes', 'avatars'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-full px-5 py-2 text-xs font-black uppercase tracking-widest transition ${
              tab === t ? 'bg-neon-cyan text-void' : 'border border-white/10 bg-white/5 text-white/60'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((c) => {
          const isOwned = owned.includes(c.id);
          const isEquipped = equipped === c.id;
          const afford = (c.currency === 'coins' ? s.coins : s.gems) >= c.price;
          return (
            <button
              key={c.id}
              onClick={() => (isOwned ? s.equip(tab === 'themes' ? 'theme' : 'avatar', c.id) : buy(tab === 'themes' ? 'theme' : 'avatar', c))}
              className={`relative overflow-hidden rounded-2xl border p-4 text-left transition ${
                isEquipped ? 'border-neon-cyan bg-neon-cyan/10' : 'border-white/10 bg-panel hover:border-white/25'
              }`}
            >
              <div
                className="flex h-16 items-center justify-center rounded-xl text-3xl"
                style={{
                  background:
                    c.currency === 'gems'
                      ? 'rgba(168,85,247,0.12)'
                      : `linear-gradient(135deg, ${c.visual}33, transparent)`,
                  color: tab === 'themes' ? c.visual : undefined,
                }}
              >
                {tab === 'themes' ? (
                  <div className="flex gap-1.5">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className="h-6 w-6 rounded-full"
                        style={{ background: c.visual, boxShadow: `0 0 12px ${c.visual}` }}
                      />
                    ))}
                  </div>
                ) : (
                  <Avatar id={c.id} size={44} />
                )}
              </div>
              <div className="mt-2 text-sm font-black">{c.name}</div>
              <div className="mt-0.5 text-xs text-white/40">
                {isOwned ? 'Owned' : c.price === 0 ? 'Free' : (
                  <span className="inline-flex items-center gap-1">
                    {c.price} {c.currency === 'coins' ? <CoinIcon size={13} /> : <GemIcon size={13} />}
                  </span>
                )}
              </div>
              {isEquipped && (
                <span className="absolute right-2 top-2 rounded-full bg-neon-cyan px-2 py-0.5 text-[9px] font-black uppercase text-void">
                  On
                </span>
              )}
              {!isOwned && !afford && (
                <span className="absolute right-2 top-2 rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-black uppercase text-white/50">
                  Locked
                </span>
              )}
            </button>
          );
        })}
      </div>

      <Link to="/" className="mt-8 text-center text-xs font-bold uppercase tracking-widest text-white/40 hover:text-white">
        ← Back to arcade
      </Link>
      <div className="mt-8 border-t border-white/5 pt-5">
        <DevSignature />
      </div>
    </div>
  );
}
