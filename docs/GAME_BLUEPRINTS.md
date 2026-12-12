# NovaArcade — Game Design Blueprints

Twelve games, one engine contract (`src/types/game.ts`). Every game is a single
self-contained class extending `BaseGame` (`src/engine/base.ts`) — the shell
never knows which game it is running.

| # | Game | Genre | Core loop | Second chance |
|---|------|-------|-----------|---------------|
| 1 | **Neon Dash** | Arcade | One input, infinite speed ramp | Clears nearby hazards + 1.6s invulnerability |
| 2 | **Merge Blocks** | Puzzle | Chain-reaction merges, rising floor | Clears the top two rows, tiles fall into place |
| 3 | **Orbit Jump** | Timing | Sling-shot orbit capture | Re-anchors to the nearest planet |
| 4 | **Neon Breaker** | Action | Power-ups + combo scoring | +2 balls |
| 5 | **Comet Launch** | Physics | Slingshot trajectory preview | Restores the shield, clears the danger zone |
| 6 | **Fruit Slash** | Arcade | Swipe slicing, combo chains | +2 lives, removes bombs |
| 7 | **Neon Snake** | Classic | Snake with wrap-around walls | Halves the body + 4s phase mode |
| 8 | **Bubble Pop** | Puzzle | Aim, fire, match 3 | Removes the lowest three rows |
| 9 | **Water Sort** | Puzzle | Pour layers until each tube is one colour | +40 seconds |
| 10 | **Star Siege** | Shooter | Waves, boss every 4th wave, upgrade picks | Full hull, shield, clears bullets |
| 11 | **Air Hockey** | Sports | First to five against an adaptive AI | AI is pulled back to 3 |
| 12 | **Cricket Smash** | Sports | Time the bat, leave the wide balls | +2 wickets |

---

## Shared systems (all games)

- **Tap-to-start:** the game idles behind a start screen until the first touch;
  the first swipe/tap is never swallowed (it starts *and* acts).
- **Instant replay:** `restart()` is synchronous and skips the start screen —
  one tap on *Play Again* and the next run is already moving.
- **Juice:** `ParticleSystem` (`src/engine/particles.ts`) — pooled bursts,
  sparks, trails, rings, floating score popups, screen shake and flash; a
  `timeScale` slow-motion hit-stop; `Banner` for milestones.
- **Characters:** `critter.ts` renders mascots with eyes, blinks and squash &
  stretch, plus the rocket used in Orbit Jump.
- **Audio:** `audio.ts` — pure Web Audio synth. 20 SFX and a scheduled
  generative soundtrack (kick, hats, bass, arpeggio) with a per-game config.
- **Backdrop:** `backdrop.ts` — gradient sky, parallax stars, nebula glows and
  an optional synthwave grid; each game picks its palette.
- **Economy:** every run pays coins; new bests pay gems; some games drop gems
  in play via `onReward('gems', 1)`.

## 1. Neon Dash — gravity switcher (flagship)

**Loop:** a mascot sprints between two rails of a neon tunnel. Tap flips
gravity. Thread spikes, dodge hazard-striped blocks, time spinning bars and
pulsing laser fields; bank coins and gems.

**Difficulty:** `speed = base × (1 + (1 − e^(−t/50)))` with a 5% step every 100
points ("SPEED UP!"). Spawn gap tightens from 0.62s to 0.36s. The first three
hazards are single spikes so new players learn the flip safely.

**Depth:** power-ups — **shield** (absorbs one hit), **magnet** (pulls coins),
**slow-mo**. Near-misses pay a combo bonus and trigger a brief slow-motion.

## 2. Merge Blocks — falling-tile number merger

**Loop:** a numbered tile hovers above a 5×6 well. Tap a column to drop it.
Equal orthogonal neighbours fuse (2→4→…→4096); merged tiles re-check their
neighbours 120ms later, so cascades chain.

**Rules that matter:** anything stacked above a merge **falls into the gap**
(gravity), the floor rises every 7 drops with a flashing warning, and a tile
resting in the top row ends the run. **Target** tiles double each time you
reach one and pay a bonus.

## 3. Orbit Jump — orbit capture timing

**Loop:** the rocket orbits a planet; tap releases it along the tangent (shown
as a dashed aim line). Land inside the next planet's dashed capture ring to
re-orbit; the inner band is a **PERFECT** (3 points). Stars between planets pay
+5 for riskier lines.

**Onboarding:** the first missed launch is forgiven — the ship returns to
orbit with a "WAIT FOR THE AIM LINE" hint instead of ending the run.

## 4. Neon Breaker — modernized brick breaker

**Loop:** drag to move the paddle; tap launches (auto-launch after 3s). Clear
procedurally patterned walls (solid / checker / pyramid, cycling per level).

**Depth:** armoured bricks with visible cracks, four power-ups (WIDE paddle,
MULTIBALL, SLOW-MO, LASERS), a combo multiplier that resets on paddle touch,
and **fireball fever** — at combo 8 the ball pierces bricks for five seconds.
Levels open with a fly-in animation and close with a "LEVEL CLEAR!" beat.

## 5. Comet Launch — slingshot shooter

**Loop:** press and pull back to aim (live ballistic preview), release to fire.
Comets arc under gravity and ricochet once off the walls. Crack orbs before
they sink through the shield line: splitters break in two, armoured orbs take
two hits, gold orbs pay five times. Seven cracks charge a **MEGA** comet that
pierces everything.

## 6. Fruit Slash — swipe slicer

**Loop:** fruit arc up from the bottom; swipe through it. Fruits split into
flying halves with juice; three or more in one swipe is a combo. Bombs cost a
life, ice fruit slows time, gold fruit pays big.

**Pacing:** the first eight seconds are single fruit with no penalty for drops;
volleys and bomb pressure then ramp up over 80 seconds.

## 7. Neon Snake

**Loop:** classic snake with wrap-around walls. Apples grow the snake and build
a streak bonus; gold (timed), phase (pass through anything) and slow-mo
pickups appear as you grow, and rocks start landing after six apples.

## 8. Bubble Pop — bubble shooter

**Loop:** drag to aim, release to fire. Match three or more to pop; clusters
cut loose from the ceiling fall for a bonus. The ceiling creeps down every six
shots; clearing the board starts the next level with more colours.

## 9. Water Sort — logic puzzle

**Loop:** tap a source tube, then a destination, to pour matching layers.
Levels are generated by dealing four of each colour into tubes and re-rolling
solved layouts; each solved level adds colours, tubes and 35 seconds. Three
undos per level.

## 10. Star Siege — wave defender

**Loop:** drag to fly; the ship auto-fires. Five enemy archetypes (drone,
weaver, diver, tank, gunner) and a boss every fourth wave with three attack
patterns. Between waves, choose one of three upgrades (damage, fire rate,
spread, engine, hull, magnet) — a light roguelite curve. Drops: spread, rapid
fire, shield, nova bomb, heart.

## 11. Air Hockey

**Physics:** circle-circle collisions with momentum transfer from the moving
mallet, wall restitution and a puck speed cap.

**AI:** defends its goal line, steps in to strike slow pucks goalward with
human aim error, and perceives the puck through a reaction lag — so sharp
angled shots beat it. It gets a little quicker each match you win and eases off
when it leads.

## 12. Cricket Smash — timing batting

**Loop:** the bowler sends fast, medium, slower, swinging and bouncing
deliveries. Tap as the ball crosses the crease: the closer to the line, the
more runs (1, 2, 4 or 6). Straight balls must be played — a miss or a leave is
**bowled** — while wide balls are best left alone.
