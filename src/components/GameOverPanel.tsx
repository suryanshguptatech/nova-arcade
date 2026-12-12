/** Game-over overlay: score, coin payout, one free second chance, instant restart. */
import { Link } from 'react-router-dom';
import { formatNumber } from '../engine/utils';
import { CoinIcon, IconPlay, IconZap } from './Icons';

interface Props {
  over: {
    score: number;
    canRevive: boolean;
    coinsEarned: number;
    isNewBest: boolean;
    reason?: string;
    durationMs: number;
  };
  best: number;
  onRestart: () => void;
  onRevive: () => void;
  accent: string;
  gameId: string;
}

export function GameOverPanel({ over, best, onRestart, onRevive, accent }: Props) {
  const secs = Math.round(over.durationMs / 1000);
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-sm animate-[pop_.35s_ease-out] rounded-2xl border border-white/10 bg-panel/95 p-6 text-center shadow-[0_0_60px_rgba(0,0,0,.6)]">
        <div className="text-xs font-black uppercase tracking-[0.3em] text-white/40">
          {over.reason ?? 'Game Over'}
        </div>
        <div
          className="font-display text-6xl leading-tight"
          style={{ color: accent, textShadow: `0 0 24px ${accent}` }}
        >
          {formatNumber(over.score)}
        </div>
        {over.isNewBest ? (
          <div className="mt-1 text-sm font-black uppercase tracking-widest text-neon-amber">★ New Best ★</div>
        ) : (
          <div className="mt-1 text-sm font-bold text-white/50">Best {formatNumber(best)}</div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2 text-left text-xs">
          <div className="rounded-xl bg-white/5 p-2">
            <div className="text-white/40">Coins earned</div>
            <div className="flex items-center gap-1 text-base font-black text-neon-amber">
              +{over.coinsEarned} <CoinIcon size={16} />
            </div>
          </div>
          <div className="rounded-xl bg-white/5 p-2">
            <div className="text-white/40">Run time</div>
            <div className="text-base font-black text-white">{secs}s</div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {over.canRevive && (
            <button
              onClick={onRevive}
              className="flex items-center justify-center gap-2 rounded-xl bg-neon-lime py-3 text-sm font-black uppercase tracking-wider text-void transition hover:brightness-110"
            >
              <IconZap size={17} /> Second chance · Revive
            </button>
          )}
          <button
            onClick={onRestart}
            className="flex items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black uppercase tracking-wider text-void transition hover:brightness-110"
            style={{ background: accent, boxShadow: `0 0 24px ${accent}66` }}
          >
            <IconPlay size={17} /> Play Again
          </button>
          <Link to="/" className="py-1 text-xs font-bold uppercase tracking-widest text-white/40 hover:text-white">
            Back to arcade
          </Link>
        </div>
        <div className="mt-2 text-[10px] text-white/25">Space / R to restart instantly</div>
      </div>
    </div>
  );
}
