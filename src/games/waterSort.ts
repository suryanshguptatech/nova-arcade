/**
 * WATER SORT — logic puzzle.
 * Pour colored layers between tubes until every tube holds a single color.
 * Procedurally generated levels add colors and tubes; a generous timer keeps it
 * arcade-friendly (each solved level banks more time).
 */
import { BaseGame, type InputPoint } from '../engine/base';
import { audio, MUSIC } from '../engine/audio';
import { Backdrop } from '../engine/backdrop';
import { clamp, rgba, roundRect } from '../engine/utils';
import { drawPill, roundRectPath } from '../engine/ui';
import type { GameCategory } from '../types/game';

const PALETTE = ['#ff2d95', '#00e5ff', '#a3ff12', '#ffd23f', '#a855f7', '#ff8a3d', '#3b82f6'];

interface TubeLayout {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Drop {
  x: number;
  y: number;
  vy: number;
  color: string;
  life: number;
}

export class WaterSortGame extends BaseGame {
  static meta = {
    id: 'water-sort',
    title: 'Water Sort',
    tagline: 'Pour, stack, solve. Pure logic.',
    category: 'puzzle' as GameCategory,
    accent: '#7dd3fc',
    difficulty: 'easy' as const,
    trending: true,
    badge: 'NEW' as const,
    thumbFocus: [50, 50] as [number, number],
    controls: 'Tap a tube, then another, to pour',
    how: 'Tap a tube · tap another to pour',
  };

  private tubes: string[][] = [];
  private selected = -1;
  private layout: TubeLayout[] = [];
  private level = 1;
  private timeLeft = 90;
  private alive = false;
  private deathTimer = 0;
  private pours = 0;
  private undoStack: string[][][] = [];
  private undosLeft = 3;
  private lift: number[] = [];
  private pour: { from: number; to: number; color: string; t: number; count: number } | null = null;
  private drops: Drop[] = [];
  private solvedT = 0;
  private shakeT: number[] = [];

  protected reset() {
    this.backdrop = new Backdrop('water', 'drift', 40);
    this.music = MUSIC.cards;
    this.readyTitle = 'WATER SORT';
    this.readyHint = 'Tap a tube · tap another to pour';
    this.readyY = 0.72;
    this.level = 1;
    this.timeLeft = 90;
    this.alive = true;
    this.deathTimer = 0;
    this.pours = 0;
    this.undoStack = [];
    this.undosLeft = 3;
    this.pour = null;
    this.drops = [];
    this.solvedT = 0;
    this.buildLevel();
  }

  protected onResize() {
    this.layoutTubes();
  }

  private buildLevel() {
    const colors = Math.min(6, 3 + Math.floor((this.level - 1) / 2));
    const tubeCount = Math.min(8, colors + 2);
    // distribute 4 of each color, re-rolling finished tubes so nothing starts solved
    for (let attempt = 0; attempt < 40; attempt++) {
      const pool: string[] = [];
      for (let i = 0; i < colors; i++) for (let k = 0; k < 4; k++) pool.push(PALETTE[i]);
      const tubes: string[][] = Array.from({ length: tubeCount }, () => []);
      // deal the shuffled pool round-robin so every source tube holds exactly 4
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      pool.forEach((c, i) => tubes[i % colors].push(c));
      // spread across the first `colors` tubes only, shuffle each
      const ok = tubes.slice(0, colors).every((t) => !(t.length === 4 && t.every((x) => x === t[0])));
      if (ok) {
        this.tubes = tubes;
        break;
      }
    }
    this.selected = -1;
    this.lift = this.tubes.map(() => 0);
    this.shakeT = this.tubes.map(() => 0);
    this.layoutTubes();
    this.banner.show(`LEVEL ${this.level}`, `${colors} colors · ${tubeCount} tubes`, this.theme, 1.4);
  }

  private layoutTubes() {
    const n = this.tubes.length || 5;
    // wide screens get a single row; portrait phones get up to four per row
    const perRow = n >= 5 && this.w / n >= 96 ? n : Math.min(4, n);
    const gapX = 10;
    const gapY = 46;
    const rows = Math.ceil(n / perRow);
    let tw = Math.min(70, (this.w - 32 - gapX * (perRow - 1)) / perRow);
    // fit the tubes between the HUD and the bottom edge on short screens
    const available = Math.max(150, this.h - 200);
    const th = Math.min(tw * 3.3, (available - gapY * (rows - 1)) / rows);
    tw = Math.min(tw, th / 3.3);
    const totalH = rows * th + (rows - 1) * gapY;
    const y0 = 176 + Math.max(0, (available - totalH) / 2);
    this.layout = [];
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / perRow);
      const c = i % perRow;
      const inRow = Math.min(perRow, n - r * perRow);
      const rowW = inRow * tw + (inRow - 1) * gapX;
      const x = (this.w - rowW) / 2 + c * (tw + gapX);
      this.layout.push({ x, y: y0 + r * (th + gapY), w: tw, h: th });
    }
  }

  revive(): boolean {
    if (!this.over) return false;
    this.alive = true;
    this.over = false;
    this.deathTimer = 0;
    this.timeLeft = 40;
    this.banner.show('TIME EXTENDED!', '+40 seconds', this.theme, 1.4);
    return true;
  }

  private tubeAt(x: number, y: number) {
    for (let i = 0; i < this.layout.length; i++) {
      const l = this.layout[i];
      if (x >= l.x - 6 && x <= l.x + l.w + 6 && y >= l.y - 40 && y <= l.y + l.h + 14) return i;
    }
    return -1;
  }

  protected onPointerDown(p: InputPoint) {
    this.begin();
    if (!this.alive || this.pour) return;
    const undoBtn = { x: this.w - 74, y: 112, w: 120, h: 32 };
    if (p.x > undoBtn.x - undoBtn.w / 2 && p.x < undoBtn.x + undoBtn.w / 2 && Math.abs(p.y - undoBtn.y) < undoBtn.h / 2) {
      this.undo();
      return;
    }
    const i = this.tubeAt(p.x, p.y);
    if (i < 0) {
      this.selected = -1;
      return;
    }
    if (this.selected === -1) {
      if (this.tubes[i].length) {
        this.selected = i;
        audio.play('tap');
      }
      return;
    }
    if (this.selected === i) {
      this.selected = -1;
      audio.play('click');
      return;
    }
    this.tryPour(this.selected, i);
  }

  protected onKeyDown(key: string) {
    if (this.begin()) return;
    if ((key === 'u' || key === 'U' || key === 'Backspace') && this.alive) this.undo();
  }

  private top(t: string[]) {
    return t.length ? t[t.length - 1] : null;
  }

  private tryPour(from: number, to: number) {
    const src = this.tubes[from];
    const dst = this.tubes[to];
    if (!src.length || dst.length >= 4) {
      this.reject(to);
      return;
    }
    const color = this.top(src)!;
    if (dst.length && this.top(dst) !== color) {
      this.reject(to);
      return;
    }
    let count = 0;
    for (let i = src.length - 1; i >= 0 && src[i] === color; i--) count++;
    const amount = Math.min(count, 4 - dst.length);
    if (amount <= 0) {
      this.reject(to);
      return;
    }
    this.undoStack.push(this.tubes.map((t) => [...t]));
    if (this.undoStack.length > 12) this.undoStack.shift();
    this.pours++;
    this.addScore(1);
    this.pour = { from, to, color, t: 0, count: amount };
    this.selected = -1;
    audio.play('whoosh');
  }

  private reject(i: number) {
    this.shakeT[i] = 0.35;
    audio.play('deny');
    this.selected = -1;
  }

  private undo() {
    if (!this.alive || this.pour || this.undosLeft <= 0 || this.undoStack.length === 0) {
      audio.play('deny');
      return;
    }
    this.tubes = this.undoStack.pop()!;
    this.undosLeft--;
    this.selected = -1;
    audio.play('click');
    this.pop(this.w / 2, this.h * 0.36, 'UNDO', '#ffffff', 16);
  }

  private isSolved() {
    return this.tubes.every((t) => t.length === 0 || (t.length === 4 && t.every((x) => x === t[0])));
  }

  private finishPour() {
    const p = this.pour!;
    for (let i = 0; i < p.count; i++) {
      this.tubes[p.from].pop();
      this.tubes[p.to].push(p.color);
    }
    this.pour = null;
    audio.play('bounce');
    if (this.tubes[p.to].length === 4 && this.tubes[p.to].every((x) => x === p.color)) {
      const l = this.layout[p.to];
      this.burst(l.x + l.w / 2, l.y + l.h / 2, 20, p.color, 260, 4);
      this.particles.ring(l.x + l.w / 2, l.y + l.h / 2, p.color, l.w * 1.5);
      this.addScore(20);
      this.pop(l.x + l.w / 2, l.y - 10, 'SORTED +20', p.color, 16);
      audio.play('power');
    }
    if (this.isSolved()) {
      this.solvedT = 0.001;
      const bonus = 100 * this.level + Math.max(0, 60 - this.pours * 2);
      this.addScore(bonus);
      this.timeLeft += 35;
      this.banner.show('SOLVED!', `+${bonus} · +35s`, this.theme, 1.8);
      this.flash(0.3, this.theme);
      this.levelClear(this.level);
      for (let i = 0; i < this.tubes.length; i++) {
        const l = this.layout[i];
        this.burst(l.x + l.w / 2, l.y + l.h / 2, 12, PALETTE[i % PALETTE.length], 300, 4);
      }
    }
  }

  protected update(dt: number) {
    for (let i = 0; i < this.shakeT.length; i++) this.shakeT[i] = Math.max(0, this.shakeT[i] - dt);
    for (const d of this.drops) {
      d.y += d.vy * dt;
      d.vy += 900 * dt;
      d.life -= dt;
    }
    this.drops = this.drops.filter((d) => d.life > 0);
    if (!this.alive) {
      this.deathTimer += dt;
      return;
    }
    if (this.solvedT > 0) {
      this.solvedT += dt;
      if (this.solvedT > 1.6) {
        this.solvedT = 0;
        this.level++;
        this.pours = 0;
        this.undosLeft = 3;
        this.undoStack = [];
        this.buildLevel();
      }
      return;
    }
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.alive = false;
      audio.play('explode');
      this.gameOver({ canRevive: true, reason: "Time's up", extra: { level: this.level, pours: this.pours } });
      return;
    }
    if (this.pour) {
      this.pour.t += dt * 2.8;
      const from = this.layout[this.pour.from];
      const to = this.layout[this.pour.to];
      // droplets along the arc between the tubes
      if (Math.random() < 0.8) {
        this.drops.push({
          x: from.x + from.w / 2 + (Math.random() - 0.5) * 6 + (to.x - from.x) * 0.5,
          y: from.y - 14 + (Math.random() - 0.5) * 8,
          vy: 60,
          color: this.pour.color,
          life: 0.5,
        });
      }
      if (this.pour.t >= 1) this.finishPour();
    }
  }

  protected render(ctx: CanvasRenderingContext2D) {
    const { w, h } = this;
    this.backdrop?.render(ctx, w, h);

    for (let i = 0; i < this.tubes.length; i++) this.drawTube(ctx, i);
    for (const d of this.drops) {
      ctx.fillStyle = d.color;
      ctx.globalAlpha = clamp(d.life * 3, 0, 1);
      ctx.beginPath();
      ctx.arc(d.x, d.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (this.pour) {
      const from = this.layout[this.pour.from];
      const to = this.layout[this.pour.to];
      const x0 = from.x + from.w / 2;
      const y0 = from.y - 16;
      const x1 = to.x + to.w / 2;
      const y1 = to.y - 10;
      ctx.strokeStyle = this.pour.color;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) / 2, Math.min(y0, y1) - 30, x1, y1 + 10);
      ctx.stroke();
    }

    // timer bar
    const frac = clamp(this.timeLeft / 90, 0, 1);
    const col = frac > 0.5 ? '#a3ff12' : frac > 0.25 ? '#ffd23f' : '#ff2d95';
    roundRectPath(ctx, 20, 104, w - 40, 14, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();
    if (frac > 0) {
      roundRectPath(ctx, 20, 104, (w - 40) * frac, 14, 7);
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.font = '900 11px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0a0a14';
    ctx.fillText(`${Math.ceil(this.timeLeft)}s`, w / 2, 111);
    drawPill(ctx, 66, 134, `LEVEL ${this.level}`, 'rgba(255,255,255,0.85)', 'rgba(0,0,0,0.4)', '800 12px Arial');
    drawPill(ctx, w - 78, 134, `UNDO ${this.undosLeft}  ↶`, this.undosLeft > 0 ? '#7dd3fc' : 'rgba(255,255,255,0.35)', 'rgba(0,0,0,0.4)', '800 12px Arial');
    if (this.selected >= 0 && !this.pour) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '700 12px Arial';
      ctx.fillText('Now tap a tube to pour into', w / 2, 160);
    }
  }

  private drawTube(ctx: CanvasRenderingContext2D, i: number) {
    const l = this.layout[i];
    if (!l) return;
    const sel = this.selected === i;
    const liftTarget = sel ? 16 : 0;
    this.lift[i] += (liftTarget - this.lift[i]) * 0.25;
    const shakeX = this.shakeT[i] > 0 ? Math.sin(this.shakeT[i] * 80) * 5 * this.shakeT[i] : 0;
    const x = l.x + shakeX;
    const y = l.y - this.lift[i];
    const pad = 5;
    const segH = (l.h - pad * 2) / 4;
    const tube = this.tubes[i];

    // layers
    ctx.save();
    roundRectPath(ctx, x + pad, y + pad, l.w - pad * 2, l.h - pad * 2, 8);
    ctx.clip();
    for (let k = 0; k < tube.length; k++) {
      const segY = y + l.h - pad - (k + 1) * segH;
      const g = ctx.createLinearGradient(x, 0, x + l.w, 0);
      g.addColorStop(0, shade(tube[k], -0.25));
      g.addColorStop(0.45, tube[k]);
      g.addColorStop(1, shade(tube[k], -0.1));
      ctx.fillStyle = g;
      ctx.fillRect(x + pad, segY, l.w - pad * 2, segH + 0.5);
      // surface highlight
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(x + pad, segY, l.w - pad * 2, 3);
    }
    // glass highlight
    const gl = ctx.createLinearGradient(x, 0, x + l.w, 0);
    gl.addColorStop(0, 'rgba(255,255,255,0.28)');
    gl.addColorStop(0.3, 'rgba(255,255,255,0)');
    gl.addColorStop(1, 'rgba(255,255,255,0.12)');
    ctx.fillStyle = gl;
    ctx.fillRect(x, y, l.w, l.h);
    ctx.restore();

    // glass outline
    roundRectPath(ctx, x + 2, y + 2, l.w - 4, l.h - 4, 10);
    ctx.strokeStyle = sel ? '#ffffff' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = sel ? 3 : 2;
    ctx.shadowColor = sel ? this.theme : 'transparent';
    ctx.shadowBlur = sel ? 16 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // rim
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    roundRectPath(ctx, x, y - 3, l.w, 7, 3.5);
    ctx.fill();
  }
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const f = (c: number) => Math.round(c * (1 + amt));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
