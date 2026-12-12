/**
 * COMET LAUNCH — trajectory-based slingshot shooter.
 * Pull back to aim (live physics preview), release to fire. Crack the orbs
 * drifting toward your shield line: splitters break in two, armored orbs take
 * two hits, gold orbs pay five times. Chain cracks for multipliers.
 */
import { BaseGame, type InputPoint } from '../engine/base';
import { audio, MUSIC } from '../engine/audio';
import { Backdrop } from '../engine/backdrop';
import { drawCritter } from '../engine/critter';
import { clamp, rand, rgba, difficultyCurve, roundRect } from '../engine/utils';
import { drawArcGauge, drawPill } from '../engine/ui';
import type { GameCategory } from '../types/game';

type OrbKind = 'normal' | 'armor' | 'split' | 'gold';

interface Orb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  kind: OrbKind;
  hue: string;
  wobble: number;
}

interface Comet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  bounced: boolean;
  hits: number;
  mega: boolean;
}

const ORB_HUES = ['#00e5ff', '#a855f7', '#ff2d95', '#a3ff12'];

export class CometLaunchGame extends BaseGame {
  static meta = {
    id: 'comet-launch',
    title: 'Comet Launch',
    tagline: 'Pull. Aim. Ricochet. Crack the sky.',
    category: 'physics' as GameCategory,
    accent: '#a855f7',
    difficulty: 'medium' as const,
    thumbFocus: [50, 56] as [number, number],
    controls: 'Drag anywhere to aim, release to fire',
    how: 'Drag back to aim · release to fire',
  };

  private orbs: Orb[] = [];
  private comets: Comet[] = [];
  private shield = 3;
  private spawnT = 1.2;
  private alive = false;
  private deathTimer = 0;
  private aiming = false;
  private aimStart: InputPoint | null = null;
  private aimCur: InputPoint | null = null;
  private launcher = { x: 0, y: 0 };
  private cracked = 0;
  private chain = 0;
  private chainT = 0;
  private megaCharge = 0;
  private megaReady = false;

  protected reset() {
    this.music = MUSIC.comet;
    this.backdrop = new Backdrop('comet', 'drift', 70);
    this.readyTitle = 'COMET LAUNCH';
    this.readyHint = 'Drag back to aim · release to fire';
    this.orbs = [];
    this.comets = [];
    this.shield = 3;
    this.spawnT = 1.2;
    this.alive = true;
    this.deathTimer = 0;
    this.aiming = false;
    this.aimStart = null;
    this.aimCur = null;
    this.cracked = 0;
    this.chain = 0;
    this.chainT = 0;
    this.megaCharge = 0;
    this.megaReady = false;
    this.launcher.x = this.w / 2;
    this.launcher.y = this.h - 78;
  }

  protected onResize() {
    this.launcher.x = this.w / 2;
    this.launcher.y = this.h - 78;
  }

  revive(): boolean {
    if (!this.over) return false;
    this.shield = 3;
    this.alive = true;
    this.over = false;
    this.deathTimer = 0;
    this.orbs = this.orbs.filter((o) => o.y < this.h - 240);
    this.flash(0.2, this.theme);
    this.banner.show('SHIELD RESTORED!', '', '#a3ff12', 1.3);
    return true;
  }

  protected onPointerDown(p: InputPoint) {
    this.begin();
    if (!this.alive) return;
    this.aiming = true;
    this.aimStart = p;
    this.aimCur = p;
  }

  protected onPointerMove(p: InputPoint) {
    if (this.aiming) this.aimCur = p;
  }

  protected onPointerUp() {
    if (!this.aiming || !this.aimStart || !this.aimCur || !this.alive) {
      this.aiming = false;
      return;
    }
    const dx = this.aimStart.x - this.aimCur.x;
    const dy = this.aimStart.y - this.aimCur.y;
    const dist = Math.hypot(dx, dy);
    this.aiming = false;
    if (dist < 18) return; // too small — treat as cancel
    const power = clamp(dist / 240, 0.15, 1);
    const speed = 330 + power * 650;
    const mega = this.megaReady;
    this.comets.push({
      x: this.launcher.x,
      y: this.launcher.y - 12,
      vx: (dx / dist) * speed,
      vy: (dy / dist) * speed,
      life: 5,
      bounced: false,
      hits: 0,
      mega,
    });
    if (mega) {
      this.megaReady = false;
      this.megaCharge = 0;
      this.shake(8, 0.3);
      this.flash(0.2, '#ffb020');
    }
    audio.play(mega ? 'explode' : 'jump');
    this.particles.sparks(this.launcher.x, this.launcher.y - 12, dx / dist, dy / dist, 12, this.theme, 300);
    this.shake(3, 0.1);
  }

  protected update(dt: number) {
    if (!this.alive) {
      this.deathTimer += dt;
      this.updateComets(dt);
      return;
    }
    const d = difficultyCurve(this.elapsed, 55);
    this.chainT -= dt;
    if (this.chainT <= 0) this.chain = 0;

    // orbs drift in from the sides and sink toward the shield line
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = Math.max(0.5, 1.6 - d * 1.0) + rand(0, 0.35);
      this.spawnOrb(d);
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.wobble += dt;
      const zig = o.kind === 'gold' ? Math.sin(o.wobble * 5) * 70 : Math.sin(o.wobble * 2) * 18;
      o.x += (o.vx + zig) * dt;
      o.y += o.vy * dt;
      if (o.x < o.r) {
        o.x = o.r;
        o.vx = Math.abs(o.vx);
      } else if (o.x > this.w - o.r) {
        o.x = this.w - o.r;
        o.vx = -Math.abs(o.vx);
      }
      if (o.y > this.h - 124) {
        this.orbs.splice(i, 1);
        this.shieldHit(o);
        if (!this.alive) return;
      }
    }

    this.updateComets(dt);
    this.collide();
  }

  private shieldHit(o: Orb) {
    this.shield--;
    this.shake(12, 0.35);
    this.flash(0.3, '#ff2d95');
    this.burst(o.x, this.h - 112, 24, '#ff2d95', 300, 4);
    this.particles.ring(o.x, this.h - 112, '#ff2d95', 60);
    audio.play('explode');
    this.banner.show('SHIELD HIT!', `${this.shield} left`, '#ff2d95', 0.9);
    if (this.shield <= 0) this.die();
  }

  private updateComets(dt: number) {
    for (let i = this.comets.length - 1; i >= 0; i--) {
      const c = this.comets[i];
      c.vy += 850 * dt; // gravity
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.life -= dt;
      if (Math.random() < 0.8) this.particles.trail(c.x, c.y, c.mega ? '#ffb020' : this.theme, c.mega ? 3.5 : 2.6, 0.35);
      if (c.x < 8) {
        c.x = 8;
        c.vx = Math.abs(c.vx);
        this.bounce(c);
      } else if (c.x > this.w - 8) {
        c.x = this.w - 8;
        c.vx = -Math.abs(c.vx);
        this.bounce(c);
      }
      if (c.y > this.h + 20 || c.life <= 0 || c.y < -this.h) this.comets.splice(i, 1);
    }
  }

  private bounce(c: Comet) {
    if (c.bounced) c.life = Math.min(c.life, 0.7);
    c.bounced = true;
    audio.play('bounce');
    this.particles.sparks(c.x, c.y, -Math.sign(c.vx), 0, 8, this.theme, 200);
  }

  private collide() {
    for (let ci = this.comets.length - 1; ci >= 0; ci--) {
      const c = this.comets[ci];
      for (let oi = this.orbs.length - 1; oi >= 0; oi--) {
        const o = this.orbs[oi];
        const dx = c.x - o.x;
        const dy = c.y - o.y;
        const rr = o.r + (c.mega ? 16 : 8);
        if (dx * dx + dy * dy > rr * rr) continue;

        const dmg = c.mega ? 99 : 1;
        o.hp -= dmg;
        c.hits++;
        audio.play('hit');
        this.particles.sparks(c.x, c.y, -c.vx, -c.vy, 10, o.hue, 260);
        if (o.hp <= 0) {
          this.crack(o, c);
          this.orbs.splice(oi, 1);
          if (o.kind === 'split') {
            for (const sgn of [-1, 1]) {
              this.orbs.push({ x: o.x + sgn * 14, y: o.y, vx: sgn * 90, vy: o.vy * 0.8, r: o.r * 0.62, hp: 1, kind: 'normal', hue: o.hue, wobble: rand(0, 6) });
            }
          }
        } else {
          this.addScore(5);
          this.pop(o.x, o.y - o.r, 'CRACKED', '#ffffff', 13);
        }
        if (!c.mega) this.comets.splice(ci, 1);
        break;
      }
    }
  }

  private crack(o: Orb, c: Comet) {
    this.cracked++;
    this.chain++;
    this.chainT = 2.4;
    const mult = Math.max(this.chain, c.hits);
    const base = o.kind === 'gold' ? 150 : o.kind === 'armor' ? 40 : Math.round(o.r * 1.6);
    const gained = base * mult;
    this.addScore(gained);
    this.pop(o.x, o.y - o.r, `+${gained}${mult > 1 ? `  x${mult}` : ''}`, o.kind === 'gold' ? '#ffd700' : o.hue, 17 + Math.min(8, mult * 2));
    this.burst(o.x, o.y, o.kind === 'gold' ? 30 : 20, o.kind === 'gold' ? '#ffd700' : o.hue, 340, 5);
    this.particles.ring(o.x, o.y, o.hue, o.r + 10);
    audio.play(mult > 1 ? 'power' : 'pop');
    if (mult >= 3) {
      this.banner.show(`CHAIN x${mult}!`, '', this.theme, 0.9);
      this.shake(6, 0.2);
    }
    // mega charge
    this.megaCharge += o.kind === 'gold' ? 2 : 1;
    if (this.megaCharge >= 7 && !this.megaReady) {
      this.megaReady = true;
      this.banner.show('MEGA SHOT READY!', 'Your next comet pierces everything', '#ffb020', 1.6);
      audio.play('levelup');
      this.flash(0.2, '#ffb020');
    }
    if (Math.random() < 0.05) this.cb.onReward?.('gems', 1);
  }

  private spawnOrb(d: number) {
    const roll = Math.random();
    const fromLeft = Math.random() < 0.5;
    const kind: OrbKind = roll < 0.12 ? 'gold' : roll < 0.3 ? 'split' : roll < 0.3 + d * 0.3 ? 'armor' : 'normal';
    const r = kind === 'gold' ? rand(13, 16) : kind === 'armor' ? rand(26, 34) : rand(18, 28 - d * 5);
    const o: Orb = {
      x: fromLeft ? -r : this.w + r,
      y: rand(140, this.h * 0.42),
      vx: (fromLeft ? 1 : -1) * rand(45, 90 + d * 70) * (kind === 'gold' ? 1.7 : 1),
      vy: rand(28, 50 + d * 60),
      r,
      hp: kind === 'armor' ? 2 : 1,
      kind,
      hue: kind === 'gold' ? '#ffd700' : ORB_HUES[Math.floor(Math.random() * ORB_HUES.length)],
      wobble: rand(0, 6),
    };
    this.orbs.push(o);
  }

  private die() {
    this.alive = false;
    this.deathTimer = 0;
    this.timeScale = 0.3;
    this.shake(14, 0.5);
    this.gameOver({ canRevive: true, reason: 'The shield collapsed', extra: { orbsCracked: this.cracked } });
  }

  protected render(ctx: CanvasRenderingContext2D) {
    const { w, h } = this;
    this.backdrop?.render(ctx, w, h);
    const t = this.elapsed;

    // shield line
    const sy = h - 112;
    const shieldCol = this.shield >= 3 ? '#a3ff12' : this.shield === 2 ? '#ffb020' : '#ff2d95';
    ctx.strokeStyle = rgba(shieldCol, 0.9);
    ctx.lineWidth = 2.5;
    ctx.shadowColor = shieldCol;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 10) ctx.lineTo(x, sy + Math.sin(x * 0.05 + t * 4) * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = rgba(shieldCol, 0.07 + (this.shield === 1 ? 0.08 * Math.sin(t * 10) : 0));
    ctx.fillRect(0, sy, w, h - sy);

    // orbs
    for (const o of this.orbs) {
      ctx.save();
      ctx.translate(o.x, o.y);
      if (o.kind === 'gold') {
        const pulse = 1 + Math.sin(t * 8 + o.wobble) * 0.1;
        ctx.scale(pulse, pulse);
      }
      const g = ctx.createRadialGradient(-o.r * 0.3, -o.r * 0.3, 2, 0, 0, o.r);
      g.addColorStop(0, rgba('#ffffff', 0.9));
      g.addColorStop(0.3, o.hue);
      g.addColorStop(1, rgba(o.hue, 0.35));
      ctx.fillStyle = g;
      ctx.shadowColor = o.hue;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(0, 0, o.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      if (o.kind === 'armor') {
        ctx.strokeStyle = rgba('#ffffff', o.hp > 1 ? 0.85 : 0.3);
        ctx.lineWidth = 3;
        ctx.setLineDash(o.hp > 1 ? [] : [5, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, o.r - 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (o.kind === 'split') {
        ctx.strokeStyle = rgba('#ffffff', 0.8);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -o.r + 4);
        ctx.lineTo(0, o.r - 4);
        ctx.stroke();
      } else if (o.kind === 'gold') {
        ctx.fillStyle = '#7c2d12';
        ctx.font = `900 ${o.r}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 1);
      }
      ctx.restore();
    }

    // comets
    for (const c of this.comets) {
      const col = c.mega ? '#ffb020' : this.theme;
      const g = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, c.mega ? 40 : 24);
      g.addColorStop(0, rgba(col, 0.9));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.mega ? 40 : 24, 0, Math.PI * 2);
      ctx.fill();
      drawCritter(ctx, c.x, c.y, c.mega ? 13 : 9, '#ffffff', { t, lookX: clamp(c.vx / 600, -1, 1), lookY: clamp(c.vy / 600, -1, 1), blush: false, mouth: 'o', body: c.mega ? '#ffe08a' : '#ffffff' });
    }

    // launcher
    roundRect(ctx, this.launcher.x - 40, this.launcher.y + 10, 80, 12, 6);
    ctx.fillStyle = '#1c1c38';
    ctx.fill();
    ctx.strokeStyle = rgba(this.theme, 0.7);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // idle comet waiting to launch
    if (!this.ready) {
      drawCritter(ctx, this.launcher.x, this.launcher.y - 12 + Math.sin(t * 3) * 2, this.megaReady ? 13 : 9, '#ffffff', { t, lookX: 0, lookY: -0.8, mouth: 'grin', body: this.megaReady ? '#ffe08a' : '#ffffff' });
    }

    // aiming preview
    if (this.aiming && this.aimStart && this.aimCur) {
      const dx = this.aimStart.x - this.aimCur.x;
      const dy = this.aimStart.y - this.aimCur.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 18) {
        const power = clamp(dist / 240, 0.15, 1);
        const speed = 330 + power * 650;
        let px = this.launcher.x;
        let py = this.launcher.y - 12;
        let pvx = (dx / dist) * speed;
        let pvy = (dy / dist) * speed;
        const step = 0.045;
        ctx.fillStyle = rgba('#ffffff', 0.9);
        for (let i = 0; i < 28; i++) {
          pvy += 850 * step;
          px += pvx * step;
          py += pvy * step;
          if (i % 2 === 0) {
            ctx.globalAlpha = 1 - i / 32;
            ctx.beginPath();
            ctx.arc(px, py, 3.4 - i * 0.08, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
        drawArcGauge(ctx, this.launcher.x, this.launcher.y - 12, 30, power, this.theme, 4);
        // slingshot band
        ctx.strokeStyle = rgba(this.theme, 0.35);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(this.launcher.x, this.launcher.y - 12);
        ctx.lineTo(this.aimCur.x, this.aimCur.y);
        ctx.stroke();
      }
    }

    // HUD — shield status sits left of the launcher so nothing overlaps
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '900 12px Arial';
    ctx.fillStyle = shieldCol;
    ctx.fillText('SHIELD', 16, sy + 30);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(82 + i * 20, sy + 30, 6, 0, Math.PI * 2);
      ctx.fillStyle = i < this.shield ? shieldCol : 'rgba(255,255,255,0.12)';
      ctx.fill();
    }
    drawPill(ctx, 72, 112, `CRACKED ${this.cracked}`, 'rgba(255,255,255,0.85)', 'rgba(0,0,0,0.4)', '800 12px Arial');
    drawPill(ctx, w - 74, 112, this.megaReady ? 'MEGA READY' : `MEGA ${this.megaCharge}/7`, this.megaReady ? '#ffb020' : 'rgba(255,255,255,0.6)', 'rgba(0,0,0,0.4)', '800 12px Arial');
    if (this.chain > 1 && this.chainT > 0) drawPill(ctx, w / 2, 112, `CHAIN x${this.chain}`, this.theme);
  }
}
