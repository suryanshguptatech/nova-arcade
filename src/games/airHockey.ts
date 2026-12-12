/**
 * AIR HOCKEY — 1v1 against the machine.
 * Drag your mallet in the bottom half. Real momentum transfer, wall bounces,
 * an AI that gets quicker every match you win. First to five.
 */
import { BaseGame, type InputPoint } from '../engine/base';
import { audio, MUSIC } from '../engine/audio';
import { clamp, rand, rgba, roundRect } from '../engine/utils';
import { drawPill } from '../engine/ui';
import type { GameCategory } from '../types/game';

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export class AirHockeyGame extends BaseGame {
  static meta = {
    id: 'air-hockey',
    title: 'Air Hockey',
    tagline: 'First to five. The machine fights back.',
    category: 'sports' as GameCategory,
    accent: '#00e5ff',
    difficulty: 'medium' as const,
    trending: true,
    badge: 'NEW' as const,
    thumbFocus: [50, 52] as [number, number],
    controls: 'Drag your mallet · first to 5 goals',
    how: 'Drag your mallet · first to 5 goals',
  };

  private puck: Body = { x: 0, y: 0, vx: 0, vy: 0, r: 16 };
  private meTarget = { x: 0, y: 0 };
  private me: Body = { x: 0, y: 0, vx: 0, vy: 0, r: 30 };
  private ai: Body = { x: 0, y: 0, vx: 0, vy: 0, r: 30 };
  private meScore = 0;
  private aiScore = 0;
  private match = 1;
  private alive = false;
  private deathTimer = 0;
  private serveT = 0;
  private goalT = 0;
  private trail: { x: number; y: number }[] = [];
  private table = { x: 0, y: 0, w: 0, h: 0, goalW: 0 };
  /** where the AI believes the puck is (lags the real puck) */
  private aiSees = { x: 0, y: 0 };

  protected reset() {
    this.useBackdrop('sport', 'drift', 40);
    this.music = MUSIC.sport;
    this.readyTitle = 'AIR HOCKEY';
    this.readyHint = 'Drag your mallet · first to 5 goals';
    this.readyY = 0.56;
    this.meScore = 0;
    this.aiScore = 0;
    this.match = 1;
    this.alive = true;
    this.deathTimer = 0;
    this.goalT = 0;
    this.stillT = 0;
    this.trail = [];
    this.layout();
    this.meTarget = { x: this.table.x + this.table.w / 2, y: this.me.y };
    this.me.x = this.ai.x = this.table.x + this.table.w / 2;
    this.resetPositions(1);
  }

  protected onResize() {
    this.layout();
  }

  private layout() {
    const margin = 10;
    const top = clamp(this.h * 0.185, 128, 156);
    this.table = { x: margin, y: top, w: this.w - margin * 2, h: this.h - top - 20, goalW: Math.min(190, this.w * 0.44) };
    // scale the pieces with the table so short (landscape) tables stay playable
    const s = clamp(Math.min(this.table.h / 620, this.table.w / 370), 0.6, 1);
    this.me.r = this.ai.r = 30 * s;
    this.puck.r = 16 * s;
    this.me.y = this.table.y + this.table.h * 0.82;
    this.ai.y = this.table.y + this.table.h * 0.16;
  }

  /** serveT > 0 pauses play before the puck drops toward `toward` (1 = you, -1 = AI). */
  private resetPositions(toward: number) {
    this.puck.x = this.table.x + this.table.w / 2;
    this.puck.y = this.table.y + this.table.h / 2;
    this.puck.vx = 0;
    this.puck.vy = toward * 120;
    this.serveT = 1.1;
    this.trail = [];
  }

  revive(): boolean {
    if (!this.over) return false;
    this.aiScore = Math.min(this.aiScore, 3);
    this.alive = true;
    this.over = false;
    this.deathTimer = 0;
    this.resetPositions(-1);
    this.banner.show('ONE MORE CHANCE!', `AI pulled back to ${this.aiScore}`, this.theme, 1.5);
    return true;
  }

  protected onPointerDown(p: InputPoint) {
    this.begin();
    this.meTarget.x = p.x;
    this.meTarget.y = p.y;
  }

  protected onPointerMove(p: InputPoint) {
    if (this.ready) return;
    this.meTarget.x = p.x;
    this.meTarget.y = p.y;
  }

  protected onKeyDown(key: string) {
    if (this.begin()) return;
    const step = 34;
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') this.meTarget.x -= step;
    if (key === 'ArrowRight' || key === 'd' || key === 'D') this.meTarget.x += step;
    if (key === 'ArrowUp' || key === 'w' || key === 'W') this.meTarget.y -= step;
    if (key === 'ArrowDown' || key === 's' || key === 'S') this.meTarget.y += step;
  }

  protected update(dt: number) {
    const T = this.table;
    const midY = T.y + T.h / 2;
    const clampMe = (x: number, y: number) => ({ x: clamp(x, T.x + this.me.r, T.x + T.w - this.me.r), y: clamp(y, midY + this.me.r, T.y + T.h - this.me.r) });

    // --- player mallet: follow the target, track velocity for momentum transfer ---
    const target = clampMe(this.meTarget.x, this.meTarget.y);
    const nx = this.me.x + (target.x - this.me.x) * Math.min(1, dt * 28);
    const ny = this.me.y + (target.y - this.me.y) * Math.min(1, dt * 28);
    this.me.vx = (nx - this.me.x) / Math.max(dt, 1e-4);
    this.me.vy = (ny - this.me.y) / Math.max(dt, 1e-4);
    this.me.x = nx;
    this.me.y = ny;

    if (!this.alive) {
      this.deathTimer += dt;
      return;
    }
    if (this.goalT > 0) {
      this.goalT -= dt;
      if (this.goalT <= 0) {
        if (this.matchOver()) return;
        this.resetPositions(this.lastScorer === 'ai' ? 1 : -1);
      }
      return;
    }

    // --- AI ---
    this.updateAI(dt, midY);

    // --- serve delay ---
    if (this.serveT > 0) {
      this.serveT -= dt;
      this.puck.vx = 0;
      this.puck.vy = 0;
      return;
    }

    // --- puck physics ---
    this.puck.x += this.puck.vx * dt;
    this.puck.y += this.puck.vy * dt;
    const friction = Math.pow(0.35, dt); // loses ~65% per second
    this.puck.vx *= friction;
    this.puck.vy *= friction;
    const sp = Math.hypot(this.puck.vx, this.puck.vy);
    const maxSp = 1500;
    if (sp > maxSp) {
      this.puck.vx *= maxSp / sp;
      this.puck.vy *= maxSp / sp;
    }
    // side walls
    if (this.puck.x < T.x + this.puck.r) {
      this.puck.x = T.x + this.puck.r;
      this.puck.vx = Math.abs(this.puck.vx) * 0.96;
      this.wallHit();
    } else if (this.puck.x > T.x + T.w - this.puck.r) {
      this.puck.x = T.x + T.w - this.puck.r;
      this.puck.vx = -Math.abs(this.puck.vx) * 0.96;
      this.wallHit();
    }
    // end walls, except inside the goal mouth
    const cx = this.puck.x;
    const inGoalMouth = Math.abs(cx - (T.x + T.w / 2)) < T.goalW / 2 - this.puck.r * 0.2;
    if (!inGoalMouth) {
      if (this.puck.y < T.y + this.puck.r) {
        this.puck.y = T.y + this.puck.r;
        this.puck.vy = Math.abs(this.puck.vy) * 0.96;
        this.wallHit();
      } else if (this.puck.y > T.y + T.h - this.puck.r) {
        this.puck.y = T.y + T.h - this.puck.r;
        this.puck.vy = -Math.abs(this.puck.vy) * 0.96;
        this.wallHit();
      }
    } else {
      if (this.puck.y < T.y - this.puck.r) this.goal('me');
      else if (this.puck.y > T.y + T.h + this.puck.r) this.goal('ai');
    }

    // --- mallet collisions ---
    this.collideMallet(this.me);
    this.collideMallet(this.ai);

    // --- stuck puck: nobody can reach it → face-off ---
    if (Math.hypot(this.puck.vx, this.puck.vy) < 25) {
      this.stillT += dt;
      if (this.stillT > 3.5) {
        this.stillT = 0;
        // give the serve to whoever is NOT holding the stuck half
        this.resetPositions(this.puck.y < midY ? 1 : -1);
        this.banner.show('FACE-OFF!', 'Puck back in play', this.theme, 1.1);
        audio.play('whoosh');
      }
    } else {
      this.stillT = 0;
    }

    // trail
    if (sp > 120) {
      this.trail.push({ x: this.puck.x, y: this.puck.y });
      if (this.trail.length > 14) this.trail.shift();
    } else if (this.trail.length) this.trail.shift();
  }

  private wallHit() {
    if (Math.hypot(this.puck.vx, this.puck.vy) > 140) audio.play('bounce');
  }

  private collideMallet(m: Body) {
    const dx = this.puck.x - m.x;
    const dy = this.puck.y - m.y;
    const d = Math.hypot(dx, dy);
    const min = this.puck.r + m.r;
    if (d >= min || d === 0) return;
    const nx = dx / d;
    const ny = dy / d;
    // separate
    this.puck.x = m.x + nx * min;
    this.puck.y = m.y + ny * min;
    // impulse: treat the mallet as infinitely heavy
    const rvx = this.puck.vx - m.vx;
    const rvy = this.puck.vy - m.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const e = 0.92;
      this.puck.vx -= (1 + e) * vn * nx;
      this.puck.vy -= (1 + e) * vn * ny;
      const power = Math.min(1, Math.abs(vn) / 900);
      this.particles.sparks(this.puck.x - nx * this.puck.r, this.puck.y - ny * this.puck.r, -nx, -ny, 6 + Math.floor(power * 10), '#ffffff', 260);
      this.shake(2 + power * 6, 0.12);
      audio.play(power > 0.5 ? 'hit' : 'bounce');
    }
  }

  private updateAI(dt: number, midY: number) {
    const T = this.table;
    // Difficulty grows slowly with each match and the AI eases off when it leads.
    const lead = this.aiScore - this.meScore;
    const level = clamp(1 + (this.match - 1) * 0.12 - lead * 0.12 - (lead < 0 ? -lead * 0.04 : 0), 0.55, 1.5);
    // The AI only "sees" the puck through a lag — sharp angled shots wrong-foot it.
    const lag = 0.28 / level;
    this.aiSees.x += (this.puck.x - this.aiSees.x) * Math.min(1, dt / lag);
    this.aiSees.y += (this.puck.y - this.aiSees.y) * Math.min(1, dt / lag);
    const sx = this.aiSees.x;
    const sy = this.aiSees.y;
    const homeX = T.x + T.w / 2;
    const defendY = T.y + T.h * 0.16;
    const minY = T.y + this.ai.r + 4;
    const puckSpeed = Math.hypot(this.puck.vx, this.puck.vy);
    const gap = this.puck.r + this.ai.r + 4;

    let tx = homeX;
    let ty = defendY;
    let speed = 310 * level;
    if (this.serveT > 0) {
      tx = homeX;
      ty = defendY;
    } else if (sy < midY - 10 && puckSpeed < 320) {
      // a slow puck in our half: line up behind it, then drive it goalward
      const behindY = sy - gap;
      if (behindY >= minY) {
        const inPlace = Math.hypot(sx - this.ai.x, behindY - this.ai.y) < gap * 0.5;
        if (inPlace) {
          // aim through the puck at the player's goal, with human error
          const gx = homeX + rand(-1, 1) * T.goalW * 0.75;
          const ax = sx - gx;
          const ay = sy - (T.y + T.h);
          const al = Math.hypot(ax, ay) || 1;
          tx = sx + (ax / al) * 8;
          ty = sy + (ay / al) * 8;
          speed = 620 * level;
        } else {
          tx = sx;
          ty = behindY;
          speed = 470 * level;
        }
      } else {
        // no room behind (puck against our back wall): nudge it in from the side
        const side = sx <= homeX ? 1 : -1;
        const inPlace = Math.abs(this.ai.y - sy) < gap * 0.5 && Math.abs(this.ai.x - (sx + side * gap)) < gap * 0.5;
        tx = inPlace ? sx : sx + side * gap;
        ty = inPlace ? sy : Math.max(minY, sy);
        speed = 420 * level;
      }
    } else if (sy < this.ai.y - 8) {
      // puck slipped behind the AI: slide around it instead of knocking it into our own goal
      tx = sx < this.ai.x ? sx + 110 : sx - 110;
      ty = this.ai.y;
      speed = 340 * level;
    } else {
      // shadow the puck's line, but no faster than the AI can move
      tx = homeX + clamp((sx - homeX) * 0.75, -T.goalW * 0.8, T.goalW * 0.8);
      ty = defendY;
    }
    tx = clamp(tx, T.x + this.ai.r, T.x + T.w - this.ai.r);
    ty = clamp(ty, minY, midY - this.ai.r - 4);

    const dx = tx - this.ai.x;
    const dy = ty - this.ai.y;
    const d = Math.hypot(dx, dy);
    const step = Math.min(d, speed * dt);
    const nx = d > 0.5 ? this.ai.x + (dx / d) * step : this.ai.x;
    const ny = d > 0.5 ? this.ai.y + (dy / d) * step : this.ai.y;
    this.ai.vx = (nx - this.ai.x) / Math.max(dt, 1e-4);
    this.ai.vy = (ny - this.ai.y) / Math.max(dt, 1e-4);
    this.ai.x = nx;
    this.ai.y = ny;
  }

  private lastScorer: 'me' | 'ai' = 'me';
  /** seconds the puck has sat still — a stuck puck gets re-served */
  private stillT = 0;

  private goal(who: 'me' | 'ai') {
    this.lastScorer = who;
    if (who === 'me') this.meScore++;
    else this.aiScore++;
    this.goalT = 1.5;
    this.addScore(who === 'me' ? 100 : 0);
    const gy = who === 'me' ? this.table.y : this.table.y + this.table.h;
    this.burst(this.puck.x, gy, 40, who === 'me' ? this.theme : '#ff2d95', 420, 5);
    this.particles.ring(this.puck.x, gy, who === 'me' ? this.theme : '#ff2d95', 90);
    this.flash(0.25, who === 'me' ? this.theme : '#ff2d95');
    this.shake(12, 0.4);
    this.timeScale = 0.3;
    audio.play(who === 'me' ? 'levelup' : 'explode');
    this.banner.show(who === 'me' ? 'GOAL!' : 'AI SCORES', `${this.meScore} — ${this.aiScore}`, who === 'me' ? this.theme : '#ff2d95', 1.3);
    if (who === 'me' && this.meScore >= 5) {
      this.match++;
      this.addScore(300);
      this.banner.show('YOU WIN!', `Match ${this.match} starts · AI is faster`, '#ffd700', 2.2);
      this.meScore = 0;
      this.aiScore = 0;
      this.levelClear(this.match - 1);
      this.goalT = 2.2;
      for (let i = 0; i < 6; i++) this.burst(this.w * (0.1 + i * 0.16), this.h * 0.4, 18, [this.theme, '#ffd700', '#ff2d95'][i % 3], 380, 5);
    }
    if (who === 'ai' && this.aiScore >= 5) {
      this.alive = false;
      this.deathTimer = 0;
      this.gameOver({ canRevive: true, reason: 'The machine took the match', extra: { match: this.match } });
    }
  }

  private matchOver() {
    return !this.alive;
  }

  protected render(ctx: CanvasRenderingContext2D) {
    const { w, h } = this;
    const T = this.table;
    this.backdrop?.render(ctx, w, h);

    // table
    roundRect(ctx, T.x, T.y, T.w, T.h, 18);
    ctx.fillStyle = '#0b1f33';
    ctx.fill();
    ctx.strokeStyle = rgba(this.theme, 0.6);
    ctx.lineWidth = 3;
    ctx.stroke();
    // center line + face-off circle
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(T.x, T.y + T.h / 2);
    ctx.lineTo(T.x + T.w, T.y + T.h / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(T.x + T.w / 2, T.y + T.h / 2, Math.min(70, T.w * 0.18), 0, Math.PI * 2);
    ctx.stroke();
    // goal creases
    const gx = T.x + T.w / 2;
    for (const [gy, col] of [
      [T.y, '#ff2d95'],
      [T.y + T.h, this.theme],
    ] as [number, string][]) {
      ctx.fillStyle = rgba(col, 0.18);
      ctx.beginPath();
      ctx.arc(gx, gy, T.goalW * 0.62, gy === T.y ? 0 : Math.PI, gy === T.y ? Math.PI : Math.PI * 2);
      ctx.fill();
      // goal mouth
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 14;
      ctx.fillRect(gx - T.goalW / 2, gy - 3, T.goalW, 6);
      ctx.shadowBlur = 0;
    }

    // serve countdown
    if (this.serveT > 0 && !this.ready) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = `rgba(255,255,255,${0.4 + 0.4 * Math.sin(this.elapsed * 8)})`;
      ctx.font = '900 15px Arial';
      ctx.fillText('GET READY', gx, T.y + T.h / 2 - 46);
    }

    // puck trail
    for (let i = 1; i < this.trail.length; i++) {
      const a = i / this.trail.length;
      ctx.fillStyle = rgba('#ffffff', a * 0.35);
      ctx.beginPath();
      ctx.arc(this.trail[i].x, this.trail[i].y, this.puck.r * a, 0, Math.PI * 2);
      ctx.fill();
    }

    // puck
    const pg = ctx.createRadialGradient(this.puck.x - 5, this.puck.y - 5, 2, this.puck.x, this.puck.y, this.puck.r);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(1, '#94a3b8');
    ctx.fillStyle = pg;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(this.puck.x, this.puck.y, this.puck.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.stroke();

    this.drawMallet(ctx, this.ai, '#ff2d95');
    this.drawMallet(ctx, this.me, this.theme);

    // scoreboard
    drawPill(ctx, w / 2, 112, `YOU ${this.meScore}  —  ${this.aiScore} AI  ·  MATCH ${this.match}`, '#ffffff', 'rgba(0,0,0,0.5)', '900 13px Arial');
  }

  private drawMallet(ctx: CanvasRenderingContext2D, m: Body, color: string) {
    ctx.save();
    ctx.translate(m.x, m.y);
    // base
    const g = ctx.createRadialGradient(-m.r * 0.3, -m.r * 0.3, m.r * 0.1, 0, 0, m.r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, color);
    g.addColorStop(1, shade(color));
    ctx.fillStyle = g;
    ctx.shadowColor = color;
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(0, 0, m.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // knob
    ctx.fillStyle = shade(color);
    ctx.beginPath();
    ctx.arc(0, 0, m.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(-m.r * 0.12, -m.r * 0.14, m.r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function shade(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const f = (c: number) => Math.round(c * 0.5);
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
