/**
 * ORBIT JUMP — precision timing.
 * Your rocket circles a planet; tap at the right moment to sling along the
 * tangent into the next planet's capture ring. Perfect landings pay triple,
 * star pickups tempt you off the safe line. Infinite sky, tighter every jump.
 */
import { BaseGame, type InputPoint } from '../engine/base';
import { audio, MUSIC } from '../engine/audio';
import { Backdrop } from '../engine/backdrop';
import { drawRocket, shade } from '../engine/critter';
import { clamp, rand, rgba, difficultyCurve } from '../engine/utils';
import { drawPill } from '../engine/ui';
import type { GameCategory } from '../types/game';

interface Planet {
  x: number;
  y: number;
  r: number;
  hue: string;
  seed: number;
  ring: boolean;
}

interface Star {
  x: number;
  y: number;
  taken: boolean;
  seed: number;
}

const HUES = ['#a855f7', '#ff2d95', '#00e5ff', '#a3ff12', '#ffb020', '#fb7185'];

export class OrbitJumpGame extends BaseGame {
  static meta = {
    id: 'orbit-jump',
    title: 'Orbit Jump',
    tagline: 'One tap. Perfect timing. Infinite sky.',
    category: 'timing' as GameCategory,
    accent: '#ffb020',
    difficulty: 'hard' as const,
    thumbFocus: [50, 36] as [number, number],
    controls: 'Tap to release — land in the next ring',
    how: 'Tap to launch · land in the next ring',
  };

  private planets: Planet[] = [];
  private stars: Star[] = [];
  private camY = 0;
  private ship = { x: 0, y: 0, vx: 0, vy: 0 };
  private orbiting: Planet | null = null;
  private orbitAngle = 0;
  private orbitDir = 1;
  private orbitRadius = 0;
  private alive = false;
  private deathTimer = 0;
  private jumps = 0;
  private perfects = 0;
  private trail: { x: number; y: number }[] = [];
  private nextPlanetY = 0;
  private pulseT = 0;
  private flightT = 0;
  /** Planet just launched from — ignored until the ship exits its ring. */
  private ignorePlanet: Planet | null = null;
  private shipAngle = -Math.PI / 2;
  /** First bad launch is forgiven so new players can learn the timing. */
  private freeRetry = true;

  protected reset() {
    this.music = MUSIC.orbit;
    this.backdrop = new Backdrop('orbit', 'y', 80);
    this.readyTitle = 'ORBIT JUMP';
    this.readyHint = 'Tap to launch · land in the next ring';
    this.readyY = 0.66;
    this.freeRetry = true;
    this.planets = [];
    this.stars = [];
    this.camY = 0;
    this.trail = [];
    this.jumps = 0;
    this.perfects = 0;
    this.alive = true;
    this.deathTimer = 0;
    this.flightT = 0;
    this.ignorePlanet = null;
    const startY = -this.h * 0.3;
    this.planets.push({ x: this.w / 2, y: startY, r: 36, hue: HUES[0], seed: 1, ring: true });
    this.orbiting = this.planets[0];
    this.orbitAngle = -Math.PI / 2;
    this.orbitDir = 1;
    this.orbitRadius = 56;
    this.nextPlanetY = startY - 175;
    this.ensurePlanets();
    this.syncShip();
    this.camY = this.ship.y - this.h * 0.6;
  }

  protected onResize() {
    this.ensurePlanets();
  }

  private ensurePlanets() {
    if (this.planets.length === 0) return; // resize() can run before reset()
    while (this.nextPlanetY > this.camY - this.h * 1.8) {
      const d = difficultyCurve(this.jumps, 14);
      const gap = 160 + d * 110 + rand(-15, 30);
      const margin = 64;
      const prev = this.planets[this.planets.length - 1];
      const x = clamp(prev.x + rand(-1, 1) * (110 + d * 100), margin, this.w - margin);
      const y = this.nextPlanetY;
      const p: Planet = {
        x,
        y,
        r: Math.max(17, 36 - d * 13 - rand(0, 4)),
        hue: HUES[this.planets.length % HUES.length],
        seed: this.planets.length * 7,
        ring: Math.random() < 0.3,
      };
      this.planets.push(p);
      // a star between the two planets, slightly off the straight line
      if (Math.random() < 0.7) {
        this.stars.push({
          x: clamp((prev.x + x) / 2 + rand(-50, 50), 30, this.w - 30),
          y: (prev.y + y) / 2 + rand(-20, 20),
          taken: false,
          seed: this.planets.length,
        });
      }
      this.nextPlanetY = y - gap;
    }
    this.planets = this.planets.filter((p) => p.y < this.camY + this.h + 80);
    this.stars = this.stars.filter((s) => s.y < this.camY + this.h + 40);
  }

  private syncShip() {
    if (this.orbiting) {
      this.ship.x = this.orbiting.x + Math.cos(this.orbitAngle) * this.orbitRadius;
      this.ship.y = this.orbiting.y + Math.sin(this.orbitAngle) * this.orbitRadius;
      this.shipAngle = this.orbitAngle + this.orbitDir * (Math.PI / 2);
    }
  }

  private launch() {
    if (!this.orbiting || !this.alive) return;
    const p = this.orbiting;
    const tx = -Math.sin(this.orbitAngle) * this.orbitDir;
    const ty = Math.cos(this.orbitAngle) * this.orbitDir;
    const speed = 350 + this.orbitRadius * 2.4;
    this.ship.vx = tx * speed;
    this.ship.vy = ty * speed;
    this.shipAngle = Math.atan2(ty, tx);
    this.orbiting = null;
    this.ignorePlanet = p;
    this.flightT = 0;
    this.jumps++;
    audio.play('jump');
    this.particles.sparks(this.ship.x, this.ship.y, tx, ty, 14, '#ffffff', 260);
    this.particles.ring(this.ship.x, this.ship.y, this.theme, 22);
    if (this.jumps % 10 === 0) {
      this.banner.show(`${this.jumps} JUMPS!`, 'The sky is tightening', this.theme, 1.1);
      this.addScore(20);
    }
  }

  protected onPointerDown(_p: InputPoint) {
    if (this.begin()) return;
    this.launch();
  }

  protected onKeyDown(key: string) {
    if (key === ' ' || key === 'ArrowUp' || key === 'Enter') {
      if (this.begin()) return;
      this.launch();
    }
  }

  revive(): boolean {
    if (!this.over || this.planets.length === 0) return false;
    let best: Planet | null = null;
    let bd = Infinity;
    for (const p of this.planets) {
      const d = (p.x - this.ship.x) ** 2 + (p.y - this.ship.y) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    this.orbiting = best;
    if (!this.orbiting) return false;
    this.orbitRadius = this.orbiting.r + 22;
    this.orbitAngle = Math.atan2(this.ship.y - this.orbiting.y, this.ship.x - this.orbiting.x);
    this.alive = true;
    this.over = false;
    this.deathTimer = 0;
    this.trail = [];
    this.particles.ring(this.ship.x, this.ship.y, this.theme, 34);
    return true;
  }

  protected update(dt: number) {
    this.pulseT += dt;
    if (!this.alive) {
      this.deathTimer += dt;
      return;
    }
    const d = difficultyCurve(this.jumps, 14);

    if (this.orbiting) {
      const omega = (2.3 + d * 1.9) * this.orbitDir;
      this.orbitAngle += omega * dt;
      this.syncShip();
      this.trail.push({ x: this.ship.x, y: this.ship.y });
      if (this.trail.length > 26) this.trail.shift();
      if (Math.random() < 0.5) this.particles.trail(this.ship.x, this.ship.y, this.theme, 2, 0.3);
    } else {
      this.flightT += dt;
      if (this.flightT > 3.5) {
        this.failFlight('Lost in space');
        return;
      }
      this.ship.x += this.ship.vx * dt;
      this.ship.y += this.ship.vy * dt;
      this.trail.push({ x: this.ship.x, y: this.ship.y });
      if (this.trail.length > 34) this.trail.shift();
      if (Math.random() < 0.8) this.particles.trail(this.ship.x - this.ship.vx * 0.02, this.ship.y - this.ship.vy * 0.02, '#ffffff', 1.8, 0.25);

      for (const s of this.stars) {
        if (s.taken) continue;
        if ((s.x - this.ship.x) ** 2 + (s.y - this.ship.y) ** 2 < 30 * 30) {
          s.taken = true;
          this.addScore(5);
          this.pop(s.x, s.y - 16, '+5 STAR', '#ffd700', 17);
          this.burst(s.x, s.y, 16, '#ffd700', 240, 4);
          audio.play('pickup');
        }
      }

      for (const p of this.planets) {
        const dist = Math.hypot(this.ship.x - p.x, this.ship.y - p.y);
        if (dist < p.r) {
          this.die('You crashed into a planet');
          return;
        }
        // can't re-capture the planet we just launched from until we've left its ring
        if (p === this.ignorePlanet) {
          if (dist > p.r + 32) this.ignorePlanet = null;
          continue;
        }
        if (dist < p.r + 26) {
          this.capture(p, dist);
          break;
        }
      }
      if (this.ship.x < -40 || this.ship.x > this.w + 40 || this.ship.y > this.camY + this.h * 0.95) {
        this.failFlight('Lost in space');
        return;
      }
    }

    // camera follows upward
    // while orbiting the camera drifts down so the next planet sits above the HUD;
    // in flight it only ever climbs
    const targetCam = this.orbiting ? this.orbiting.y - this.h * 0.4 : this.ship.y - this.h * 0.45;
    if (this.orbiting) this.camY += (targetCam - this.camY) * Math.min(1, dt * 3);
    else if (targetCam < this.camY) this.camY += (targetCam - this.camY) * Math.min(1, dt * 5);
    this.ensurePlanets();
  }

  /** A missed launch: forgiven once, fatal afterwards. */
  private failFlight(reason: string) {
    if (!this.freeRetry || this.planets.length === 0) {
      this.die(reason);
      return;
    }
    this.freeRetry = false;
    let best = this.planets[0];
    for (const p of this.planets) if (Math.abs(p.y - this.ship.y) < Math.abs(best.y - this.ship.y)) best = p;
    this.orbiting = best;
    this.orbitRadius = best.r + 22;
    this.orbitAngle = Math.PI / 2;
    this.trail = [];
    this.syncShip();
    this.banner.show('WAIT FOR THE AIM LINE', 'Then tap to jump', this.theme, 1.6);
    audio.play('deny');
  }

  private capture(p: Planet, dist: number) {
    const perfect = dist < p.r + 9;
    this.orbiting = p;
    this.orbitRadius = clamp(dist, p.r + 8, p.r + 24);
    this.orbitAngle = Math.atan2(this.ship.y - p.y, this.ship.x - p.x);
    this.orbitDir *= -1;
    const gained = perfect ? 3 : 1;
    this.addScore(gained);
    this.perfects += perfect ? 1 : 0;
    if (perfect) {
      this.banner.show('PERFECT!', '+3', this.theme, 0.8);
      this.flash(0.12, this.theme);
      audio.play('power');
    } else {
      this.pop(this.ship.x, this.ship.y - 28, '+1', '#ffffff', 18);
      audio.play('score');
    }
    this.burst(this.ship.x, this.ship.y, perfect ? 24 : 12, p.hue, 260, 4);
    this.particles.ring(p.x, p.y, p.hue, p.r + 22);
    this.shake(perfect ? 4 : 2, 0.15);
  }

  private die(reason: string) {
    this.alive = false;
    this.deathTimer = 0;
    this.timeScale = 0.25;
    this.burst(this.ship.x, this.ship.y, 40, this.theme, 440, 5);
    this.burst(this.ship.x, this.ship.y, 18, '#ffffff', 280, 3);
    this.shake(14, 0.45);
    this.flash(0.4, this.theme);
    audio.play('explode');
    this.gameOver({ canRevive: true, reason, extra: { jumps: this.jumps, perfects: this.perfects } });
  }

  protected render(ctx: CanvasRenderingContext2D) {
    const { w, h } = this;
    this.backdrop?.render(ctx, w, h, -this.camY);
    const t = this.pulseT;

    ctx.save();
    ctx.translate(0, -this.camY);

    // stars (pickups)
    for (const s of this.stars) {
      if (s.taken || s.y - this.camY < -40 || s.y - this.camY > h + 40) continue;
      this.drawStar(ctx, s.x, s.y + Math.sin(t * 3 + s.seed) * 5, 11, t + s.seed);
    }

    // planets
    for (const p of this.planets) {
      if (p.y - this.camY < -100 || p.y - this.camY > h + 100) continue;
      const isHome = p === this.orbiting;
      const pulse = 1 + Math.sin(t * 4 + p.seed) * 0.04;
      // capture ring
      ctx.strokeStyle = rgba(isHome ? '#ffffff' : this.theme, isHome ? 0.14 : 0.4);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 7]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, (p.r + 26) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // perfect zone
      ctx.strokeStyle = rgba(this.theme, isHome ? 0.12 : 0.6);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 9, 0, Math.PI * 2);
      ctx.stroke();
      // planetary ring behind
      if (p.ring) {
        ctx.strokeStyle = rgba(p.hue, 0.45);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.r * 1.7, p.r * 0.5, -0.35, Math.PI * 0.95, Math.PI * 2.02);
        ctx.stroke();
      }
      // body
      const g = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.1, p.x, p.y, p.r);
      g.addColorStop(0, shade(p.hue, 0.35));
      g.addColorStop(0.6, p.hue);
      g.addColorStop(1, shade(p.hue, -0.6));
      ctx.fillStyle = g;
      ctx.shadowColor = p.hue;
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      // craters
      ctx.fillStyle = rgba('#000000', 0.16);
      for (let i = 0; i < 3; i++) {
        const a = p.seed + i * 2.1;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * p.r * 0.45, p.y + Math.sin(a) * p.r * 0.45, p.r * (0.12 + (i % 2) * 0.06), 0, Math.PI * 2);
        ctx.fill();
      }
      if (p.ring) {
        ctx.strokeStyle = rgba(p.hue, 0.6);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.r * 1.7, p.r * 0.5, -0.35, Math.PI * 0.0, Math.PI * 0.95);
        ctx.stroke();
      }
    }

    // trail
    ctx.lineCap = 'round';
    for (let i = 1; i < this.trail.length; i++) {
      const a = i / this.trail.length;
      ctx.strokeStyle = rgba(this.theme, a * 0.55);
      ctx.lineWidth = a * 3.5;
      ctx.beginPath();
      ctx.moveTo(this.trail[i - 1].x, this.trail[i - 1].y);
      ctx.lineTo(this.trail[i].x, this.trail[i].y);
      ctx.stroke();
    }

    // aim guide while orbiting
    if (this.orbiting && this.alive) {
      const tx = -Math.sin(this.orbitAngle) * this.orbitDir;
      const ty = Math.cos(this.orbitAngle) * this.orbitDir;
      ctx.setLineDash([3, 11]);
      ctx.lineDashOffset = -this.pulseT * 60;
      ctx.strokeStyle = rgba('#ffffff', 0.5);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.ship.x + tx * 18, this.ship.y + ty * 18);
      ctx.lineTo(this.ship.x + tx * 150, this.ship.y + ty * 150);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
      ctx.fillStyle = rgba('#ffffff', 0.7);
      ctx.beginPath();
      ctx.arc(this.ship.x + tx * 150, this.ship.y + ty * 150, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // rocket
    if (this.alive) {
      drawRocket(ctx, this.ship.x, this.ship.y, 17, this.theme, this.shipAngle, this.pulseT, { thrust: this.orbiting ? 0.35 : 1 });
    }
    ctx.restore();

    // HUD
    drawPill(ctx, 70, 112, `JUMPS ${this.jumps}`, 'rgba(255,255,255,0.85)', 'rgba(0,0,0,0.4)', '800 12px Arial');
    if (this.perfects > 0) drawPill(ctx, w - 76, 112, `PERFECT ${this.perfects}`, this.theme, 'rgba(0,0,0,0.4)', '800 12px Arial');
  }

  private drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 2) * 0.3);
    ctx.fillStyle = '#ffd700';
    ctx.shadowColor = '#ffd700';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.45;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }
}
