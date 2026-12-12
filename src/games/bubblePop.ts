/**
 * BUBBLE POP — aim-and-shoot match-3.
 * Drag to aim, release to fire. Match 3+ to pop; cut clusters loose for bonus.
 * The ceiling creeps down every 6 shots. Clear the board to level up.
 */
import { BaseGame, type InputPoint } from '../engine/base';
import { audio, MUSIC } from '../engine/audio';
import { Backdrop } from '../engine/backdrop';
import { clamp, rand, rgba } from '../engine/utils';
import { drawPill } from '../engine/ui';
import type { GameCategory } from '../types/game';

interface Bubble {
  color: number;
  /** pop animation 1 → 0 */
  pop: number;
}

interface Falling {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  rot: number;
}

const COLORS = ['#ff2d95', '#00e5ff', '#a3ff12', '#ffd23f', '#a855f7', '#ff8a3d'];

export class BubblePopGame extends BaseGame {
  static meta = {
    id: 'bubble-pop',
    title: 'Bubble Pop',
    tagline: 'Aim, fire, match three. Cut clusters loose.',
    category: 'puzzle' as GameCategory,
    accent: '#00e5ff',
    difficulty: 'medium' as const,
    trending: true,
    badge: 'NEW' as const,
    thumbFocus: [50, 42] as [number, number],
    controls: 'Drag to aim, release to fire',
    how: 'Drag to aim · release to fire · match 3',
  };

  private cols = 9;
  private R = 22;
  private rowH = 38;
  private ox = 0;
  private ceiling = 140;
  private deadline = 0;
  private grid = new Map<string, Bubble>();
  private level = 1;
  private shotsLeft = 6;
  private colors = 4;
  private shooter = { x: 0, y: 0, angle: -Math.PI / 2 };
  private currentColor = 0;
  private nextColor = 1;
  private shot: { x: number; y: number; vx: number; vy: number; color: number } | null = null;
  private falling: Falling[] = [];
  private alive = false;
  private deathTimer = 0;
  private aiming = false;
  private cleared = 0;
  private recoil = 0;
  private solvedLevel = false;

  protected reset() {
    this.backdrop = new Backdrop('water', 'drift', 50);
    this.music = MUSIC.puzzle;
    this.readyTitle = 'BUBBLE POP';
    this.readyHint = 'Drag to aim · release to fire · match 3';
    this.readyY = 0.62;
    this.level = 1;
    this.alive = true;
    this.deathTimer = 0;
    this.cleared = 0;
    this.falling = [];
    this.shot = null;
    this.solvedLevel = false;
    this.buildLevel();
  }

  protected onResize() {
    this.layout();
  }

  private layout() {
    // Bubbles keep a familiar size: more columns on wide screens instead of giant bubbles…
    this.cols = clamp(Math.floor((this.w - 12) / 42), 7, 16);
    this.R = Math.floor((this.w - 12) / (2 * this.cols - 1));
    // …and never outgrow the height (nine rows must fit above the deadline, even in landscape).
    const top = clamp(this.h * 0.19, 96, 140);
    const bottom = clamp(this.h * 0.25, 120, 210);
    const byHeight = Math.floor((this.h - top - bottom - 24) / (9 * Math.sqrt(3)));
    this.R = clamp(Math.min(this.R, byHeight), 12, 34);
    this.rowH = this.R * Math.sqrt(3);
    this.ox = (this.w - ((this.cols - 1) * 2 + 1) * this.R) / 2;
    this.ceiling = top;
    this.deadline = this.h - bottom;
    this.shooter.x = this.w / 2;
    this.shooter.y = this.h - Math.max(84, bottom - 110);
  }

  private key(r: number, c: number) {
    return `${r},${c}`;
  }
  private colCount(r: number) {
    return r % 2 === 0 ? this.cols : this.cols - 1;
  }
  private pos(r: number, c: number) {
    const x = this.ox + this.R + c * 2 * this.R + (r % 2 === 1 ? this.R : 0);
    const y = this.ceiling + this.R + r * this.rowH;
    return { x, y };
  }

  private buildLevel() {
    this.layout();
    this.grid.clear();
    this.colors = Math.min(6, 3 + Math.floor((this.level + 1) / 2));
    const rows = Math.min(8, 4 + this.level);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < this.colCount(r); c++) {
        // small gaps keep early boards airy
        if (r > rows - 3 && Math.random() < 0.25) continue;
        this.grid.set(this.key(r, c), { color: Math.floor(rand(0, this.colors)), pop: 1 });
      }
    }
    this.shotsLeft = 6;
    this.currentColor = this.rollColor();
    this.nextColor = this.rollColor();
    this.shot = null;
    this.solvedLevel = false;
    this.banner.show(`LEVEL ${this.level}`, '', this.theme, 1.2);
  }

  /** Prefer colours that are still on the board so the game stays winnable. */
  private rollColor() {
    const present = new Set<number>();
    for (const b of this.grid.values()) present.add(b.color);
    const arr = [...present];
    return arr.length && Math.random() < 0.85 ? arr[Math.floor(Math.random() * arr.length)] : Math.floor(rand(0, this.colors));
  }

  revive(): boolean {
    if (!this.over) return false;
    this.alive = true;
    this.over = false;
    this.deathTimer = 0;
    // shave the lowest rows
    let maxRow = 0;
    for (const k of this.grid.keys()) maxRow = Math.max(maxRow, Number(k.split(',')[0]));
    for (const k of [...this.grid.keys()]) if (Number(k.split(',')[0]) > maxRow - 3) this.grid.delete(k);
    this.banner.show('BREATHING ROOM!', '', this.theme, 1.3);
    return true;
  }

  protected onPointerDown(p: InputPoint) {
    this.begin();
    if (!this.alive) return;
    this.aiming = true;
    this.aimAt(p);
  }

  protected onPointerMove(p: InputPoint) {
    if (this.aiming) this.aimAt(p);
  }

  protected onPointerUp() {
    if (!this.aiming) return;
    this.aiming = false;
    if (this.shot || !this.alive) return;
    const a = this.shooter.angle;
    this.shot = { x: this.shooter.x, y: this.shooter.y - this.R - 6, vx: Math.cos(a) * 1150, vy: Math.sin(a) * 1150, color: this.currentColor };
    this.recoil = 1;
    audio.play('whoosh');
  }

  protected onKeyDown(key: string) {
    if (this.begin()) return;
    if (key === 'ArrowLeft') this.shooter.angle = clamp(this.shooter.angle - 0.08, -Math.PI + 0.25, -0.25);
    if (key === 'ArrowRight') this.shooter.angle = clamp(this.shooter.angle + 0.08, -Math.PI + 0.25, -0.25);
    if (key === ' ' || key === 'ArrowUp' || key === 'Enter') {
      if (!this.shot && this.alive) {
        const a = this.shooter.angle;
        this.shot = { x: this.shooter.x, y: this.shooter.y - this.R - 6, vx: Math.cos(a) * 1150, vy: Math.sin(a) * 1150, color: this.currentColor };
        audio.play('whoosh');
      }
    }
  }

  private aimAt(p: InputPoint) {
    const dx = p.x - this.shooter.x;
    const dy = p.y - this.shooter.y;
    if (Math.hypot(dx, dy) < 10) return;
    this.shooter.angle = clamp(Math.atan2(dy, dx), -Math.PI + 0.22, -0.22);
  }

  protected update(dt: number) {
    this.recoil = Math.max(0, this.recoil - dt * 6);
    for (const f of this.falling) {
      f.vy += 1400 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += dt * 4;
    }
    this.falling = this.falling.filter((f) => f.y < this.h + 60);
    for (const [k, b] of this.grid) {
      if (b.pop < 1) {
        b.pop -= dt * 5;
        if (b.pop <= 0) this.grid.delete(k);
      }
    }
    if (!this.alive) {
      this.deathTimer += dt;
      return;
    }

    // shot physics in small steps so it never tunnels through a bubble
    if (this.shot) {
      const s = this.shot;
      const steps = 4;
      for (let i = 0; i < steps && this.shot; i++) {
        s.x += (s.vx * dt) / steps;
        s.y += (s.vy * dt) / steps;
        if (s.x < this.R + 2) {
          s.x = this.R + 2;
          s.vx = Math.abs(s.vx);
          audio.play('bounce');
        } else if (s.x > this.w - this.R - 2) {
          s.x = this.w - this.R - 2;
          s.vx = -Math.abs(s.vx);
          audio.play('bounce');
        }
        let hit = s.y <= this.ceiling + this.R;
        if (!hit) {
          for (const [k] of this.grid) {
            const [r, c] = k.split(',').map(Number);
            const p = this.pos(r, c);
            if ((p.x - s.x) ** 2 + (p.y - s.y) ** 2 < (this.R * 1.85) ** 2) {
              hit = true;
              break;
            }
          }
        }
        if (hit) this.land();
      }
    }

    // lose condition: any bubble below the deadline
    for (const [k] of this.grid) {
      const [r] = k.split(',').map(Number);
      if (this.pos(r, 0).y + this.R > this.deadline) {
        this.die();
        return;
      }
    }

    if (this.solvedLevel && !this.shot && this.grid.size === 0) {
      this.solvedLevel = false;
      this.level++;
      this.buildLevel();
    }
  }

  private land() {
    const s = this.shot!;
    // nearest free cell to the impact point
    let best: { r: number; c: number } | null = null;
    let bd = Infinity;
    const maxRow = Math.floor((s.y - this.ceiling - this.R) / this.rowH) + 2;
    for (let r = 0; r <= Math.max(2, maxRow); r++) {
      for (let c = 0; c < this.colCount(r); c++) {
        if (this.grid.has(this.key(r, c))) continue;
        const p = this.pos(r, c);
        const d = (p.x - s.x) ** 2 + (p.y - s.y) ** 2;
        if (d < bd) {
          bd = d;
          best = { r, c };
        }
      }
    }
    this.shot = null;
    if (!best) return;
    this.grid.set(this.key(best.r, best.c), { color: s.color, pop: 1 });
    const p = this.pos(best.r, best.c);
    audio.play('pop');
    this.particles.ring(p.x, p.y, COLORS[s.color], this.R * 1.4);

    // match flood fill
    const cluster = this.flood(best.r, best.c, s.color);
    if (cluster.length >= 3) {
      for (const [r, c] of cluster) {
        const k = this.key(r, c);
        const b = this.grid.get(k);
        if (b) b.pop = 0.99; // start pop animation
        const pp = this.pos(r, c);
        this.burst(pp.x, pp.y, 10, COLORS[s.color], 220, 4);
      }
      const gained = cluster.length * 10 + (cluster.length - 3) * 10;
      this.addScore(gained);
      this.pop(p.x, p.y - this.R, `+${gained}`, COLORS[s.color], 18);
      audio.play('score');
      this.shake(2 + cluster.length, 0.15);
      // floating clusters fall
      const floating = this.findFloating();
      if (floating.length) {
        for (const [r, c] of floating) {
          const k = this.key(r, c);
          const b = this.grid.get(k);
          const pp = this.pos(r, c);
          if (b) this.falling.push({ x: pp.x, y: pp.y, vx: rand(-60, 60), vy: rand(-80, 0), color: b.color, rot: 0 });
          this.grid.delete(k);
        }
        const bonus = floating.length * 20;
        this.addScore(bonus);
        this.pop(this.w / 2, p.y - 50, `DROP BONUS +${bonus}`, '#ffffff', 18);
        audio.play('power');
      }
    } else {
      this.addScore(2);
    }

    // ceiling creeps down
    this.shotsLeft--;
    if (this.shotsLeft <= 0 && this.grid.size > 0) {
      this.shotsLeft = 6;
      this.ceiling += this.rowH;
      this.banner.show('CEILING DROP!', '', '#ff2d95', 1);
      this.shake(6, 0.3);
      audio.play('deny');
    }

    this.currentColor = this.nextColor;
    this.nextColor = this.rollColor();
    if (this.grid.size === 0) {
      this.solvedLevel = true;
      this.addScore(200 + this.level * 100);
      this.banner.show('BOARD CLEARED!', `+${200 + this.level * 100}`, this.theme, 1.8);
      this.flash(0.3, this.theme);
      this.levelClear(this.level);
      for (let i = 0; i < 6; i++) this.burst(this.w * (0.1 + i * 0.16), this.h * 0.35, 18, COLORS[i % COLORS.length], 340, 5);
    }
  }

  private flood(r0: number, c0: number, color: number) {
    const out: [number, number][] = [];
    const seen = new Set<string>();
    const stack: [number, number][] = [[r0, c0]];
    while (stack.length) {
      const [r, c] = stack.pop()!;
      const k = this.key(r, c);
      if (seen.has(k)) continue;
      const b = this.grid.get(k);
      if (!b || b.color !== color) continue;
      seen.add(k);
      out.push([r, c]);
      for (const [dr, dc] of this.neighbors(r, c)) stack.push([dr, dc]);
    }
    return out;
  }

  private neighbors(r: number, c: number): [number, number][] {
    const odd = r % 2 === 1;
    const cand: [number, number][] = odd
      ? [[r, c + 1], [r, c - 1], [r - 1, c], [r - 1, c + 1], [r + 1, c], [r + 1, c + 1]]
      : [[r, c + 1], [r, c - 1], [r - 1, c], [r - 1, c - 1], [r + 1, c], [r + 1, c - 1]];
    return cand.filter(([rr, cc]) => rr >= 0 && cc >= 0 && cc < this.colCount(rr));
  }

  private findFloating(): [number, number][] {
    const connected = new Set<string>();
    const stack: [number, number][] = [];
    const solid = (k: string) => {
      const b = this.grid.get(k);
      return !!b && b.pop >= 1;
    };
    for (let c = 0; c < this.colCount(0); c++) {
      if (solid(this.key(0, c))) stack.push([0, c]);
    }
    while (stack.length) {
      const [r, c] = stack.pop()!;
      const k = this.key(r, c);
      if (connected.has(k) || !solid(k)) continue;
      connected.add(k);
      for (const [rr, cc] of this.neighbors(r, c)) stack.push([rr, cc]);
    }
    const out: [number, number][] = [];
    for (const k of this.grid.keys()) {
      const b = this.grid.get(k);
      if (b && b.pop >= 1 && !connected.has(k)) out.push(k.split(',').map(Number) as [number, number]);
    }
    return out;
  }

  private die() {
    this.alive = false;
    this.deathTimer = 0;
    this.shake(12, 0.4);
    audio.play('explode');
    this.gameOver({ canRevive: true, reason: 'The bubbles reached the line', extra: { level: this.level } });
  }

  protected render(ctx: CanvasRenderingContext2D) {
    const { w, h } = this;
    this.backdrop?.render(ctx, w, h);
    const t = this.elapsed;

    // ceiling
    const short = h < 560;
    const hudY = short ? h - 36 : 112;
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 92, w, Math.max(0, this.ceiling - 92));
    ctx.fillStyle = rgba(this.theme, 0.7);
    ctx.fillRect(0, this.ceiling - 3, w, 3);
    // deadline
    ctx.strokeStyle = rgba('#ff2d95', 0.55);
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(0, this.deadline);
    ctx.lineTo(w, this.deadline);
    ctx.stroke();
    ctx.setLineDash([]);

    // guide line
    if (!this.shot && this.alive && !this.ready) {
      const a = this.shooter.angle;
      let x = this.shooter.x;
      let y = this.shooter.y - this.R - 6;
      const dx = Math.cos(a) * 10;
      const dy = Math.sin(a) * 10;
      ctx.fillStyle = rgba('#ffffff', 0.5);
      for (let i = 0; i < 40; i++) {
        x += dx;
        y += dy;
        if (x < this.R || x > w - this.R) break;
        if (y < this.ceiling + this.R) break;
        let stop = false;
        for (const [k] of this.grid) {
          const [r, c] = k.split(',').map(Number);
          const p = this.pos(r, c);
          if ((p.x - x) ** 2 + (p.y - y) ** 2 < (this.R * 1.85) ** 2) {
            stop = true;
            break;
          }
        }
        if (stop) break;
        if (i % 2 === 0) {
          ctx.beginPath();
          ctx.arc(x, y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // grid bubbles
    for (const [k, b] of this.grid) {
      const [r, c] = k.split(',').map(Number);
      const p = this.pos(r, c);
      const s = b.pop < 1 ? b.pop : 1 + 0.04 * Math.sin(t * 3 + r + c);
      this.drawBubble(ctx, p.x, p.y, this.R * s, COLORS[b.color]);
    }
    for (const f of this.falling) this.drawBubble(ctx, f.x, f.y, this.R, COLORS[f.color], f.rot);

    // shot
    if (this.shot) this.drawBubble(ctx, this.shot.x, this.shot.y, this.R, COLORS[this.shot.color]);

    // shooter
    const sx = this.shooter.x;
    const sy = this.shooter.y + this.recoil * 8;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(this.shooter.angle + Math.PI / 2);
    ctx.fillStyle = '#1c2540';
    ctx.strokeStyle = rgba(this.theme, 0.8);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -this.R - 14);
    ctx.lineTo(this.R + 8, this.R * 0.9);
    ctx.lineTo(-this.R - 8, this.R * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (!this.ready) this.drawBubble(ctx, sx, sy, this.R, COLORS[this.currentColor]);

    // HUD (top row on tall screens, beside the shooter on short ones)
    ctx.font = '800 11px Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    const nextX = short ? 22 : w - 86;
    const nextY = short ? h - 36 : h - 56;
    ctx.fillText('NEXT', nextX, nextY);
    if (!this.ready) this.drawBubble(ctx, nextX + 54, nextY, this.R * 0.7, COLORS[this.nextColor]);
    const lvlX = short ? nextX + 100 : 66;
    drawPill(ctx, lvlX, hudY, `LEVEL ${this.level}`, 'rgba(255,255,255,0.85)', 'rgba(0,0,0,0.4)', '800 12px Arial');
    // shots until the ceiling drops
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(w - 18 - i * 18, hudY, 5, 0, Math.PI * 2);
      ctx.fillStyle = i < this.shotsLeft ? this.theme : 'rgba(255,255,255,0.12)';
      ctx.fill();
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText('DROP', w - 122, hudY);
  }

  private drawBubble(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, rot = 0) {
    if (r <= 0.5) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, color);
    g.addColorStop(1, shade(color));
    ctx.fillStyle = g;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.2, r * 0.12, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function shade(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const f = (c: number) => Math.round(c * 0.45);
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
