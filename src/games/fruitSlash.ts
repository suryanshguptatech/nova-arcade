/**
 * FRUIT SLASH — swipe-to-slice arcade.
 * Fruits arc up from the bottom; swipe through them. Chain 3+ in one swipe for
 * combos, ice fruit slows time, gold pays big — bombs cost a life.
 */
import { BaseGame, type InputPoint } from '../engine/base';
import { audio, MUSIC } from '../engine/audio';
import { Backdrop } from '../engine/backdrop';
import { clamp, rand, rgba } from '../engine/utils';
import { drawPill } from '../engine/ui';
import type { GameCategory } from '../types/game';

type Kind = 'melon' | 'orange' | 'apple' | 'lemon' | 'gold' | 'bomb' | 'ice';

interface Fruit {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vrot: number;
  sliced: boolean;
}

interface Half {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vrot: number;
  side: -1 | 1;
  life: number;
}

interface Splat {
  x: number;
  y: number;
  r: number;
  color: string;
  life: number;
  seed: number;
}

const JUICE: Record<Kind, string> = {
  melon: '#ff3b5c',
  orange: '#ff9f1c',
  apple: '#ffe3e0',
  lemon: '#fff275',
  gold: '#ffd700',
  bomb: '#ff2d95',
  ice: '#bae6fd',
};
const POINTS: Record<Kind, number> = { melon: 1, orange: 2, apple: 2, lemon: 3, gold: 10, bomb: 0, ice: 2 };

export class FruitSlashGame extends BaseGame {
  static meta = {
    id: 'fruit-slash',
    title: 'Fruit Slash',
    tagline: 'Swipe to slice. Chain the combos.',
    category: 'arcade' as GameCategory,
    accent: '#ff6b35',
    difficulty: 'easy' as const,
    trending: true,
    badge: 'NEW' as const,
    thumbFocus: [50, 50] as [number, number],
    controls: 'Swipe across fruit to slice',
    how: 'Swipe through fruit · avoid bombs',
  };

  private fruits: Fruit[] = [];
  private halves: Half[] = [];
  private splats: Splat[] = [];
  private trail: { x: number; y: number; t: number }[] = [];
  private pressing = false;
  private lastPt: InputPoint | null = null;
  private lives = 3;
  private spawnT = 0.6;
  private alive = false;
  private deathTimer = 0;
  private combo = 0;
  private comboT = 0;
  private bestCombo = 0;
  private slicedCount = 0;
  private slowT = 0;
  private missFlash = 0;
  private G = 1500;

  protected reset() {
    this.backdrop = new Backdrop('fruit', 'drift', 50);
    this.music = MUSIC.action;
    this.readyTitle = 'FRUIT SLASH';
    this.readyHint = 'Swipe through fruit · avoid bombs';
    this.fruits = [];
    this.halves = [];
    this.splats = [];
    this.trail = [];
    this.pressing = false;
    this.lastPt = null;
    this.lives = 3;
    this.spawnT = 0.5;
    this.alive = true;
    this.deathTimer = 0;
    this.combo = 0;
    this.comboT = 0;
    this.bestCombo = 0;
    this.slicedCount = 0;
    this.slowT = 0;
    this.missFlash = 0;
    this.backdrop = new Backdrop('fruit', 'drift', 50);
  }

  revive(): boolean {
    if (!this.over) return false;
    this.lives = 2;
    this.alive = true;
    this.over = false;
    this.deathTimer = 0;
    this.fruits = this.fruits.filter((f) => f.kind !== 'bomb');
    this.banner.show('BACK IN ACTION!', '', this.theme, 1.3);
    return true;
  }

  protected onPointerDown(p: InputPoint) {
    this.begin();
    this.pressing = true;
    this.lastPt = p;
    this.trail.push({ x: p.x, y: p.y, t: this.elapsed });
    this.checkSlice(p, p);
  }

  protected onPointerMove(p: InputPoint) {
    if (!this.pressing || !this.alive) return;
    const prev = this.lastPt;
    this.lastPt = p;
    this.trail.push({ x: p.x, y: p.y, t: this.elapsed });
    if (this.trail.length > 24) this.trail.shift();
    if (prev) this.checkSlice(prev, p);
  }

  protected onPointerUp() {
    this.pressing = false;
    this.lastPt = null;
  }

  /** Segment vs circle test for every unsliced fruit. */
  private checkSlice(a: InputPoint, b: InputPoint) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    const ang = Math.atan2(dy, dx);
    for (const f of this.fruits) {
      if (f.sliced) continue;
      const t = clamp(((f.x - a.x) * dx + (f.y - a.y) * dy) / len2, 0, 1);
      const cx = a.x + dx * t;
      const cy = a.y + dy * t;
      const reach = f.r * 0.95 + 6;
      if ((f.x - cx) ** 2 + (f.y - cy) ** 2 > reach * reach) continue;
      this.slice(f, ang);
    }
  }

  private slice(f: Fruit, ang: number) {
    f.sliced = true;
    const juice = JUICE[f.kind];
    if (f.kind === 'bomb') {
      this.lives--;
      this.combo = 0;
      this.shake(18, 0.5);
      this.flash(0.7, '#ffffff');
      this.banner.show('BOMB!', this.lives > 0 ? `${this.lives} lives left` : '', '#ff2d95', 1.2);
      this.burst(f.x, f.y, 50, '#ffffff', 520, 6);
      this.burst(f.x, f.y, 30, '#ffb020', 380, 5);
      audio.play('explode');
      if (this.lives <= 0) this.die();
      return;
    }
    // split into two halves flying away from the blade
    const nx = Math.cos(ang + Math.PI / 2);
    const ny = Math.sin(ang + Math.PI / 2);
    for (const side of [-1, 1] as const) {
      this.halves.push({
        kind: f.kind,
        x: f.x + nx * side * 4,
        y: f.y + ny * side * 4,
        vx: f.vx * 0.6 + nx * side * rand(140, 240) + rand(-30, 30),
        vy: f.vy * 0.6 + ny * side * rand(140, 240) - 60,
        r: f.r,
        rot: f.rot,
        vrot: side * rand(3, 8),
        side,
        life: 1.6,
      });
    }
    this.splat(f.x, f.y, juice, f.r * 1.25);
    this.burst(f.x, f.y, 16, juice, 320, 4);
    this.burst(f.x, f.y, 5, '#ffffff', 220, 2.4);
    audio.play('slice');

    this.combo++;
    this.comboT = 0.35;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const pts = POINTS[f.kind];
    this.slicedCount++;
    this.addScore(pts);
    this.pop(f.x, f.y - f.r, `+${pts}`, juice, 17);
    if (this.combo >= 3) {
      const bonus = this.combo * 5;
      this.addScore(bonus);
      this.pop(this.w / 2, this.h * 0.35, `COMBO x${this.combo}!`, '#ffd700', 24 + this.combo * 2);
      audio.play('power');
      if (this.combo >= 4) this.timeScale = 0.35;
    }
    if (f.kind === 'ice') {
      this.slowT = 1.4;
      this.banner.show('SLOW-MO!', '', '#bae6fd', 0.9);
    }
    if (f.kind === 'gold') {
      this.flash(0.2, '#ffd700');
      this.banner.show('GOLDEN!', '+10', '#ffd700', 0.9);
    }
  }

  private splat(x: number, y: number, color: string, r: number) {
    this.splats.push({ x, y, r, color, life: 6, seed: Math.random() * 100 });
    if (this.splats.length > 14) this.splats.shift();
  }

  protected update(dt: number) {
    if (this.slowT > 0) {
      this.slowT -= dt;
      this.timeScale = 0.45;
    }
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;
    this.missFlash = Math.max(0, this.missFlash - dt * 2);
    for (const s of this.splats) s.life -= dt * 0.12;
    while (this.splats.length && this.splats[0].life <= 0) this.splats.shift();
    // fade swipe trail
    while (this.trail.length && this.elapsed - this.trail[0].t > 0.28) this.trail.shift();

    if (!this.alive) {
      this.deathTimer += dt;
      this.stepBodies(dt);
      return;
    }
    // gentle opening: ~8s of single fruit before volleys and bomb pressure ramp in
    const d = clamp((this.elapsed - 8) / 80, 0, 1);

    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.volley(d);
      this.spawnT = rand(1.25, 1.8) - d * 0.75;
    }

    for (let i = this.fruits.length - 1; i >= 0; i--) {
      const f = this.fruits[i];
      if (f.sliced) {
        this.fruits.splice(i, 1);
        continue;
      }
      f.vy += this.G * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += f.vrot * dt;
      if (f.y > this.h + f.r + 20 && f.vy > 0) {
        this.fruits.splice(i, 1);
        // dropped fruit costs a life (bombs and bonuses are free to drop) — not during the opening
        if (f.kind !== 'bomb' && f.kind !== 'gold' && f.kind !== 'ice' && this.elapsed > 8) {
          this.lives--;
          this.combo = 0;
          this.missFlash = 1;
          this.shake(6, 0.25);
          audio.play('deny');
          if (this.lives <= 0) this.die();
        }
      }
    }
    this.stepBodies(dt);
  }

  private stepBodies(dt: number) {
    for (let i = this.halves.length - 1; i >= 0; i--) {
      const hf = this.halves[i];
      hf.vy += this.G * dt;
      hf.x += hf.vx * dt;
      hf.y += hf.vy * dt;
      hf.rot += hf.vrot * dt;
      hf.life -= dt;
      if (hf.life <= 0 || hf.y > this.h + 80) this.halves.splice(i, 1);
    }
  }

  private volley(d: number) {
    const n = 1 + (Math.random() < 0.12 + d * 0.55 ? 1 : 0) + (Math.random() < d * 0.6 ? 1 : 0) + (Math.random() < d * 0.3 ? 1 : 0);
    const bombChance = 0.06 + d * 0.16;
    for (let i = 0; i < n; i++) {
      const roll = Math.random();
      let kind: Kind;
      if (roll < bombChance) kind = 'bomb';
      else if (roll < bombChance + 0.05) kind = 'gold';
      else if (roll < bombChance + 0.1) kind = 'ice';
      else kind = (['melon', 'orange', 'apple', 'lemon'] as Kind[])[Math.floor(Math.random() * 4)];
      const x0 = rand(this.w * 0.12, this.w * 0.88);
      const apex = rand(this.h * 0.5, this.h * 0.82);
      const vy = -Math.sqrt(2 * this.G * apex);
      const r = kind === 'melon' ? 36 : kind === 'lemon' ? 21 : kind === 'gold' ? 23 : 25;
      this.fruits.push({
        kind,
        x: x0,
        y: this.h + r + 10 + i * 30,
        vx: (this.w / 2 - x0) * rand(0.25, 0.6),
        vy,
        r,
        rot: rand(0, 6),
        vrot: rand(-3, 3),
        sliced: false,
      });
    }
  }

  private die() {
    this.alive = false;
    this.deathTimer = 0;
    this.timeScale = 0.4;
    audio.play('explode');
    this.gameOver({ canRevive: true, reason: 'Out of lives', bestCombo: this.bestCombo, extra: { sliced: this.slicedCount } });
  }

  protected render(ctx: CanvasRenderingContext2D) {
    const { w, h } = this;
    this.backdrop?.render(ctx, w, h);
    const t = this.elapsed;

    // juice stains
    for (const s of this.splats) {
      ctx.globalAlpha = clamp(s.life / 2, 0, 0.32);
      ctx.fillStyle = s.color;
      for (let i = 0; i < 14; i++) {
        const a = s.seed + i * 2.4;
        const rr = s.r * (0.25 + ((i * 37) % 10) / 11);
        ctx.beginPath();
        ctx.ellipse(
          s.x + Math.cos(a) * rr,
          s.y + Math.sin(a) * rr * 0.85,
          s.r * (0.04 + ((i * 13) % 5) * 0.02),
          s.r * (0.05 + ((i * 7) % 4) * 0.025),
          a,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // blade trail
    if (this.trail.length > 1) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < this.trail.length; i++) {
        const a = i / this.trail.length;
        ctx.strokeStyle = rgba('#ffffff', a * 0.9);
        ctx.lineWidth = a * 11;
        ctx.beginPath();
        ctx.moveTo(this.trail[i - 1].x, this.trail[i - 1].y);
        ctx.lineTo(this.trail[i].x, this.trail[i].y);
        ctx.stroke();
      }
      for (let i = 1; i < this.trail.length; i++) {
        const a = i / this.trail.length;
        ctx.strokeStyle = rgba(this.theme, a * 0.6);
        ctx.lineWidth = a * 4;
        ctx.beginPath();
        ctx.moveTo(this.trail[i - 1].x, this.trail[i - 1].y);
        ctx.lineTo(this.trail[i].x, this.trail[i].y);
        ctx.stroke();
      }
    }

    for (const hf of this.halves) this.drawHalf(ctx, hf);
    for (const f of this.fruits) this.drawFruit(ctx, f.kind, f.x, f.y, f.r, f.rot, 1);

    // lives (hearts) + combo
    for (let i = 0; i < 3; i++) this.drawHeart(ctx, 26 + i * 30, 112, 11, i < this.lives ? '#ff2d95' : 'rgba(255,255,255,0.15)');
    if (this.combo >= 2 && this.comboT > 0) drawPill(ctx, w - 70, 112, `COMBO x${this.combo}`, '#ffd700');
    if (this.slowT > 0) drawPill(ctx, w / 2, 112, 'SLOW-MO', '#bae6fd');
    if (this.missFlash > 0) {
      ctx.fillStyle = rgba('#ff2d95', this.missFlash * 0.18);
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9);
    ctx.bezierCurveTo(x - s * 1.6, y - s * 0.3, x - s * 0.7, y - s * 1.3, x, y - s * 0.45);
    ctx.bezierCurveTo(x + s * 0.7, y - s * 1.3, x + s * 1.6, y - s * 0.3, x, y + s * 0.9);
    ctx.fill();
  }

  private drawHalf(ctx: CanvasRenderingContext2D, hf: Half) {
    ctx.save();
    ctx.globalAlpha = clamp(hf.life / 0.4, 0, 1);
    ctx.translate(hf.x, hf.y);
    ctx.rotate(hf.rot + hf.side * 0.5);
    // cut face
    ctx.fillStyle = this.interior(hf.kind);
    ctx.beginPath();
    ctx.ellipse(0, 0, hf.r * 0.16, hf.r * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    // clip to one side and draw the whole fruit
    ctx.beginPath();
    // negative width flips the rect to the other side of the cut
    ctx.rect(0, -hf.r * 1.2, hf.r * 1.4 * hf.side, hf.r * 2.4);
    ctx.clip();
    this.drawFruit(ctx, hf.kind, 0, 0, hf.r, 0, 1);
    ctx.restore();
  }

  private interior(k: Kind): string {
    return k === 'melon' ? '#ff3b5c' : k === 'orange' ? '#ffb703' : k === 'apple' ? '#fff1d6' : k === 'lemon' ? '#fff9b0' : k === 'gold' ? '#ffe066' : k === 'ice' ? '#e0f2fe' : '#1a1a1a';
  }

  private drawFruit(ctx: CanvasRenderingContext2D, k: Kind, x: number, y: number, r: number, rot: number, alpha: number) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    const ball = (c1: string, c2: string) => {
      const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
      g.addColorStop(0, c1);
      g.addColorStop(1, c2);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const gloss = () => {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.35, -r * 0.42, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
      ctx.fill();
    };
    if (k === 'melon') {
      ball('#4ade80', '#166534');
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = r * 0.12;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.98, Math.abs(i) * r * 0.22 + r * 0.08, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      gloss();
    } else if (k === 'orange') {
      ball('#fdba74', '#ea580c');
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.arc(Math.cos(i * 2.4) * r * 0.5, Math.sin(i * 2.4) * r * 0.5, r * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.ellipse(r * 0.15, -r * 0.98, r * 0.28, r * 0.12, 0.6, 0, Math.PI * 2);
      ctx.fill();
      gloss();
    } else if (k === 'apple') {
      ball('#f87171', '#b91c1c');
      ctx.strokeStyle = '#4a2511';
      ctx.lineWidth = r * 0.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.9);
      ctx.lineTo(r * 0.12, -r * 1.3);
      ctx.stroke();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(r * 0.35, -r * 1.1, r * 0.28, r * 0.12, 0.5, 0, Math.PI * 2);
      ctx.fill();
      gloss();
    } else if (k === 'lemon') {
      ctx.scale(1.2, 0.9);
      ball('#fef08a', '#ca8a04');
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.ellipse(r * 1.0, 0, r * 0.14, r * 0.14, 0, 0, Math.PI * 2);
      ctx.ellipse(-r * 1.0, 0, r * 0.14, r * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      gloss();
    } else if (k === 'gold') {
      ctx.shadowColor = '#ffd700';
      ctx.shadowBlur = 26;
      ball('#fff7b0', '#f59e0b');
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r * 0.45 : r * 0.2;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      gloss();
    } else if (k === 'bomb') {
      ball('#4b5563', '#0b0b12');
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = r * 0.12;
      ctx.beginPath();
      ctx.moveTo(r * 0.3, -r * 0.85);
      ctx.quadraticCurveTo(r * 0.7, -r * 1.3, r * 0.45, -r * 1.5);
      ctx.stroke();
      // spark
      const fl = 1 + Math.sin(this.elapsed * 30) * 0.3;
      ctx.fillStyle = '#fff3b0';
      ctx.shadowColor = '#ffb020';
      ctx.shadowBlur = 14 * fl;
      ctx.beginPath();
      ctx.arc(r * 0.45, -r * 1.5, r * 0.16 * fl, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      // skull mark
      ctx.fillStyle = '#e5e7eb';
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-r * 0.2, r * 0.05, r * 0.4, r * 0.25);
      ctx.fillStyle = '#0b0b12';
      ctx.beginPath();
      ctx.arc(-r * 0.12, -r * 0.12, r * 0.08, 0, Math.PI * 2);
      ctx.arc(r * 0.12, -r * 0.12, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      gloss();
    } else {
      ball('#e0f2fe', '#0284c7');
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = r * 0.08;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6);
        ctx.lineTo(-Math.cos(a) * r * 0.6, -Math.sin(a) * r * 0.6);
        ctx.stroke();
      }
      gloss();
    }
    ctx.restore();
  }
}
