/**
 * GameShell — the universal game wrapper.
 * Owns canvas sizing (DPR aware), HUD, pause menu, fullscreen, the game-over
 * flow (with one free second chance) and coin payouts. Games are pure engines.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { GameDefinition } from '../types/game';
import { audio } from '../engine/audio';
import { usePlayerStore } from '../store/usePlayerStore';
import { findTheme } from '../store/catalog';
import { DEVELOPER } from '../developer';
import { IconBack, IconExpand, IconMute, IconPause, IconShrink, IconSound } from './Icons';
import { GameOverPanel } from './GameOverPanel';
import { PauseMenu } from './PauseMenu';
import { formatNumber } from '../engine/utils';

interface Props {
  def: GameDefinition;
}

export function GameShell({ def }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ReturnType<GameDefinition['create']> | null>(null);
  const [size, setSize] = useState({ w: 320, h: 480 });
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => usePlayerStore.getState().bestScores[def.id] ?? 0);
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState<null | {
    score: number;
    canRevive: boolean;
    coinsEarned: number;
    isNewBest: boolean;
    reason?: string;
    durationMs: number;
  }>(null);
  const [muted, setMutedState] = useState(usePlayerStore.getState().muted);
  const [revived, setRevived] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // Developer watermark: fades in when a game launches, then quietly leaves.
  const [creditVisible, setCreditVisible] = useState(false);
  const overRef = useRef(false);
  overRef.current = !!over;

  // games need the actual hex colour, not the theme id
  const theme = usePlayerStore((s) => findTheme(s.equippedTheme).visual);

  // ---- engine lifecycle ---------------------------------------------------
  const spawnEngine = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const engine = def.create();
    engine.init(canvas, {
      width: size.w,
      height: size.h,
      dpr: window.devicePixelRatio,
      theme,
      muted,
      callbacks: {
        onScore: (s) => setScore(s),
        onGameOver: (stats) => {
          const res = usePlayerStore.getState().recordRun(def.id, stats.score, stats.durationMs);
          setBest(usePlayerStore.getState().bestScores[def.id] ?? 0);
          setOver({
            score: stats.score,
            canRevive: !!stats.canRevive && !revived,
            coinsEarned: res.coinsEarned,
            isNewBest: res.isNewBest,
            reason: stats.reason,
            durationMs: stats.durationMs,
          });
        },
      },
    });
    engineRef.current = engine;
    // Dev-only handle so automated playtests can read game state (stripped from production builds).
    if (import.meta.env.DEV) (window as unknown as { __novaGame?: unknown }).__novaGame = engine;
    engine.start();
    return engine;
  }, [def, size.w, size.h, theme, muted, revived]);

  // Boot on mount / remount on theme change.
  useEffect(() => {
    const engine = spawnEngine();
    return () => {
      engine?.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def, theme]);

  // Watermark timing: fade in on mount, fade out after ~1.5s on screen.
  useEffect(() => {
    const show = window.setTimeout(() => setCreditVisible(true), 350);
    const hide = window.setTimeout(() => setCreditVisible(false), 1900);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, []);

  // Resize handling.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      const w = Math.max(200, Math.floor(r.width));
      const h = Math.max(240, Math.floor(r.height));
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    engineRef.current?.resize(size.w, size.h, window.devicePixelRatio);
  }, [size]);

  // Pause when tab hidden.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && engineRef.current?.isRunning()) {
        engineRef.current.pause();
        setPaused(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, []);

  // ---- actions ------------------------------------------------------------
  const pause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !engine.isRunning() || overRef.current) return;
    engine.pause();
    setPaused(true);
  }, []);

  const resume = useCallback(() => {
    engineRef.current?.resume();
    setPaused(false);
  }, []);

  const restart = useCallback(() => {
    audio.unlock();
    const engine = engineRef.current;
    if (!engine) return;
    setOver(null);
    setPaused(false);
    setRevived(false);
    setScore(0);
    engine.restart();
    setBest(usePlayerStore.getState().bestScores[def.id] ?? 0);
  }, [def.id]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    setMutedState(next);
    usePlayerStore.getState().setMuted(next);
    audio.setMuted(next);
  }, [muted]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await wrapRef.current?.requestFullscreen();
    } catch {
      /* unsupported */
    }
  }, []);

  /** One free second chance per run. */
  const doRevive = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !overRef.current) return;
    setRevived(true);
    setOver(null);
    audio.play('revive');
    engine.revive();
    engine.resume();
  }, []);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (over) return;
        if (paused) resume();
        else pause();
      }
      if ((e.key === 'r' || e.key === 'R') && (over || paused)) restart();
      if (e.key === ' ') {
        if (over) {
          e.preventDefault();
          restart();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [over, paused, restart, pause, resume]);

  const hudBtn =
    'flex h-10 w-10 items-center justify-center rounded-xl bg-panel/80 text-white/85 backdrop-blur transition hover:bg-panel hover:text-white';
  const accent = def.accent;

  return (
    <div ref={wrapRef} className="relative flex h-full w-full flex-col bg-void" style={{ height: '100dvh' }}>
      {/* HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between p-3 pt-[max(env(safe-area-inset-top),0.5rem)]">
        <div className="pointer-events-auto flex items-center gap-2">
          <Link to="/" className={hudBtn} aria-label="Back to arcade">
            <IconBack size={20} />
          </Link>
        </div>
        <div className="flex flex-col items-center">
          <div
            className="font-display text-3xl leading-none text-white"
            style={{ color: accent, textShadow: `0 0 18px ${accent}` }}
          >
            {formatNumber(score)}
          </div>
          <div className="mt-1 text-[11px] font-bold uppercase tracking-widest text-white/50">
            Best {formatNumber(best)}
          </div>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <button onClick={toggleMute} className={hudBtn} aria-label={muted ? 'Unmute' : 'Mute'}>
            {muted ? <IconMute size={20} /> : <IconSound size={20} />}
          </button>
          <button onClick={pause} className={hudBtn} aria-label="Pause">
            <IconPause size={20} />
          </button>
          <button onClick={toggleFullscreen} className={hudBtn} aria-label="Fullscreen">
            {isFullscreen ? <IconShrink size={20} /> : <IconExpand size={20} />}
          </button>
        </div>
      </div>

      {/* Playfield */}
      <div className="relative min-h-0 flex-1">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 touch-none select-none"
          style={{ width: size.w, height: size.h }}
        />
        {paused && !over && (
          <PauseMenu onResume={resume} onRestart={restart} muted={muted} onToggleMute={toggleMute} accent={accent} />
        )}
        {over && (
          <GameOverPanel
            over={over}
            best={best}
            onRestart={restart}
            onRevive={doRevive}
            accent={accent}
            gameId={def.id}
          />
        )}
        {/* Developer watermark — purely decorative, never intercepts touches */}
        <div
          aria-hidden
          className={`pointer-events-none absolute bottom-[max(env(safe-area-inset-bottom),0.75rem)] right-3 z-10 select-none rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white/70 backdrop-blur-sm transition-opacity duration-700 ease-out ${creditVisible ? 'opacity-100' : 'opacity-0'}`}
        >
          Created by <span style={{ color: accent }}>{DEVELOPER.displayName}</span>
        </div>
      </div>
    </div>
  );
}
