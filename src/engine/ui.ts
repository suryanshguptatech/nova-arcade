/** In-canvas UI helpers: tap-to-start screen, milestone banners, pills. */
import { clamp, easeOutBack, easeOutCubic, rgba } from './utils';

/** Big centered milestone text ("SPEED UP!", "LEVEL 2", "COMBO x5"). */
export class Banner {
  private text = '';
  private sub = '';
  private color = '#ffffff';
  private t = 0;
  private dur = 0;

  show(text: string, sub = '', color = '#ffffff', dur = 1.5) {
    this.text = text;
    this.sub = sub;
    this.color = color;
    this.t = 0;
    this.dur = dur;
  }

  update(dt: number) {
    if (this.dur > 0) this.t += dt;
  }

  hide() {
    this.dur = 0;
    this.t = 0;
  }

  get active() {
    return this.t < this.dur;
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number, yFrac = 0.36) {
    if (!this.active) return;
    const p = this.t / this.dur;
    const inT = clamp(this.t / 0.28, 0, 1);
    const outT = clamp((p - 0.75) / 0.25, 0, 1);
    const scale = easeOutBack(inT) * (1 - 0.12 * outT);
    const alpha = (1 - outT) * Math.min(1, inT * 2);
    ctx.save();
    ctx.translate(w / 2, h * yFrac);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // backing band
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(-w, -34, w * 2, this.sub ? 84 : 68);
    ctx.fillStyle = this.color;
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 22;
    ctx.font = `900 ${Math.min(44, w * 0.1)}px Arial, sans-serif`;
    ctx.fillText(this.text, 0, 0);
    ctx.shadowBlur = 0;
    if (this.sub) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = `800 15px Arial, sans-serif`;
      ctx.fillText(this.sub, 0, 32);
    }
    ctx.restore();
  }
}

/** Tap-to-start overlay. Call from render() while the game is in `ready` state. */
export function drawReady(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  title: string,
  hint: string,
  color: string,
  yFrac = 0.3,
) {
  ctx.fillStyle = 'rgba(4,4,14,0.5)';
  ctx.fillRect(0, 0, w, h);

  const cy = h * yFrac;
  // pulsing target rings
  for (let i = 0; i < 2; i++) {
    const k = ((t * 0.6 + i * 0.5) % 1 + 1) % 1;
    ctx.strokeStyle = rgba(color, (1 - k) * 0.5);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w / 2, cy + 54, 30 + k * 70, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = color;
  ctx.shadowBlur = 24;
  ctx.font = `900 ${Math.min(46, w * 0.115)}px Arial, sans-serif`;
  ctx.fillText(title, w / 2, cy - 18);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '700 15px Arial, sans-serif';
  ctx.fillText(hint, w / 2, cy + 22);

  // TAP TO START with finger dot
  const pulse = 0.6 + 0.4 * Math.sin(t * 5);
  const ty = cy + 54;
  ctx.fillStyle = rgba(color, pulse);
  ctx.beginPath();
  ctx.arc(w / 2, ty, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(w / 2, ty, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(255,255,255,${0.65 + 0.35 * Math.sin(t * 5)})`;
  ctx.font = '900 16px Arial, sans-serif';
  ctx.fillText('TAP TO START', w / 2, ty + 48);
}

/** Rounded label pill with text. */
export function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  fg: string,
  bg = 'rgba(0,0,0,0.45)',
  font = '900 13px Arial, sans-serif',
  padX = 10,
) {
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const hgt = 24;
  roundRectPath(ctx, x - tw / 2 - padX, y - hgt / 2, tw + padX * 2, hgt, 12);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
}

export function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Circular arc gauge (power meters, timers). */
export function drawArcGauge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  frac: number,
  color: string,
  width = 5,
) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + clamp(frac, 0, 1) * Math.PI * 2);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

/** Soft shadowed text helper. */
export function glowText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
  glow = 14,
  align: CanvasTextAlign = 'center',
) {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = glow;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}

export const easeOut = easeOutCubic;
