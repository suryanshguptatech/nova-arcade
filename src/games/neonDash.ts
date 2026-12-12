/**
 * NEON DASH — flagship gravity-switcher runner.
 * A mascot critter sprints between two rails of a neon city tunnel.
 * Tap to flip gravity; thread spikes, blocks, spinning bars and pulsing lasers;
 * grab coins and power-ups. Speed steps up every 100 points — forever.
 */
import { BaseGame, type InputPoint } from '../engine/base';
import { audio, MUSIC } from '../engine/audio';
import { Backdrop } from '../engine/backdrop';
import { drawCritter, shade } from '../engine/critter';
import { clamp, rand, rgba, difficultyCurve, roundRect, mixHex } from '../engine/utils';
import type { GameCategory } from '../types/game';

type Kind = 'spike' | 'block' | 'bar' | 'laser' | 'coin' | 'gem' | 'shield' | 'magnet' | 'slow';
type Power = 'shield' | 'magnet' | 'slow';

interface Ob {
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  side: -1 | 0 | 1;
  rot: number;
  vrot: number;
  passed: boolean;
  phase: number;
  /** closest the player got while overlapping (near-miss detection) */
  minGap: number;
}

const POWER_COLOR: Record<Power, string> = { shield: '#7dd3fc', magnet: '#ff6b9d', slow: '#c4b5fd' };

export class NeonDashGame extends BaseGame {
  static meta = {
    id: 'neon-dash',
    title: 'Neon Dash',
    tagline: 'Flip gravity. Dodge everything.',
    category: 'arcade' as GameCategory,
    accent: '#00e5ff',
    difficulty: 'easy' as const,
    trending: true,
    thumbFocus: [50, 40] as [number, number],
    badge: 'HOT' as const,
    controls: 'Tap / click / Space — flip gravity',
    how: 'Tap to flip gravity',
  };

  private px = 0;
  private py = 0;
  private pv = 0;
  private gravityDir = -1;
  private speed = 0;
  private baseSpeed = 0;
  private scroll = 0;
  private obstacles: Ob[] = [];
  private spawnTimer = 0;
  private spawnX = 0;
  private floorY = 0;
  private ceilY = 0;
  private ribbon: { x: number; y: number }[] = [];
  private squash = 0;
  private grounded = false;
  private invuln = 0;
  private alive = false;
  private deathTimer = 0;
  private startX = 0;
  private shield = 0;
  private magnetT = 0;
  private slowT = 0;
  private milestone = 0;
  private nearCombo = 0;
  private nearComboT = 0;
  private skyline: { x: number; w: number; h: number }[][] = [];
  private hazardsSpawned = 0;
  private runPhase = 0;

  protected reset() {
    this.music = MUSIC.dash;
    this.readyTitle = 'NEON DASH';
    this.readyHint = 'Tap to flip gravity';
    this.backdrop ??= new Backdrop('dash', 'x', 70);
    (this.backdrop as Backdrop).grid = 'none';
    this.floorY = this.h - 46;
    this.ceilY = 92;
    this.startX = this.w * 0.26;
    this.px = this.startX;
    this.py = this.floorY - 20;
    this.pv = 0;
    this.gravityDir = -1;
    this.baseSpeed = Math.max(270, Math.min(this.w, this.h) * 0.62);
    this.speed = this.baseSpeed;
    this.scroll = 0;
    this.obstacles = [];
    this.spawnTimer = 0.9;
    this.spawnX = this.w + 40;
    this.hazardsSpawned = 0;
    this.ribbon = [];
    this.squash = 0;
    this.invuln = 0;
    this.alive = true;
    this.deathTimer = 0;
    this.shield = 0;
    this.magnetT = 0;
    this.slowT = 0;
    this.milestone = 0;
    this.nearCombo = 0;
    this.nearComboT = 0;
    this.buildSkyline();
  }

  protected onResize() {
    this.floorY = this.h - 46;
    this.ceilY = 92;
    this.startX = this.w * 0.26;
    this.px = this.startX;
    this.baseSpeed = Math.max(270, Math.min(this.w, this.h) * 0.62);
    this.py = clamp(this.py, this.ceilY + 20, this.floorY - 20);
    this.buildSkyline();
  }

  private buildSkyline() {
    this.skyline = [];
    for (let layer = 0; layer < 2; layer++) {
      const strip: { x: number; w: number; h: number }[] = [];
      let x = 0;
      while (x < 1600) {
        const w = rand(40, 110);
        strip.push({ x, w, h: rand(50, layer === 0 ? 190 : 130) });
        x += w + rand(6, 30);
      }
      this.skyline.push(strip);
    }
  }

  revive(): boolean {
    if (!this.over) return false;
    this.alive = true;
    this.over = false;
    this.invuln = 1.6;
    this.shield = 0;
    this.pv = 0;
    this.py = this.gravityDir === -1 ? this.floorY - 20 : this.ceilY + 20;
    this.ribbon = [];
    // clear everything near the player for a fair second chance
    this.obstacles = this.obstacles.filter((o) => o.x > this.w * 0.9);
    this.particles.ring(this.px, this.py, this.theme, 44);
    return true;
  }

  private flip() {
    if (!this.alive) return;
    this.gravityDir *= -1;
    this.pv = this.gravityDir * 190;
    this.squash = 0.7;
    this.grounded = false;
    audio.play('flip');
    this.burst(this.px, this.py - this.gravityDir * 18, 7, this.theme, 150, 3);
  }

  protected onPointerDown(_p: InputPoint) {
    if (this.begin()) return;
    this.flip();
  }

  protected onKeyDown(key: string) {
    if (key === ' ' || key === 'ArrowUp' || key === 'w' || key === 'W') {
      if (this.begin()) return;
      this.flip();
    }
  }

  protected updateReady(dt: number) {
    this.runPhase += dt;
    // idle bob so the mascot feels alive behind the title
    this.py = this.floorY - 20 - Math.abs(Math.sin(this.runPhase * 3)) * 6;
  }

  protected update(dt: number) {
    const d = difficultyCurve(this.elapsed, 50);
    if (!this.alive) {
      this.deathTimer += dt;
      this.speed = Math.max(0, this.speed - 900 * dt);
      this.moveObstacles(dt);
      return;
    }

    // speed: smooth curve + a step at every 100 points
    const target = this.baseSpeed * (1 + d * 1.0) * (1 + this.milestone * 0.05);
    this.speed += (target - this.speed) * Math.min(1, dt * 1.5);
    this.invuln = Math.max(0, this.invuln - dt);
    this.squash = Math.max(0, this.squash - dt * 5);
    this.magnetT = Math.max(0, this.magnetT - dt);
    this.slowT = Math.max(0, this.slowT - dt);
    this.nearComboT -= dt;
    if (this.nearComboT <= 0) this.nearCombo = 0;

    // --- physics ---
    const g = 2900;
    this.pv += g * this.gravityDir * dt;
    this.py += this.pv * dt;
    const floorLim = this.floorY - 20;
    const ceilLim = this.ceilY + 20;
    this.grounded = false;
    if (this.py >= floorLim) {
      this.py = floorLim;
      this.pv = 0;
      if (this.gravityDir === -1) this.grounded = true;
      this.squash = Math.max(this.squash, 0.45);
    } else if (this.py <= ceilLim) {
      this.py = ceilLim;
      this.pv = 0;
      if (this.gravityDir === 1) this.grounded = true;
      this.squash = Math.max(this.squash, 0.45);
    }

    // scarf ribbon
    this.ribbon.push({ x: this.px, y: this.py });
    if (this.ribbon.length > 16) this.ribbon.shift();

    // dust while running
    if (this.grounded && Math.random() < 0.5) {
      this.particles.trail(this.px - 12, this.gravityDir === -1 ? this.floorY - 3 : this.ceilY + 3, mixHex(this.theme, '#ffffff', 0.4), 3, 0.3, -60, -this.gravityDir * 30);
    }

    // --- scoring: distance ---
    this.addScore(this.speed * dt * 0.03);
    const milestoneNow = Math.floor(this.score / 100);
    if (milestoneNow > this.milestone) {
      this.milestone = milestoneNow;
      this.banner.show('SPEED UP!', `${milestoneNow * 100} points`, this.theme, 1.2);
      audio.play('levelup');
      this.flash(0.15, this.theme);
    }

    // --- spawning ---
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnSet(d);
      // dense enough that 3–4 things are always on screen
      const gap = (0.62 - d * 0.26) * (this.w < 500 ? 1 : 0.8);
      this.spawnTimer = rand(gap, gap + 0.3);
    }

    this.moveObstacles(dt);
  }

  /** Distance until the next spawn, in px, so patterns stay readable at any speed. */
  private moveObstacles(dt: number) {
    const r = 20;
    const slowFactor = this.slowT > 0 ? 0.55 : 1;
    const dx = this.speed * slowFactor * dt;
    this.scroll += dx;
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.x -= dx;
      if (o.kind === 'bar') o.rot += o.vrot * dt * slowFactor;
      if (o.x + o.w < -80) {
        this.obstacles.splice(i, 1);
        continue;
      }
      if (!this.alive) continue;

      // --- pickups ---
      if (o.kind === 'coin' || o.kind === 'gem' || isPower(o.kind)) {
        const cx = o.x + o.w / 2;
        const cy = o.y;
        if (this.magnetT > 0 && o.kind === 'coin') {
          const ax = this.px - cx;
          const ay = this.py - cy;
          const dd = Math.hypot(ax, ay);
          if (dd < 220) {
            o.x += (ax / dd) * 620 * dt;
            o.y += (ay / dd) * 620 * dt;
          }
        }
        if (dist2(this.px, this.py, o.x + o.w / 2, o.y) < (r + 15) * (r + 15)) {
          this.collect(o);
          this.obstacles.splice(i, 1);
        }
        continue;
      }

      // --- hazard collisions: only while actually overlapping horizontally ---
      if (o.x < this.px + r && o.x + o.w > this.px - r) {
        const gap = this.gapTo(o);
        o.minGap = Math.min(o.minGap, gap);
        if (this.invuln <= 0 && gap < 0) {
          if (this.shield > 0) {
            this.shield = 0;
            this.invuln = 1.2;
            this.obstacles.splice(i, 1);
            this.flash(0.3, '#7dd3fc');
            this.shake(8, 0.3);
            this.burst(this.px, this.py, 22, '#7dd3fc', 300, 4);
            this.banner.show('SHIELD SAVED YOU!', '', '#7dd3fc', 1.1);
            audio.play('power');
            continue;
          }
          this.die();
          return;
        }
      }

      if (!o.passed && o.x + o.w < this.px - r) {
        o.passed = true;
        if (o.minGap < 13 && o.minGap >= 0) {
          this.nearCombo++;
          this.nearComboT = 2;
          const bonus = 10 * this.nearCombo;
          this.addScore(bonus);
          this.pop(this.px, this.py - 38, this.nearCombo > 1 ? `CLOSE! x${this.nearCombo}` : 'CLOSE!', '#ffd700', 17 + this.nearCombo * 2);
          audio.play('pickup');
          this.timeScale = Math.min(this.timeScale, 0.55);
        } else {
          this.addScore(5);
        }
      }
    }
  }

  private collect(o: Ob) {
    const x = o.x + o.w / 2;
    if (o.kind === 'coin') {
      this.addScore(25);
      this.pop(x, o.y - 14, '+25', '#ffd700', 18);
      this.burst(x, o.y, 12, '#ffd700', 210, 3);
      audio.play('score');
    } else if (o.kind === 'gem') {
      this.addScore(100);
      this.cb.onReward?.('gems', 1);
      this.pop(x, o.y - 14, '+1 GEM', '#c084fc', 21);
      this.burst(x, o.y, 22, '#c084fc', 280, 4);
      this.flash(0.2, '#a855f7');
      audio.play('power');
    } else {
      const p = o.kind as Power;
      audio.play('power');
      this.banner.show(p === 'shield' ? 'SHIELD!' : p === 'magnet' ? 'COIN MAGNET!' : 'SLOW-MO!', '', POWER_COLOR[p], 1.1);
      this.burst(x, o.y, 18, POWER_COLOR[p], 260, 4);
      if (p === 'shield') this.shield = 1;
      if (p === 'magnet') this.magnetT = 7;
      if (p === 'slow') this.slowT = 4.5;
    }
  }

  /** Signed distance from the player's edge to a hazard (<0 = touching). */
  private gapTo(o: Ob): number {
    const r = 19;
    const railY = o.side === -1 ? this.floorY : this.ceilY;
    if (o.kind === 'spike') {
      const frac = (this.px - o.x) / o.w; // 0..1 across the base
      if (frac < -0.05 || frac > 1.05) {
        // beside the spike: distance to its tip
        const tipY = railY - o.side * o.h;
        return Math.hypot(this.px - (o.x + o.w / 2), this.py - tipY) - r - o.w * 0.4;
      }
      const surf = o.h * (1 - Math.abs(frac - 0.5) * 2);
      const surfaceY = railY - o.side * surf;
      return o.side === -1 ? surfaceY - (this.py + r) : (this.py - r) - surfaceY;
    }
    const active = o.kind !== 'laser' || (this.elapsed + o.phase) % 1.7 < 1.05;
    if (!active) return 999;
    if (o.kind === 'block' || o.kind === 'laser') {
      const inner = o.side === -1 ? o.y - o.h / 2 : o.y + o.h / 2;
      return (o.side === -1 ? inner - this.py : this.py - inner) - r;
    }
    // spinning bar: player in bar-local space
    const cx = o.x + o.w / 2;
    const cos = Math.cos(-o.rot);
    const sin = Math.sin(-o.rot);
    const lx = (this.px - cx) * cos - (this.py - o.y) * sin;
    const ly = (this.px - cx) * sin + (this.py - o.y) * cos;
    const nx = clamp(lx, -o.w / 2, o.w / 2);
    const ny = clamp(ly, -o.h / 2, o.h / 2);
    return Math.hypot(lx - nx, ly - ny) - r;
  }

  // ---- spawning ------------------------------------------------------------

  private spawnSet(d: number) {
    const x = this.w + 60;
    const roll = Math.random();
    const corridor = this.floorY - this.ceilY;
    if (this.hazardsSpawned < 3 && roll >= 0.27) {
      // opening: one plain spike at a time so new players learn the flip
      this.hazardsSpawned++;
      const openSide: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
      this.obstacles.push({ kind: 'spike', x, y: openSide === -1 ? this.floorY - 32 : this.ceilY + 32, w: 34, h: 64, side: openSide, rot: 0, vrot: 0, passed: false, phase: 0, minGap: 999 });
      return;
    }
    if (roll < 0.27) {
      // coin trail: a wave or a straight line
      const n = 5 + Math.floor(Math.random() * 3);
      const baseY = rand(this.ceilY + 90, this.floorY - 90);
      const wave = Math.random() < 0.5;
      for (let i = 0; i < n; i++) {
        this.obstacles.push({ kind: 'coin', x: x + i * 34, y: baseY + (wave ? Math.sin(i * 0.9) * 55 : 0), w: 22, h: 22, side: 0, rot: 0, vrot: 0, passed: true, phase: 0, minGap: 999 });
      }
      if (Math.random() < 0.12) this.obstacles.push({ kind: 'gem', x: x + n * 34 + 10, y: baseY, w: 22, h: 22, side: 0, rot: 0, vrot: 0, passed: true, phase: 0, minGap: 999 });
      this.spawnTimer += 0.25;
      return;
    }
    if (roll < 0.25 && d > 0.08) {
      const p = (['shield', 'magnet', 'slow'] as Power[])[Math.floor(Math.random() * 3)];
      this.obstacles.push({ kind: p, x, y: rand(this.ceilY + 110, this.floorY - 110), w: 30, h: 30, side: 0, rot: 0, vrot: 0, passed: true, phase: 0, minGap: 999 });
      return;
    }
    const side: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
    if (roll < 0.46) {
      // spike cluster
      const n = 1 + (Math.random() < d * 0.8 ? Math.floor(rand(1, 3)) : 0);
      const sh = rand(60, 90 + d * 90);
      for (let i = 0; i < n; i++) {
        this.obstacles.push({ kind: 'spike', x: x + i * 34, y: side === -1 ? this.floorY - sh / 2 : this.ceilY + sh / 2, w: 34, h: sh, side, rot: 0, vrot: 0, passed: false, phase: 0, minGap: 999 });
      }
      // sometimes a matching cluster on the other side further along
      if (d > 0.3 && Math.random() < 0.5) {
        const sh2 = rand(50, 80);
        this.obstacles.push({ kind: 'spike', x: x + 190, y: side === 1 ? this.floorY - sh2 / 2 : this.ceilY + sh2 / 2, w: 34, h: sh2, side: (side * -1) as -1 | 1, rot: 0, vrot: 0, passed: false, phase: 0, minGap: 999 });
        this.spawnTimer += 0.2;
      }
    } else if (roll < 0.72) {
      // tall block — forces a flip
      const bh = rand(corridor * 0.22, corridor * 0.34 + d * corridor * 0.12);
      this.obstacles.push({ kind: 'block', x, y: side === -1 ? this.floorY - bh / 2 : this.ceilY + bh / 2, w: rand(44, 70), h: bh, side, rot: 0, vrot: 0, passed: false, phase: 0, minGap: 999 });
      if (d > 0.4 && Math.random() < 0.6) {
        // tunnel: block on both sides with a gap in the middle → must flip mid-air
        const gap = corridor * (0.34 - d * 0.1);
        const bh2 = (corridor - gap) / 2 - 10;
        const top = this.ceilY + bh2 / 2 + 20;
        this.obstacles.push({ kind: 'block', x: x + 230, y: top, w: 60, h: bh2, side: 1, rot: 0, vrot: 0, passed: false, phase: 0, minGap: 999 });
        this.obstacles.push({ kind: 'block', x: x + 230, y: this.floorY - bh2 / 2 - 20, w: 60, h: bh2, side: -1, rot: 0, vrot: 0, passed: false, phase: 0, minGap: 999 });
        this.spawnTimer += 0.35;
      }
    } else if (roll < 0.9 && d > 0.18) {
      // spinning bar in the corridor
      const len = corridor * rand(0.3, 0.42);
      this.obstacles.push({ kind: 'bar', x, y: rand(this.ceilY + len * 0.6, this.floorY - len * 0.6), w: len, h: 14, side: 0, rot: rand(0, Math.PI), vrot: rand(1.4, 2.4) * (Math.random() < 0.5 ? -1 : 1), passed: false, phase: 0, minGap: 999 });
    } else if (d > 0.3) {
      // pulsing laser field on one side — read its rhythm, then commit
      const lh = corridor * 0.56;
      this.obstacles.push({ kind: 'laser', x: x + 10, y: side === -1 ? this.floorY - lh / 2 : this.ceilY + lh / 2, w: 64, h: lh, side, rot: 0, vrot: 0, passed: false, phase: rand(0, 1.7), minGap: 999 });
    } else {
      this.obstacles.push({ kind: 'spike', x, y: side === -1 ? this.floorY - 35 : this.ceilY + 35, w: 34, h: 70, side, rot: 0, vrot: 0, passed: false, phase: 0, minGap: 999 });
    }
  }

  private die() {
    this.alive = false;
    this.deathTimer = 0;
    this.timeScale = 0.2;
    const c = this.theme;
    this.burst(this.px, this.py, 30, c, 460, 6);
    this.burst(this.px, this.py, 16, '#ffffff', 300, 3);
    // eyes fly off
    for (const sgn of [-1, 1]) {
      this.particles.sparks(this.px + sgn * 7, this.py, sgn * 0.6, -1, 1, '#ffffff', 380);
    }
    this.shake(20, 0.5);
    this.flash(0.5, c);
    audio.play('explode');
    audio.resetCombo();
    this.gameOver({ canRevive: true, reason: 'You crashed' });
  }

  // ---- rendering -----------------------------------------------------------

  protected render(ctx: CanvasRenderingContext2D) {
    const { w, h } = this;
    const tunnelTop = this.ceilY - 10;
    const tunnelBot = this.floorY + 10;

    this.backdrop?.render(ctx, w, h, this.scroll);
    this.drawSkyline(ctx, w, h);

    // tunnel body
    const tg = ctx.createLinearGradient(0, tunnelTop, 0, tunnelBot);
    tg.addColorStop(0, 'rgba(5,5,18,0.55)');
    tg.addColorStop(0.5, 'rgba(10,6,26,0.25)');
    tg.addColorStop(1, 'rgba(5,5,18,0.55)');
    ctx.fillStyle = tg;
    ctx.fillRect(0, tunnelTop, w, tunnelBot - tunnelTop);

    // speed streaks
    if (this.alive) {
      ctx.strokeStyle = rgba('#ffffff', 0.07 + Math.min(0.1, this.speed / 4000));
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 7; i++) {
        const y = tunnelTop + ((i * 131 + 40) % (tunnelBot - tunnelTop));
        const len = 40 + ((i * 53) % 90);
        const off = (this.scroll * (1.4 + (i % 3) * 0.4)) % (w + len);
        ctx.beginPath();
        ctx.moveTo(w - off + len, y);
        ctx.lineTo(w - off, y);
        ctx.stroke();
      }
    }

    this.drawRails(ctx, w);
    for (const o of this.obstacles) this.drawObstacle(ctx, o);

    if (this.alive) this.drawPlayer(ctx);
  }

  private drawSkyline(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const layers = [
      { strip: this.skyline[0], depth: 0.08, color: '#0d0a22', lit: 0.1 },
      { strip: this.skyline[1], depth: 0.2, color: '#141033', lit: 0.22 },
    ];
    for (const L of layers) {
      const period = 1600;
      const off = (this.scroll * L.depth) % period;
      ctx.fillStyle = L.color;
      for (let rep = -1; rep <= 1; rep++) {
        for (const b of L.strip) {
          const bx = b.x - off + rep * period;
          if (bx + b.w < 0 || bx > w) continue;
          ctx.fillRect(bx, this.floorY - b.h, b.w, b.h);
          // lit windows
          ctx.fillStyle = rgba(this.theme, L.lit);
          for (let wy = this.floorY - b.h + 10; wy < this.floorY - 8; wy += 16) {
            for (let wx = bx + 6; wx < bx + b.w - 6; wx += 14) {
              if (((wx * 7 + wy * 13) | 0) % 5 === 0) ctx.fillRect(wx, wy, 5, 7);
            }
          }
          ctx.fillStyle = L.color;
        }
      }
      // roofline glow
      ctx.fillStyle = rgba(this.theme, L.lit * 0.6);
      for (let rep = -1; rep <= 1; rep++) {
        for (const b of L.strip) {
          const bx = b.x - off + rep * period;
          if (bx + b.w < 0 || bx > w) continue;
          ctx.fillRect(bx, this.floorY - b.h, b.w, 1.5);
        }
      }
    }
    // darken the floor strip
    ctx.fillStyle = '#060512';
    ctx.fillRect(0, this.floorY, w, h - this.floorY);
  }

  private drawRails(ctx: CanvasRenderingContext2D, w: number) {
    const rail = (y: number, dir: -1 | 1) => {
      ctx.fillStyle = rgba(this.theme, 0.9);
      ctx.shadowColor = this.theme;
      ctx.shadowBlur = 12;
      ctx.fillRect(0, y - 1, w, 3);
      ctx.shadowBlur = 0;
      ctx.fillStyle = rgba(this.theme, 0.1);
      ctx.fillRect(0, dir === -1 ? y + 3 : y - 13, w, 10);
      const off = this.scroll % 64;
      ctx.fillStyle = rgba(this.theme, 0.5);
      for (let x = -off; x < w; x += 64) ctx.fillRect(x, y + dir * 7 - 1.5, 30, 3);
    };
    rail(this.ceilY, 1);
    rail(this.floorY, -1);
    // wall tick marks
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    const off2 = this.scroll % 120;
    for (let x = -off2; x < w; x += 120) ctx.fillRect(x, this.ceilY + 14, 2, this.floorY - this.ceilY - 28);
  }

  private drawObstacle(ctx: CanvasRenderingContext2D, o: Ob) {
    const t = this.elapsed;
    if (o.kind === 'coin' || o.kind === 'gem' || isPower(o.kind)) {
      const cx = o.x + o.w / 2;
      const bob = Math.sin(t * 5 + o.phase) * 2;
      if (o.kind === 'coin') {
        const spin = Math.abs(Math.cos(t * 4 + o.x * 0.01));
        ctx.save();
        ctx.translate(cx, o.y + bob);
        ctx.scale(0.35 + spin * 0.65, 1);
        ctx.fillStyle = '#ffd23f';
        ctx.shadowColor = '#ffb020';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#a86200';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#a86200';
        ctx.font = '900 13px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 1);
        ctx.restore();
      } else if (o.kind === 'gem') {
        this.drawGem(ctx, cx, o.y + bob, 13, t);
      } else {
        const p = o.kind as Power;
        const c = POWER_COLOR[p];
        ctx.save();
        ctx.translate(cx, o.y + bob);
        ctx.rotate(Math.sin(t * 3 + o.phase) * 0.12);
        roundRect(ctx, -15, -15, 30, 30, 9);
        ctx.fillStyle = '#0b0b1c';
        ctx.strokeStyle = c;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = c;
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        this.drawPowerGlyph(ctx, p, c);
        ctx.restore();
      }
      return;
    }

    if (o.kind === 'laser') {
      const active = (t + o.phase) % 1.7 < 1.05;
      const x = o.x;
      const railY = o.side === -1 ? this.floorY : this.ceilY;
      const far = o.y - o.side * o.h / 2; // outer edge of the field
      // emitters along the rail
      ctx.fillStyle = '#1c1c38';
      ctx.strokeStyle = '#ff2d95';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(x + 10 + i * 15, railY - o.side * 5, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (active) {
        const g = ctx.createLinearGradient(0, railY, 0, far);
        g.addColorStop(0, 'rgba(255,45,149,0.75)');
        g.addColorStop(1, 'rgba(255,45,149,0.05)');
        ctx.fillStyle = g;
        ctx.shadowColor = '#ff2d95';
        ctx.shadowBlur = 16;
        ctx.fillRect(x, Math.min(railY, far), o.w, Math.abs(far - railY));
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        for (let i = 0; i < 5; i++) {
          const k = ((t * 2.4 + i * 0.2 + o.phase) % 1 + 1) % 1;
          const ly = railY - o.side * k * Math.abs(far - railY);
          ctx.fillRect(x, ly - 1, o.w, 2);
        }
      } else {
        const left = 1.7 - ((t + o.phase) % 1.7);
        ctx.strokeStyle = rgba('#ff2d95', 0.3 + 0.55 * Math.abs(Math.sin(t * (10 + left * 10))));
        ctx.setLineDash([6, 8]);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, Math.min(railY, far), o.w, Math.abs(far - railY));
        ctx.setLineDash([]);
      }
      return;
    }

    if (o.kind === 'bar') {
      ctx.save();
      ctx.translate(o.x + o.w / 2, o.y);
      ctx.rotate(o.rot);
      ctx.shadowColor = '#ff2d95';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ff2d95';
      roundRect(ctx, -o.w / 2, -o.h / 2, o.w, o.h, 7);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffd1e6';
      roundRect(ctx, -o.w / 2 + 6, -2, o.w - 12, 4, 2);
      ctx.fill();
      // hub
      ctx.fillStyle = '#1c1c38';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ff2d95';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (o.kind === 'block') {
      const top = o.y - o.h / 2;
      roundRect(ctx, o.x, top, o.w, o.h, 8);
      const g = ctx.createLinearGradient(o.x, 0, o.x + o.w, 0);
      g.addColorStop(0, '#191932');
      g.addColorStop(1, '#242448');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = rgba(this.theme, 0.7);
      ctx.lineWidth = 2;
      ctx.stroke();
      // hazard stripes on the inner edge
      const inner = o.side === -1 ? top + 4 : top + o.h - 10;
      ctx.save();
      ctx.beginPath();
      ctx.rect(o.x + 4, inner, o.w - 8, 6);
      ctx.clip();
      for (let sx = o.x - 10; sx < o.x + o.w + 10; sx += 14) {
        ctx.fillStyle = '#ffb020';
        ctx.beginPath();
        ctx.moveTo(sx, inner + 6);
        ctx.lineTo(sx + 7, inner);
        ctx.lineTo(sx + 12, inner);
        ctx.lineTo(sx + 5, inner + 6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    // spike
    ctx.fillStyle = '#ff2d95';
    ctx.shadowColor = '#ff2d95';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    if (o.side === -1) {
      ctx.moveTo(o.x, this.floorY);
      ctx.lineTo(o.x + o.w, this.floorY);
      ctx.lineTo(o.x + o.w / 2, this.floorY - o.h);
    } else {
      ctx.moveTo(o.x, this.ceilY);
      ctx.lineTo(o.x + o.w, this.ceilY);
      ctx.lineTo(o.x + o.w / 2, this.ceilY + o.h);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    // lighter inner facet
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    const tx = o.x + o.w / 2;
    const tipY = o.side === -1 ? this.floorY - o.h : this.ceilY + o.h;
    ctx.moveTo(tx, tipY);
    ctx.lineTo(tx + (o.side === -1 ? o.w / 2 : -o.w / 2) * 0.5, o.side === -1 ? this.floorY : this.ceilY);
    ctx.lineTo(tx, o.side === -1 ? this.floorY : this.ceilY);
    ctx.closePath();
    ctx.fill();
  }

  private drawGem(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#c084fc';
    ctx.shadowColor = '#a855f7';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.85, -r * 0.2);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.85, -r * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#f3e8ff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(t * 6)})`;
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, -r * 0.5);
    ctx.lineTo(r * 0.1, -r * 0.75);
    ctx.lineTo(-r * 0.05, -r * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawPowerGlyph(ctx: CanvasRenderingContext2D, p: Power, c: string) {
    ctx.strokeStyle = c;
    ctx.fillStyle = c;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (p === 'shield') {
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(7, -5);
      ctx.lineTo(7, 2);
      ctx.quadraticCurveTo(7, 7, 0, 9);
      ctx.quadraticCurveTo(-7, 7, -7, 2);
      ctx.lineTo(-7, -5);
      ctx.closePath();
      ctx.stroke();
    } else if (p === 'magnet') {
      ctx.beginPath();
      ctx.arc(0, 0, 7, Math.PI, 0, false);
      ctx.stroke();
      ctx.fillRect(-9, -1, 4, 9);
      ctx.fillRect(5, -1, 4, 9);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -4.5);
      ctx.lineTo(0, 0.5);
      ctx.lineTo(4, 3);
      ctx.stroke();
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D) {
    const r = 20;
    // scarf ribbon
    if (this.ribbon.length > 2) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < this.ribbon.length; i++) {
        const a = i / this.ribbon.length;
        const p0 = this.ribbon[i - 1];
        const p1 = this.ribbon[i];
        ctx.strokeStyle = rgba(mixHex(this.theme, '#ff2d95', 0.5), a * 0.6);
        ctx.lineWidth = a * 9;
        ctx.beginPath();
        ctx.moveTo(p0.x - (this.ribbon.length - i) * 5, p0.y + Math.sin(this.elapsed * 18 + i) * 2.5 * a);
        ctx.lineTo(p1.x - (this.ribbon.length - i) * 5, p1.y + Math.sin(this.elapsed * 18 + i + 1) * 2.5 * a);
        ctx.stroke();
      }
    }
    const stretch = this.grounded ? 0 : clamp(Math.abs(this.pv) / 1400, 0, 0.25);
    const sx = 1 + this.squash * 0.3 - stretch * 0.6;
    const sy = 1 - this.squash * 0.32 + stretch;
    // running feet
    if (this.grounded) {
      const ph = this.elapsed * 22;
      ctx.fillStyle = shade(this.theme, -0.45);
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(this.px + sgn * 8 + Math.sin(ph + sgn) * 5, this.py + this.gravityDir * -17, 6, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const flip = this.gravityDir === 1;
    drawCritter(ctx, this.px, this.py, r, this.theme, {
      t: this.elapsed,
      lookX: 0.6,
      lookY: clamp(this.pv / 900, -0.8, 0.8) * (flip ? -1 : 1),
      sx,
      sy,
      mouth: this.slowT > 0 ? 'o' : 'grin',
      rot: flip ? Math.PI : 0,
      shield: this.shield,
      alpha: this.invuln > 0 && Math.floor(this.elapsed * 14) % 2 === 0 ? 0.35 : 1,
    });
    // magnet aura
    if (this.magnetT > 0) {
      ctx.strokeStyle = rgba('#ff6b9d', 0.25 + 0.15 * Math.sin(this.elapsed * 8));
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 10]);
      ctx.beginPath();
      ctx.arc(this.px, this.py, 60 + Math.sin(this.elapsed * 4) * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // gravity arrow
    ctx.fillStyle = rgba('#ffffff', 0.45);
    const ay = this.py + this.gravityDir * -34;
    ctx.beginPath();
    ctx.moveTo(this.px - 6, ay - this.gravityDir * 4);
    ctx.lineTo(this.px + 6, ay - this.gravityDir * 4);
    ctx.lineTo(this.px, ay + this.gravityDir * 5);
    ctx.closePath();
    ctx.fill();
  }
}

function isPower(k: Kind): k is Power {
  return k === 'shield' || k === 'magnet' || k === 'slow';
}

function dist2(ax: number, ay: number, bx: number, by: number) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}
