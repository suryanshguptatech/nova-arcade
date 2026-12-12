# 🚀 NovaArcade

A mobile-first HTML5 arcade: **12 handcrafted Canvas games across 9 genres**
behind one pluggable engine contract. No ads, no downloads, no loading screens.

**Stack:** React 18 + Vite · TypeScript · Tailwind CSS · Zustand (persisted) ·
Web Audio API (procedural) · Canvas 2D · LocalStorage (cloud-sync-ready).

**~117KB gzipped** for the whole app — every game is drawn with code; the only
image assets are the small gameplay thumbnails on the homepage.

---

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build
npm run playtest   # drives every game with touch input and checks for errors
npm run thumbs     # re-captures homepage thumbnails from live gameplay
npm run sizes      # opens every game at 5 screen sizes and checks it starts cleanly
npm run og         # regenerates the OpenGraph image
npm run icons      # re-renders the favicon / app icons from public/favicon.svg
```

`playtest`/`thumbs` need Playwright's Chromium (`npx playwright install chromium`).

## The games

| Game | Genre | The idea |
|------|-------|----------|
| Neon Dash | Arcade | Flip gravity between two rails; coins, lasers, power-ups |
| Merge Blocks | Puzzle | Drop numbered tiles, chain merges, reach the next target |
| Orbit Jump | Timing | Sling from orbit to orbit; perfect landings pay triple |
| Neon Breaker | Action | Brick breaker with lasers, multiball and fireball fever |
| Comet Launch | Physics | Slingshot comets on ballistic arcs to crack orbs |
| Fruit Slash | Arcade | Swipe to slice, chain combos, dodge bombs |
| Neon Snake | Classic | Snake with wrap-around walls, streaks and phase mode |
| Bubble Pop | Puzzle | Aim-and-shoot match-3 with ceiling drops |
| Water Sort | Puzzle | Pour layers between tubes against the clock |
| Star Siege | Shooter | Wave defence with a boss every 4th wave and upgrade picks |
| Air Hockey | Sports | 1v1 mallet physics against an AI that adapts |
| Cricket Smash | Sports | Time the bat; leave the wide balls or get bowled |

Every game starts with a tap-to-start screen, scales its difficulty forever,
restarts in under one tap, and offers a single free second chance per run.

## Directory structure

```
nova-arcade/
├── index.html                  # SEO meta + Schema.org VideoGameSeries JSON-LD
├── public/
│   ├── og/home.png             # generated OpenGraph image
│   ├── favicon.svg + .ico + PNGs  # favicon and home-screen icons
│   └── thumbs/*.jpg            # gameplay screenshots used on the cards
├── scripts/
│   ├── playtest.mjs            # touch-driven bot playtest for all 12 games
│   └── generate-og.mjs         # zero-dependency OG image renderer
└── src/
    ├── types/game.ts           # ⭐ the pluggable engine contract
    ├── engine/
    │   ├── base.ts             # BaseGame: RAF loop, DPR, input, lifecycle
    │   ├── backdrop.ts         # shared animated backgrounds (stars, nebulae)
    │   ├── critter.ts          # mascot + rocket renderers
    │   ├── particles.ts        # pooled particles, popups, shake, flash
    │   ├── audio.ts            # Web Audio synth SFX + generative music
    │   ├── ui.ts               # tap-to-start screen, banners, pills
    │   ├── utils.ts            # easing, PRNG, colour, difficulty curves
    │   └── registry.ts         # add a game once → it appears everywhere
    ├── games/                  # the twelve titles (one file each)
    ├── store/
    │   ├── usePlayerStore.ts   # coins/gems/XP/high scores/cosmetics (persisted)
    │   └── catalog.ts          # themes & avatars
    └── components/
        ├── GameShell.tsx       # ⭐ wrapper: HUD, pause, fullscreen, second chance
        ├── GameOverPanel.tsx   # score, payout, revive, instant restart
        ├── GameCard.tsx        # homepage card with gameplay thumbnail
        ├── Icons.tsx           # vector UI icons (no emoji)
        └── Avatars.tsx         # vector mascots for the leaderboard
```

## The pluggable engine contract

Every game implements `GameEngine` (`src/types/game.ts`) and extends `BaseGame`,
which owns the RAF loop, DPR-aware sizing, pointer/keyboard plumbing and the
tap-to-start / pause / revive lifecycle. A game only implements:

```ts
reset()                    // called on init and every restart
update(dt) / render(ctx)   // frame callbacks (dt clamped, timeScale-aware)
onPointerDown/Move/Up(p)   // CSS-pixel coordinates
revive(): boolean          // optional second chance
```

Lifecycle: `init(canvas, options)` → `start()` → `pause()` / `resume()` →
`restart()` (synchronous, skips the start screen) → `destroy()`.
Callbacks: `onScore`, `onGameOver({ score, canRevive, reason, … })`,
`onLevelClear`, `onReward(kind, amount)`.

**Adding game #13:** drop a class in `src/games/`, spread its `meta` into
`GAMES` in `src/engine/registry.ts`, run `npm run thumbs`. It automatically
gets a card with a thumbnail, routing, leaderboards, coins, pause/fullscreen
and the second-chance flow.

## Economy & persistence

Every run pays coins (score/100 + a new-best bonus, minimum 5); a new personal
best pays a gem. Coins and gems buy themes (canvas accent colours) and avatars.
`mergeRemote()` in the player store is the ready-made seam for a Supabase or
Firebase sync — it merges a server snapshot without ever zeroing local
currency. Only data (never functions) is written to LocalStorage.

## Game design

See [`docs/GAME_BLUEPRINTS.md`](docs/GAME_BLUEPRINTS.md) — per-genre mechanics,
difficulty curves and the juice inventory.

## Performance & SEO

- Zero asset loading for gameplay: geometry, gradients and synthesized audio.
- Canvas sized with `devicePixelRatio` (capped at 2.5×) via `ResizeObserver`;
  every game re-lays itself out for portrait phones, landscape phones and desktop
  (bubble sizes, boards and tables are capped by height, not just width).
- `dt` is clamped to 50ms, so tab switches never explode the physics.
- Manual chunks (`react` / `state` / app) for long-term caching.
- Static meta + `VideoGameSeries` JSON-LD in `index.html`; per-game
  `VideoGame` JSON-LD plus title/description injected by `GamePage`.

## Developer signature

Built by **Suryansh Gupta** — portfolio, GitHub, LinkedIn and email live in
`src/developer.ts` and appear in three places: a styled ASCII banner in the
browser console, a fading "Created by" watermark when a game launches, and the
handcrafted footer with an "About the Dev" badge. `public/humans.txt` and the
`author` / `developer` meta tags carry the same information for crawlers.

## Verification

`npm run playtest` opens every game in a mobile-emulated Chromium and plays it
with real touch input, steering from the live engine state (it aims at the
apple, times the cricket shot, follows the ball…). It asserts that scoring
works, the run can end, the second chance and pause/resume recover, and no
console or page errors occur.
