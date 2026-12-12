/** Global wallet bar: coins, gems, player level with XP progress. */
import { Link } from 'react-router-dom';
import { usePlayerStore, xpForLevel, levelProgress } from '../store/usePlayerStore';
import { formatNumber } from '../engine/utils';
import { CoinIcon, GemIcon } from './Icons';

export function StatBar() {
  const coins = usePlayerStore((s) => s.coins);
  const gems = usePlayerStore((s) => s.gems);
  const xp = usePlayerStore((s) => s.xp);
  const level = xpForLevel(xp);
  const prog = levelProgress(xp);

  return (
    <div className="flex items-center gap-2">
      <Link
        to="/shop"
        className="flex items-center gap-1.5 rounded-full border border-neon-amber/30 bg-neon-amber/10 px-3 py-1.5 text-sm font-black text-neon-amber transition hover:bg-neon-amber/20"
        aria-label={`${coins} coins — open shop`}
      >
        <CoinIcon size={18} /> {formatNumber(coins)}
      </Link>
      <div className="flex items-center gap-1.5 rounded-full border border-neon-purple/30 bg-neon-purple/10 px-3 py-1.5 text-sm font-black text-neon-purple">
        <GemIcon size={16} /> {gems}
      </div>
      <div className="relative hidden overflow-hidden rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-black text-white/70 sm:block">
        <div className="absolute inset-y-0 left-0 bg-neon-cyan/25" style={{ width: `${prog * 100}%` }} />
        <span className="relative">LVL {level}</span>
      </div>
    </div>
  );
}
