/**
 * NEON BREAKER — modernized brick breaker.
 * Review fixes over v1: no horizontal ball loops, animated level intros and a
 * proper LEVEL CLEAR beat, laser power-up, fever mode (piercing fireball at
 * combo 8), per-instance keyboard handling, shake that scales with combos.
 */
import { BaseGame, type InputPoint } from '../engine/base';
import { audio, MUSIC } from '../engine/audio';
import { Backdrop } from '../engine/backdrop';
import { clamp, rand, rgba, roundRect, easeOutBack } from '../engine/utils';
import { drawArcGauge, drawPill, roundRectPath } from '../engine/ui';
import type { GameCategory } from '../types/game';

type Power = 'wide' | 'multi' | 'slow' | 'laser';

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  color: string;
  power?: Power;
  flash: number;
  dead: boolean;
  /** entry animation 0..1 */
  enter: number;
  delay: number;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface Capsule {
  x: number;
  y: number;
  vy: number;
  power: Power;
}

interface Bolt {
  x: number;
  y: number;
}

const ROW_COLORS = ['#ff2d95', '#ff5ea8', '#a855f7', '#7c3aed', '#00e5ff', '#22d3ee', '#a3ff12', '#84cc16', '#ffb020'];
const POWER_COLOR: Record<Power, string> = { wide: '#a3ff12', multi: '#ff2d95', slow: '#7dd3fc', laser: '#ffb020' };

export class NeonBreakerGame extends BaseGame {
  static meta = {
    id: 'neon-breaker',
    title: 'Neon Breaker',
    tagline: 'Shatter the grid. Chain the combos.',
    category: 'action' as GameCategory,
    accent: '#ff2d95',
    difficulty: 'medium' as const,
    trending: true,
    thumbFocus: [50, 34] as [number, number],
    controls: 'Drag to move · Tap to launch / fire',
    how: 'Drag to move the paddle',
  };

  private paddleX = 0;
  private paddleW = 96;
  private paddleTarget = 0;
  private paddleY = 0;
  private balls: Ball[] = [];
  private bricks: Brick[] = [];
  private capsules: Capsule[] = [];
  private bolts: Bolt[] = [];
  private level = 1;
  private lives = 3;
  private combo = 0;
  private bestCombo = 0;
  /** 'serve' = ball on paddle, 'play', 'clear' = level-clear celebration */
  private phase: 'serve' | 'play' | 'clear' = 'serve';
  private phaseT = 0;
  private serveAuto = 0;
  private slowT = 0;
  private wideT = 0;
  private laserT = 0;
  private laserCd = 0;
  private fever = 0;
  private alive = false;
  private deathTimer = 0;
  private keys = { left: false, right: false };
  private ballTrail: { x: number; y: number; fever: boolean }[] = [];

  protected reset() {
    this.music = MUSIC.breaker;
    this.backdrop = new Backdrop('breaker', 'drift', 60);
    this.readyTitle = 'NEON BREAKER';
    this.readyHint = 'Drag to move · Tap to launch';
    this.level = 1;
    this.lives = 3;
    this.alive = true;
    this.deathTimer = 0;
    this.slowT = 0;
    this.wideT = 0;
    this.laserT = 0;
    this.fever = 0;
    this.bestCombo = 0;
    this.paddleW = 96;
    this.paddleX = this.paddleTarget = this.w / 2;
    this.paddleY = this.h - 70;
    this.buildLevel();
    this.serve();
  }

  protected onResize() {
    this.paddleY = this.h - 70;
    this.paddleX = this.paddleTarget = clamp(this.paddleX, this.paddleW / 2, this.w - this.paddleW / 2);
    if (this.bricks.length && this.phase !== 'clear') this.relayoutBricks();
  }

  private cols() {
    return this.w < 520 ? 8 : 12;
  }

  private buildLevel() {
    this.bricks = [];
    this.capsules = [];
    this.bolts = [];
    const cols = this.cols();
    const gap = 5;
    const sidePad = 10;
    const bw = (this.w - sidePad * 2 - gap * (cols - 1)) / cols;
    const bh = clamp(bw * 0.42, 16, 26);
    const rows = Math.min(9, 4 + Math.floor(this.level / 2));
    const top = 128;
    const pattern = (this.level - 1) % 3;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (pattern === 1 && (r + c) % 2 === 1 && r > 1) continue;
        if (pattern === 2 && Math.abs(c - (cols - 1) / 2) > rows / 2 - r + 1.2) continue;
        const hp = r < 2 && this.level > 1 ? 2 : 1;
        this.bricks.push({
          x: sidePad + c * (bw + gap),
          y: top + r * (bh + gap),
          w: bw,
          h: bh,
          hp,
          maxHp: hp,
          color: ROW_COLORS[r % ROW_COLORS.length],
          power: Math.random() < 0.1 ? (['wide', 'multi', 'slow', 'laser'] as Power[])[Math.floor(Math.random() * 4)] : undefined,
          flash: 0,
          dead: false,
          enter: 0,
          delay: r * 0.06 + c * 0.025,
        });
      }
    }
    this.phase = 'serve';
    this.phaseT = 0;
    this.banner.show(`LEVEL ${this.level}`, this.level === 1 ? 'Clear every brick' : '', this.theme, 1.3);
  }

  private relayoutBricks() {
    const cols = this.cols();
    const gap = 5;
    const sidePad = 10;
    const bw = (this.w - sidePad * 2 - gap * (cols - 1)) / cols;
    const bh = clamp(bw * 0.42, 16, 26);
    for (const b of this.bricks) {
      const c = Math.round((b.x - sidePad) / (b.w + gap));
      const r = Math.round((b.y - 128) / (b.h + gap));
      b.x = sidePad + c * (bw + gap);
      b.y = 128 + r * (bh + gap);
      b.w = bw;
      b.h = bh;
    }
  }

  private serve() {
    this.phase = 'serve';
    this.phaseT = 0;
    this.balls = [{ x: this.paddleX, y: this.paddleY - 16, vx: 0, vy: 0, r: 8 }];
    this.combo = 0;
    this.fever = 0;
    this.serveAuto = 3.2; // auto-launch keeps the flow going if the player waits
  }

  private ballSpeed() {
    return (320 + Math.min(this.level, 12) * 20) * (this.slowT > 0 ? 0.62 : 1);
  }

  private launch() {
    if (this.phase !== 'serve' || !this.alive) return;
    const b = this.balls[0];
    this.phase = 'play';
    this.phaseT = 0;
    const a = rand(-0.4, 0.4) - Math.PI / 2;
    b.vx = Math.cos(a) * this.ballSpeed();
    b.vy = Math.sin(a) * this.ballSpeed();
    audio.play('jump');
    this.burst(b.x, b.y, 8, '#ffffff', 160, 3);
  }

  revive(): boolean {
    if (!this.over) return false;
    this.lives = 2;
    this.alive = true;
    this.over = false;
    this.deathTimer = 0;
    this.balls = [];
    this.serve();
    return true;
  }

  protected onPointerDown(p: InputPoint) {
    this.paddleTarget = clamp(p.x, this.paddleW / 2, this.w - this.paddleW / 2);
    this.begin();
    if (this.phase === 'serve') this.launch();
    else this.fireLaser();
  }

  protected onPointerMove(p: InputPoint) {
    this.paddleTarget = clamp(p.x, this.paddleW / 2, this.w - this.paddleW / 2);
  }

  protected onKeyDown(key: string) {
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') this.keys.left = true;
    if (key === 'ArrowRight' || key === 'd' || key === 'D') this.keys.right = true;
    if (key === ' ' || key === 'ArrowUp' || key === 'Enter') {
      if (this.begin()) return;
      if (this.phase === 'serve') this.launch();
      else this.fireLaser();
    }
  }

  protected onKeyUp(key: string) {
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') this.keys.left = false;
    if (key === 'ArrowRight' || key === 'd' || key === 'D') this.keys.right = false;
  }

  private fireLaser() {
    if (this.laserT <= 0 || this.laserCd > 0 || this.phase !== 'play') return;
    this.laserCd = 0.22;
    const half = this.paddleW / 2 - 8;
    this.bolts.push({ x: this.paddleX - half, y: this.paddleY - 12 }, { x: this.paddleX + half, y: this.paddleY - 12 });
    audio.play('tap');
  }

  protected update(dt: number) {
    if (!this.alive) {
      this.deathTimer += dt;
      return;
    }
    this.slowT = Math.max(0, this.slowT - dt);
    this.wideT = Math.max(0, this.wideT - dt);
    this.laserT = Math.max(0, this.laserT - dt);
    this.laserCd = Math.max(0, this.laserCd - dt);
    this.fever = Math.max(0, this.fever - dt);
    this.paddleW += ((this.wideT > 0 ? 156 : 96) - this.paddleW) * Math.min(1, dt * 8);
    if (this.keys.left) this.paddleTarget = clamp(this.paddleTarget - 620 * dt, this.paddleW / 2, this.w - this.paddleW / 2);
    if (this.keys.right) this.paddleTarget = clamp(this.paddleTarget + 620 * dt, this.paddleW / 2, this.w - this.paddleW / 2);
    this.paddleX += (this.paddleTarget - this.paddleX) * Math.min(1, dt * 22);
    for (const b of this.bricks) {
      b.flash = Math.max(0, b.flash - dt * 5);
      if (b.delay > 0) b.delay -= dt;
      else b.enter = Math.min(1, b.enter + dt * 4);
    }

    if (this.phase === 'clear') {
      this.phaseT += dt;
      this.updateCapsules(dt, false);
      this.updateBolts(dt);
      if (this.phaseT > 2.1) {
        this.level++;
        this.buildLevel();
        this.serve();
      }
      return;
    }

    if (this.phase === 'serve') {
      this.phaseT += dt;
      const b = this.balls[0];
      b.x = this.paddleX;
      b.y = this.paddleY - 16;
      this.serveAuto -= dt;
      if (this.serveAuto <= 0 && this.phaseT > 0.5) this.launch();
      return;
    }

    // --- balls ---
    const speed = this.ballSpeed();
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      const steps = 3;
      for (let s = 0; s < steps && this.phase === 'play'; s++) {
        b.x += (b.vx * dt) / steps;
        b.y += (b.vy * dt) / steps;

        // walls
        if (b.x < b.r + 4) {
          b.x = b.r + 4;
          b.vx = Math.abs(b.vx);
          audio.play('bounce');
          this.particles.sparks(b.x - 6, b.y, 1, 0, 4, this.theme, 140);
        } else if (b.x > this.w - b.r - 4) {
          b.x = this.w - b.r - 4;
          b.vx = -Math.abs(b.vx);
          audio.play('bounce');
          this.particles.sparks(b.x + 6, b.y, -1, 0, 4, this.theme, 140);
        }
        if (b.y < 96 + b.r) {
          b.y = 96 + b.r;
          b.vy = Math.abs(b.vy);
          audio.play('bounce');
        }

        // paddle
        const half = this.paddleW / 2;
        if (
          b.vy > 0 &&
          b.y + b.r >= this.paddleY - 9 &&
          b.y + b.r <= this.paddleY + 16 &&
          Math.abs(b.x - this.paddleX) <= half + b.r
        ) {
          const off = clamp((b.x - this.paddleX) / half, -1, 1);
          const ang = -Math.PI / 2 + off * 1.05;
          b.vx = Math.cos(ang) * speed;
          b.vy = Math.sin(ang) * speed;
          b.y = this.paddleY - 9 - b.r;
          if (this.combo > 0) this.pop(this.paddleX, this.paddleY - 40, `x${this.combo} combo`, this.theme, 15);
          this.combo = 0;
          audio.bumpCombo();
          audio.resetCombo();
          this.particles.sparks(b.x, this.paddleY - 9, 0, -1, 8, this.theme, 200);
          this.shake(2, 0.1);
        }

        this.collideBricks(b);
      }

      // never let the ball flat-line horizontally
      const sp = Math.hypot(b.vx, b.vy) || 1;
      if (Math.abs(b.vy) < sp * 0.18) {
        b.vy = (b.vy < 0 ? -1 : 1) * sp * 0.18;
        b.vx = Math.sign(b.vx || 1) * Math.sqrt(Math.max(0, sp * sp - b.vy * b.vy));
      }

      // trail
      this.ballTrail.push({ x: b.x, y: b.y, fever: this.fever > 0 });
      if (this.ballTrail.length > 26) this.ballTrail.shift();

      // lost ball
      if (b.y > this.h + 30) {
        this.balls.splice(i, 1);
        if (this.balls.length === 0) this.loseBall();
      }
    }

    this.updateCapsules(dt, true);
    this.updateBolts(dt);

    if (this.phase === 'play' && this.bricks.every((b) => b.dead)) this.clearLevel();
  }

  private updateCapsules(dt: number, catchable: boolean) {
    for (let i = this.capsules.length - 1; i >= 0; i--) {
      const c = this.capsules[i];
      c.y += c.vy * dt;
      c.x += Math.sin(c.y * 0.03) * 20 * dt;
      const half = this.paddleW / 2;
      if (catchable && c.y > this.paddleY - 14 && c.y < this.paddleY + 18 && Math.abs(c.x - this.paddleX) < half + 14) {
        this.applyPower(c.power);
        this.capsules.splice(i, 1);
      } else if (c.y > this.h + 20) {
        this.capsules.splice(i, 1);
      }
    }
  }

  private updateBolts(dt: number) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i];
      bolt.y -= 900 * dt;
      if (bolt.y < 96) {
        this.bolts.splice(i, 1);
        continue;
      }
      for (const br of this.bricks) {
        if (br.dead || br.enter < 1) continue;
        if (bolt.x > br.x && bolt.x < br.x + br.w && bolt.y < br.y + br.h && bolt.y > br.y) {
          this.damageBrick(br, bolt.x, bolt.y, 1);
          this.bolts.splice(i, 1);
          break;
        }
      }
    }
  }

  private collideBricks(b: Ball) {
    for (const br of this.bricks) {
      if (br.dead || br.enter < 1) continue;
      const cx = clamp(b.x, br.x, br.x + br.w);
      const cy = clamp(b.y, br.y, br.y + br.h);
      const dx = b.x - cx;
      const dy = b.y - cy;
      if (dx * dx + dy * dy > b.r * b.r) continue;
      if (this.fever <= 0) {
        if (Math.abs(dx) > Math.abs(dy)) b.vx = dx > 0 ? Math.abs(b.vx) : -Math.abs(b.vx);
        else b.vy = dy > 0 ? Math.abs(b.vy) : -Math.abs(b.vy);
      }
      this.damageBrick(br, b.x, b.y, this.fever > 0 ? 99 : 1);
      if (this.fever <= 0) return;
    }
  }

  private damageBrick(br: Brick, hx: number, hy: number, dmg: number) {
    br.hp -= dmg;
    br.flash = 1;
    if (br.hp <= 0) {
      br.dead = true;
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      const gained = 10 * this.combo;
      this.addScore(gained);
      const bx = br.x + br.w / 2;
      const by = br.y + br.h / 2;
      this.burst(bx, by, 12, br.color, 240, 4);
      this.particles.ring(bx, by, br.color, br.w * 0.8);
      if (this.combo >= 3) this.pop(bx, by - 6, `+${gained}`, br.color, 15 + Math.min(8, this.combo));
      audio.bumpCombo();
      this.shake(1.5 + Math.min(8, this.combo) * 0.7, 0.14);
      if (br.power) this.capsules.push({ x: bx, y: by, vy: 150, power: br.power });
      if (this.combo === 8 && this.fever <= 0) {
        this.fever = 5;
        this.banner.show('FIREBALL!', 'Bricks shatter on touch', '#ffb020', 1.4);
        this.flash(0.25, '#ffb020');
        audio.play('power');
      }
    } else {
      this.addScore(5);
      audio.play('hit');
      this.particles.sparks(hx, hy, 0, 1, 6, br.color, 200);
    }
  }

  private applyPower(p: Power) {
    audio.play('power');
    const label = p === 'wide' ? 'WIDE PADDLE!' : p === 'multi' ? 'MULTIBALL!' : p === 'slow' ? 'SLOW-MO!' : 'LASERS!';
    this.banner.show(label, '', POWER_COLOR[p], 1.1);
    this.particles.ring(this.paddleX, this.paddleY, POWER_COLOR[p], 40);
    if (p === 'wide') this.wideT = 10;
    if (p === 'slow') this.slowT = 8;
    if (p === 'laser') this.laserT = 8;
    if (p === 'multi' && this.balls.length > 0) {
      const src = this.balls[0];
      const sp = Math.hypot(src.vx, src.vy) || this.ballSpeed();
      const base = Math.atan2(src.vy || -1, src.vx || 0);
      for (const a of [-0.55, 0.55]) {
        this.balls.push({ x: src.x, y: src.y, vx: Math.cos(base + a) * sp, vy: Math.sin(base + a) * sp, r: 8 });
      }
    }
  }

  private loseBall() {
    this.lives--;
    this.combo = 0;
    this.fever = 0;
    audio.resetCombo();
    this.timeScale = 0.35;
    this.flash(0.3, '#ff2d95');
    this.shake(10, 0.35);
    if (this.lives <= 0) {
      this.die();
      return;
    }
    audio.play('hit');
    this.banner.show(`${this.lives} BALL${this.lives > 1 ? 'S' : ''} LEFT`, 'Tap to launch', '#ff2d95', 1.4);
    this.serve();
  }

  private clearLevel() {
    this.phase = 'clear';
    this.phaseT = 0;
    this.balls = [];
    this.bolts = [];
    this.addScore(100 * this.level);
    this.banner.show('LEVEL CLEAR!', `+${100 * this.level} bonus`, this.theme, 1.7);
    this.flash(0.3, this.theme);
    this.levelClear(this.level);
    // confetti
    for (let i = 0; i < 5; i++) {
      this.burst(this.w * (0.15 + i * 0.175), this.h * 0.3, 16, ROW_COLORS[i % ROW_COLORS.length], 320, 5);
    }
  }

  private die() {
    this.alive = false;
    this.deathTimer = 0;
    this.shake(16, 0.5);
    this.flash(0.4, this.theme);
    audio.play('explode');
    this.gameOver({ canRevive: true, reason: 'Out of balls', bestCombo: this.bestCombo, extra: { level: this.level } });
  }

  // ---- render ---------------------------------------------------------------

  protected render(ctx: CanvasRenderingContext2D) {
    const { w, h } = this;
    this.backdrop?.render(ctx, w, h);

    // play area frame
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, 92, w, h - 92);
    ctx.fillStyle = rgba(this.theme, 0.5);
    ctx.fillRect(0, 92, w, 2);

    // bricks
    for (const br of this.bricks) {
      if (br.dead || br.enter <= 0) continue;
      const s = br.enter < 1 ? easeOutBack(br.enter) : 1;
      const cx = br.x + br.w / 2;
      const cy = br.y + br.h / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(s, s);
      const bw = br.w;
      const bh = br.h;
      roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, 5);
      ctx.fillStyle = br.maxHp > 1 ? '#2b1b3d' : br.color;
      ctx.shadowColor = br.color;
      ctx.shadowBlur = br.flash > 0 ? 22 : 9;
      ctx.fill();
      ctx.shadowBlur = 0;
      if (br.maxHp > 1) {
        ctx.strokeStyle = br.color;
        ctx.lineWidth = 2;
        ctx.stroke();
        if (br.hp < br.maxHp) {
          // cracks
          ctx.strokeStyle = 'rgba(255,255,255,0.7)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(-bw * 0.2, -bh / 2);
          ctx.lineTo(-bw * 0.05, 0);
          ctx.lineTo(-bw * 0.18, bh / 2);
          ctx.moveTo(-bw * 0.05, 0);
          ctx.lineTo(bw * 0.2, bh * 0.1);
          ctx.stroke();
        }
      } else {
        // gloss
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        roundRectPath(ctx, -bw / 2 + 3, -bh / 2 + 2, bw - 6, bh * 0.32, 3);
        ctx.fill();
      }
      if (br.flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${br.flash * 0.6})`;
        roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, 5);
        ctx.fill();
      }
      if (br.power) {
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = POWER_COLOR[br.power];
        ctx.shadowBlur = 8;
        this.drawPowerGlyph(ctx, br.power, 0, 0, 7);
        ctx.shadowBlur = 0;
      }
      ctx.restore();
    }

    // capsules
    for (const c of this.capsules) {
      const col = POWER_COLOR[c.power];
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(Math.sin(this.elapsed * 6) * 0.15);
      ctx.fillStyle = '#0b0714';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      roundRectPath(ctx, -16, -11, 32, 22, 11);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      this.drawPowerGlyph(ctx, c.power, 0, 0, 6.5);
      ctx.restore();
    }

    // bolts
    ctx.fillStyle = '#ffe9a8';
    ctx.shadowColor = '#ffb020';
    ctx.shadowBlur = 10;
    for (const bolt of this.bolts) ctx.fillRect(bolt.x - 2, bolt.y - 14, 4, 16);
    ctx.shadowBlur = 0;

    // ball trail + balls
    for (let i = 1; i < this.ballTrail.length; i++) {
      const t = this.ballTrail[i];
      const a = i / this.ballTrail.length;
      ctx.fillStyle = rgba(t.fever ? '#ffb020' : this.theme, a * 0.45);
      ctx.beginPath();
      ctx.arc(t.x, t.y, 7 * a, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of this.balls) {
      const col = this.fever > 0 ? '#ffb020' : '#ffffff';
      const g = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r * 3.4);
      g.addColorStop(0, rgba(this.fever > 0 ? '#ff8a00' : this.theme, 0.85));
      g.addColorStop(1, rgba(this.fever > 0 ? '#ff8a00' : this.theme, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.shadowColor = this.fever > 0 ? '#ff8a00' : this.theme;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // paddle
    const half = this.paddleW / 2;
    const py = this.paddleY;
    ctx.fillStyle = rgba(this.theme, 0.25);
    ctx.beginPath();
    ctx.ellipse(this.paddleX, py + 6, half * 1.05, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    roundRectPath(ctx, this.paddleX - half, py - 9, this.paddleW, 16, 8);
    const pg = ctx.createLinearGradient(this.paddleX - half, 0, this.paddleX + half, 0);
    pg.addColorStop(0, this.theme);
    pg.addColorStop(0.5, '#ffffff');
    pg.addColorStop(1, this.theme);
    ctx.fillStyle = pg;
    ctx.shadowColor = this.theme;
    ctx.shadowBlur = 20;
    ctx.fill();
    ctx.shadowBlur = 0;
    if (this.laserT > 0) {
      ctx.fillStyle = '#ffb020';
      ctx.fillRect(this.paddleX - half + 6, py - 15, 8, 7);
      ctx.fillRect(this.paddleX + half - 14, py - 15, 8, 7);
    }

    // HUD
    ctx.textBaseline = 'middle';
    ctx.font = '900 13px Arial';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText(`LVL ${this.level}`, 14, 108);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(w - 18 - i * 18, 108, 6, 0, Math.PI * 2);
      ctx.fillStyle = i < this.lives ? this.theme : 'rgba(255,255,255,0.12)';
      ctx.fill();
    }
    if (this.combo >= 2) drawPill(ctx, w / 2, 108, `COMBO x${this.combo}`, this.theme);
    if (this.fever > 0) drawArcGauge(ctx, w - 70, 108, 9, this.fever / 5, '#ffb020', 3);
    if (this.phase === 'serve' && this.alive && !this.ready) {
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255,255,255,${0.55 + 0.45 * Math.sin(this.elapsed * 5)})`;
      ctx.font = '800 14px Arial';
      ctx.fillText('TAP TO LAUNCH', w / 2, py - 44);
    }
  }

  private drawPowerGlyph(ctx: CanvasRenderingContext2D, p: Power, x: number, y: number, s: number) {
    ctx.strokeStyle = POWER_COLOR[p];
    ctx.fillStyle = POWER_COLOR[p];
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (p === 'wide') {
      ctx.beginPath();
      ctx.moveTo(x - s, y);
      ctx.lineTo(x - s * 0.4, y - s * 0.6);
      ctx.moveTo(x - s, y);
      ctx.lineTo(x - s * 0.4, y + s * 0.6);
      ctx.moveTo(x + s, y);
      ctx.lineTo(x + s * 0.4, y - s * 0.6);
      ctx.moveTo(x + s, y);
      ctx.lineTo(x + s * 0.4, y + s * 0.6);
      ctx.moveTo(x - s, y);
      ctx.lineTo(x + s, y);
      ctx.stroke();
    } else if (p === 'multi') {
      for (const [dx, dy] of [[-0.6, 0.4], [0.6, 0.4], [0, -0.6]]) {
        ctx.beginPath();
        ctx.arc(x + dx * s, y + dy * s, s * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (p === 'slow') {
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.55);
      ctx.lineTo(x, y + 0.5);
      ctx.lineTo(x + s * 0.5, y + s * 0.4);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.lineTo(x + s * 0.6, y + s * 0.6);
      ctx.lineTo(x - s * 0.6, y + s * 0.6);
      ctx.closePath();
      ctx.fill();
    }
  }
}
