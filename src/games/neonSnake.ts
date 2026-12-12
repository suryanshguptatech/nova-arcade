/**
 * NEON SNAKE — the classic, with juice. Swipe to steer, wrap through the walls,
 * chain apples for streaks, grab gold before it fades. Rocks appear as you grow.
 */
import { BaseGame, type InputPoint } from '../engine/base';
import { audio, MUSIC } from '../engine/audio';
import { Backdrop } from '../engine/backdrop';
import { clamp, rand, rgba, mixHex } from '../engine/utils';
import { drawPill, roundRectPath } from '../engine/ui';
import type { GameCategory } from '../types/game';

type Pickup = 'apple' | 'gold' | 'ghost' | 'slow';

interface Item {
  c: number;
  r: number;
  kind: Pickup;
  life: number; // seconds left (Infinity for apples)
}

const DIRS: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export class NeonSnakeGame extends BaseGame {
  static meta = {
    id: 'neon-snake',
    title: 'Neon Snake',
    tagline: 'The classic — faster, brighter, juicier.',
    category: 'classic' as GameCategory,
    accent: '#a3ff12',
    difficulty: 'easy' as const,
    trending: true,
    badge: 'NEW' as const,
    thumbFocus: [50, 46] as [number, number],
    controls: 'Swipe or arrow keys to steer',
    how: 'Swipe to steer · eat apples · avoid rocks',
  };

  private cols = 15;
  private rows = 20;
  private cell = 24;
  private ox = 0;
  private oy = 0;
  private body: { c: number; r: number }[] = [];
  private dir: [number, number] = [0, -1];
  private pending: [number, number][] = [];
  private items: Item[] = [];
  private rocks: { c: number; r: number }[] = [];
  private stepT = 0;
  private interval = 0.16;
  private alive = false;
  private deathTimer = 0;
  private streak = 0;
  private streakT = 0;
  private ghostT = 0;
  private slowT = 0;
  private apples = 0;
  private tongue = 0;
  private swipeStart: InputPoint | null = null;
  private prevCells: { c: number; r: number }[] = [];
  private eatPulse = 0;
  private lastDir: [number, number] = [0, -1];

  protected reset() {
    this.backdrop = new Backdrop('snake', 'drift', 40);
    this.music = MUSIC.puzzle;
    this.readyTitle = 'NEON SNAKE';
    this.readyHint = 'Swipe to steer · eat apples · avoid rocks';
    this.readyY = 0.62;
    this.layout();
    const mid = Math.floor(this.rows / 2);
    this.body = [
      { c: 5, r: mid },
      { c: 4, r: mid },
      { c: 3, r: mid },
      { c: 2, r: mid },
    ];
    this.dir = [1, 0];
    this.lastDir = [1, 0];
    this.pending = [];
    this.items = [];
    this.rocks = [];
    this.stepT = 0;
    this.interval = 0.16;
    this.alive = true;
    this.deathTimer = 0;
    this.streak = 0;
    this.streakT = 0;
    this.ghostT = 0;
    this.slowT = 0;
    this.apples = 0;
    this.tongue = 0;
    this.swipeStart = null;
    this.prevCells = this.body.map((b) => ({ ...b }));
    this.eatPulse = 0;
    this.spawnItem('apple');
  }

  protected onResize() {
    this.layout();
  }

  private layout() {
    // Size the grid from fixed targets so repeated layouts are stable after resizes.
    const targetCols = this.w < 420 ? 15 : this.w < 800 ? 24 : 32;
    this.cell = Math.max(14, Math.floor(Math.min((this.w - 8) / targetCols, (this.h - 150) / 20)));
    this.rows = Math.max(12, Math.floor((this.h - 150) / this.cell));
    // keep the board roughly phone-shaped instead of stretching into a thin ribbon
    this.cols = clamp(Math.floor((this.w - 8) / this.cell), 10, Math.floor(this.rows * 1.7));
    this.ox = (this.w - this.cols * this.cell) / 2;
    this.oy = 136;
    // keep everything inside the new bounds
    for (const b of this.body) {
      b.c = ((b.c % this.cols) + this.cols) % this.cols;
      b.r = ((b.r % this.rows) + this.rows) % this.rows;
    }
    for (const it of this.items) {
      it.c = clamp(it.c, 0, this.cols - 1);
      it.r = clamp(it.r, 0, this.rows - 1);
    }
    this.rocks = this.rocks.filter((r) => r.c < this.cols && r.r < this.rows);
  }

  private cx(c: number) {
    return this.ox + c * this.cell + this.cell / 2;
  }
  private cy(r: number) {
    return this.oy + r * this.cell + this.cell / 2;
  }

  private freeCell(): { c: number; r: number } {
    for (let tries = 0; tries < 200; tries++) {
      const c = Math.floor(rand(0, this.cols));
      const r = Math.floor(rand(0, this.rows));
      const blocked =
        this.body.some((b) => b.c === c && b.r === r) ||
        this.rocks.some((k) => k.c === c && k.r === r) ||
        this.items.some((i) => i.c === c && i.r === r);
      if (!blocked) return { c, r };
    }
    return { c: 0, r: 0 };
  }

  private spawnItem(kind: Pickup) {
    const p = this.freeCell();
    this.items.push({ c: p.c, r: p.r, kind, life: kind === 'apple' ? Infinity : kind === 'gold' ? 6 : 9 });
  }

  revive(): boolean {
    if (!this.over) return false;
    this.alive = true;
    this.over = false;
    this.deathTimer = 0;
    this.body = this.body.slice(0, Math.max(4, Math.floor(this.body.length * 0.5)));
    this.ghostT = 4;
    this.banner.show('PHASE MODE!', 'Pass through anything for 4s', '#00e5ff', 1.6);
    return true;
  }

  protected onPointerDown(p: InputPoint) {
    this.begin();
    this.swipeStart = p;
  }

  protected onPointerMove(p: InputPoint) {
    if (!this.swipeStart || !this.alive) return;
    const dx = p.x - this.swipeStart.x;
    const dy = p.y - this.swipeStart.y;
    if (Math.hypot(dx, dy) < 26) return;
    this.turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    this.swipeStart = p; // allow chained swipes without lifting
  }

  protected onPointerUp() {
    this.swipeStart = null;
  }

  protected onKeyDown(key: string) {
    const map: Record<string, string> = {
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
    };
    if (map[key]) {
      if (this.begin()) return;
      this.turn(map[key]);
    }
  }

  private turn(name: string) {
    const d = DIRS[name];
    const last = this.pending.length ? this.pending[this.pending.length - 1] : this.dir;
    if (d[0] === -last[0] && d[1] === -last[1]) return; // no reversing
    if (d[0] === last[0] && d[1] === last[1]) return;
    if (this.pending.length < 2) this.pending.push(d);
  }

  protected update(dt: number) {
    this.tongue += dt;
    this.eatPulse = Math.max(0, this.eatPulse - dt * 4);
    if (!this.alive) {
      this.deathTimer += dt;
      return;
    }
    this.streakT -= dt;
    if (this.streakT <= 0) this.streak = 0;
    this.ghostT = Math.max(0, this.ghostT - dt);
    this.slowT = Math.max(0, this.slowT - dt);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.life !== Infinity) {
        it.life -= dt;
        if (it.life <= 0) this.items.splice(i, 1);
      }
    }

    this.stepT += dt;
    const speedUp = 1 - clamp(this.apples / 40, 0, 0.45);
    const interval = (this.slowT > 0 ? this.interval * 1.7 : this.interval) * speedUp;
    if (this.stepT >= interval) {
      this.stepT = 0;
      this.step();
    }
  }

  private step() {
    if (this.pending.length) this.dir = this.pending.shift()!;
    this.lastDir = this.dir;
    this.prevCells = this.body.map((b) => ({ ...b }));
    const head = this.body[0];
    const nc = (((head.c + this.dir[0]) % this.cols) + this.cols) % this.cols;
    const nr = (((head.r + this.dir[1]) % this.rows) + this.rows) % this.rows;

    // collisions
    const hitSelf = this.body.some((b, i) => i < this.body.length - 1 && b.c === nc && b.r === nr);
    const hitRock = this.rocks.some((k) => k.c === nc && k.r === nr);
    if ((hitSelf || hitRock) && this.ghostT <= 0) {
      this.die();
      return;
    }

    this.body.unshift({ c: nc, r: nr });

    // pickups
    const idx = this.items.findIndex((i) => i.c === nc && i.r === nr);
    if (idx >= 0) {
      const it = this.items[idx];
      this.items.splice(idx, 1);
      this.eat(it);
    } else {
      this.body.pop();
    }
  }

  private eat(it: Item) {
    const x = this.cx(it.c);
    const y = this.cy(it.r);
    this.eatPulse = 1;
    if (it.kind === 'apple') {
      this.apples++;
      this.streak++;
      this.streakT = 6;
      const bonus = this.streak > 1 ? this.streak * 2 : 0;
      this.addScore(10 + bonus);
      this.pop(x, y - 14, this.streak > 1 ? `+${10 + bonus}  STREAK x${this.streak}` : '+10', '#ff5e7a', 16);
      this.burst(x, y, 14, '#ff5e7a', 240, 4);
      audio.play('pop');
      this.spawnItem('apple');
      if (this.apples >= 4 && Math.random() < 0.22) this.spawnItem(Math.random() < 0.4 ? 'gold' : Math.random() < 0.5 ? 'ghost' : 'slow');
      if (this.apples >= 6 && this.rocks.length < 14 && Math.random() < 0.5) {
        const p = this.freeCell();
        // never box in the head: keep a 2-cell radius clear
        if (Math.abs(p.c - this.body[0].c) + Math.abs(p.r - this.body[0].r) > 3) {
          this.rocks.push(p);
          this.particles.ring(this.cx(p.c), this.cy(p.r), '#94a3b8', this.cell);
        }
      }
      if (this.apples % 10 === 0) {
        this.banner.show('SPEED UP!', `${this.apples} apples`, this.theme, 1);
        audio.play('levelup');
      }
    } else if (it.kind === 'gold') {
      this.addScore(50);
      this.pop(x, y - 14, '+50 GOLD', '#ffd700', 20);
      this.burst(x, y, 26, '#ffd700', 320, 5);
      this.flash(0.15, '#ffd700');
      audio.play('power');
    } else if (it.kind === 'ghost') {
      this.ghostT = 6;
      this.addScore(15);
      this.banner.show('PHASE MODE!', 'Pass through anything', '#00e5ff', 1.3);
      audio.play('power');
    } else {
      this.slowT = 6;
      this.addScore(15);
      this.banner.show('SLOW-MO!', '', '#7dd3fc', 1.1);
      audio.play('power');
    }
  }

  private die() {
    this.alive = false;
    this.deathTimer = 0;
    this.timeScale = 0.3;
    const head = this.body[0];
    this.burst(this.cx(head.c), this.cy(head.r), 36, this.theme, 420, 5);
    this.shake(14, 0.45);
    this.flash(0.3, this.theme);
    audio.play('explode');
    this.gameOver({ canRevive: true, reason: 'Snake down', extra: { apples: this.apples, length: this.body.length } });
  }

  protected render(ctx: CanvasRenderingContext2D) {
    const { w } = this;
    this.backdrop?.render(ctx, w, this.h);
    const t = this.elapsed;

    // board
    roundRectPath(ctx, this.ox - 6, this.oy - 6, this.cols * this.cell + 12, this.rows * this.cell + 12, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fill();
    ctx.strokeStyle = rgba(this.theme, 0.35);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let c = 1; c < this.cols; c++) {
      ctx.beginPath();
      ctx.moveTo(this.ox + c * this.cell, this.oy);
      ctx.lineTo(this.ox + c * this.cell, this.oy + this.rows * this.cell);
      ctx.stroke();
    }
    for (let r = 1; r < this.rows; r++) {
      ctx.beginPath();
      ctx.moveTo(this.ox, this.oy + r * this.cell);
      ctx.lineTo(this.ox + this.cols * this.cell, this.oy + r * this.cell);
      ctx.stroke();
    }

    // rocks
    for (const k of this.rocks) {
      const x = this.cx(k.c);
      const y = this.cy(k.r);
      const s = this.cell * 0.42;
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      roundRectPath(ctx, x - s, y - s + 2, s * 2, s * 2, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      roundRectPath(ctx, x - s * 0.6, y - s * 0.6, s * 1.2, s * 0.5, 3);
      ctx.fill();
    }

    // pickups
    for (const it of this.items) {
      const x = this.cx(it.c);
      const y = this.cy(it.r) + Math.sin(t * 4 + it.c) * 2;
      const blink = it.life !== Infinity && it.life < 2 ? Math.floor(t * 8) % 2 === 0 : false;
      if (blink) continue;
      const s = this.cell * 0.38;
      if (it.kind === 'apple') {
        ctx.fillStyle = '#ff3b5c';
        ctx.shadowColor = '#ff3b5c';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(x, y, s, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#16a34a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x, y - s);
        ctx.lineTo(x + 2, y - s - 6);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.arc(x - s * 0.35, y - s * 0.35, s * 0.22, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const col = it.kind === 'gold' ? '#ffd700' : it.kind === 'ghost' ? '#00e5ff' : '#7dd3fc';
        ctx.fillStyle = '#0b0b1c';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = col;
        ctx.shadowBlur = 14;
        roundRectPath(ctx, x - s, y - s, s * 2, s * 2, s * 0.5);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = col;
        ctx.font = `900 ${s}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.kind === 'gold' ? '$' : it.kind === 'ghost' ? 'G' : 'S', x, y + 1);
      }
    }

    // snake body — smooth stroked spine with a colour gradient
    const pts = this.interpolated();
    if (pts.length > 1) {
      const ghost = this.ghostT > 0;
      ctx.globalAlpha = ghost ? 0.45 + 0.2 * Math.sin(t * 10) : 1;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < pts.length; i++) {
        const a = 1 - i / pts.length;
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = this.cell * (0.5 + a * 0.22) * 1.3;
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      for (let i = 1; i < pts.length; i++) {
        const a = 1 - i / pts.length;
        ctx.strokeStyle = mixHex(shadeHex(this.theme, -0.22), this.theme, a);
        ctx.lineWidth = this.cell * (0.5 + a * 0.22) * (1 + this.eatPulse * 0.12 * a);
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      // belly highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = this.cell * 0.1;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < Math.min(pts.length, 8); i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // head
      const h = pts[0];
      const ang = Math.atan2(this.dir[1], this.dir[0]);
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(ang);
      ctx.fillStyle = this.theme;
      roundRectPath(ctx, -this.cell * 0.5, -this.cell * 0.5, this.cell * 1.05, this.cell, this.cell * 0.35);
      ctx.fill();
      // tongue
      if (this.tongue % 1.2 < 0.25) {
        ctx.strokeStyle = '#ff2d95';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(this.cell * 0.5, 0);
        ctx.lineTo(this.cell * 0.85, -3);
        ctx.moveTo(this.cell * 0.5, 0);
        ctx.lineTo(this.cell * 0.85, 3);
        ctx.stroke();
      }
      // eyes
      for (const sgn of [-1, 1]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(this.cell * 0.18, sgn * this.cell * 0.22, this.cell * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#101024';
        ctx.beginPath();
        ctx.arc(this.cell * 0.24, sgn * this.cell * 0.22, this.cell * 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // HUD
    drawPill(ctx, 70, 112, `LENGTH ${this.body.length}`, 'rgba(255,255,255,0.85)', 'rgba(0,0,0,0.4)', '800 12px Arial');
    if (this.streak > 1 && this.streakT > 0) drawPill(ctx, w - 78, 112, `STREAK x${this.streak}`, '#ffd700');
    if (this.ghostT > 0) drawPill(ctx, w / 2, 112, 'PHASE', '#00e5ff');
  }

  /** Smooth points between the previous and current grid positions for fluid motion. */
  private interpolated() {
    const speedUp = 1 - clamp(this.apples / 40, 0, 0.45);
    const interval = (this.slowT > 0 ? this.interval * 1.7 : this.interval) * speedUp;
    const k = clamp(this.stepT / interval, 0, 1);
    const out: { x: number; y: number }[] = [];
    for (let i = 0; i < this.body.length; i++) {
      const cur = this.body[i];
      const prev = this.prevCells[i] ?? cur;
      let dc = cur.c - prev.c;
      let dr = cur.r - prev.r;
      // unwrap wrap-around jumps
      if (dc > 1) dc -= this.cols;
      if (dc < -1) dc += this.cols;
      if (dr > 1) dr -= this.rows;
      if (dr < -1) dr += this.rows;
      out.push({ x: this.ox + (prev.c + dc * k + 0.5) * this.cell, y: this.oy + (prev.r + dr * k + 0.5) * this.cell });
    }
    return out;
  }
}

function shadeHex(hex: string, amount: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const f = (c: number) => Math.round(c * (1 + amount));
  return `#${((1 << 24) | (f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).slice(1)}`;
}
