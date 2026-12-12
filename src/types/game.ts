/**
 * NovaArcade — Pluggable Game Engine Contract
 * Every game implements this interface and is registered in `engine/registry.ts`.
 * The GameShell (wrapper) only ever talks to this contract.
 */

export interface GameStats {
  score: number;
  bestCombo?: number;
  durationMs: number;
  level?: number;
  /** Arbitrary game-specific extras (e.g. blocks merged, bricks destroyed). */
  extra?: Record<string, number | string>;
}

export interface GameOverPayload extends GameStats {
  /** Reason for ending — shown on the game-over panel. */
  reason?: string;
  /** Whether a free second chance (revive) is available for this run. */
  canRevive?: boolean;
}

export interface GameCallbacks {
  onScore: (score: number) => void;
  onCombo?: (combo: number) => void;
  onGameOver: (stats: GameOverPayload) => void;
  onLevelClear?: (level: number) => void;
  /** In-game currency award, e.g. a gem picked up during play. */
  onReward?: (kind: 'coins' | 'gems' | 'score', amount: number) => void;
}

export interface GameInitOptions {
  width: number;
  height: number;
  dpr: number;
  /** Persisted theme accent from the player profile (hex string). */
  theme: string;
  muted: boolean;
  callbacks: GameCallbacks;
}

export interface GameEngine {
  /** Mount onto a canvas. Must be safe to call again after destroy(). */
  init(canvas: HTMLCanvasElement, options: GameInitOptions): void;
  start(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
  /** Resize to a new CSS pixel size / DPR without restarting. */
  resize(width: number, height: number, dpr: number): void;
  /** True while the game loop is running and unpaused. */
  isRunning(): boolean;
  /** Second chance — only games that support it return true. */
  revive(): boolean;
}

export interface GameDefinition {
  /** Unique slug used in URLs and LocalStorage keys. */
  id: string;
  title: string;
  tagline: string;
  category: GameCategory;
  /** Accent color used on cards and in-game. */
  accent: string;
  difficulty: 'easy' | 'medium' | 'hard';
  trending?: boolean;
  badge?: 'NEW' | 'HOT';
  controls: string;
  /** Short how-to line shown on the tap-to-start screen. */
  how: string;
  /** Where the action sits in the portrait screenshot: [x%, y%] used as the card crop position. */
  thumbFocus?: [number, number];
  create: () => GameEngine;
}

export type GameCategory =
  | 'arcade'
  | 'puzzle'
  | 'timing'
  | 'action'
  | 'physics'
  | 'classic'
  | 'shooter'
  | 'sports'
  | 'cards'
  | 'racing';

export const CATEGORY_LABELS: Record<GameCategory, string> = {
  arcade: 'Arcade',
  puzzle: 'Puzzle',
  timing: 'Timing',
  action: 'Action',
  physics: 'Physics',
  classic: 'Classic',
  shooter: 'Shooter',
  sports: 'Sports',
  cards: 'Cards',
  racing: 'Racing',
};
