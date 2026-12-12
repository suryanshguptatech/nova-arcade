/**
 * Critter — the reusable mascot renderer. Big expressive eyes, blinks, squash &
 * stretch. Gives every game a character instead of a bare circle.
 */
import { rgba } from './utils';

export interface CritterOpts {
  t: number;
  /** gaze direction -1..1 */
  lookX?: number;
  lookY?: number;
  sx?: number;
  sy?: number;
  mouth?: 'smile' | 'o' | 'flat' | 'grin';
  blush?: boolean;
  alpha?: number;
  body?: string;
  seed?: number;
  angry?: boolean;
  /** energy shield bubble */
  shield?: number;
  /** rotate whole body (radians) */
  rot?: number;
}

export function drawCritter(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, o: CritterOpts) {
  const t = o.t;
  const seed = o.seed ?? 0;
  const sx = o.sx ?? 1;
  const sy = o.sy ?? 1;
  ctx.save();
  ctx.translate(x, y);
  if (o.rot) ctx.rotate(o.rot);
  ctx.scale(sx, sy);
  ctx.globalAlpha = o.alpha ?? 1;

  // soft glow
  const glow = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 2.1);
  glow.addColorStop(0, rgba(color, 0.45));
  glow.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // body
  const body = o.body ?? color;
  const bg = ctx.createRadialGradient(-r * 0.3, -r * 0.38, r * 0.05, 0, 0, r * 1.05);
  bg.addColorStop(0, mix(body, '#ffffff', 0.75));
  bg.addColorStop(0.4, body);
  bg.addColorStop(1, shade(color, -0.42));
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.1);
  ctx.strokeStyle = rgba('#000000', 0.35);
  ctx.stroke();

  // specular highlight
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.38, -r * 0.5, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2);
  ctx.fill();

  // eyes
  const blink = (t + seed * 1.7) % 3.4 < 0.11 ? 0.12 : 1;
  const ex = r * 0.36;
  const ey = -r * 0.08;
  const er = r * 0.27;
  const lx = (o.lookX ?? 0) * er * 0.4;
  const ly = (o.lookY ?? 0) * er * 0.4;
  for (const sgn of [-1, 1]) {
    ctx.save();
    ctx.translate(sgn * ex, ey);
    ctx.scale(1, blink);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, er, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#101024';
    ctx.beginPath();
    ctx.arc(lx, ly, er * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lx - er * 0.18, ly - er * 0.2, er * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (o.angry) {
      ctx.strokeStyle = '#101024';
      ctx.lineWidth = r * 0.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sgn * ex - sgn * er * 0.8, ey - er * 1.25);
      ctx.lineTo(sgn * ex + sgn * er * 0.7, ey - er * 0.95);
      ctx.stroke();
    }
  }

  // blush
  if (o.blush !== false) {
    ctx.fillStyle = 'rgba(255,80,140,0.32)';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sgn * r * 0.62, r * 0.22, r * 0.17, r * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // mouth
  const m = o.mouth ?? 'smile';
  ctx.strokeStyle = '#101024';
  ctx.fillStyle = '#101024';
  ctx.lineWidth = Math.max(1.4, r * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (m === 'smile') {
    ctx.arc(0, r * 0.18, r * 0.28, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  } else if (m === 'grin') {
    ctx.arc(0, r * 0.2, r * 0.34, 0.05 * Math.PI, 0.95 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff6b9d';
    ctx.beginPath();
    ctx.arc(0, r * 0.52, r * 0.14, 0, Math.PI);
    ctx.fill();
  } else if (m === 'o') {
    ctx.ellipse(0, r * 0.34, r * 0.13, r * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(-r * 0.2, r * 0.36);
    ctx.lineTo(r * 0.2, r * 0.36);
    ctx.stroke();
  }

  // shield bubble
  if (o.shield && o.shield > 0) {
    ctx.strokeStyle = rgba('#7dd3fc', 0.5 + 0.4 * Math.sin(t * 12));
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.5 + Math.sin(t * 8) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(125,211,252,0.08)';
    ctx.fill();
  }
  ctx.restore();
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.replace('#', ''), 16);
  const pb = parseInt(b.replace('#', ''), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

/** Darken (amount<0) or lighten (amount>0) a hex color. */
export function shade(hex: string, amount: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const f = (c: number) => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount);
  const to = (v: number) => v.toString(16).padStart(2, '0');
  return `#${to(f(r))}${to(f(g))}${to(f(b))}`;
}

/** Rocket with a flickering flame. `angle` 0 = pointing right. */
export function drawRocket(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, angle: number, t: number, opts: { alpha?: number; thrust?: number } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = opts.alpha ?? 1;
  const thrust = opts.thrust ?? 1;
  // flame
  if (thrust > 0) {
    const fl = s * (1.1 + Math.sin(t * 40) * 0.25) * thrust;
    const fg = ctx.createLinearGradient(-s * 0.7, 0, -s * 0.7 - fl, 0);
    fg.addColorStop(0, 'rgba(255,240,180,0.95)');
    fg.addColorStop(0.5, 'rgba(255,160,30,0.85)');
    fg.addColorStop(1, 'rgba(255,45,149,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-s * 0.65, -s * 0.3);
    ctx.lineTo(-s * 0.65 - fl, 0);
    ctx.lineTo(-s * 0.65, s * 0.3);
    ctx.closePath();
    ctx.fill();
  }
  // fins
  ctx.fillStyle = shade(color, -0.25);
  ctx.beginPath();
  ctx.moveTo(-s * 0.35, -s * 0.32);
  ctx.lineTo(-s * 0.85, -s * 0.85);
  ctx.lineTo(-s * 0.7, -s * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-s * 0.35, s * 0.32);
  ctx.lineTo(-s * 0.85, s * 0.85);
  ctx.lineTo(-s * 0.7, s * 0.05);
  ctx.closePath();
  ctx.fill();
  // body
  const bg = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.5);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(1, shade(color, -0.1));
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(s * 0.95, 0);
  ctx.quadraticCurveTo(s * 0.55, -s * 0.62, -s * 0.55, -s * 0.5);
  ctx.lineTo(-s * 0.7, -s * 0.32);
  ctx.lineTo(-s * 0.7, s * 0.32);
  ctx.lineTo(-s * 0.55, s * 0.5);
  ctx.quadraticCurveTo(s * 0.55, s * 0.62, s * 0.95, 0);
  ctx.closePath();
  ctx.fill();
  // window
  ctx.fillStyle = '#0b1c2c';
  ctx.beginPath();
  ctx.arc(s * 0.15, 0, s * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(s * 0.15, 0, s * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.arc(s * 0.08, -s * 0.08, s * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
