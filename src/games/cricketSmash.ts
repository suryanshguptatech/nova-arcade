/**
 * CRICKET SMASH — timing batting.
 * The bowler sends down fast balls, slower balls, swing and bouncers. Tap when
 * the ball reaches the crease to send it to the fence. Leave the wide ones —
 * a swing and a miss on a straight one is bowled. Three wickets, endless overs.
 */
import { BaseGame } from '../engine/base';
import { audio, MUSIC } from '../engine/audio';
import { clamp, rand, rgba, roundRect, easeOutCubic } from '../engine/utils';
import { drawPill, roundRectPath } from '../engine/ui';
import type { GameCategory } from '../types/game';

type Delivery = 'fast' | 'medium' | 'slow' | 'swing' | 'bouncer';

interface Ball {
  t: number;
  dur: number;
  kind: Delivery;
  x0: number;
  x1: number;
  swing: number;
  hit: boolean;
  done: boolean;
  swung: boolean;
}

interface Flying {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  big: boolean;
}

export class CricketSmashGame extends BaseGame {
  static meta = {
    id: 'cricket-smash',
    title: 'Cricket Smash',
    tagline: 'Time the ball. Clear the ropes.',
    category: 'sports' as GameCategory,
    accent: '#a3ff12',
    difficulty: 'medium' as const,
    trending: true,
    badge: 'NEW' as const,
    thumbFocus: [50, 70] as [number, number],
    controls: 'Tap when the ball reaches the crease',
    how: 'Tap as the ball crosses the crease · leave wide balls',
  };

  private ball: Ball | null = null;
  private flying: Flying[] = [];
  private runs = 0;
  private wickets = 3;
  private balls = 0;
  private streak = 0;
  private bestStreak = 0;
  private alive = false;
  private deathTimer = 0;
  private nextBallT = 1;
  private batSwing = 0;
  private resultText = '';
  private resultColor = '#ffffff';
  private resultT = 0;
  private creaseY = 0;
  private startY = 150;
  private stumpsX = 0;
  private stumpPieces: { x: number; y: number; vx: number; vy: number; rot: number; vrot: number }[] = [];
  private crowdFlash = 0;
  private lastJudgement: 'perfect' | 'great' | 'good' | 'early' | 'late' | null = null;
  private milestone = 0;

  protected reset() {
    this.music = MUSIC.sport;
    this.useBackdrop('sport', 'drift', 30);
    this.readyTitle = 'CRICKET SMASH';
    this.readyHint = 'Tap as the ball crosses the crease · leave wide balls';
    this.readyY = 0.42;
    this.ball = null;
    this.flying = [];
    this.runs = 0;
    this.wickets = 3;
    this.balls = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.alive = true;
    this.deathTimer = 0;
    this.nextBallT = 1.2;
    this.batSwing = 0;
    this.resultText = '';
    this.resultT = 0;
    this.stumpPieces = [];
    this.crowdFlash = 0;
    this.lastJudgement = null;
    this.milestone = 0;
    this.layout();
  }

  protected onResize() {
    this.layout();
  }

  private layout() {
    this.creaseY = this.h * 0.7;
    this.startY = 150;
    this.stumpsX = this.w / 2;
  }

  revive(): boolean {
    if (!this.over) return false;
    this.wickets = 2;
    this.alive = true;
    this.over = false;
    this.deathTimer = 0;
    this.stumpPieces = [];
    this.ball = null;
    this.nextBallT = 1.2;
    this.banner.show('BACK IN!', '2 wickets restored', this.theme, 1.5);
    return true;
  }

  protected onPointerDown() {
    if (this.begin()) return;
    if (!this.alive || this.batSwing > 0) return;
    this.batSwing = 0.22;
    audio.play('whoosh');
    const b = this.ball;
    if (!b || b.hit || b.done) return;
    b.swung = true;
    const y = this.ballY(b);
    const dy = y - this.creaseY;
    const ady = Math.abs(dy);
    let runs = 0;
    // generous windows: touch taps arrive 60–100ms late
    if (ady < 24) {
      runs = 6;
      this.lastJudgement = 'perfect';
    } else if (ady < 52) {
      runs = 4;
      this.lastJudgement = 'great';
    } else if (ady < 84) runs = 2;
    else if (ady < 125) runs = 1;
    if (runs > 0) this.hitBall(b, runs, dy);
    else {
      this.lastJudgement = dy < 0 ? 'early' : 'late';
      audio.play('deny');
    }
  }

  protected onKeyDown(key: string) {
    if (key === ' ' || key === 'Enter' || key === 'ArrowUp') {
      if (this.begin()) return;
      this.onPointerDown();
    }
  }

  private ballY(b: Ball) {
    return this.startY + (this.creaseY + 30 - this.startY) * b.t;
  }

  private ballX(b: Ball) {
    return b.x0 + (b.x1 - b.x0) * b.t + Math.sin(b.t * Math.PI) * b.swing;
  }

  private hitBall(b: Ball, runs: number, dy: number) {
    b.hit = true;
    b.done = true;
    // the ball has left the bat — clear it so the bowler can send the next one
    this.ball = null;
    this.nextBallT = 1.5;
    this.runs += runs;
    this.addScore(runs * 10);
    const isBoundary = runs >= 4;
    if (isBoundary) {
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      if (this.streak > 1) {
        this.addScore(this.streak * 5);
        this.resultText = runs === 6 ? `SIX!  STREAK x${this.streak}` : `FOUR!  STREAK x${this.streak}`;
      } else this.resultText = runs === 6 ? 'SIX!' : 'FOUR!';
      this.resultColor = runs === 6 ? '#ffd700' : this.theme;
      this.crowdFlash = 1;
      this.shake(runs === 6 ? 10 : 6, 0.3);
      this.flash(runs === 6 ? 0.2 : 0.1, this.resultColor);
      audio.play(runs === 6 ? 'levelup' : 'power');
      for (let i = 0; i < (runs === 6 ? 30 : 16); i++) this.burst(this.w / 2 + rand(-80, 80), this.creaseY - 20, 1, this.resultColor, 420, 4);
    } else {
      this.streak = 0;
      this.resultText = `${runs} RUN${runs > 1 ? 'S' : ''}`;
      this.resultColor = '#ffffff';
      audio.play('hit');
    }
    this.resultT = 1.1;
    // ball flies off toward the crowd
    const dir = dy < 0 ? 1 : -1; // early = pulled behind, late = driven straight
    this.flying.push({
      x: this.ballX(b),
      y: this.creaseY,
      vx: dir * rand(260, 520) + (runs === 6 ? rand(-200, 200) : 0),
      vy: -rand(500, runs === 6 ? 1000 : 760),
      life: 1.2,
      big: runs === 6,
    });
    const milestoneNow = Math.floor(this.runs / 25);
    if (milestoneNow > this.milestone) {
      this.milestone = milestoneNow;
      this.banner.show(milestoneNow * 25 === 50 ? 'FIFTY!' : `${milestoneNow * 25} RUNS!`, 'Keep going', '#ffd700', 1.6);
      this.addScore(50);
    }
  }

  private bowled(b: Ball) {
    this.wickets--;
    this.streak = 0;
    this.alive = this.wickets > 0;
    this.shake(14, 0.45);
    this.flash(0.35, '#ff2d95');
    audio.play('explode');
    // stumps explode
    for (let i = 0; i < 3; i++) {
      this.stumpPieces.push({ x: this.stumpsX - 14 + i * 14, y: this.creaseY + 46, vx: rand(-160, 160), vy: rand(-420, -220), rot: 0, vrot: rand(-8, 8) });
    }
    this.resultText = 'BOWLED!';
    this.resultColor = '#ff2d95';
    this.resultT = 1.4;
    if (!this.alive) {
      this.deathTimer = 0;
      this.gameOver({ canRevive: true, reason: 'All out', extra: { runs: this.runs, balls: this.balls, bestStreak: this.bestStreak } });
    }
  }

  protected update(dt: number) {
    this.batSwing = Math.max(0, this.batSwing - dt);
    this.resultT = Math.max(0, this.resultT - dt);
    this.crowdFlash = Math.max(0, this.crowdFlash - dt * 1.5);
    for (const f of this.flying) {
      f.vy += 900 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.life -= dt;
    }
    this.flying = this.flying.filter((f) => f.life > 0 && f.y < this.h + 60);
    for (const s of this.stumpPieces) {
      s.vy += 1400 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vrot * dt;
    }
    if (!this.alive) {
      this.deathTimer += dt;
      return;
    }

    const b = this.ball;
    if (b) {
      if (!b.done) {
        b.t += dt / b.dur;
        if (b.t >= 1) {
          b.done = true;
          // straight ones hit the stumps when left or missed
          if (Math.abs(b.x1 - this.stumpsX) < 22) this.bowled(b);
          else {
            this.resultText = b.swung ? 'BEATEN — LUCKY!' : 'GOOD LEAVE';
            this.resultColor = 'rgba(255,255,255,0.8)';
            this.resultT = 0.8;
          }
          this.ball = null;
          this.nextBallT = 1.3;
        }
      }
    } else {
      this.nextBallT -= dt;
      if (this.nextBallT <= 0) this.deliver();
    }
  }

  private deliver() {
    const d = clamp(this.balls / 40, 0, 1);
    const roll = Math.random();
    let kind: Delivery = 'medium';
    if (d > 0.1 && roll < 0.2 + d * 0.15) kind = 'fast';
    else if (d > 0.2 && roll < 0.4 + d * 0.1) kind = 'swing';
    else if (d > 0.35 && roll < 0.55) kind = 'bouncer';
    else if (d > 0.25 && roll < 0.7) kind = 'slow';
    // 62% of deliveries target the stumps; the rest are wide and best left
    const onStumps = Math.random() < 0.62;
    const line = onStumps ? rand(-12, 12) : (Math.random() < 0.5 ? -1 : 1) * rand(60, 95);
    const baseDur = { fast: 0.52, medium: 0.68, slow: 0.92, swing: 0.7, bouncer: 0.6 }[kind];
    this.ball = {
      t: 0,
      dur: baseDur * (1 - d * 0.22),
      kind,
      x0: this.w / 2 + rand(-10, 10),
      x1: this.w / 2 + line,
      swing: kind === 'swing' ? rand(-60, 60) : 0,
      hit: false,
      done: false,
      swung: false,
    };
    this.balls++;
    this.stumpPieces = [];
    this.lastJudgement = null;
    audio.play('whoosh');
    this.banner.hide();
  }

  protected render(ctx: CanvasRenderingContext2D) {
    const { w, h } = this;
    this.backdrop?.render(ctx, w, h);
    const t = this.elapsed;

    // outfield with mowing stripes
    const g = ctx.createRadialGradient(w / 2, this.creaseY, 40, w / 2, this.creaseY, h * 0.9);
    g.addColorStop(0, '#15803d');
    g.addColorStop(0.6, '#166534');
    g.addColorStop(1, '#052e16');
    ctx.fillStyle = g;
    ctx.fillRect(0, 96, w, h - 96);
    for (let y = 96, i = 0; y < h; y += 44, i++) {
      if (i % 2 === 0) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      ctx.fillRect(0, y, w, 44);
    }
    // 30-yard circle + boundary rope
    ctx.setLineDash([10, 12]);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(w / 2, this.creaseY - 30, w * 0.66, h * 0.31, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.ellipse(w / 2, this.creaseY - 40, w * 0.95, h * 0.42, 0, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();
    // fielders
    const fielders = [
      [0.16, 0.34], [0.84, 0.34], [0.09, 0.56], [0.91, 0.56], [0.3, 0.84], [0.7, 0.84], [0.5, 0.93],
    ];
    for (const [fx, fy] of fielders) {
      const x = w * fx;
      const y = h * fy + Math.sin(t * 2 + fx * 9) * 1.2;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(x, y + 12, 9, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b91c1c';
      roundRect(ctx, x - 6, y - 4, 12, 15, 5);
      ctx.fill();
      ctx.fillStyle = '#eab894';
      ctx.beginPath();
      ctx.arc(x, y - 9, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(x, y - 11, 5, Math.PI, Math.PI * 2);
      ctx.fill();
    }
    // crowd band + floodlights
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 96, w, 60);
    const kit = ['#e2e8f0', '#fda4af', '#fde68a', '#93c5fd', '#86efac', '#c4b5fd', '#fdba74'];
    for (let i = 0; i < 110; i++) {
      const cx = ((i * 37.7) % w) + Math.sin(i) * 2;
      ctx.fillStyle = kit[i % kit.length];
      ctx.globalAlpha = 0.16 + ((i * 31) % 40) / 200 + this.crowdFlash * 0.5 * (((i * 7) % 3) / 3);
      ctx.fillRect(cx, 108 + ((i * 13) % 40), 3, 3);
    }
    ctx.globalAlpha = 1;
    for (const lx of [w * 0.1, w * 0.9]) {
      const lg = ctx.createRadialGradient(lx, 100, 2, lx, 100, 80);
      lg.addColorStop(0, 'rgba(255,250,220,0.6)');
      lg.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(lx - 80, 20, 160, 160);
      ctx.fillStyle = '#fefce8';
      roundRect(ctx, lx - 16, 92, 32, 7, 3.5);
      ctx.fill();
    }
    // pitch strip with crease markings
    roundRect(ctx, w / 2 - 46, 150, 92, this.creaseY + 66 - 150, 8);
    ctx.fillStyle = '#d4b477';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(w / 2 - 34, 162, 68, 2);
    ctx.fillRect(w / 2 - 34, this.creaseY + 14, 68, 2);

    // crease line (the hitting zone)
    const pulse = 0.55 + 0.3 * Math.sin(t * 5);
    ctx.fillStyle = rgba(this.theme, pulse);
    ctx.fillRect(w / 2 - 60, this.creaseY - 1.5, 120, 3);

    // stumps (standing unless they've just been scattered)
    if (this.stumpPieces.length === 0) {
      for (let i = -1; i <= 1; i++) {
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(this.stumpsX + i * 14 - 2, this.creaseY + 20, 4, 30);
      }
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(this.stumpsX - 16, this.creaseY + 18, 32, 3);
    }
    for (const s of this.stumpPieces) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-2, -15, 4, 30);
      ctx.restore();
    }

    // flying balls
    for (const f of this.flying) {
      ctx.fillStyle = '#dc2626';
      ctx.shadowColor = '#dc2626';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.big ? 9 : 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(f.x - 1, f.y - 3, 2, 6);
    }

    // batsman (on the leg side) with pads, helmet and a raised bat
    const bx = this.w / 2 + 36;
    const by = this.creaseY + 62;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(bx, by + 4, 13, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // pads + legs
    ctx.fillStyle = '#f1f5f9';
    roundRect(ctx, bx - 9, by - 16, 7.5, 20, 3);
    ctx.fill();
    roundRect(ctx, bx + 1.5, by - 16, 7.5, 20, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.7)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(bx - 9, by - 11 + k * 5);
      ctx.lineTo(bx - 1.5, by - 11 + k * 5);
      ctx.moveTo(bx + 1.5, by - 11 + k * 5);
      ctx.lineTo(bx + 9, by - 11 + k * 5);
      ctx.stroke();
    }
    // torso
    ctx.fillStyle = '#1d4ed8';
    roundRect(ctx, bx - 10, by - 40, 20, 27, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(ctx, bx - 10, by - 40, 20, 7, 4);
    ctx.fill();
    // helmet with grille
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(bx, by - 47, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(bx, by - 47, 9.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineTo(bx, by - 47);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.moveTo(bx - 9, by - 42 + k * 3);
      ctx.lineTo(bx + 9, by - 42 + k * 3);
      ctx.stroke();
    }
    // bat: pivots at the hands, raised at rest and swept through the ball on a swing
    const k = this.batSwing > 0 ? easeOutCubic(1 - this.batSwing / 0.22) : 0;
    ctx.save();
    ctx.translate(bx - 9, by - 30);
    ctx.rotate(0.42 - k * 2.7);
    ctx.fillStyle = '#7c4a21';
    roundRect(ctx, -2.5, -16, 5, 17, 2.5);
    ctx.fill();
    ctx.fillStyle = '#ecd3a3';
    roundRect(ctx, -7, -54, 14, 39, 6);
    ctx.fill();
    ctx.strokeStyle = '#b9915a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(0, -17);
    ctx.stroke();
    // gloves
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, -3, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // bowler
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(this.w / 2, 150, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(this.w / 2 - 6, 158, 12, 14);

    // the ball
    const b = this.ball;
    if (b && !b.done) {
      const x = this.ballX(b);
      const y = this.ballY(b);
      // trail
      for (let i = 1; i <= 5; i++) {
        const tt = clamp(b.t - i * 0.03, 0, 1);
        const tx = b.x0 + (b.x1 - b.x0) * tt + Math.sin(tt * Math.PI) * b.swing;
        const ty = this.startY + (this.creaseY + 30 - this.startY) * tt;
        ctx.fillStyle = `rgba(220,38,38,${0.3 - i * 0.05})`;
        ctx.beginPath();
        ctx.arc(tx, ty, 6 - i * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      const scale = b.kind === 'bouncer' ? 1 + Math.sin(b.t * Math.PI * 2) * 0.35 : 1;
      ctx.fillStyle = '#dc2626';
      ctx.shadowColor = '#dc2626';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(x, y, 7 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fef2f2';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, 4 * scale, 0.4, 2.4);
      ctx.stroke();
      // timing ring hint
      const near = clamp(1 - Math.abs(y - this.creaseY) / 120, 0, 1);
      ctx.strokeStyle = rgba(this.theme, 0.2 + near * 0.6);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 14 + (1 - near) * 16, 0, Math.PI * 2);
      ctx.stroke();
    }

    // result text
    if (this.resultT > 0) {
      const a = clamp(this.resultT / 0.3, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = `900 ${this.resultText.length > 10 ? 26 : 38}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = this.resultColor;
      ctx.shadowColor = this.resultColor;
      ctx.shadowBlur = 20;
      ctx.fillText(this.resultText, w / 2, this.h * 0.4);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    // scoreboard
    drawPill(ctx, w / 2, 112, `${this.runs}/${3 - this.wickets}  ·  ${Math.floor(this.balls / 6)}.${this.balls % 6} ov`, '#ffffff', 'rgba(0,0,0,0.55)', '900 14px Arial');
    if (this.streak > 1) drawPill(ctx, w - 74, 112, `STREAK x${this.streak}`, '#ffd700');
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < this.wickets ? '#fde68a' : 'rgba(255,255,255,0.15)';
      ctx.fillRect(18 + i * 10, 106, 5, 14);
    }
  }
}
