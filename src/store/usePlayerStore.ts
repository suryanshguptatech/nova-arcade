/**
 * Global player profile — coins, gems, XP, high scores, cosmetics.
 * Persisted to LocalStorage via Zustand `persist`. The `mergeRemote()` method is
 * the seam where a Supabase/Firebase sync would hydrate server state.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export interface PlayerState {
  coins: number;
  gems: number;
  xp: number;
  totalRuns: number;
  totalPlayMs: number;
  bestScores: Record<string, number>;
  /** game -> last runs for local leaderboard. */
  leaderboards: Record<string, LeaderboardEntry[]>;
  unlockedThemes: string[];
  unlockedAvatars: string[];
  equippedTheme: string;
  equippedAvatar: string;
  playerName: string;
  muted: boolean;
  streak: { count: number; lastDay: string };
  // actions
  addCoins: (n: number) => void;
  addGems: (n: number) => void;
  spend: (currency: 'coins' | 'gems', n: number) => boolean;
  addXp: (n: number) => void;
  recordRun: (gameId: string, score: number, durationMs: number) => {
    isNewBest: boolean;
    coinsEarned: number;
  };
  unlock: (kind: 'theme' | 'avatar', id: string, price: number, currency: 'coins' | 'gems') => boolean;
  equip: (kind: 'theme' | 'avatar', id: string) => void;
  setMuted: (m: boolean) => void;
  setPlayerName: (n: string) => void;
  /** Hook for future cloud sync: merge a server snapshot into local state. */
  mergeRemote: (snapshot: Partial<PlayerState>) => void;
}

export interface LeaderboardEntry {
  name: string;
  score: number;
  avatar: string;
  at: number;
}

const LEVEL_XP = 250;

const todayKey = () => new Date().toISOString().slice(0, 10);

export const xpForLevel = (xp: number) => Math.floor(xp / LEVEL_XP) + 1;

const initial = {
  coins: 120,
  gems: 3,
  xp: 0,
  totalRuns: 0,
  totalPlayMs: 0,
  bestScores: {} as Record<string, number>,
  leaderboards: {} as Record<string, LeaderboardEntry[]>,
  unlockedThemes: ['cyan'],
  unlockedAvatars: ['rocket'],
  equippedTheme: 'cyan',
  equippedAvatar: 'rocket',
  playerName: 'Player',
  muted: false,
  streak: { count: 0, lastDay: '' },
};

export const usePlayerStore = create<PlayerState>()(
  persist(
    (set, get) => ({
      ...initial,

      addCoins: (n) => set({ coins: Math.max(0, get().coins + n) }),
      addGems: (n) => set({ gems: Math.max(0, get().gems + n) }),
      addXp: (n) => set({ xp: get().xp + n }),

      spend: (currency, n) => {
        if (get()[currency] < n) return false;
        set({ [currency]: get()[currency] - n } as Partial<PlayerState>);
        return true;
      },

      recordRun: (gameId, score, durationMs) => {
        const s = get();
        const prevBest = s.bestScores[gameId] ?? 0;
        const isNewBest = score > prevBest;
        // Coins: 1 per 100 score, +25% bonus for a new best, min 5 per run.
        const coinsEarned = Math.max(5, Math.floor(score / 100) + (isNewBest ? Math.floor(prevBest / 400) + 5 : 0));
        const entry: LeaderboardEntry = { name: s.playerName, score, avatar: s.equippedAvatar, at: Date.now() };
        const board = [...(s.leaderboards[gameId] ?? []), entry]
          .sort((a, b) => b.score - a.score)
          .slice(0, 10);
        const streak = s.streak.lastDay === todayKey()
          ? s.streak
          : { count: s.streak.count + 1, lastDay: todayKey() };
        set({
          coins: s.coins + coinsEarned,
          gems: isNewBest && score > 0 ? s.gems + 1 : s.gems,
          xp: s.xp + Math.floor(score / 20) + 10,
          totalRuns: s.totalRuns + 1,
          totalPlayMs: s.totalPlayMs + durationMs,
          bestScores: { ...s.bestScores, [gameId]: Math.max(prevBest, score) },
          leaderboards: { ...s.leaderboards, [gameId]: board },
          streak,
        });
        return { isNewBest, coinsEarned };
      },

      unlock: (kind, id, price, currency) => {
        const s = get();
        const owned = kind === 'theme' ? s.unlockedThemes : s.unlockedAvatars;
        if (owned.includes(id)) return true;
        if (price > 0 && !s.spend(currency, price)) return false;
        set(
          kind === 'theme'
            ? { unlockedThemes: [...s.unlockedThemes, id] }
            : { unlockedAvatars: [...s.unlockedAvatars, id] },
        );
        return true;
      },

      equip: (kind, id) =>
        set(kind === 'theme' ? { equippedTheme: id } : { equippedAvatar: id }),

      setMuted: (m) => set({ muted: m }),
      setPlayerName: (n) => set({ playerName: n.slice(0, 14) || 'Player' }),

      mergeRemote: (snapshot) =>
        set({
          ...snapshot,
          // Never let a stale server snapshot zero-out local currency.
          coins: Math.max(get().coins, snapshot.coins ?? 0),
          gems: Math.max(get().gems, snapshot.gems ?? 0),
        }),
    }),
    {
      name: 'nova-arcade-profile',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => {
        // Only persist data, never functions.
        const { mergeRemote, addCoins, addGems, addXp, spend, recordRun, unlock, equip, setMuted, setPlayerName, ...data } = s;
        return data;
      },
    },
  ),
);

/** XP progress within the current level, 0..1 */
export const levelProgress = (xp: number) => (xp % LEVEL_XP) / LEVEL_XP;
