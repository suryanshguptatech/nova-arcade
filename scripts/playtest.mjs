/*
 * Playtest — drives every game with real touch input in a mobile-emulated
 * Chromium, using the dev-only window.__novaGame handle to play like a human
 * would (read the ball, aim at the apple, time the cricket shot…).
 *
 *   LD_LIBRARY_PATH=... node scripts/playtest.mjs            # verify all games
 *   LD_LIBRARY_PATH=... node scripts/playtest.mjs neon-dash  # one game
 *   THUMBS=1 node scripts/playtest.mjs                       # capture card thumbnails
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = 'http://localhost:5173';
const ONLY = process.argv[2];
const THUMBS = process.env.THUMBS === '1';
const OUT = THUMBS ? 'public/thumbs' : 'scripts/shots/play';
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const GAMES = [
  'neon-dash', 'merge-blocks', 'orbit-jump', 'neon-breaker', 'comet-launch',
  'fruit-slash', 'neon-snake', 'bubble-pop', 'water-sort', 'star-siege',
  'air-hockey', 'cricket-smash',
];

// =============================================================================
// Bots — each plays its game using the live engine state.
// =============================================================================
const BOTS = {
  'neon-dash': async (api, notes) => {
    await api.tap(W2(api) / 2, 420);
    let shot = false;
    for (let i = 0; i < 34; i++) {
      if (await api.isOver()) break;
      const alive = await api.ev(() => window.__novaGame.alive);
      if (!alive) break;
      await api.wait(220 + Math.random() * 330);
      await api.tap(195, 420);
      if (!shot && (await api.score()) > 25) {
        await api.shot('play');
        shot = true;
      }
    }
    if (!shot) await api.shot('play');
    const jumps = await api.ev(() => Math.floor(window.__novaGame.score));
    notes.push(`flips survived to ${jumps} pts`);
  },

  'merge-blocks': async (api, notes) => {
    let merges = 0;
    let shot = false;
    for (let i = 0; i < 18; i++) {
      if (await api.isOver()) break;
      // pick a column where the falling tile will fuse with an equal neighbour
      const pick = await api.ev(() => {
        const g = window.__novaGame;
        if (!g.current || !g.alive) return null;
        const v = g.current.value;
        const score = [0, 1, 2, 3, 4].map((c) => {
          let row = -1;
          for (let r = 0; r < g.grid.length; r++) {
            if (g.grid[r][c]) break;
            row = r;
          }
          if (row === -1) return -99;
          let s = 0;
          for (const [dc, dr] of [[1, 0], [-1, 0], [0, -1]]) {
            const n = g.grid[row + dr]?.[c + dc];
            if (n && n.value === v) s += 10;
          }
          return s + Math.random();
        });
        let best = 0;
        for (let c = 1; c < 5; c++) if (score[c] > score[best]) best = c;
        return { x: g.cellX(best), y: g.boardY + g.boardH * 0.5 };
      });
      if (!pick) {
        await api.wait(250);
        continue;
      }
      await api.tap(pick.x, pick.y);
      await api.wait(380);
      const m = await api.ev(() => window.__novaGame.merges);
      merges = m;
      const full = await api.ev(() => ({ n: window.__novaGame.tiles.filter((x) => !x.merged).length, banner: window.__novaGame.banner.active }));
      if (!shot && full.n >= 9 && !full.banner) {
        await api.wait(350); // let any chain animation finish so the board is unobstructed
        const quiet = await api.ev(() => !window.__novaGame.banner.active && !window.__novaGame.flies.length);
        if (quiet) {
          await api.shot('play');
          shot = true;
        }
      }
    }
    if (!shot) await api.shot('play');
    // gravity invariant: no tile may have an empty cell beneath it
    const floating = await api.ev(() => {
      const g = window.__novaGame;
      let n = 0;
      for (let c = 0; c < 5; c++)
        for (let r = 0; r < g.grid.length - 1; r++) if (g.grid[r][c] && !g.grid[r + 1][c]) n++;
      return n;
    });
    notes.push(`merges=${merges} floating=${floating}`);
    if (floating > 0) throw new Error(`${floating} floating tiles after merges`);
    if (merges === 0) throw new Error('no merges happened');
  },

  'orbit-jump': async (api, notes) => {
    await api.tap(195, 500);
    let shot = false;
    const end = Date.now() + 9000;
    while (Date.now() < end) {
      const go = await api.ev(() => {
        const g = window.__novaGame;
        if (!g.alive) return 'dead';
        if (!g.orbiting) return false;
        const o = g.orbiting;
        const tx = -Math.sin(g.orbitAngle) * g.orbitDir;
        const ty = Math.cos(g.orbitAngle) * g.orbitDir;
        let best = false;
        for (const p of g.planets) {
          if (p === g.ignorePlanet || p === o) continue;
          const t = (p.x - g.ship.x) * tx + (p.y - g.ship.y) * ty;
          if (t < 30 || t > 560) continue;
          const dist = Math.hypot(p.x - (g.ship.x + tx * t), p.y - (g.ship.y + ty * t));
          if (dist < p.r + 22) best = true;
        }
        return best;
      });
      if (go === 'dead') break;
      if (go) {
        await api.tap(195, 500);
        await api.wait(260);
        if (!shot && (await api.score()) >= 6) {
          await api.shot('play');
          shot = true;
        }
      }
      await api.wait(28);
    }
    if (!shot) await api.shot('play');
    const j = await api.ev(() => ({ jumps: window.__novaGame.jumps, perfect: window.__novaGame.perfects }));
    notes.push(`jumps=${j.jumps} perfects=${j.perfect}`);
    if (j.jumps < 2) throw new Error('bot could not chain jumps');
  },

  'neon-breaker': async (api, notes) => {
    const st = await api.ev(() => ({ px: window.__novaGame.paddleX, py: window.__novaGame.paddleY }));
    await api.holdStart(st.px, st.py + 30);
    let shot = false;
    const end = Date.now() + 9000;
    while (Date.now() < end) {
      if (await api.isOver()) break;
      const s = await api.ev(() => {
        const g = window.__novaGame;
        const b = g.balls[0];
        return b ? { x: b.x, serve: g.phase === 'serve', alive: g.alive } : null;
      });
      if (!s) break;
      if (!s.alive) break;
      await api.holdMove(s.x, st.py + 30);
      if (s.serve) {
        await api.holdEnd();
        await api.tap(s.x, st.py + 30);
        await api.holdStart(s.x, st.py + 30);
      }
      await api.wait(70);
      const quiet = await api.ev(() => !window.__novaGame.banner.active);
      if (!shot && (await api.score()) > 40 && quiet) {
        await api.shot('play');
        shot = true;
      }
    }
    await api.holdEnd();
    if (!shot) await api.shot('play');
    const left = await api.ev(() => window.__novaGame.bricks.filter((b) => !b.dead).length);
    notes.push(`bricks left=${left}`);
    if (left >= 32) throw new Error('no bricks were broken');
  },

  'comet-launch': async (api, notes) => {
    await api.tap(195, 300); // start (a bare tap is too short to fire)
    await api.wait(1400);
    let shot = false;
    for (let i = 0; i < 9; i++) {
      if (await api.isOver()) break;
      const plan = await api.ev(() => {
        const g = window.__novaGame;
        if (!g.alive || !g.orbs.length) return null;
        const lx = g.launcher.x;
        const ly = g.launcher.y - 12;
        const o = g.orbs.sort((a, b) => Math.hypot(a.x - lx, a.y - ly) - Math.hypot(b.x - lx, b.y - ly))[0];
        return { a: Math.atan2(-(o.y - ly), o.x - lx), lx, ly, pw: 0.95, lead: { x: o.x + o.vx * 0.4, y: o.y + o.vy * 0.4 } };
      });
      if (!plan) {
        await api.wait(400);
        continue;
      }
      const len = plan.pw * 240;
      await api.swipe(plan.lx, plan.ly, plan.lx - Math.cos(plan.a) * len, plan.ly + Math.sin(plan.a) * len, 5);
      await api.wait(1300);
      const orbsNow = await api.ev(() => window.__novaGame.orbs.length);
      if (!shot && (await api.score()) > 0 && orbsNow >= 3) {
        await api.shot('play');
        shot = true;
      }
    }
    if (!shot) await api.shot('play');
    const c = await api.ev(() => window.__novaGame.cracked);
    notes.push(`orbs cracked=${c}`);
    if (c === 0) throw new Error('no orbs cracked');
  },

  'fruit-slash': async (api, notes) => {
    await api.tap(195, 500); // start — fruit only launch once the game is running
    await api.wait(700);
    let shot = false;
    let sliced = 0;
    const end = Date.now() + 10000;
    while (Date.now() < end) {
      const f = await api.ev(() => {
        const g = window.__novaGame;
        if (!g.alive) return 'dead';
        // prefer slow fruit near the top of the arc, and lead the fast ones
        // fruit near the top of its arc barely moves — easiest to verify slicing on
        const f = g.fruits.find((x) => !x.sliced && x.kind !== 'bomb' && x.y > 170 && x.y < g.h - 140 && Math.abs(x.vy) < 260);
        return f ? { x: f.x, y: f.y, r: f.r } : null;
      });
      if (f === 'dead') break;
      if (f) {
        await api.swipe(f.x - f.r - 50, f.y + 6, f.x + f.r + 50, f.y - 6, 5);
        await api.wait(160);
        sliced = await api.ev(() => window.__novaGame.slicedCount);
        const airborne = await api.ev(() => window.__novaGame.fruits.filter((x) => !x.sliced).length);
        if (!shot && sliced >= 4 && airborne >= 2) {
          await api.shot('play');
          shot = true;
        }
      } else {
        await api.wait(60);
      }
    }
    if (!shot) await api.shot('play');
    notes.push(`sliced=${sliced}`);
    if (sliced < 1) throw new Error('swipes did not slice fruit');
  },

  'neon-snake': async (api, notes) => {
    await api.tap(195, 700); // start
    let shot = false;
    const end = Date.now() + 12000;
    const VEC = { right: [90, 0], left: [-90, 0], down: [0, 90], up: [0, -90] };
    const SAME = { right: '1,0', left: '-1,0', down: '0,1', up: '0,-1' };
    const OPP = { right: '-1,0', left: '1,0', down: '0,-1', up: '0,1' };
    while (Date.now() < end) {
      const s = await api.ev(() => {
        const g = window.__novaGame;
        const a = g.items.find((x) => x.kind === 'apple');
        return a && g.alive ? { h: g.body[0], a: { c: a.c, r: a.r }, dir: g.dir.join(','), pending: g.pending.length, cols: g.cols, rows: g.rows } : null;
      });
      if (!s) break;
      // wrap-aware shortest delta
      let dc = s.a.c - s.h.c;
      let dr = s.a.r - s.h.r;
      if (dc > s.cols / 2) dc -= s.cols;
      if (dc < -s.cols / 2) dc += s.cols;
      if (dr > s.rows / 2) dr -= s.rows;
      if (dr < -s.rows / 2) dr += s.rows;
      if ((Math.abs(dc) > 0 || Math.abs(dr) > 0) && s.pending === 0) {
        let want = Math.abs(dc) >= Math.abs(dr) ? (dc > 0 ? 'right' : 'left') : dr > 0 ? 'down' : 'up';
        if (s.dir === OPP[want]) {
          // can't reverse: close in along the other axis first
          want = want === 'right' || want === 'left' ? (dr > 0 ? 'down' : dr < 0 ? 'up' : 'down') : dc > 0 ? 'right' : dc < 0 ? 'left' : 'right';
        }
        if (s.dir !== SAME[want]) await api.swipe(195, 430, 195 + VEC[want][0], 430 + VEC[want][1], 3);
      }
      await api.wait(60);
      if (!shot && (await api.score()) >= 20) {
        await api.shot('play');
        shot = true;
      }
    }
    if (!shot) await api.shot('play');
    const a = await api.ev(() => ({ apples: window.__novaGame.apples, len: window.__novaGame.body.length, alive: window.__novaGame.alive }));
    notes.push(`apples=${a.apples} len=${a.len} alive=${a.alive}`);
    if (a.apples === 0) throw new Error('snake never ate an apple');
  },

  'bubble-pop': async (api, notes) => {
    let shot = false;
    for (let i = 0; i < 10; i++) {
      if (await api.isOver()) break;
      const plan = await api.ev(() => {
        const g = window.__novaGame;
        if (!g.alive || g.shot) return null;
        const sx = g.shooter.x;
        const sy = g.shooter.y;
        const R = g.R;
        const mine = [];
        for (const [k, b] of g.grid) {
          if (b.color !== g.currentColor) continue;
          const [r, c] = k.split(',').map(Number);
          const p = g.pos(r, c);
          mine.push(p);
        }
        const clear = (t) => {
          const d = Math.hypot(t.x - sx, t.y - sy);
          for (let s = 20; s < d - R * 1.6; s += 6) {
            const x = sx + ((t.x - sx) * s) / d;
            const y = sy + ((t.y - sy) * s) / d;
            for (const [k, b] of g.grid) {
              const [r, c] = k.split(',').map(Number);
              const p = g.pos(r, c);
              if (b.color !== g.currentColor && Math.hypot(p.x - x, p.y - y) < R * 1.9) return false;
            }
          }
          return true;
        };
        mine.sort((a, b) => a.y - b.y);
        const t = mine.find(clear) || mine[0];
        return t ? { a: Math.atan2(t.y - sy, t.x - sx), sx, sy, same: mine.length, size: g.grid.size } : null;
      });
      if (!plan) {
        await api.wait(400);
        continue;
      }
      const x1 = plan.sx + Math.cos(plan.a) * 170;
      const y1 = plan.sy + Math.sin(plan.a) * 170;
      await api.swipe(plan.sx, plan.sy + 6, x1, y1, 5);
      await api.wait(1500);
      if (i === 5) {
        await api.shot('play');
        shot = true;
      }
    }
    if (!shot) await api.shot('play');
    const s = await api.ev(() => ({ size: window.__novaGame.grid.size, alive: window.__novaGame.alive }));
    notes.push(`bubbles left=${s.size} alive=${s.alive}`);
    if ((await api.score()) < 10) throw new Error('shots did not pop bubbles');
  },

  'water-sort': async (api, notes) => {
    let pours = 0;
    let lastKey = '';
    for (let i = 0; i < 16; i++) {
      if (await api.isOver()) break;
      const mv = await api.ev(
        ({ lastKey }) => {
          const g = window.__novaGame;
          if (!g.alive || g.pour) return null;
          const T = g.tubes.map((t, i) => ({ i, t, x: g.layout[i].x + g.layout[i].w / 2, y: g.layout[i].y + g.layout[i].h / 2 }));
          const opts = [];
          for (const a of T) {
            if (!a.t.length) continue;
            if (a.t.length === 4 && a.t.every((x) => x === a.t[0])) continue; // already sorted
            for (const b of T) {
              if (a.i === b.i || b.t.length >= 4) continue;
              if (b.t.length && b.t[b.t.length - 1] !== a.t[a.t.length - 1]) continue;
              let run = 0;
              for (let k = a.t.length - 1; k >= 0 && a.t[k] === a.t[a.t.length - 1]; k--) run++;
              if (b.t.length === 0 && run === a.t.length) continue; // pointless move
              const completes = b.t.length > 0 && b.t.length + Math.min(run, 4 - b.t.length) === 4 && b.t.every((x) => x === a.t[a.t.length - 1]);
              const key = a.i + '>' + b.i;
              opts.push({ a, b, w: (completes ? 10 : b.t.length ? 3 : 1) + Math.random() * 2, key });
            }
          }
          opts.sort((p, q) => q.w - p.w);
          const pick = opts.find((o) => o.key !== lastKey) || opts[0];
          return pick ? { ax: pick.a.x, ay: pick.a.y, bx: pick.b.x, by: pick.b.y, key: pick.key } : null;
        },
        { lastKey },
      );
      if (!mv) {
        await api.wait(500);
        continue;
      }
      await api.tap(mv.ax, mv.ay);
      await api.wait(180);
      await api.tap(mv.bx, mv.by);
      await api.wait(950);
      lastKey = mv.bx + ',' + mv.by + '>' + mv.ax + ',' + mv.ay;
      pours = await api.ev(() => window.__novaGame.pours);
      if (i === 3) await api.shot('play');
    }
    const st = await api.ev(() => ({ pours: window.__novaGame.pours, level: window.__novaGame.level, solved: window.__novaGame.solvedT }));
    notes.push(`pours=${st.pours} level=${st.level}`);
    // `pours` resets when a level is solved, so a solved level also proves pouring works
    if (st.pours < 3 && st.level === 1) throw new Error('pouring between tubes did not work');
  },

  'star-siege': async (api, notes) => {
    await api.holdStart(195, 700);
    let shot = false;
    const end = Date.now() + 11000;
    while (Date.now() < end) {
      const s = await api.ev(() => {
        const g = window.__novaGame;
        if (!g.alive) return null;
        if (g.upgradeOpen) return { upgrade: g.cardRects };
        const e = g.enemies.filter((x) => x.type !== 'boss').sort((p, q) => p.y - q.y)[0];
        return { x: e ? e.x : g.ship.x, alive: true, wave: g.wave };
      });
      if (!s) break;
      if (s.upgrade) {
        const c = s.upgrade[Math.floor(Math.random() * s.upgrade.length)];
        await api.holdEnd();
        await api.tap(c.x + c.w / 2, c.y + c.h / 2);
        await api.holdStart(c.x + c.w / 2, 700);
        continue;
      }
      await api.holdMove(s.x, 700);
      await api.wait(90);
      const busy = await api.ev(() => window.__novaGame.enemies.length);
      if (!shot && (await api.score()) > 60 && busy >= 4) {
        await api.shot('play');
        shot = true;
      }
    }
    await api.holdEnd();
    if (!shot) await api.shot('play');
    const k = await api.ev(() => ({ kills: window.__novaGame.kills, wave: window.__novaGame.wave, hp: window.__novaGame.hp }));
    notes.push(`kills=${k.kills} wave=${k.wave} hp=${k.hp}`);
    if (k.kills === 0) throw new Error('no enemies destroyed');
  },

  'air-hockey': async (api, notes) => {
    const W = W2(api);
    const H = H2(api);
    const mid = await api.ev(() => {
      const g = window.__novaGame;
      return { mid: g.table.y + g.table.h / 2, gy: g.table.y + g.table.h, top: g.table.y };
    });
    let shot = false;
    const end = Date.now() + 16000;
    await api.holdStart(W / 2, H * 0.85);
    while (Date.now() < end) {
      const s = await api.ev(() => {
        const g = window.__novaGame;
        return { px: g.puck.x, py: g.puck.y, pvy: g.puck.vy, me: g.aiScore, ai: g.meScore, alive: g.alive, goal: g.goalT };
      });
      if (!s.alive) break;
      if (s.py > mid.mid - 10 && s.goal <= 0) {
        // get behind the puck, then push it toward the AI goal
        await api.holdMove(s.px, Math.min(H - 60, s.py + 70));
        await api.wait(70);
        await api.holdMove(s.px, Math.max(mid.mid + 40, s.py - 40));
      } else {
        await api.holdMove(s.px, H * 0.86);
        await api.wait(90);
      }
      if (!shot && s.goal > 0) {
        await api.shot('play');
        shot = true;
      }
      // regression guard: the puck must never sit still for long (stalemate)
      await api.ev(() => {
        const g = window.__novaGame;
        const sp = Math.hypot(g.puck.vx, g.puck.vy);
        const now = performance.now();
        if (sp < 25) {
          window.__stillSince ??= now;
          window.__stillMax = Math.max(window.__stillMax || 0, now - window.__stillSince);
        } else window.__stillSince = undefined;
      });
    }
    await api.holdEnd();
    if (!shot) await api.shot('play');
    const f = await api.ev(() => ({ me: window.__novaGame.meScore, ai: window.__novaGame.aiScore, match: window.__novaGame.match, still: Math.round(window.__stillMax || 0) }));
    notes.push(`player=${f.me} ai=${f.ai} match=${f.match} puck-still-max=${f.still}ms`);
    if (f.still > 5000) throw new Error('puck got stuck — nobody could reach it');
  },

  'cricket-smash': async (api, notes) => {
    await api.tap(195, 500); // leave the ready screen — the first ball follows
    let shot = false;
    const end = Date.now() + 12000;
    let lastBalls = 0;
    let deliveries = 0;
    while (Date.now() < end) {
      if (await api.isOver()) break;
      const s = await api.ev(() => {
        const g = window.__novaGame;
        if (!g.alive) return null;
        const b = g.ball;
        return b && !b.done ? { y: g.ballY(b), crease: g.creaseY, straight: Math.abs(b.x1 - g.stumpsX) < 22, balls: g.balls } : null;
      });
      if (!s) {
        await api.wait(40);
        continue;
      }
      if (s.balls !== lastBalls) {
        deliveries++;
        lastBalls = s.balls;
      }
      if (s.y >= s.crease - 55 && (s.straight || Math.random() < 0.3)) {
        await api.tap(195, 500);
        await api.wait(900);
      } else {
        await api.wait(16);
      }
      if (!shot && (await api.score()) > 0) {
        await api.shot('play');
        shot = true;
      }
    }
    if (!shot) await api.shot('play');
    const c = await api.ev(() => ({ runs: window.__novaGame.runs, balls: window.__novaGame.balls, wk: window.__novaGame.wickets }));
    notes.push(`runs=${c.runs} balls=${c.balls} wickets=${c.wickets}`);
    if (c.balls < 4) throw new Error('the bowler stopped delivering balls');
  },
};

function W2() {
  return 390;
}
function H2() {
  return 844;
}

const browser = await chromium.launch();
let failures = 0;

for (const id of ONLY ? [ONLY] : GAMES) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: THUMBS ? 1 : 2,
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  const client = await ctx.newCDPSession(page);
  await page.goto(`${BASE}/#/play/${id}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  if (!box) {
    console.log(`✗ ${id}: no canvas`);
    failures++;
    await ctx.close();
    continue;
  }
  const W = box.width;
  const H = box.height;
  const P = (fx, fy) => ({ x: box.x + W * fx, y: box.y + H * fy });
  const abs = (x, y) => ({ x: box.x + x, y: box.y + y });

  const held = { on: false };
  const api = {
    page,
    wait: sleep,
    ev: (fn, arg) => page.evaluate(fn, arg),
    score: async () => {
      const t = await page.locator('.font-display.text-3xl').first().innerText().catch(() => '0');
      return Number(t.replace(/[^0-9.]/g, '')) || 0;
    },
    isOver: () => page.getByText('Play Again').isVisible().catch(() => false),
    tap: async (x, y) => {
      const p = abs(x, y);
      await page.touchscreen.tap(p.x, p.y);
      await page.waitForTimeout(50);
    },
    /** swipe between two canvas-space points */
    swipe: async (x0, y0, x1, y1, steps = 6) => {
      const a = abs(x0, y0);
      const b = abs(x1, y1);
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
      for (let i = 1; i <= steps; i++) {
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps }],
        });
        await page.waitForTimeout(16);
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(50);
    },
    /** press and hold (finger stays down) */
    holdStart: async (x, y) => {
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [abs(x, y)] });
      held.on = true;
    },
    holdMove: async (x, y) => {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [abs(x, y)] });
    },
    holdEnd: async () => {
      if (!held.on) return;
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      held.on = false;
    },
    shot: (name) => canvas.screenshot({ path: `${OUT}/${id}${name && !THUMBS ? `-${name}` : ''}.jpg`, type: 'jpeg', quality: THUMBS ? 78 : 82 }),
  };

  if (THUMBS) await page.addStyleTag({ content: '.z-30 { visibility: hidden !important; }' }); // never capture overlays
  if (!THUMBS) await page.screenshot({ path: `${OUT}/${id}-ready.png` });
  const t0 = Date.now();
  const notes = [];
  const bot = BOTS[id];
  try {
    await bot(api, notes);
  } catch (e) {
    errors.push(`bot: ${e.message.slice(0, 200)}`);
  }
  await api.holdEnd().catch(() => {});
  const score = await api.score();
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const over = await api.isOver();

  let revive = 'n/a';
  let pause = 'n/a';
  const tryClick = async (loc) => {
    try {
      await loc.click({ timeout: 1500 });
      return true;
    } catch {
      return false;
    }
  };
  if (!THUMBS) {
    if (over) {
      if (await tryClick(page.getByText('Second chance'))) {
        await page.waitForTimeout(900);
        revive = (await api.isOver()) ? 'FAILED' : 'ok';
        if (revive === 'ok') await api.shot('revived');
      } else revive = 'no button';
    }
    if (!(await api.isOver())) {
      if (await tryClick(page.getByLabel('Pause'))) {
        await page.waitForTimeout(300);
        const up = await page.getByText('Paused').isVisible().catch(() => false);
        await tryClick(page.getByText('Resume'));
        await page.waitForTimeout(300);
        pause = up && !(await page.getByText('Paused').isVisible().catch(() => false)) ? 'ok' : 'BROKEN';
      }
    }
    if (await api.isOver()) await tryClick(page.getByText('Play Again'));
  }
  const bad = errors.length > 0 || revive === 'FAILED' || pause === 'BROKEN';
  if (bad) failures++;
  console.log(
    `${bad ? '✗' : '✓'} ${id.padEnd(13)} score=${String(score).padStart(5)} ${secs}s over=${over} revive=${revive} pause=${pause}${notes.length ? '  ' + notes.join(' · ') : ''}${errors.length ? '  ERRORS=' + errors.length : ''}`,
  );
  [...new Set(errors)].forEach((e) => console.log('     ', e));
  await ctx.close();
}

await browser.close();
console.log(failures ? `\n${failures} game(s) with problems` : `\nAll ${ONLY ? 1 : GAMES.length} games passed.`);
process.exit(failures ? 1 : 0);
