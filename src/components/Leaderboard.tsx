/** Local top-10 leaderboard for a game. Cloud-ready: swap the data source for Supabase. */
import { usePlayerStore } from '../store/usePlayerStore';
import { Avatar } from './Avatars';

export function Leaderboard({ gameId, title, accent }: { gameId: string; title: string; accent: string }) {
  const entries = usePlayerStore((s) => s.leaderboards[gameId] ?? []);
  return (
    <div className="rounded-2xl border border-white/10 bg-panel p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm uppercase tracking-widest text-white/70">{title} · Top runs</h3>
        <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: accent }}>
          Local
        </span>
      </div>
      {entries.length === 0 ? (
        <p className="mt-3 text-xs text-white/35">No runs yet — set the first record.</p>
      ) : (
        <ol className="mt-3 space-y-1.5">
          {entries.slice(0, 5).map((e, i) => (
            <li key={e.at} className="flex items-center gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs">
              <span className={`w-5 font-black ${i === 0 ? 'text-neon-amber' : 'text-white/40'}`}>#{i + 1}</span>
              <Avatar id={e.avatar} size={22} />
              <span className="flex-1 truncate font-semibold text-white/80">{e.name}</span>
              <span className="font-black" style={{ color: accent }}>
                {e.score.toLocaleString()}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
