/**
 * BaseGame — the pluggable engine foundation.
 * Owns: RAF loop, DPR-aware canvas sizing, pointer/keyboard input plumbing,
 * tap-to-start / pause / revive lifecycle, milestone banners and the
 * score/game-over/ad callback plumbing. Games implement `reset()`, `update(dt)`
 * and `render(ctx)` — everything else is inherited.
 */
import type { GameCallbacks, GameEngine, GameInitOptions, GameOverPayload } from '../types/game';
import { audio, MUSIC, type MusicConfig } from './audio';
import { ParticleSystem } from './particles';
import { Backdrop, PALETTES, type BackdropPalette } from './backdrop';
import { Banner, drawReady } from './ui';

export interface InputPoint {
  x: number;
  y: number;
  id: number;
}

export abstract class BaseGame implements GameEngine {
  protected canvas!: HTMLCanvasElement;
  protected ctx!: CanvasRenderingContext2D;
  protected w = 0;
  protected h = 0;
  protected dpr = 1;
  protected theme = '#00e5ff';
  protected muted = false;
  protected cb!: GameCallbacks;
  protected raf = 0;
  protected running = false;
  protected paused = false;
  protected destroyed = false;
  protected lastTime = 0;
  protected elapsed = 0;
  protected score = 0;
  /** Set true once game over fired, to avoid double-firing. */
  protected over = false;
  protected particles = new ParticleSystem();
  /** Slow-motion time scale (1 = normal). Games can set to 0.3 for hit-stop. */
  protected timeScale = 1;
  /** Generative soundtrack config — set in reset(). */
  protected music: MusicConfig = MUSIC.dash;
  /** True until the first tap: game shows its tap-to-start screen. */
  protected ready = true;
  protected readyTitle = '';
  protected readyHint = '';
  /** Vertical position of the tap-to-start block (fraction of height). */
  protected readyY = 0.3;
  /** Milestone banner ("SPEED UP!", "LEVEL 2"). */
  protected banner = new Banner();
  /** Optional shared animated background. */
  protected backdrop: Backdrop | null = null;

  /** Override to receive pointer events in CSS pixel coordinates. */
  protected onPointerDown(_p: InputPoint) {}
  protected onPointerMove(_p: InputPoint) {}
  protected onPointerUp(_p: InputPoint) {}
  protected onKeyDown(_key: string, _e: KeyboardEvent) {}
  protected onKeyUp(_key: string) {}
  /** Called when the player taps to leave the ready screen. */
  protected onStart() {}
  /** Idle animation while waiting for the first tap (gameplay is NOT updated). */
  protected updateReady(_dt: number) {}

  /** Called on init and every restart. Reset all game state here. */
  protected abstract reset(): void;
  protected abstract update(dt: number): void;
  protected abstract render(ctx: CanvasRenderingContext2D): void;

  init(canvas: HTMLCanvasElement, options: GameInitOptions): void {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.theme = options.theme;
    this.muted = options.muted;
    this.cb = options.callbacks;
    this.destroyed = false;
    this.bindInput();
    this.resize(options.width, options.height, options.dpr);
    this.reset();
    this.ready = true;
    this.renderFrame();
  }

  start() {
    if (this.destroyed) return;
    audio.unlock();
    audio.setMuted(this.muted);
    this.running = true;
    this.paused = false;
    this.lastTime = performance.now();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.tick);
  }

  pause() {
    this.paused = true;
    audio.stopMusic();
  }

  resume() {
    if (!this.running || this.destroyed) return;
    this.paused = false;
    this.lastTime = performance.now();
    if (!this.ready && !this.over) audio.startMusic(this.music);
  }

  /** One-tap instant replay: skips the ready screen and jumps straight in. */
  restart() {
    this.over = false;
    this.score = 0;
    this.elapsed = 0;
    this.timeScale = 1;
    this.particles.clear();
    this.reset();
    this.ready = false;
    this.onStart();
    this.start();
    audio.startMusic(this.music);
  }

  destroy() {
    this.destroyed = true;
    this.running = false;
    cancelAnimationFrame(this.raf);
    audio.stopMusic();
    this.unbindInput();
  }

  resize(width: number, height: number, dpr: number) {
    this.w = width;
    this.h = height;
    this.dpr = Math.min(dpr || 1, 2.5);
    this.canvas.width = Math.max(1, Math.round(width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(height * this.dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.onResize(width, height);
  }

  /** Override to re-layout game geometry after a viewport change. */
  protected onResize(_w: number, _h: number) {}

  isRunning() {
    return this.running && !this.paused && !this.destroyed;
  }

  /** Most games don't support it; override to allow a free second chance. */
  revive(): boolean {
    return false;
  }

  // ---- lifecycle helpers -------------------------------------------------

  /** Attach the shared animated backdrop (idempotent — safe to call in reset()). */
  protected useBackdrop(pal: BackdropPalette | keyof typeof PALETTES, mode: 'x' | 'y' | 'drift' = 'drift', stars = 70) {
    this.backdrop ??= new Backdrop(pal, mode, stars);
  }

  /** Consume the first tap: returns true when it started the game. */
  protected begin(): boolean {
    if (!this.ready) return false;
    this.ready = false;
    this.elapsed = 0;
    this.onStart();
    audio.startMusic(this.music);
    return true;
  }

  private tick = (now: number) => {
    if (this.destroyed || !this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    if (this.paused) {
      this.lastTime = now;
      return;
    }
    // Clamp dt so tab-switches never cause huge jumps.
    const raw = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    const dt = raw * this.timeScale;
    this.elapsed += dt;
    this.timeScale += (1 - this.timeScale) * Math.min(1, raw * 8);
    this.backdrop?.update(raw);
    this.banner.update(raw);
    if (this.ready) this.updateReady(raw);
    else this.update(dt);
    this.particles.update(raw);
    this.renderFrame();
  };

  protected renderFrame() {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(this.particles.offsetX, this.particles.offsetY);
    this.render(ctx);
    this.particles.render(ctx);
    ctx.restore();
    this.banner.render(ctx, this.w, this.h);
    if (this.ready) drawReady(ctx, this.w, this.h, this.elapsed, this.readyTitle, this.readyHint, this.theme, this.readyY);
    this.particles.renderFlash(ctx, this.w, this.h);
  }

  /** Games call this to end a run. */
  protected gameOver(stats: Partial<GameOverPayload> = {}) {
    if (this.over) return;
    this.over = true;
    audio.play('gameover');
    audio.stopMusic();
    this.cb.onGameOver({
      score: Math.floor(this.score),
      durationMs: Math.round(this.elapsed * 1000),
      ...stats,
    });
  }

  protected emitScore(score: number) {
    this.score = score;
    this.cb.onScore(Math.floor(score));
  }

  protected addScore(delta: number) {
    this.emitScore(this.score + delta);
  }

  protected levelClear(level: number) {
    audio.play('levelup');
    this.cb.onLevelClear?.(level);
  }

  // juice shortcuts
  protected shake(amount: number, dur = 0.35) {
    this.particles.addShake(amount, dur);
  }
  protected flash(alpha = 0.3, color = '#ffffff') {
    this.particles.addFlash(alpha, color);
  }
  protected pop(x: number, y: number, text: string, color = '#ffffff', size = 20) {
    this.particles.popup(x, y, text, color, size);
  }
  protected burst(x: number, y: number, n: number, color: string, speed = 260, size = 4) {
    this.particles.burst(x, y, n, color, speed, size);
  }

  // ---- input plumbing ----------------------------------------------------

  private pointerDownHandler = (e: PointerEvent) => {
    if (this.paused || !this.running) return;
    e.preventDefault();
    try {
      this.canvas.setPointerCapture?.(e.pointerId);
    } catch {
      /* capture can fail on synthetic events — not fatal */
    }
    audio.unlock();
    audio.setMuted(this.muted);
    const r = this.canvas.getBoundingClientRect();
    this.onPointerDown({ x: e.clientX - r.left, y: e.clientY - r.top, id: e.pointerId });
  };
  private pointerMoveHandler = (e: PointerEvent) => {
    if (this.paused) return;
    const r = this.canvas.getBoundingClientRect();
    this.onPointerMove({ x: e.clientX - r.left, y: e.clientY - r.top, id: e.pointerId });
  };
  private pointerUpHandler = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect();
    this.onPointerUp({ x: e.clientX - r.left, y: e.clientY - r.top, id: e.pointerId });
  };
  private keyDownHandler = (e: KeyboardEvent) => {
    if (e.repeat) return;
    this.onKeyDown(e.key, e);
  };
  private keyUpHandler = (e: KeyboardEvent) => {
    this.onKeyUp(e.key);
  };

  private bindInput() {
    const c = this.canvas;
    c.addEventListener('pointerdown', this.pointerDownHandler);
    c.addEventListener('pointermove', this.pointerMoveHandler);
    c.addEventListener('pointerup', this.pointerUpHandler);
    c.addEventListener('pointercancel', this.pointerUpHandler);
    c.addEventListener('contextmenu', this.preventCtx);
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  private unbindInput() {
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.pointerDownHandler);
    c.removeEventListener('pointermove', this.pointerMoveHandler);
    c.removeEventListener('pointerup', this.pointerUpHandler);
    c.removeEventListener('pointercancel', this.pointerUpHandler);
    c.removeEventListener('contextmenu', this.preventCtx);
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
  }

  private preventCtx = (e: Event) => e.preventDefault();
}

