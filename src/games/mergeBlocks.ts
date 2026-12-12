/**
 * MERGE BLOCKS — falling-tile number merger (2048 lineage, one-tap controls).
 * Tap a column to drop the tile; equal neighbours fuse with chain reactions.
 * The floor rises every 7 drops and each target tile doubles the goal.
 */
import { BaseGame, type InputPoint } from '../engine/base';
import { audio, MUSIC } from '../engine/audio';
import { Backdrop } from '../engine/backdrop';
import { clamp, easeOutBack, rgba, roundRect, mixHex } from '../engine/utils';
import { drawPill, roundRectPath } from '../engine/ui';
import type { GameCategory } from '../types/game';

const COLS = 5;
const ROWS = 6;

interface Tile {
  col: number;
  row: number;
  value: number;
  x: number;
  y: number;
  vy: number;
  scale: number;
  merged?: boolean;
  pop?: number;
}

interface Fly {
  x: number;
  y: number;
  tx: number;
  ty: number;
  t: number;
  value: number;
}

const TILE_COLORS: Record<number, string> = {
  2: '#4dd0e1', 4: '#26c6da', 8: '#26a69a', 16: '#66bb6a', 32: '#9ccc65',
  64: '#ffee58', 128: '#ffca28', 256: '#ffa726', 512: '#ff7043', 1024: '#ff2d95',
  2048: '#a855f7', 4096: '#ffffff',
};

export class MergeBlocksGame extends BaseGame {
  static meta = {
    id: 'merge-blocks',
    title: 'Merge Blocks',
    tagline: 'Drop. Match. Chain. 2048 reimagined.',
    category: 'puzzle' as GameCategory,
    accent: '#a3ff12',
    difficulty: 'medium' as const,
    thumbFocus: [50, 78] as [number, number],
    trending: true,
    controls: 'Tap a column to drop the tile',
    how: 'Tap a column · match equal numbers',
  };

  private grid: (Tile | null)[][] = [];
  private tiles: Tile[] = [];
  private flies: Fly[] = [];
  private current: Tile | null = null;
  private nextValue = 2;
  private hoverCol = 2;
  private cell = 40;
  private boardX = 0;
  private boardY = 0;
  private boardW = 0;
  private boardH = 0;
  private drops = 0;
  private merges = 0;
  private combo = 0;
  private comboTimer = 0;
  private resolveQueue: Tile[] = [];
  private resolveDelay = 0;
  private alive = false;
  private deathTimer = 0;
  private bestTile = 2;
  private goal = 64;
  private riseWarn = 0;
  private lastRiseDrop = 0;

  protected reset() {
    this.music = MUSIC.puzzle;
    this.backdrop = new Backdrop('puzzle', 'drift', 50);
    this.readyTitle = 'MERGE BLOCKS';
    this.readyHint = 'Tap a column to drop · match numbers';
    this.grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    this.tiles = [];
    this.flies = [];
    this.resolveQueue = [];
    this.drops = 0;
    this.merges = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.alive = true;
    this.deathTimer = 0;
    this.bestTile = 2;
    this.goal = 64;
    this.riseWarn = 0;
    this.lastRiseDrop = 0;
    this.nextValue = 2;
    this.layout();
    this.spawnCurrent();
  }

  protected onResize() {
    this.layout();
    for (const t of this.tiles) {
      if (t.row >= 0) {
        t.x = this.cellX(t.col);
        t.y = this.cellY(t.row);
      }
    }
  }

  private layout() {
    const pad = 12;
    const topPad = 150; // HUD + current tile
    const availW = this.w - pad * 2;
    const availH = this.h - topPad - pad - 54;
    this.cell = Math.max(24, Math.floor(Math.min(availW / COLS, availH / ROWS)));
    this.boardW = this.cell * COLS;
    this.boardH = this.cell * ROWS;
    this.boardX = (this.w - this.boardW) / 2;
    this.boardY = topPad + Math.max(0, (availH - this.boardH) / 2);
  }

  private cellX(col: number) {
    return this.boardX + col * this.cell + this.cell / 2;
  }
  private cellY(row: number) {
    return this.boardY + row * this.cell + this.cell / 2;
  }

  private rollValue() {
    const tier = Math.min(5, Math.floor(this.merges / 12));
    const pool = [2, 2, 2, 2, 4, 4, 8, 8, 16, 32, 64].slice(0, 4 + tier * 2);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private spawnCurrent() {
    const value = this.nextValue;
    this.nextValue = this.rollValue();
    this.current = {
      col: clamp(this.hoverCol, 0, COLS - 1),
      row: -1,
      value,
      x: this.cellX(clamp(this.hoverCol, 0, COLS - 1)),
      y: Math.max(150, this.boardY - this.cell * 0.8),
      vy: 0,
      scale: 0,
    } as Tile;
    this.current.pop = 0;
  }

  revive(): boolean {
    if (!this.over) return false;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.grid[r][c];
        if (t) {
          this.burst(t.x, t.y, 10, this.tileColor(t.value), 200, 3);
          t.merged = true;
          this.grid[r][c] = null;
        }
      }
    }
    this.alive = true;
    this.over = false;
    this.deathTimer = 0;
    this.combo = 0;
    this.applyGravity();
    this.banner.show('SECOND CHANCE!', 'Top rows cleared', this.theme, 1.4);
    this.spawnCurrent();
    return true;
  }

  protected onPointerDown(p: InputPoint) {
    // the first tap only starts the game — dropping the tile needs a deliberate second tap
    if (this.begin()) return;
    this.hoverCol = this.colFromX(p.x);
    this.drop();
  }

  protected onPointerMove(p: InputPoint) {
    this.hoverCol = this.colFromX(p.x);
    if (this.current && this.current.row === -1) this.current.col = this.hoverCol;
  }

  protected onKeyDown(key: string) {
    if (this.begin()) return;
    if (key === 'ArrowLeft') this.hoverCol = clamp(this.hoverCol - 1, 0, COLS - 1);
    if (key === 'ArrowRight') this.hoverCol = clamp(this.hoverCol + 1, 0, COLS - 1);
    if (this.current && this.current.row === -1) this.current.col = this.hoverCol;
    if (key === ' ' || key === 'Enter' || key === 'ArrowDown') this.drop();
  }

  private colFromX(x: number) {
    return clamp(Math.floor((x - this.boardX) / this.cell), 0, COLS - 1);
  }

  private drop() {
    if (!this.current || this.current.row !== -1 || !this.alive) return;
    const col = this.current.col;
    let row = -1;
    for (let r = 0; r < ROWS; r++) {
      if (this.grid[r][col]) break;
      row = r;
    }
    if (row === -1) {
      audio.play('deny');
      this.shake(4, 0.15);
      this.pop(this.cellX(col), this.boardY + 10, 'FULL!', '#ff2d95', 15);
      return;
    }
    const t = this.current;
    t.row = row;
    t.vy = 1000;
    this.tiles.push(t);
    this.grid[row][col] = t;
    this.current = null;
    audio.play('tap');
    this.drops++;
  }

  protected update(dt: number) {
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.combo = 0;
    if (!this.alive) {
      this.deathTimer += dt;
      this.updateTiles(dt);
      return;
    }
    this.riseWarn = Math.max(0, this.riseWarn - dt);
    if (this.current) {
      this.current.pop = (this.current.pop ?? 0) + dt;
      this.current.scale = easeOutBack(clamp((this.current.pop ?? 0) / 0.25, 0, 1));
      this.current.x += (this.cellX(this.current.col) - this.current.x) * Math.min(1, dt * 18);
    }

    // merge tweens
    for (let i = this.flies.length - 1; i >= 0; i--) {
      const f = this.flies[i];
      f.t += dt * 5.5;
      if (f.t >= 1) this.flies.splice(i, 1);
    }

    this.updateTiles(dt);

    if (this.resolveDelay > 0) {
      this.resolveDelay -= dt;
      if (this.resolveDelay <= 0 && this.resolveQueue.length) {
        const next = this.resolveQueue.shift()!;
        this.tryMergeAt(next.col, next.row);
        if (this.resolveQueue.length) this.resolveDelay = 0.1;
      }
    }

    const settled =
      this.tiles.every((t) => t.merged || (t.row >= 0 && Math.abs(t.y - this.cellY(t.row)) < 1.5)) &&
      this.flies.length === 0;
    if (settled && !this.current && this.resolveDelay <= 0 && this.resolveQueue.length === 0) {
      if (this.drops > 0 && this.drops % 7 === 0 && this.lastRiseDrop !== this.drops) {
        if (this.riseWarn <= 0) {
          this.riseWarn = 0.9; // telegraph the rise
        } else if (this.riseFloor()) {
          this.lastRiseDrop = this.drops;
          this.shake(7, 0.3);
          this.banner.show('FLOOR RISING!', '', '#ff2d95', 1);
          audio.play('levelup');
        } else {
          this.lastRiseDrop = this.drops;
        }
      }
      if (this.grid[0].some((t) => t && !t.merged)) {
        this.die();
        return;
      }
      this.spawnCurrent();
    }
  }

  /** Shift everything up one row; returns false when nothing can move. */
  private riseFloor(): boolean {
    let first = -1;
    for (let r = 0; r < ROWS; r++) {
      if (this.grid[r].some(Boolean)) {
        first = r;
        break;
      }
    }
    if (first <= 0) return false;
    for (let r = first - 1; r < ROWS - 1; r++) {
      this.grid[r] = this.grid[r + 1];
      for (const t of this.grid[r]) if (t) t.row = r;
    }
    this.grid[ROWS - 1] = Array(COLS).fill(null);
    return true;
  }

  private updateTiles(dt: number) {
    for (const t of this.tiles) {
      if (t.merged) continue;
      if (t.row >= 0) {
        const target = this.cellY(t.row);
        if (t.y < target) {
          t.vy += 3400 * dt;
          t.y += t.vy * dt;
          if (t.y >= target) {
            t.y = target;
            if (t.vy > 500) {
              t.scale = 0.8;
              audio.play('hit');
              this.particles.sparks(t.x, target + this.cell * 0.42, 0, 1, 5, '#ffffff', 120);
            }
            t.vy = 0;
            this.resolveQueue.push(t);
            if (this.resolveDelay <= 0) this.resolveDelay = 0.05;
          }
        } else {
          t.y = target;
          t.vy = 0;
        }
      }
      t.scale += (1 - t.scale) * Math.min(1, dt * 10);
    }
    this.tiles = this.tiles.filter((t) => {
      if (t.merged) {
        t.scale += dt * 6;
        return t.scale < 1.5;
      }
      return true;
    });
  }

  private tryMergeAt(col: number, row: number) {
    const t = this.grid[row]?.[col];
    if (!t || t.merged) return;
    const targets: Tile[] = [];
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = this.grid[row + dr]?.[col + dc];
      if (n && !n.merged && n.value === t.value) targets.push(n);
    }
    if (targets.length === 0) return;

    this.combo++;
    this.comboTimer = 1.8;
    const newValue = t.value * 2;
    const gained = newValue * this.combo;
    this.addScore(gained);
    this.merges++;
    if (newValue > this.bestTile) this.bestTile = newValue;

    for (const n of targets) {
      n.merged = true;
      this.grid[n.row][n.col] = null;
      this.flies.push({ x: n.x, y: n.y, tx: t.x, ty: t.y, t: 0, value: n.value });
    }
    const color = this.tileColor(newValue);
    this.pop(t.x, t.y - this.cell * 0.45, `+${gained}${this.combo > 1 ? `  x${this.combo}` : ''}`, color, 18 + Math.min(10, this.combo * 2));
    this.burst(t.x, t.y, 12 + this.combo * 3, color, 200 + this.combo * 40, 4);
    this.particles.ring(t.x, t.y, color, this.cell * 0.75);
    audio.bumpCombo();
    if (this.combo >= 3) this.banner.show(`CHAIN x${this.combo}`, '', color, 0.9);

    t.value = newValue;
    t.scale = 1.3;
    if (targets.length > 1 || newValue >= 128) {
      this.shake(4 + targets.length * 3, 0.2);
      this.flash(0.1, color);
    }
    if (newValue >= this.goal) {
      this.addScore(this.goal);
      this.banner.show('TARGET!', `${newValue} reached · +${this.goal} bonus`, this.theme, 1.5);
      this.levelClear(newValue);
      this.goal = newValue * 2;
      this.flash(0.25, this.theme);
    }
    this.resolveQueue.push(t);
    if (this.resolveDelay <= 0) this.resolveDelay = 0.12;
    // anything stacked on top of the consumed tiles now falls into the gap
    this.applyGravity();
  }

  /** Compact every column downward so nothing is left floating after a merge. */
  private applyGravity() {
    for (let c = 0; c < COLS; c++) {
      let write = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        const t = this.grid[r][c];
        if (!t) continue;
        if (write !== r) {
          this.grid[write][c] = t;
          this.grid[r][c] = null;
          t.row = write;
          t.vy = 0;
        }
        write--;
      }
    }
  }

  private tileColor(v: number) {
    return TILE_COLORS[v] ?? '#ffffff';
  }

  private die() {
    this.alive = false;
    this.deathTimer = 0;
    this.shake(10, 0.4);
    audio.resetCombo();
    this.gameOver({ canRevive: true, reason: 'The board overflowed', extra: { biggest: this.bestTile, merges: this.merges } });
  }

  protected render(ctx: CanvasRenderingContext2D) {
    const { w, h } = this;
    this.backdrop?.render(ctx, w, h);
    const t = this.elapsed;

    // goal pill
    drawPill(ctx, w / 2, 112, `TARGET  ${this.goal}`, '#0a0a14', this.tileColor(this.goal), '900 13px Arial');
    drawPill(ctx, 70, 112, `BEST ${this.bestTile}`, 'rgba(255,255,255,0.8)', 'rgba(0,0,0,0.4)', '800 12px Arial');

    // board frame
    roundRectPath(ctx, this.boardX - 8, this.boardY - 8, this.boardW + 16, this.boardH + 16, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // danger row (top) — flashing when nearly blocked
    const topBlocked = this.grid[0].filter(Boolean).length / COLS;
    ctx.fillStyle = rgba('#ff2d95', 0.04 + topBlocked * 0.12 + (topBlocked >= 0.8 ? 0.1 * Math.sin(t * 10) : 0));
    ctx.fillRect(this.boardX, this.boardY, this.boardW, this.cell);
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = rgba('#ff2d95', 0.45 + topBlocked * 0.4);
    ctx.beginPath();
    ctx.moveTo(this.boardX, this.boardY);
    ctx.lineTo(this.boardX + this.boardW, this.boardY);
    ctx.stroke();
    ctx.setLineDash([]);

    // hover column
    if (this.current && !this.ready) {
      ctx.fillStyle = rgba(this.theme, 0.07);
      ctx.fillRect(this.boardX + this.hoverCol * this.cell, this.boardY, this.cell, this.boardH);
    }
    // rise warning flashes the bottom row
    if (this.riseWarn > 0) {
      ctx.fillStyle = rgba('#ff2d95', 0.15 + 0.2 * Math.sin(t * 25));
      ctx.fillRect(this.boardX, this.boardY + this.boardH - this.cell, this.boardW, this.cell);
    }

    // empty cells
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.grid[r][c]) continue;
        roundRectPath(ctx, this.boardX + c * this.cell + 3, this.boardY + r * this.cell + 3, this.cell - 6, this.cell - 6, 7);
        ctx.fillStyle = 'rgba(255,255,255,0.03)';
        ctx.fill();
      }
    }

    for (const f of this.flies) {
      const k = f.t;
      const x = f.x + (f.tx - f.x) * k;
      const y = f.y + (f.ty - f.y) * k;
      this.drawTile(ctx, x, y, f.value, 1 - k * 0.7, 1 - k, false);
    }
    for (const tl of this.tiles) {
      if (tl.merged && tl.scale >= 1.5) continue;
      this.drawTile(ctx, tl.x, tl.y, tl.value, tl.scale, tl.merged ? 0.5 : 1, tl.value >= 128);
    }

    // current tile + next preview
    if (this.current) {
      const bob = Math.sin(t * 4) * 3;
      ctx.strokeStyle = rgba(this.theme, 0.3);
      ctx.setLineDash([4, 9]);
      ctx.beginPath();
      ctx.moveTo(this.current.x, this.boardY);
      ctx.lineTo(this.current.x, this.boardY + this.boardH);
      ctx.stroke();
      ctx.setLineDash([]);
      this.drawTile(ctx, this.current.x, this.current.y + bob, this.current.value, this.current.scale, 1, false);
    }
    if (!this.ready) {
      drawPill(ctx, this.w / 2 - 34, this.h - 34, 'NEXT', 'rgba(255,255,255,0.7)', 'rgba(0,0,0,0.4)', '800 11px Arial');
      this.drawTile(ctx, this.w / 2 + 40, this.h - 34, this.nextValue, 0.5, 1, false);
    }
  }

  private drawTile(ctx: CanvasRenderingContext2D, x: number, y: number, value: number, scale = 1, alpha = 1, face = false) {
    const s = (this.cell - 8) * scale;
    if (s <= 1) return;
    const color = this.tileColor(value);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    roundRectPath(ctx, -s / 2, -s / 2, s, s, s * 0.18);
    const g = ctx.createLinearGradient(0, -s / 2, 0, s / 2);
    g.addColorStop(0, mixHex(color, '#ffffff', 0.35));
    g.addColorStop(1, mixHex(color, '#000000', 0.15));
    ctx.fillStyle = g;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.shadowBlur = 0;
    roundRectPath(ctx, -s / 2 + 3, -s / 2 + 3, s - 6, s * 0.38, s * 0.12);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
    ctx.fillStyle = value >= 64 && value <= 256 ? '#1a1a1a' : '#0a0a14';
    ctx.font = `900 ${Math.max(9, s * (value >= 1024 ? 0.3 : 0.4))}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(value), 0, 1);
    if (face) {
      // little happy eyes on big tiles
      ctx.fillStyle = 'rgba(10,10,20,0.85)';
      ctx.beginPath();
      ctx.arc(-s * 0.22, -s * 0.24, s * 0.05, 0, Math.PI * 2);
      ctx.arc(s * 0.22, -s * 0.24, s * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
