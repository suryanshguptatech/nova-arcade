/**
 * Backdrop — shared animated background: gradient sky, parallax star layers,
 * drifting nebula glows, optional synthwave grid floor and vignette.
 * Gives every game a rich look for a few draw calls.
 */
import { rgba } from './utils';

export interface BackdropPalette {
  top: string;
  mid: string;
  bottom: string;
  glowA: string;
  glowB: string;
  star: string;
}

export const PALETTES: Record<string, BackdropPalette> = {
  dash: { top: '#12002a', mid: '#1a0b3a', bottom: '#05030f', glowA: '#00e5ff', glowB: '#ff2d95', star: '#ffffff' },
  puzzle: { top: '#07160f', mid: '#0b1f22', bottom: '#04070a', glowA: '#a3ff12', glowB: '#00e5ff', star: '#d9ffe8' },
  orbit: { top: '#0b0033', mid: '#1b0a4e', bottom: '#03020c', glowA: '#ffb020', glowB: '#a855f7', star: '#fff4d6' },
  breaker: { top: '#2a0018', mid: '#1c0330', bottom: '#06010c', glowA: '#ff2d95', glowB: '#00e5ff', star: '#ffe3f1' },
  comet: { top: '#14004d', mid: '#220a5e', bottom: '#05020f', glowA: '#a855f7', glowB: '#ff2d95', star: '#efe2ff' },
  action: { top: '#001a2e', mid: '#0a2340', bottom: '#02060c', glowA: '#00e5ff', glowB: '#a3ff12', star: '#dff9ff' },
  fruit: { top: '#2b1a00', mid: '#3a1f3d', bottom: '#0c0410', glowA: '#ffb020', glowB: '#ff2d95', star: '#fff1d0' },
  snake: { top: '#03210f', mid: '#06331c', bottom: '#010803', glowA: '#a3ff12', glowB: '#00e5ff', star: '#eaffd6' },
  water: { top: '#021b2e', mid: '#06344d', bottom: '#02080f', glowA: '#00e5ff', glowB: '#7dd3fc', star: '#e6f9ff' },
  sport: { top: '#001a33', mid: '#0b2a52', bottom: '#02060f', glowA: '#00e5ff', glowB: '#ffffff', star: '#e6f6ff' },
  cards: { top: '#1e0b2e', mid: '#2a1040', bottom: '#07020c', glowA: '#c084fc', glowB: '#ffd700', star: '#fbe9ff' },
  race: { top: '#1a0033', mid: '#2d004d', bottom: '#050008', glowA: '#ff2d95', glowB: '#ffb020', star: '#ffe6f7' },
  idle: { top: '#1c1200', mid: '#2e2a0b', bottom: '#080603', glowA: '#ffd700', glowB: '#ff8a00', star: '#fff8d9' },
};

interface Star {
  x: number; // 0..1
  y: number; // 0..1
  z: number; // depth 0..1
  tw: number; // twinkle phase
  big: boolean;
}

export class Backdrop {
  private stars: Star[] = [];
  private pal: BackdropPalette;
  /** 'x' = side-scroller parallax, 'y' = vertical scroller, 'drift' = slow ambient */
  mode: 'x' | 'y' | 'drift';
  grid: 'none' | 'floor' | 'full' = 'none';
  /** Horizon as a fraction of height for the grid floor. */
  horizon = 0.72;
  private t = 0;

  constructor(pal: BackdropPalette | keyof typeof PALETTES, mode: 'x' | 'y' | 'drift' = 'drift', stars = 90) {
    this.pal = typeof pal === 'string' ? PALETTES[pal] : pal;
    this.mode = mode;
    for (let i = 0; i < stars; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        z: 0.15 + Math.random() * 0.85,
        tw: Math.random() * Math.PI * 2,
        big: Math.random() < 0.08,
      });
    }
  }

  setPalette(pal: BackdropPalette | keyof typeof PALETTES) {
    this.pal = typeof pal === 'string' ? PALETTES[pal] : pal;
  }

  update(dt: number) {
    this.t += dt;
  }

  /** `scroll` = world pixels travelled; intensity 0..1 dims/brightens stars. */
  render(ctx: CanvasRenderingContext2D, w: number, h: number, scroll = 0) {
    const p = this.pal;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, p.top);
    g.addColorStop(0.55, p.mid);
    g.addColorStop(1, p.bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // nebula glows
    const t = this.t;
    const blob = (x: number, y: number, r: number, color: string, a: number) => {
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, rgba(color, a));
      rg.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    blob(w * (0.2 + Math.sin(t * 0.11) * 0.08), h * (0.22 + Math.cos(t * 0.09) * 0.06), Math.max(w, h) * 0.55, p.glowA, 0.2);
    blob(w * (0.82 + Math.cos(t * 0.07) * 0.06), h * (0.7 + Math.sin(t * 0.08) * 0.08), Math.max(w, h) * 0.5, p.glowB, 0.16);

    // stars with parallax
    for (const s of this.stars) {
      let sx = s.x * w;
      let sy = s.y * h;
      if (this.mode === 'x') sx = (((sx - scroll * s.z * 0.35) % w) + w) % w;
      else if (this.mode === 'y') sy = (((sy - scroll * s.z * 0.35) % h) + h) % h;
      else {
        sx += Math.sin(t * 0.3 + s.tw) * 3;
        sy += Math.cos(t * 0.25 + s.tw) * 3;
      }
      const tw = 0.55 + 0.45 * Math.sin(t * (1.5 + s.z * 2) + s.tw);
      ctx.globalAlpha = (0.25 + s.z * 0.6) * tw;
      ctx.fillStyle = p.star;
      const r = s.big ? 1.6 + s.z : 0.6 + s.z * 0.9;
      if (s.big) {
        ctx.fillRect(sx - r * 2, sy - 0.5, r * 4, 1);
        ctx.fillRect(sx - 0.5, sy - r * 2, 1, r * 4);
      }
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (this.grid !== 'none') this.drawGrid(ctx, w, h, scroll);
    this.drawVignette(ctx, w, h);
  }

  private drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number, scroll: number) {
    const p = this.pal;
    const hy = this.grid === 'floor' ? h * this.horizon : h * 0.5;
    const vx = w / 2;
    ctx.save();
    ctx.strokeStyle = rgba(p.glowA, 0.16);
    ctx.lineWidth = 1;
    // converging vertical lines
    for (let i = -14; i <= 14; i++) {
      ctx.beginPath();
      ctx.moveTo(vx, hy);
      ctx.lineTo(vx + i * w * 0.12, h + 2);
      ctx.stroke();
    }
    // scrolling horizontal lines with perspective spacing
    const speed = 0.09;
    for (let i = 0; i < 14; i++) {
      const k = ((i / 14 + (scroll * speed) / 1000) % 1 + 1) % 1;
      const y = hy + (h - hy) * k * k;
      ctx.globalAlpha = 0.1 + k * 0.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // horizon glow line
    const lg = ctx.createLinearGradient(0, hy - 14, 0, hy + 14);
    lg.addColorStop(0, rgba(p.glowA, 0));
    lg.addColorStop(0.5, rgba(p.glowA, 0.45));
    lg.addColorStop(1, rgba(p.glowA, 0));
    ctx.fillStyle = lg;
    ctx.fillRect(0, hy - 14, w, 28);
    ctx.restore();
  }

  private drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const r = Math.max(w, h) * 0.75;
    const g = ctx.createRadialGradient(w / 2, h / 2, r * 0.45, w / 2, h / 2, r);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
}
