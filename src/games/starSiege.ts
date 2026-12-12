/**
 * STAR SIEGE — neon wave defender.
 * Drag to fly, auto-fire. Survive escalating waves of five enemy types and a
 * boss every fourth wave; pick one of three upgrades between waves.
 */
import { BaseGame, type InputPoint } from '../engine/base';
import { audio, MUSIC } from '../engine/audio';
import { Backdrop } from '../engine/backdrop';
import { drawCritter } from '../engine/critter';
import { clamp, rand, rgba, roundRect } from '../engine/utils';
import { drawPill, roundRectPath } from '../engine/ui';
import type { GameCategory } from '../types/game';

type EnemyType = 'drone' | 'weaver' | 'diver' | 'tank' | 'gunner' | 'boss';
type Power = 'spread' | 'rapid' | 'shield' | 'bomb' | 'heart';
type UpgradeId = 'damage' | 'rate' | 'spread' | 'engine' | 'hull' | 'magnet';

interface Enemy {
  type: EnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  r: number;
  t: number;
  seed: number;
  flash: number;
  phase: number;
  fireT: number;
  tx: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  hostile?: boolean;
}

interface Pickup {
  kind: Power;
  x: number;
  y: number;
  vy: number;
}

interface Upgrade {
  id: UpgradeId;
  title: string;
  desc: string;
}

const ENEMY_COLOR: Record<EnemyType, string> = {
  drone: '#ff2d95',
  weaver: '#a3ff12',
  diver: '#ffb020',
  tank: '#a855f7',
  gunner: '#ff5e5e',
  boss: '#ff2d95',
};
const ENEMY_SCORE: Record<EnemyType, number> = { drone: 10, weaver: 15, diver: 20, tank: 40, gunner: 25, boss: 500 };
const POWER_COLOR: Record<Power, string> = { spread: '#00e5ff', rapid: '#ffb020', shield: '#7dd3fc', bomb: '#ff2d95', heart: '#ff5e7a' };
const UPGRADES: Upgrade[] = [
  { id: 'damage', title: 'DAMAGE', desc: '+30% bullet damage' },
  { id: 'rate', title: 'FIRE RATE', desc: '+18% firing speed' },
  { id: 'spread', title: 'SPREAD', desc: '+1 bullet per shot' },
  { id: 'engine', title: 'ENGINE', desc: '+25% movement speed' },
  { id: 'hull', title: 'HULL', desc: '+1 max heart & heal' },
  { id: 'magnet', title: 'MAGNET', desc: 'Pickups fly to you' },
];

export class StarSiegeGame extends BaseGame {
  static meta = {
    id: 'star-siege',
    title: 'Star Siege',
    tagline: 'Hold the line. Outgun the swarm.',
    category: 'shooter' as GameCategory,
    accent: '#00e5ff',
    difficulty: 'medium' as const,
    trending: true,
    badge: 'NEW' as const,
    thumbFocus: [50, 48] as [number, number],
    controls: 'Drag to move · auto-fire',
    how: 'Drag to move · your ship fires on its own',
  };

  private ship = { x: 0, y: 0, tx: 0, ty: 0 };
  private hp = 3;
  private maxHp = 3;
  private invuln = 0;
  private shield = 0;
  private fireT = 0;
  private dmg = 1;
  private spread = 1;
  private fireInterval = 0.19;
  private speed = 1;
  private magnet = false;
  private rapidT = 0;
  private bullets: Bullet[] = [];
  private enemies: Enemy[] = [];
  private pickups: Pickup[] = [];
  private wave = 0;
  private queue: { type: EnemyType; delay: number }[] = [];
  private spawnT = 0;
  private alive = false;
  private deathTimer = 0;
  private combo = 0;
  private comboT = 0;
  private kills = 0;
  private upgradeOpen = false;
  private upgradeOptions: Upgrade[] = [];
  private cardRects: { x: number; y: number; w: number; h: number }[] = [];
  private waveClearT = 0;
  private scroll = 0;
  private keys = { left: false, right: false, up: false, down: false };

  protected reset() {
    this.music = MUSIC.action;
    this.readyTitle = 'STAR SIEGE';
    this.readyHint = 'Drag to move · your ship fires on its own';
    this.readyY = 0.6;
    this.backdrop = new Backdrop('action', 'y', 90);
    this.ship = { x: this.w / 2, y: this.h * 0.8, tx: this.w / 2, ty: this.h * 0.8 };
    this.hp = 3;
    this.maxHp = 3;
    this.invuln = 0;
    this.shield = 0;
    this.fireT = 0;
    this.dmg = 1;
    this.spread = 1;
    this.fireInterval = 0.19;
    this.speed = 1;
    this.magnet = false;
    this.rapidT = 0;
    this.bullets = [];
    this.enemies = [];
    this.pickups = [];
    this.wave = 0;
    this.queue = [];
    this.alive = true;
    this.deathTimer = 0;
    this.combo = 0;
    this.comboT = 0;
    this.kills = 0;
    this.upgradeOpen = false;
    this.waveClearT = 0;
  }

  protected onResize() {
    this.ship.tx = clamp(this.ship.tx, 24, this.w - 24);
    this.ship.ty = clamp(this.ship.ty, this.h * 0.35, this.h - 40);
  }

  revive(): boolean {
    if (!this.over) return false;
    this.hp = Math.max(3, this.maxHp);
    this.alive = true;
    this.over = false;
    this.deathTimer = 0;
    this.invuln = 3;
    this.shield = 1;
    this.bullets = this.bullets.filter((b) => !b.hostile);
    this.enemies = this.enemies.filter((e) => e.y < this.h * 0.4);
    this.banner.show('SYSTEMS ONLINE!', '3s invulnerability', this.theme, 1.5);
    return true;
  }

  protected onStart() {
    this.startWave(1);
  }

  protected onPointerDown(p: InputPoint) {
    this.begin();
    if (this.upgradeOpen) {
      this.cardRects.forEach((r, i) => {
        if (p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h) this.pickUpgrade(i);
      });
      return;
    }
    this.ship.tx = p.x;
    this.ship.ty = p.y;
  }

  protected onPointerMove(p: InputPoint) {
    if (this.ready || this.upgradeOpen) return;
    this.ship.tx = p.x;
    this.ship.ty = p.y;
  }

  protected onKeyDown(key: string) {
    if (this.begin()) return;
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') this.keys.left = true;
    if (key === 'ArrowRight' || key === 'd' || key === 'D') this.keys.right = true;
    if (key === 'ArrowUp' || key === 'w' || key === 'W') this.keys.up = true;
    if (key === 'ArrowDown' || key === 's' || key === 'S') this.keys.down = true;
  }

  protected onKeyUp(key: string) {
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') this.keys.left = false;
    if (key === 'ArrowRight' || key === 'd' || key === 'D') this.keys.right = false;
    if (key === 'ArrowUp' || key === 'w' || key === 'W') this.keys.up = false;
    if (key === 'ArrowDown' || key === 's' || key === 'S') this.keys.down = false;
  }

  // ---- waves --------------------------------------------------------------

  private startWave(n: number) {
    this.wave = n;
    this.queue = [];
    const boss = n % 4 === 0;
    if (boss) {
      this.queue.push({ type: 'boss', delay: 1.2 });
      for (let i = 0; i < 4; i++) this.queue.push({ type: 'drone', delay: 2.2 });
      this.banner.show(`WAVE ${n}`, 'BOSS INCOMING!', '#ff2d95', 2);
    } else {
      const count = Math.min(26, 6 + n * 2);
      for (let i = 0; i < count; i++) {
        const roll = Math.random();
        let type: EnemyType = 'drone';
        if (n >= 2 && roll < 0.3) type = 'weaver';
        if (n >= 3 && roll >= 0.3 && roll < 0.5) type = 'gunner';
        if (n >= 4 && roll >= 0.5 && roll < 0.7) type = 'diver';
        if (n >= 5 && roll >= 0.7 && roll < 0.85) type = 'tank';
        this.queue.push({ type, delay: i === 0 ? 1.2 : rand(0.35, 0.9) - Math.min(0.3, n * 0.02) });
      }
      this.banner.show(`WAVE ${n}`, '', this.theme, 1.3);
    }
    this.spawnT = 0.5;
  }

  private spawnEnemy(type: EnemyType) {
    const hpMul = 1 + this.wave * 0.08;
    const spMul = 1 + this.wave * 0.04;
    const x = rand(40, this.w - 40);
    const base: Enemy = { type, x, y: -50, vx: 0, vy: 0, hp: 1, maxHp: 1, r: 16, t: 0, seed: rand(0, 10), flash: 0, phase: 0, fireT: rand(1, 2), tx: x };
    if (type === 'drone') {
      base.hp = base.maxHp = Math.ceil(1 * hpMul);
      base.vy = 95 * spMul;
    } else if (type === 'weaver') {
      base.hp = base.maxHp = Math.ceil(1 * hpMul);
      base.vy = 115 * spMul;
    } else if (type === 'diver') {
      base.hp = base.maxHp = Math.ceil(2 * hpMul);
      base.r = 18;
      base.vy = 230;
    } else if (type === 'tank') {
      base.hp = base.maxHp = Math.ceil(5 * hpMul);
      base.r = 26;
      base.vy = 48 * spMul;
    } else if (type === 'gunner') {
      base.hp = base.maxHp = Math.ceil(2 * hpMul);
      base.r = 18;
      base.vy = 150;
      base.tx = rand(50, this.w - 50);
    } else {
      base.hp = base.maxHp = Math.ceil((60 + this.wave * 10) * 1);
      base.r = 62;
      base.x = this.w / 2;
      base.tx = this.w / 2;
      base.vy = 90;
    }
    this.enemies.push(base);
  }

  // ---- update ---------------------------------------------------------------

  protected update(dt: number) {
    this.scroll += dt * 160;
    if (!this.alive) {
      this.deathTimer += dt;
      this.stepBullets(dt);
      return;
    }
    if (this.upgradeOpen) return;

    this.invuln = Math.max(0, this.invuln - dt);
    this.rapidT = Math.max(0, this.rapidT - dt);
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;

    // keyboard steering
    const ksp = 420 * this.speed * dt;
    if (this.keys.left) this.ship.tx -= ksp;
    if (this.keys.right) this.ship.tx += ksp;
    if (this.keys.up) this.ship.ty -= ksp;
    if (this.keys.down) this.ship.ty += ksp;
    this.ship.tx = clamp(this.ship.tx, 24, this.w - 24);
    this.ship.ty = clamp(this.ship.ty, this.h * 0.35, this.h - 40);
    this.ship.x += (this.ship.tx - this.ship.x) * Math.min(1, dt * 12);
    this.ship.y += (this.ship.ty - this.ship.y) * Math.min(1, dt * 12);

    // auto-fire
    this.fireT -= dt;
    if (this.fireT <= 0) {
      this.fireT = this.fireInterval * (this.rapidT > 0 ? 0.6 : 1);
      const n = this.spread;
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 0.16;
        this.bullets.push({ x: this.ship.x, y: this.ship.y - 22, vx: Math.sin(off) * 720, vy: -Math.cos(off) * 720, dmg: this.dmg });
      }
      audio.play('tap');
    }

    // spawns
    if (this.queue.length) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        const next = this.queue.shift()!;
        this.spawnEnemy(next.type);
        this.spawnT = next.delay;
      }
    }

    this.stepEnemies(dt);
    this.stepBullets(dt);
    this.collide();
    this.stepPickups(dt);

    // wave cleared → offer upgrades
    if (!this.queue.length && this.enemies.length === 0 && this.alive) {
      this.waveClearT += dt;
      if (this.waveClearT > 0.9) {
        this.waveClearT = 0;
        this.addScore(50 * this.wave);
        this.openUpgrades();
      }
    } else {
      this.waveClearT = 0;
    }
  }

  private stepEnemies(dt: number) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt * 6);
      const spMul = 1 + this.wave * 0.04;
      if (e.type === 'drone') {
        e.y += e.vy * dt;
        e.x += Math.sin(e.t * 2 + e.seed) * 34 * dt;
      } else if (e.type === 'weaver') {
        e.y += e.vy * dt;
        e.x += Math.cos(e.t * 4 + e.seed) * 170 * dt;
      } else if (e.type === 'diver') {
        if (e.phase === 0) {
          e.y += e.vy * dt;
          if (e.y > this.h * 0.24) {
            e.phase = 1;
            e.vx = 0;
            e.vy = 0;
            e.fireT = 0.55;
          }
        } else if (e.phase === 1) {
          e.fireT -= dt;
          if (e.fireT <= 0) {
            e.phase = 2;
            const a = Math.atan2(this.ship.y - e.y, this.ship.x - e.x);
            const sp = 400 * spMul;
            e.vx = Math.cos(a) * sp;
            e.vy = Math.sin(a) * sp;
          }
        } else {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
        }
      } else if (e.type === 'tank') {
        e.y += e.vy * dt;
        e.fireT -= dt;
        if (e.fireT <= 0 && e.y > 0) {
          e.fireT = 2.6;
          this.fireAt(e.x, e.y + e.r, 190 * spMul);
        }
      } else if (e.type === 'gunner') {
        if (e.y < this.h * 0.22) e.y += e.vy * dt;
        else {
          e.x += Math.cos(e.t * 1.6 + e.seed) * 90 * dt;
          e.x = clamp(e.x, 30, this.w - 30);
          e.fireT -= dt;
          if (e.fireT <= 0) {
            e.fireT = 1.9;
            this.fireAt(e.x, e.y + e.r, 230 * spMul);
          }
        }
      } else {
        // boss
        if (e.y < 170) e.y += e.vy * dt;
        else {
          e.x = this.w / 2 + Math.sin(e.t * 0.6) * this.w * 0.3;
          e.fireT -= dt;
          if (e.fireT <= 0) {
            e.fireT = 2.1;
            const pattern = Math.floor(e.t / 2.1) % 3;
            if (pattern === 0) {
              for (let k = -2; k <= 2; k++) {
                const a = Math.PI / 2 + k * 0.28;
                this.bullets.push({ x: e.x, y: e.y + 40, vx: Math.cos(a) * 210, vy: Math.sin(a) * 210, dmg: 1, hostile: true });
              }
            } else if (pattern === 1) {
              this.fireAt(e.x, e.y + 40, 300);
              this.fireAt(e.x - 30, e.y + 30, 260);
              this.fireAt(e.x + 30, e.y + 30, 260);
            } else {
              this.spawnEnemy('drone');
              this.spawnEnemy('weaver');
            }
          }
        }
      }
      if (e.y > this.h + 80 || e.x < -120 || e.x > this.w + 120) this.enemies.splice(i, 1);
    }
  }

  private fireAt(x: number, y: number, speed: number) {
    const a = Math.atan2(this.ship.y - y, this.ship.x - x);
    this.bullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg: 1, hostile: true });
    audio.play('deny');
  }

  private stepBullets(dt: number) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -30 || b.y > this.h + 30 || b.x < -30 || b.x > this.w + 30) this.bullets.splice(i, 1);
    }
  }

  private collide() {
    // player bullets vs enemies
    for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
      const b = this.bullets[bi];
      if (b.hostile) continue;
      for (const e of this.enemies) {
        const rr = e.r + 5;
        if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 > rr * rr) continue;
        e.hp -= b.dmg;
        e.flash = 1;
        this.particles.sparks(b.x, b.y, 0, -1, 4, ENEMY_COLOR[e.type], 160);
        this.bullets.splice(bi, 1);
        if (e.hp <= 0) this.kill(e);
        break;
      }
    }
    // hostile bullets vs player
    if (this.invuln <= 0) {
      for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
        const b = this.bullets[bi];
        if (!b.hostile) continue;
        if ((this.ship.x - b.x) ** 2 + (this.ship.y - b.y) ** 2 < 20 * 20) {
          this.bullets.splice(bi, 1);
          this.hurt();
        }
      }
      // enemy bodies vs player
      for (const e of this.enemies) {
        const rr = e.r + 14;
        if ((this.ship.x - e.x) ** 2 + (this.ship.y - e.y) ** 2 < rr * rr) {
          e.hp -= 3;
          e.flash = 1;
          this.hurt();
          if (e.hp <= 0) this.kill(e);
        }
      }
    }
  }

  private kill(e: Enemy) {
    const idx = this.enemies.indexOf(e);
    if (idx >= 0) this.enemies.splice(idx, 1);
    this.kills++;
    this.combo++;
    this.comboT = 3;
    const gained = Math.round(ENEMY_SCORE[e.type] * (1 + this.combo * 0.1));
    this.addScore(gained);
    const col = ENEMY_COLOR[e.type];
    this.burst(e.x, e.y, e.type === 'boss' ? 60 : 14 + e.r, col, e.type === 'boss' ? 520 : 300, e.type === 'boss' ? 7 : 4);
    this.particles.ring(e.x, e.y, col, e.r * 1.6);
    if (this.combo >= 3) this.pop(e.x, e.y - e.r, `+${gained}  x${this.combo}`, col, 15);
    else this.pop(e.x, e.y - e.r, `+${gained}`, col, 14);
    audio.play(e.type === 'boss' ? 'explode' : 'pop');
    this.shake(e.type === 'boss' ? 20 : 3, e.type === 'boss' ? 0.6 : 0.12);
    if (e.type === 'boss') {
      this.flash(0.4, col);
      this.banner.show('BOSS DOWN!', `+${gained}`, '#ffd700', 1.8);
      for (let i = 0; i < 3; i++) this.dropPickup(e.x + rand(-40, 40), e.y, ['heart', 'spread', 'rapid'][i] as Power);
    } else if (Math.random() < 0.13) {
      this.dropPickup(e.x, e.y);
    }
  }

  private dropPickup(x: number, y: number, force?: Power) {
    const kinds: Power[] = ['spread', 'rapid', 'shield', 'bomb', 'heart'];
    this.pickups.push({ kind: force ?? kinds[Math.floor(Math.random() * kinds.length)], x, y, vy: 70 });
  }

  private hurt() {
    if (this.invuln > 0) return;
    if (this.shield > 0) {
      this.shield = 0;
      this.invuln = 1.2;
      this.flash(0.25, '#7dd3fc');
      this.banner.show('SHIELD BROKEN', '', '#7dd3fc', 1);
      audio.play('power');
      return;
    }
    this.hp--;
    this.invuln = 1.6;
    this.shake(14, 0.4);
    this.flash(0.35, '#ff2d95');
    this.burst(this.ship.x, this.ship.y, 20, '#ffffff', 320, 4);
    audio.play('explode');
    if (this.hp <= 0) this.die();
  }

  private stepPickups(dt: number) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      if (this.magnet) {
        const dx = this.ship.x - p.x;
        const dy = this.ship.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        p.x += (dx / d) * 380 * dt;
        p.y += (dy / d) * 380 * dt;
      } else {
        p.y += p.vy * dt;
        p.x += Math.sin(p.y * 0.04) * 30 * dt;
      }
      if ((this.ship.x - p.x) ** 2 + (this.ship.y - p.y) ** 2 < 30 * 30) {
        this.applyPower(p.kind);
        this.pickups.splice(i, 1);
      } else if (p.y > this.h + 30) {
        this.pickups.splice(i, 1);
      }
    }
  }

  private applyPower(k: Power) {
    audio.play('power');
    const col = POWER_COLOR[k];
    this.particles.ring(this.ship.x, this.ship.y, col, 50);
    if (k === 'spread') {
      if (this.spread < 5) {
        this.spread++;
        this.banner.show('SPREAD+', `${this.spread} barrels`, col, 1.1);
      } else this.addScore(50);
    } else if (k === 'rapid') {
      this.rapidT = 10;
      this.banner.show('RAPID FIRE!', '10 seconds', col, 1.1);
    } else if (k === 'shield') {
      this.shield = 1;
      this.banner.show('SHIELD!', 'Absorbs one hit', col, 1.1);
    } else if (k === 'heart') {
      this.hp = Math.min(this.maxHp, this.hp + 1);
      this.pop(this.ship.x, this.ship.y - 40, '+1 HEART', col, 17);
    } else {
      this.banner.show('NOVA BOMB!', '', col, 1.1);
      this.flash(0.5, col);
      this.shake(16, 0.5);
      for (const e of [...this.enemies]) {
        e.hp = 0;
        this.kill(e);
      }
      this.bullets = this.bullets.filter((b) => !b.hostile);
    }
  }

  private openUpgrades() {
    const pool = [...UPGRADES].filter((u) => !(u.id === 'spread' && this.spread >= 5) && !(u.id === 'hull' && this.maxHp >= 6) && !(u.id === 'magnet' && this.magnet));
    this.upgradeOptions = [];
    while (this.upgradeOptions.length < Math.min(3, pool.length)) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (!this.upgradeOptions.includes(pick)) this.upgradeOptions.push(pick);
    }
    this.upgradeOpen = true;
    this.banner.show('WAVE CLEARED!', 'Choose an upgrade', '#ffd700', 1.6);
    this.levelClear(this.wave);
  }

  private pickUpgrade(i: number) {
    const u = this.upgradeOptions[i];
    if (!u) return;
    if (u.id === 'damage') this.dmg *= 1.3;
    if (u.id === 'rate') this.fireInterval *= 0.82;
    if (u.id === 'spread') this.spread++;
    if (u.id === 'engine') this.speed += 0.25;
    if (u.id === 'hull') {
      this.maxHp++;
      this.hp = this.maxHp;
    }
    if (u.id === 'magnet') this.magnet = true;
    this.upgradeOpen = false;
    audio.play('levelup');
    this.flash(0.15, this.theme);
    this.startWave(this.wave + 1);
  }

  private die() {
    this.alive = false;
    this.deathTimer = 0;
    this.timeScale = 0.25;
    this.burst(this.ship.x, this.ship.y, 50, this.theme, 480, 6);
    this.shake(22, 0.6);
    this.flash(0.5, this.theme);
    audio.play('explode');
    this.gameOver({ canRevive: true, reason: 'Ship destroyed', extra: { wave: this.wave, kills: this.kills } });
  }

  // ---- render ---------------------------------------------------------------

  protected render(ctx: CanvasRenderingContext2D) {
    const { w, h } = this;
    this.backdrop?.render(ctx, w, h, this.scroll);
    const t = this.elapsed;

    // pickups
    for (const p of this.pickups) {
      const col = POWER_COLOR[p.kind];
      ctx.save();
      ctx.translate(p.x, p.y + Math.sin(t * 4) * 3);
      ctx.fillStyle = '#0b0b1c';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = col;
      ctx.shadowBlur = 16;
      roundRectPath(ctx, -14, -14, 28, 28, 9);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = col;
      ctx.font = '900 13px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText({ spread: '≡', rapid: '≫', shield: '◈', bomb: '✸', heart: '♥' }[p.kind], 0, 1);
      ctx.restore();
    }

    // enemies
    for (const e of this.enemies) this.drawEnemy(ctx, e);

    // bullets
    for (const b of this.bullets) {
      const col = b.hostile ? '#ff5e5e' : this.theme;
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      if (b.hostile) ctx.arc(b.x, b.y, 6, 0, Math.PI * 2);
      else ctx.ellipse(b.x, b.y, 3.5, 10, Math.atan2(b.vy, b.vx) + Math.PI / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // ship
    if (this.alive) {
      if (this.invuln > 0 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.35;
      ctx.save();
      ctx.translate(this.ship.x, this.ship.y);
      ctx.rotate(clamp((this.ship.tx - this.ship.x) * 0.004, -0.3, 0.3));
      // thrusters
      ctx.fillStyle = rgba('#ffb020', 0.8);
      ctx.beginPath();
      ctx.moveTo(-10, 16);
      ctx.lineTo(-4, 16);
      ctx.lineTo(-7, 30 + Math.sin(t * 40) * 6);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(4, 16);
      ctx.lineTo(10, 16);
      ctx.lineTo(7, 30 + Math.sin(t * 40 + 1) * 6);
      ctx.closePath();
      ctx.fill();
      // hull
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = this.theme;
      ctx.lineWidth = 2;
      ctx.shadowColor = this.theme;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(20, 14);
      ctx.lineTo(8, 10);
      ctx.lineTo(0, 18);
      ctx.lineTo(-8, 10);
      ctx.lineTo(-20, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.restore();
      drawCritter(ctx, this.ship.x, this.ship.y - 2, 7, this.theme, { t, lookY: -0.8, blush: false, mouth: 'o' });
      ctx.globalAlpha = 1;
      if (this.shield > 0) {
        ctx.strokeStyle = rgba('#7dd3fc', 0.6 + 0.3 * Math.sin(t * 10));
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(this.ship.x, this.ship.y, 34, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // HUD
    for (let i = 0; i < this.maxHp; i++) this.drawHeart(ctx, 24 + i * 24, 112, i < this.hp ? '#ff5e7a' : 'rgba(255,255,255,0.15)');
    drawPill(ctx, w - 66, 112, `WAVE ${this.wave}`, 'rgba(255,255,255,0.85)', 'rgba(0,0,0,0.4)', '800 12px Arial');
    if (this.combo >= 2 && this.comboT > 0) drawPill(ctx, w / 2, 112, `COMBO x${this.combo}`, '#ffd700');
    // boss bar
    const boss = this.enemies.find((e) => e.type === 'boss');
    if (boss) {
      const bw = Math.min(300, w - 60);
      roundRectPath(ctx, (w - bw) / 2, 134, bw, 10, 5);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fill();
      roundRectPath(ctx, (w - bw) / 2, 134, (bw * boss.hp) / boss.maxHp, 10, 5);
      ctx.fillStyle = '#ff2d95';
      ctx.fill();
    }

    // upgrade cards
    if (this.upgradeOpen) {
      ctx.fillStyle = 'rgba(4,4,14,0.7)';
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd700';
      ctx.shadowColor = '#ffd700';
      ctx.shadowBlur = 18;
      ctx.font = `900 ${Math.min(30, w * 0.08)}px Arial`;
      ctx.fillText('CHOOSE AN UPGRADE', w / 2, h * 0.26);
      ctx.shadowBlur = 0;
      const cw = Math.min(300, w - 56);
      const ch = 92;
      this.cardRects = this.upgradeOptions.map((_, i) => ({
        x: w / 2 - cw / 2,
        y: h * 0.33 + i * (ch + 14),
        w: cw,
        h: ch,
      }));
      this.upgradeOptions.forEach((u, i) => {
        const r = this.cardRects[i];
        const pulse = 1 + Math.sin(t * 4 + i) * 0.02;
        ctx.save();
        ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
        ctx.scale(pulse, pulse);
        roundRectPath(ctx, -r.w / 2, -r.h / 2, r.w, r.h, 14);
        ctx.fillStyle = '#12122a';
        ctx.fill();
        ctx.strokeStyle = this.theme;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = this.theme;
        ctx.shadowBlur = 16;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.min(19, r.w * 0.075)}px Arial`;
        ctx.fillText(u.title, 0, -14);
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.font = '600 13px Arial';
        ctx.fillText(u.desc, 0, 14);
        ctx.restore();
      });
    }
  }

  private drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
    const s = 10;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9);
    ctx.bezierCurveTo(x - s * 1.6, y - s * 0.3, x - s * 0.7, y - s * 1.3, x, y - s * 0.45);
    ctx.bezierCurveTo(x + s * 0.7, y - s * 1.3, x + s * 1.6, y - s * 0.3, x, y + s * 0.9);
    ctx.fill();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy) {
    const col = ENEMY_COLOR[e.type];
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.type === 'weaver' ? Math.sin(e.t * 4) * 0.3 : e.t * (e.type === 'drone' ? 1.5 : 0));
    ctx.fillStyle = e.flash > 0.5 ? '#ffffff' : col;
    ctx.strokeStyle = e.flash > 0.5 ? '#ffffff' : shade(col);
    ctx.lineWidth = 2;
    ctx.shadowColor = col;
    ctx.shadowBlur = 14;
    const r = e.r;
    if (e.type === 'drone') {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.type === 'weaver') {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 1.1, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 1.1, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.type === 'diver') {
      ctx.rotate(Math.atan2(e.phase === 2 ? e.vy : 1, e.phase === 2 ? e.vx : 0) - Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, r);
      ctx.lineTo(r * 0.8, -r * 0.6);
      ctx.lineTo(0, -r * 0.2);
      ctx.lineTo(-r * 0.8, -r * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.type === 'tank') {
      roundRectPath(ctx, -r, -r * 0.8, r * 2, r * 1.6, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = shade(col);
      ctx.fillRect(-r * 0.7, -r * 0.5, r * 1.4, 4);
      ctx.fillRect(-r * 0.7, r * 0.1, r * 1.4, 4);
    } else if (e.type === 'gunner') {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = shade(col);
      ctx.fillRect(-4, r * 0.6, 8, r * 0.8);
    } else {
      // boss
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const rad = i % 2 === 0 ? r : r * 0.72;
        ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      const core = ctx.createRadialGradient(0, 0, 4, 0, 0, r * 0.5);
      core.addColorStop(0, '#ffffff');
      core.addColorStop(1, col);
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45 + Math.sin(e.t * 5) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.shadowBlur = 0;
    // eye
    if (e.type !== 'boss') {
      ctx.fillStyle = '#101024';
      ctx.beginPath();
      ctx.arc(e.x - e.r * 0.25, e.y - e.r * 0.15, e.r * 0.13, 0, Math.PI * 2);
      ctx.arc(e.x + e.r * 0.25, e.y - e.r * 0.15, e.r * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
    // hp bar for multi-hit enemies
    if (e.maxHp > 2 && e.type !== 'boss') {
      const bw = e.r * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(e.x - bw / 2, e.y - e.r - 10, bw, 4);
      ctx.fillStyle = col;
      ctx.fillRect(e.x - bw / 2, e.y - e.r - 10, (bw * e.hp) / e.maxHp, 4);
    }
  }
}

function shade(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const f = (c: number) => Math.round(c * 0.5);
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
