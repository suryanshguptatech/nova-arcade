/** Pause menu overlay. */
import { Link } from 'react-router-dom';

interface Props {
  onResume: () => void;
  onRestart: () => void;
  muted: boolean;
  onToggleMute: () => void;
  accent: string;
}

export function PauseMenu({ onResume, onRestart, muted, onToggleMute, accent }: Props) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xs rounded-2xl border border-white/10 bg-panel/95 p-6 text-center">
        <div className="font-display text-3xl text-white">Paused</div>
        <div className="mt-5 flex flex-col gap-2">
          <button
            onClick={onResume}
            className="rounded-xl py-3 text-sm font-black uppercase tracking-widest text-void transition hover:brightness-110"
            style={{ background: accent }}
          >
            ▶ Resume
          </button>
          <button
            onClick={onRestart}
            className="rounded-xl bg-white/10 py-3 text-sm font-black uppercase tracking-widest text-white transition hover:bg-white/15"
          >
            ↻ Restart
          </button>
          <button
            onClick={onToggleMute}
            className="rounded-xl bg-white/10 py-3 text-sm font-black uppercase tracking-widest text-white transition hover:bg-white/15"
          >
            {muted ? '🔇 Sound off' : '🔊 Sound on'}
          </button>
          <Link to="/" className="py-1 text-xs font-bold uppercase tracking-widest text-white/40 hover:text-white">
            Quit to arcade
          </Link>
        </div>
      </div>
    </div>
  );
}
