/**
 * Shared particle system + floating score popups + screen shake ("juice").
 * Pooled for zero allocations during gameplay.
 */
import { rand, easeOutCubic, rgba, clamp } from './utils';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: 'circle' | 'square' | 'spark' | 'ring';
  rot: number;
  vrot: number;
  gravity: number;
  drag: number;
}

interface Popup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

const MAX_PARTICLES = 600;
const MAX_POPUPS = 24;

export class ParticleSystem {
  private pool: Particle[] = [];
  private popups: Popup[] = [];
  /** Shake intensity in px and decay. */
  private shake = 0;
  private shakeTime = 0;
  offsetX = 0;
  offsetY = 0;
  /** Brief flash overlay (0..1). */
  flash = 0;
  flashColor = '#ffffff';

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.pool.push({
        x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2,
        color: '#fff', shape: 'circle', rot: 0, vrot: 0, gravity: 0, drag: 0.99,
      });
    }
  }

  clear() {
    this.pool.forEach((p) => (p.life = 0));
    this.popups.length = 0;
    this.shake = 0;
    this.flash = 0;
    this.offsetX = 0;
    this.offsetY = 0;
  }

  addShake(amount: number, duration = 0.35) {
    this.shake = Math.max(this.shake, amount);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  addFlash(alpha = 0.35, color = '#ffffff') {
    this.flash = Math.max(this.flash, alpha);
    this.flashColor = color;
  }

  private spawn(
    x: number, y: number, vx: number, vy: number, life: number, size: number,
    color: string, shape: Particle['shape'], gravity = 0, drag = 0.99,
  ) {
    const p = this.pool.find((q) => q.life <= 0);
    if (!p) return;
    p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.life = p.maxLife = life; p.size = size; p.color = color;
    p.shape = shape; p.rot = rand(0, Math.PI * 2); p.vrot = rand(-6, 6);
    p.gravity = gravity; p.drag = drag;
  }

  /** Radial explosion. */
  burst(x: number, y: number, count: number, color: string, speed = 260, size = 4, gravity = 500) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(speed * 0.3, speed);
      this.spawn(
        x, y, Math.cos(a) * s, Math.sin(a) * s,
        rand(0.4, 0.9), rand(size * 0.5, size * 1.4),
        color, Math.random() < 0.5 ? 'square' : 'circle', gravity, 0.96,
      );
    }
  }

  /** Directional sparks (e.g. impacts). */
  sparks(x: number, y: number, dirX: number, dirY: number, count: number, color: string, speed = 400) {
    for (let i = 0; i < count; i++) {
      const spread = rand(-0.9, 0.9);
      const a = Math.atan2(dirY, dirX) + spread;
      const s = rand(speed * 0.4, speed);
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.15, 0.4), rand(1.5, 3), color, 'spark', 300, 0.97);
    }
  }

  /** Single trail puff. */
  trail(x: number, y: number, color: string, size = 3, life = 0.35, vx = 0, vy = 0) {
    this.spawn(x + rand(-2, 2), y + rand(-2, 2), vx, vy, life, rand(size * 0.6, size), color, 'circle', 0, 0.94);
  }

  /** Expanding ring. */
  ring(x: number, y: number, color: string, size = 30) {
    this.spawn(x, y, 0, 0, 0.4, size, color, 'ring', 0, 1);
  }

  popup(x: number, y: number, text: string, color = '#ffffff', size = 22) {
    if (this.popups.length >= MAX_POPUPS) this.popups.shift();
    this.popups.push({ x, y, vy: -70, text, color, life: 0.9, maxLife: 0.9, size });
  }

  update(dt: number) {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vy += p.gravity * dt;
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d;
      p.vy *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const t = this.popups[i];
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 0.94;
      if (t.life <= 0) this.popups.splice(i, 1);
    }
    // shake decay
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const mag = this.shake * Math.max(0, this.shakeTime) * 3;
      this.offsetX = rand(-mag, mag);
      this.offsetY = rand(-mag, mag);
      if (this.shakeTime <= 0) {
        this.shake = 0;
        this.offsetX = 0;
        this.offsetY = 0;
      }
    }
    this.flash = Math.max(0, this.flash - dt * 2.5);
  }

  render(ctx: CanvasRenderingContext2D) {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'square') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        const s = p.size * a * 2;
        ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.restore();
      } else if (p.shape === 'spark') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillRect(-p.size * 3, -p.size / 2, p.size * 6, p.size);
        ctx.restore();
      } else {
        // ring
        const t = 1 - a;
        const r = p.size * (0.3 + easeOutCubic(t) * 1.2);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, 4 * a);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    for (const t of this.popups) {
      const a = clamp(t.life / t.maxLife, 0, 1);
      ctx.globalAlpha = a < 0.3 ? a / 0.3 : 1;
      ctx.font = `900 ${t.size}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  renderFlash(ctx: CanvasRenderingContext2D, w: number, h: number) {
    if (this.flash <= 0) return;
    ctx.fillStyle = rgba(this.flashColor, this.flash);
    ctx.fillRect(0, 0, w, h);
  }
}
