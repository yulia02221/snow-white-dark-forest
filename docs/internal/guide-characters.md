# Characters in pixelcore — implementation guide

Frame: **480 × 270** internal. Skill: `C:\Users\Lenovo\.trae-cn\skills\pixelcore`.
Everything below is read from `references/characters.md`, `references/motion.md`, `references/framework.md` §5/§10.5 and the engine modules under `assets/engine/anim/` (`index.js`, `body.js`, `bodyplan.js`, `figure.js`, `creature.js`, `tiny.js`, `states.js`, `plan.js`, `readable.js`, `rig.js`, `cloth.js`, `gait.js`, `sheet.js`, `shadow.js`, `actors.js`, `keys.js`, `ik.js`, `spring.js`, `chain.js`) plus `core/scale.js`, `gfx/depth.js`, `phys/platformer.js`, `app/debug.js`.

All character API is re-exported from `./engine/pixelcore.js` (`export * from './anim/index.js'`), so `import { createBiped, … } from './engine/pixelcore.js'`.

---

## 1. Which constructor to use

| constructor | for | file |
|---|---|---|
| `createFigure(o)` | the base: parts in rest space → one outline, form tones, seams, patterns → rect display list. Max 31 parts. | `figure.js` |
| `createBiped(o)` | any upright two-legged body with arms: Snow White, dwarfs, guards, witch. Legs stand/walk/sit/ride/kneel/free/none; IK arms; hair, hem, folds, belt, `over` panel, face, eyes, brow. | `body.js` |
| `createQuadruped(o)` | four-legged mammal (deer, boar, wolf, mount). Modes stand/walk/sit/lie/curl/free. | `body.js` |
| `createPlan(o)` | anything else: squat hopper, stilt-legged, 6/8-legged, machine. One trunk mass + optional head + mirrored limb pairs + gait table. Max 16 limb instances. | `plan.js` |
| `createHero(o)` | `createBiped` + game states + optional cloth tail, driven by a controller anim record. Also `createHero({ rig, plan })` for any body. | `states.js` |
| `createStates(R, o)` | the biped state machine on any `createBiped` you already have. | `states.js` |
| `createBodyStates(o)` | the general state machine for any body plan (pose vectors you define). | `states.js` |
| `createStateBlend(names, {blend})` | bare cross-fade weights between named poses, with one-shots. | `states.js` |
| `bipedPlan(R, o)` / `quadrupedPlan(Q, o)` | body plans for `createHero` (the biped one adds slide/wall/swim + `act()`). | `states.js` / `bodyplan.js` |
| `createClothTail(o)` | verlet ribbon (scarf, cape, coat tail, sash) on a figure joint. | `states.js` |
| `drawTiny(b, x, y, H, C, o)` | 6–14 px figures from a few rects (crowds, far walkers). | `tiny.js` |
| `createKeyLoop` / `keyLoopAt` | a repeating action as a few keyed poses (work loops, waves, attacks). | `keys.js` |
| `createWalk` / `walkAt` | closed-form walk: foot offsets + body bob for a stride phase. | `actors.js` |
| `createCycle(n, o)` / `cycleStep` / `cycleLimb` | a phase per limb for any number of limbs. | `anim/motion.js` |

**There is no `creature` constructor.** `creature.js` exports helpers only: `createBodyFrame`, `setBodyFrame`, `bodyToWorld`, `yawFromFacing`, `facesCamera`, `createStrandBank`/`strandStep`/`strandKick`/`strandTip`, `createTentacle`/`tentacleStep`/`tentacleWave`, `taper`, `createFlock`/`flockStep`, `wingPhase`, `createTelegraph`/`telegraphStart`/`telegraphTick`. A creature is drawn by you with `r.batch` primitives in a yawed body frame (characters.md §9).

---

## 2. Sizes vs the frame

`core/scale.js`: `unitOf(w,h)` = `min(w,h)/360`. At 480×270 that is **k = 0.75**. `scaleOf(src)` returns `S` with `S.k`, `S.px(n, min=1) = max(min, round(n·k))`, `S.len(n) = n·k` (unrounded, for px/s), `S.count(n)` (area-scaled), `S.fx/S.fy` (frame fractions), `S.w/S.h/S.area`. **Call `setFrame(480, 270)` first** in a module that builds kits at top level, or the ambient frame answers 640 × 360 and warns once.

What scales: only kit **defaults**. An option you pass is always px of your own frame. Line weights, eyes, dither cells never scale.

`readable.js`:
- `FIGURE_MIN_H = { hero: 24, actor: 14, subject: 40, crowd: 10, tiny: 6, closeup: 80 }` — px at 640 × 360. **× 0.75 at 480 × 270** (hero: `round(24 · max(scale, 16/24))` = **18 px**; actor 11; subject 30; crowd 8; tiny 5; closeup 60). Pass `figureCheck(fig, { role, scale: 0.75 })` — `scale` defaults to 1, so without it a 24 px hero is demanded.
- `FACE_MIN_H = 24` — **fixed, not scaled**. Below 24 px drawn height no check asks for a face; `createBiped` only draws the eye-white at `H >= FACE_MIN_H` and the mouth at `H >= 26`. The reference says a figure of 20–23 px is better drawn AT 24 than failed for a face it cannot hold. **So: draw the heroine and the runner at H = 24, not 18.**
- Other thresholds in `createBiped`: nose bump only `H >= 20 && front < 0.8`; eye is 1×2 px at `H >= 22`, 1×1 below.

characters.md §1 size table (at 360 px; × 0.75 here): game hero **24–32 px** (18–24 here), secondary actor 14–40 (11–30), big creature / boss 60–180 (45–135), crowd 10–16 (8–12), ambient life 2–8 (2–6), character sheet 80–180 (60–135). Detail table by H: ≤ 12 px → `drawTiny`; 12–24 → 2–3 materials, 3–4 steps, 6–12 colours, 4–8 parts, one eye px; 24–48 → 2–5 materials, 4–5 steps, 9–20 colours, 8–14 parts, eye 1×2 + nose/brow, 2–4 lagging things; 48–100 → 5–7 steps, 14–36 colours, 12–25 parts, eye with a highlight px, 4+ laggers; ≥ 100 → `createFigure` masses + batch primitives on top.

---

## 3. `createBiped(o)` — full option list

```js
const R = createBiped({
  H,            // standing height px. default max(6, round(30·unitOf())) → 23 at 480×270. PASS IT.
  skin,         // ArrayLike ramp dark→light, 4–6 steps (0xRRGGBB)   [required]
  top,          // upper garment + sleeves ramp                        [required]
  legs,         // trousers/skirt/bare legs ramp (default: top)
  shoes,        // default: legs, one step darker (dim 1/2)
  hair,         // hair ramp; omit for bald or a hat drawn in `add`
  over,         // front panel over the top: apron, vest, tabard, bib
  outline,      // 1 px silhouette colour (also the eye)               [required]
  head,         // head height / H. default 0.3 (adult 0.2–0.24, small/cute 0.3–0.36)
  build,        // shoulder + hip width ×. default 1 (0.8 slight … 1.3 broad)
  hem,          // where the top ends, share of H. default 0.36 (0.42 jacket, 0.3 tunic, 0.05 robe)
  sleeve,       // 'long' (default) | 'short' (forearm in skin)
  hairLen,      // hair below the jaw at the back, share of H. default 0 (cap of hair); 0.1–0.3 falls down the back
  belt,         // dark band at the waist. default false
  folds,        // crease lines on the top, 0–4. default 2
  overSpan,     // [top, bottom] of `over`, share of H. default [0.6, hem − 0.05]
  light,        // direction TO the key, screen space. default [−0.6, −0.8]
  z,            // depth. default Z.HERO (0.36); other actors Z.ACTOR (0.38)
  below,        // px of grid room under the root for 'ride' legs. default ceil(0.45·H)
  shadow,       // contact shadow in draw. default true (off for 'ride')
  name,         // actor box name reported in draw (and the round's lit check). default none
  parts,        // Record<string, FigurePart & { layer?: 'back'|'body'|'head'|'front' }>  (default layer 'front')
  add,          // (fig, J, layer) => void   draws the extra parts
  drawHead,     // (fig, J) => void   replaces head, nose and hair; draw round J.headU/headV/headR; parts with layer 'head'
  eyes,         // draw the eyes. default true; false when drawHead draws its own
  brow,         // 0xRRGGBB: a 2×1 px brow over each eye, one row clear of it (use HAIR[0] or the outline)
  face,         // true | { lift, eye, white, mouth }  a face that reads at 26–32 px (see §5)
});
```

Returns `{ pose, J, fig, part, build, draw, at, bounds, eye, eyeFar, H, styles: { fig, eye }, dims, faceMarks }`.
`dims` (frozen) = `{ H, la, ll, hipV, shV, shNear, shFar, sw, hw, headR, shoe }` — rest px; `la`/`ll` are the arm and leg bone lengths.

**Pose fields** (`R.pose`, mutate in place, nothing allocated per frame; then `R.build()`):

| field | type / values |
|---|---|
| `legs` | `'stand' \| 'walk' \| 'sit' \| 'ride' \| 'kneel' \| 'free' \| 'none'` |
| `feet` | `Float64Array[4]` = `[nearU, nearV, farU, farV]` rest-space targets; v = sole height above ground; NaN = the leg mode places the foot |
| `stride` | walk phase 0..1 (`stridePhase`, `loopPath().phase`, `cycle(t,T,n)`) |
| `halfStride` | px, default `0.18 H` |
| `seat` | hip height for `'sit'` (default `0.26 H`) and `'ride'` (default 0: the root is the saddle) |
| `bow` | upper-body bend forward at the hips, rad (bench work 0.15–0.45) |
| `lean` | shear of the whole figure (speed) |
| `turn` | signed facing width, −1 left … 1 right |
| `yaw` | **a view instead of turn**, rad; NaN = use `turn` |
| `dx` | sub-pixel x (`x − Math.round(x)`) |
| `sy` | squash · `bob` px up of everything above the hips · `breath` px up of shoulders and head (±0.5) |
| `hands` | `Float64Array[4]` = `[nearU, nearV, farU, farV]` rest-space targets; NaN = hang (and swing with the stride while walking) |
| `look` | px the head and eye shift forward (−1..1) · `nod` rad (+ = chin down) |
| `blink` | 1 = eyes shut (sleep: keep at 1) · `swing` arm swing amplitude while walking, rad (0.4) |
| `crouch` | px the hips drop · `toe` 0..1 toes point down · `air` px the root is above the ground (the contact shadow stays on the ground) |

`R.J` after `build()` (rest space, index 0 near / 1 far): `H, headU, headV, headR, neckU, neckV, hipU, hipV, chestU, chestV, bow, sz, hz`, and `Float64Array(2)` `shU, shV, elU, elV, handU, handV, footU, footV`. `R.at(u, v, out)` → root-relative px (add the drawn root). `R.bounds(x, y)` → `[x, y, w, h]` world px.

---

## 4. `createQuadruped`, `createPlan`, `createFigure`

**`createQuadruped({ L=24, coat, belly=coat, dark=coat, outline, legs=0.42, girth=0.42, headSize=0.17, neck=0.18, snout=0.9, ears='up'|'flop'|'round'|'none', earLen=0.9, tailLen=0.45, tailW=0.05, light, z=Z.ACTOR, shadow=true, name, parts, add })`.** `L` = body length chest→rump; the top of the back stands ≈ 0.8 L (`J.backV`). Pose: `mode` `'stand'|'walk'|'sit'|'lie'|'curl'|'free'`, `stride`, `halfStride` (`0.13 L`), `breath`, `ear` (0..1), `tail` (−1..1), `head` (−1..1), `look`, `blink`, `turn`, `yaw`, `dx`, `sy`, and for `'free'`: `feet` `Float64Array(8)` (u,v per leg: front near, front far, rear near, rear far), `pitch` rad, `lift` px. Returns `{ pose, J, fig, part, build, draw, at, bounds, eye, eyeFar, L, styles }`. `J`: `L, bodyU, bodyV, headU, headV, headR, tailU, tailV, backV`. Keep `L ≥ 16`.

**`createPlan({ outline, body, head, eyes, limbs, gait, trim, light, z=Z.ACTOR, name, shadow, size, parts, add })`.**
- `body: { ramp, v, ru, rv, across=1.2, tilt, finish, base, pattern }` — `v` px up, `ru` half depth (u), `rv` half height, `across` = width/depth (1.3–1.5 squat, 0.6 keel).
- `head: { ramp, u, v, ru, rv, across=1, neck, snout: { len, r, drop, ramp }, tilt, finish, base, pattern }` — from the body centre; `neck` a capsule radius.
- `eyes: { u, v, spread=0, w=1, h=2, color=outline, emis, emisGI=0, glint }` — from the head centre; `spread 0` = one centre eye; `emis` glows, `emisGI` default 0 lights nothing.
- `limbs[]: { kind: 'leg'|'arm', at: [u,v,z], len: [l1,l2], bend: +1|−1, r: [r0,r1,r2], ramp, pair=true, foot: [len,r], footRamp, hand, splay, home, extend, caps, finish, pattern }`. Instances run near, far, near, far … in GAITS order. `'arm'` reaches `pose.hands` (2 numbers per arm instance, NaN hangs and swings).
- `gait: { table=GAITS.biped, stance=0.62, halfStride=3·k, lift, bob, hop=false }`.
- `GAITS = { biped [0,.5], hop [0,0], walk [0,.5,.75,.25], trot [0,.5,.5,0], gallop [0,.1,.6,.5], bound [0,0,.5,.5], tripod [0,.5,.5,0,0,.5], ripple, tetrapod }`.
- Pose: `mode` `'stand'|'walk'|'crouch'`, `stride`, `halfStride`, `yaw`/`turn`, `breath`, `bob`, `crouch` (0..1, body drops 30 % of its height), `look`, `nod`, `blink`, `hands`, `lean`, `dx`, `sy`.
- `J`: `n, bodyU, bodyV, headU, headV`, per instance `hipU/V/Z, jointU/V, tipU/V/Z`, `spec`.
- Extras: `telescope(fig, u0,v0,z0, u1,v1,z1, n, r0, r1, part, collar?)`, `reachLengths(l1, l2, extend, dist, out)`.

**`createFigure({ size: [w,h], parts, outline, light=[−0.6,−0.8], selout, root, maxRects, march=24 })`** — `size` ≥ figure box + 8 each way; `root` = grid cell of rest (0,0) (default centre column, 3 cells above the bottom); `G.list.dropped > 0` = raise `maxRects`.
Part options: `ramp` (2–8 colours; throw at 1–12), `dim` 1–2, `flat`, `seam: false`, `join: '<earlier part>'`, `base`, `finish: 'matte'|'metal'|'gloss'`, `pattern(u, v) → steps`.
Pose frame `begin({ sy, sx, shear, rot, turn, dx, dy, yaw })`.
Shape calls: `capsule(u0,v0,u1,v1,r0,r1,part)`, `ellipse(u,v,ru,rv,part,tilt?)`, `poly(us,vs,n,part)` (≤ 32 pts), `line(u0,v0,u1,v1,part,onlyEmpty?)`, `limb(u0,v0,tu,tv,l1,l2,bend,r0,r1,r2,part)` (IK; `fig.joint` = joint + tip), `capsuleZ`, `limbZ`, `reframe(p)`, `z(across)`, `solid(k)` (0..4; begin resets it), `light(x,y)`, `bounds(x,y,out)`, `at(u,v,out)`, `toRest(x,y,out)`, `finish()`, `draw(batch,x,y)`, `stats()`.
Read-only: `part`, `colors`, `G`, `facing`, `turn`, `rot`, `front` (= sin yaw), `depth(u,z) = u·front + z·|turn|`.

---

## 5. VIEWS — the critical part

**Views are yaw angles about the vertical axis. There is no top-down / overhead view.** `VIEWS` (sheet.js):

```js
VIEWS = { front: π/2, threeQuarter: π/4, side: 0, threeQuarterBack: −π/4, back: −π/2,
          sideLeft: π, threeQuarterLeft: 3π/4, threeQuarterBackLeft: −3π/4 }
```

Set `R.pose.yaw = VIEWS.x` on `createBiped` / `createQuadruped` / `createPlan`, or `fig.begin({ yaw })` on a raw figure. **`yaw` wins over `turn`; set `yaw: NaN` to go back to `turn`.** `turn` alone is only a signed width (cos yaw) on the front half — it never shows a back. `turnaroundView(i, n, out)` gives the standard sets (n = 1, 2, 3, 4, 5, 8; `out.yaw`, `out.label`); `turnaround(i, n)` is a width sweep only.

What each view does in `createBiped`: front = two eyes, near arm on the far side, `over` panel and face visible; back (`front < −0.25`) = no face, hair covers the head, no `over`, nose hidden; eyes show while `fig.depth(hu·0.6, ±ez) > 0.05·hu`, the far eye only while `front > 0.2`. Paired parts separate laterally by `z · sin(yaw)`; masses keep width via `solid(k)` (torso `1.15·build`, head `0.95`).

### Top-down 3/4 with 4 or 8 directions

The engine has no overhead projection, so a "top-down 3/4 RPG" look is built from these yaws: **the character stays an upright standing figure; the camera angle is implied by the yaw, not by foreshortening the body.** Map screen directions to yaw yourself:

```js
const DIR4 = { down: VIEWS.front, up: VIEWS.back, right: VIEWS.side, left: VIEWS.sideLeft };
const DIR8 = { down: VIEWS.front, downRight: VIEWS.threeQuarter, right: VIEWS.side,
               upRight: VIEWS.threeQuarterBack, up: VIEWS.back, upLeft: VIEWS.threeQuarterBackLeft,
               left: VIEWS.sideLeft, downLeft: VIEWS.threeQuarterLeft };
```

Limitations you must design around:
1. **At `yaw = ±π/2` (front/back) `turn = cos(yaw) = 0`, so the walk stride along u collapses on screen**: a walk toward/away from the camera shows only foot lift, no lateral step. Only the 3/4 and side views show a stride.
2. **`createStates` / `createHero` own `pose.yaw`.** `createStates.apply()` calls `viewOf()`, which sets `p.yaw = NaN; p.turn = f` from the anim record's `facing`, and only writes a real yaw for `climb` (the back view). So `createHero` **cannot** produce a 4/8-direction top-down character. Use `createBiped` directly for top-down (drive `pose.yaw`, `pose.legs`, `pose.stride`, `pose.halfStride`, `pose.turn`), or call `hero.update()` and then overwrite `hero.R.pose.yaw` and call `hero.R.build()` again before `hero.draw()` (two builds per tick).
3. **`facing` in the anim record is −1 | 1 only.** There is no 4-dir or angle field. Derive direction from `vx`/`vy` in your own controller.
4. Depth sorting on a top-down floor is yours: pass a depth per draw call, `R.draw(r, x, y, z)` (a figure circling a post: `Z.PROP ± 0.01`), or `room.rowZ(feetY)` / `room.rowK(feetY)` on a receding floor (`scenes.md` §8.27). `Z = { HERO: 0.36, ACTOR: 0.38, SURFACE: 0.42, PROP: 0.46, WALL: 0.56 }`; `behind = WALL + 0.02`. `world/lanes.js` (`createLane`, `laneAt`, `laneWalk`) is for actors crossing depth planes, not for a top-down grid.

### The anim record

`StateInput` (what `createStates.update(dt, a)` reads): `{ grounded: boolean, vx: number, vy: number (+y down), facing: −1|1, state?: string, y?: number }`. `'climb'` turns the back to the camera; `'slide'` holds a crouch; `y` (feet) lets the anticipation crouch be drawn on the launch floor (`S.dy`).

`createHero.update(dt, a, windFn?)` needs `{ x, y (feet), vx, vy, facing, grounded, state }`. `createPlatformer`'s `hero.anim` (`PlatformerAnim`) fits as it is and carries more: `state: 'idle'|'run'|'jump'|'fall'|'climb'|'slide'|'wall'|'swim'`, `x` (body centre), `y` (body bottom = feet), `vx`, `vy`, `facing`, `grounded`, `inWater`, `waterDepth`, `slope`, `landTick`, `jumpTick`, `fall`, `tick`.

---

## 6. Animation: cycles, states, timing

**Built-in biped states** (`POSE_STATES`, read `hero.states.state`): `idle` (breath, blink), `run` (distance-driven, flight phase, heel kick, pumping bent arms, lean), `anticipate` (crouch drawn ON the launch floor; `S.dy` keeps the root there and eases to 0 over `release` ticks), `rise`, `apex`, `fall` (one air pose eased by `vy`), `land` (squash scaled by fall speed), `climb` (back to the camera, hands/feet alternating, driven by distance climbed). Blending: a transition restarts when the blend group changes; rise/apex/fall are one group. `S.pose('apex', 0)` holds one pose for a sheet.

`StatesOptions`: `runSpeed` (px/s, default `100·unitOf()` = 75 here), `moveMin` (default `8·unitOf()` = 6), `half` 0.26, `stance` 0.4, `lift` 0.2, `kick` 0.7, `anticipate` 3 ticks, `release` = anticipate+1, `land` 9 ticks, `hardVy` 420, `apex` 90, `climbStep` 0.5 H, `blend` 4 ticks, `breath` 3.2 s, `blinkEvery` 211 ticks (0 = never), `squash` 1.

`createStates` returns `S` with `state`, `dy`, `phase` (run stride 0..1, footfalls at 0 and 0.5), `ticks`, `turn`, `vec`, `reset(facing)`, `update(dt, a)`, `pose(name, k, facing)`, `poseVec(out, st, k, amt)`, `poseAt`, `pk`, `writeVec(vec, q)`.

**The general machine** `createBodyStates({ poses, size, stride, climbStep, swimStroke, speed, moveMin, apex, hardVy, land, blend, unit })`: states `BODY_STATES = idle, travel, air, land, slide, wall, climb, sit, swim` + any names of your own for `S.act(name, dur, {air})`. Fallbacks: `wall→air, slide→land, swim→travel, climb/sit/land/air/travel→idle`. `poses: { state: (pose: Float64Array, S) => void }` writes a pose vector of `size` numbers. Typed slots `BS = { PHASE:0, CLIMB:1, AIRK:2, LANDK:3, SPEEDK:4, TIME:5, SWIM:9, K:10, STRIDE:11, TURN:12 }`. `stride` may be `[slow, fast]`. Gives `S.vec, S.state, S.phase, S.climbPhase, S.swimPhase, S.airK, S.landK, S.speedK, S.k, S.time, S.turn, S.act, S.reset, S.pose(name, q)`.

**Custom poses on the biped**: `bipedPlan(R, { …StatesOptions, poses })` — the 16-number vector is `[nearFootU, nearFootV, farFootU, farFootV, nearHandU, nearHandV, farHandU, farHandV, crouch, bow, lean, sy, bob, nod, toe, view]`; start from another pose by calling `plan.poses.idle(vec, S)` first, then `hero.act('name', dur)`. That is the supported route to attack / cast / hurt as one-shots over the standing state. Without `machine: 'body'`, `hero.act` throws.

**No built-in states exist for: attack, hurt, sleep, cast, wave.** Closest alternatives: `createKeyLoop` on `pose.hands`/`bow` (§0.1 of characters.md) for a repeating action; `pose.blink = 1; pose.nod = 0.35; pose.breath = loopSway(t, 8, 2)` for sleep; `legs: 'sit'` with `seat` for seated; a `createBodyStates` pose + `S.act` for attack/hurt/cast.

**Timing/phase**: cycles are advanced by **distance** (`stridePhase(phase, movedPx, cycleLen, signed?)`, `noSlideCycle(halfStride, stance) = 2·halfStride/stance`) so feet never slide; `cycle(t, T, n)`, `loopSway/loopBump/loopBlink` are pure functions of time. Characters.md §5 numbers: half stride walk 0.17–0.2 H, run 0.3 H; walk speed 0.9–1.6 H/s, run ≈ 6.7 H/s; stance walk 0.6–0.72, run 0.35–0.5; walk bob 1 px at H ≤ 30; foot lift 5–7 % H walk, 12–20 % H run; arm swing ±0.3–0.45 rad; lean 0.05–0.12 walk, 0.12–0.17 run; idle breath 1 px every 2.4–4 s. §12 timing at 60 Hz: turn 7 ticks, blink 6 ticks every 180–360, strike 2 wind-up / 4 active / ~10 recovery, hit flash 2+2, hit-stop 6/12/20, telegraph ≥ 18 ticks. §13 no-pop bands: body width ≤ 4 px/tick, height ≤ 3, eye ≤ 4, prop ≤ 5 px, planted foot 0 px slide, idle never still > 20 ticks.

---

## 7. Drawing, depth, shadows, faces, cloth, extra parts, lighting

**`R.draw(r, x, y, z?)`** (biped/quadruped/plan) does four things: draws the display list with `S_FIG = liveStyle({ z, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' })`, draws the eye/face marks at `z − 0.004`, calls `contactShadow(r.fx, rx, ry, H·0.5, z + 0.004, air)` (skipped for `'ride'` and when `r.fx` is missing), and `actorBoxFrom(name, fig, rx, ry, r.time)` when `name` is set. `z` per call moves both styles and the shadow. The root is rounded once (`Math.round(x)`, `Math.round(y)`) so nothing jitters.

**z vs the baked world**: `r.batch` primitives are opaque G-buffer primitives sorted by z against the baked layers; `r.fx` is blended after lighting. Styles are sticky per field — build every style with all six fields. Figures are `occ: 0` (they must not block point lights); give them soft shadows instead:
- `contactShadow(fx, x, groundY, w, z, lift = 0, alpha = 0.5, steps = 3, color = 0)` — nested ellipses, w ≈ 0.5 H for a biped.
- `wallShadow(fx, fig, x, y, lx, ly, z, depth = 0.6, alpha = 0.55, reach = 160·k, color = 0)` — silhouette projected from a near point light; `z = Z.WALL − 0.004`.
- `floorShadow(fx, x, groundY, w, H, lx, ly, z, alpha = 0.45, reach = 200·k, maxLen = 3, color = 0)` — cast along a side-view floor.
Shadows below ~0.35 alpha are swallowed by the palette snap.

**Eyes / face at small heights** (body.js): the plain eye is `1 × eh` px in `outline` (`eh = H >= 22 ? 2 : 1`), each eye shown while its spot faces the camera; `blink` moves it to the bottom row. `brow: HAIR[0]` adds a 2×1 mark one row clear above. `face: true | { lift = 1, eye = outline, white = skin's lightest step (false = none), mouth = skin's 2nd-darkest (false = none) }` adds a lighter `face` patch under a shallower hair cap, the 1 px white beside the pupil (**only when `H >= FACE_MIN_H`**) and a 1 px mouth (**only when `H >= 26`**); `R.faceMarks` lists them for `figureCheck({ marks })`. Below 30 px: one eye px, nose only as a silhouette bump, **no mouth**. Hands are skin ellipses ≥ 3 px across against a sleeve 2+ steps away in value.

**Cloth.** `createHero({ cloth })` / `createClothTail(o)`: `joint: 'neck'|'head'|'chest'|'hip'|'shoulder'|'hand'|'body'|'back'|'tail'|fn` (default `'neck'`), `side` 0 near / 1 far, `du`, `dv` (default −0.06 H back, −1 down), `n` 9, `seg` 2.5·k, `w0` 5·k / `w1` 3·k (a cape 9 / 12), `gravity` 60·k (coat tail 220), `drag` 3, `wind` 4, `breeze` 40·k, `carry` 0.9, `rise` 26·k, `flutter` 14·k, `twist` 1, `min` 0.8, `z` (`Z.HERO + 0.004` behind; −0.004 in front), `knot` true, `knotZ`, `ramp` | `color` + `against` (→ `contrastRamp(color, against, steps = 4, min = 0.25)`). API: `tail.reset(x,y,facing)`, `tail.shift(dx,dy)`, `tail.kick(ticks)`, `tail.update(dt, ax, ay, vx, vy, facing, windFn)`, `tail.follow(R, x, y, dt, vx, vy, windFn)`, `tail.draw(r, zAt?)` **before** `R.draw`, `tail.drawFront(r, zAt?)` **after**. `createHero.draw` does both, and kicks the cloth on touchdown. For a long coat / cape / robe that hangs from the shoulders use wave cloth panels: `createWaveCloth({ cols, rows, w, h, pin: 'left'|'top' })` + `waveClothAt(C, cyc, { amp, waves, diag, sag, ripple, flutter, belly, swing, swingPhase })` + `waveClothDraw(b, C, x, y, ramp, { dir, light, base, contrast, edge, pattern })`; sash tails / streamers: `waveStrip(...)` + `ribbonDraw(b, xs, ys, n, w0, w1, ramp, { twist, min, cyc })`.

**Attaching extra painted parts** (hats, beards, lanterns, weapons, packs, capes): declare them in `parts: { name: { ramp, layer } }` and draw them in `add(fig, J, layer)`, which is called four times per `build()` in draw order `'back'` (behind the far arm), `'body'` (over the torso), `'head'` (hats, hoods, ears, horns), `'front'` (near hand: tools, cups, reins). Layers are inserted into the figure's part table at that point, so the order is the layering. Inside `add`, use `fig.capsule/ellipse/poly/line/limb`, `fig.z(±w)` before each side's shape and `fig.z(0)` after (z stays set!), `fig.solid(k)` before a mass, and gate on the view: `if (fig.front > −0.2)` for a face-only part, `layer !== (fig.front < −0.2 ? 'front' : 'back')` for a pack seen from behind. A held tool runs from `J.handU[0]/handV[0]` along the forearm (`J.elU[0]/elV[0]`); a rigid tool is aimed from the hand with a fixed angle. `drawHead(fig, J)` replaces the whole head, nose and hair (animal head, helmet, mask) — then set `eyes: false` if it draws its own. For a lantern, add a `kind: 'spark'` light through `r.addLight` at `R.at(handU, handV, out)` + root, driven by `createLightFollower` (rise 0.03 / fall 0.02 per tick, position eased 0.3) so a blink never strobes the room.

**Lighting.** A figure's display list is drawn `occ: 0, emis: 0, shade: 'flat'`: **no normals, no engine form shading.** Its form comes from `createFigure`'s baked albedo tones, aimed by `light: [x, y]` (direction TO the key, screen space, default `[−0.6, −0.8]`), and re-aimed per frame with `R.fig.light(lampX − x, lampY − headY)` **before `R.build()`** for a figure beside a fire or lamp. The engine's lights, fog and shadows still act on the flat-shaded rects. To get engine-lit round forms on a big figure, put plates, rivets, sheens and flecks on top as `r.batch` primitives in the same root with `outline` + `shade: 'round'` (or `'bevel'`). Emissive accents: one per creature, unlit and opaque through `r.fx` (`blend: 'alpha', lit: false, gain: 1.18–1.2`, z just in front of the body), with a batch rect of LOW `emis` (7–40) under it for a 1 px bloom ring.

---

## 8. Creatures

**A large dragon (boss, 60–180 px at 360 → 45–135 px here).** Two supported routes, both from the files:
1. **`createPlan` body + wing rig.** A dragon is not a person or a four-legged *mammal* plan, so `createPlan` is the right base: one trunk ellipsoid (`body: { ramp, v, ru, rv, across }`), a `head` with `neck` radius and `snout: { len, r, drop, ramp }`, `eyes: { u, v, spread, w, h, color, emis, glint }`, and limb pairs (`kind: 'leg'`, `at: [u, v, z]`, `len`, `bend`, `r`, `foot: [len, r]`, `footRamp`, `splay`, `home`) with `gait: { table: GAITS.walk, stance, halfStride, lift, bob }`. Tail, horns, spines and wings go in `parts` + `add` (`'back'` layer for the far wing, `'head'` for horns, `'body'` for spines). Wings: `createWing({ arm, hand, chord, primaries: 0, primLen, lean: −0.45 near / +0.25 far, sweep, lagHand, lagTip, scallops })` — **`primaries: 0` is the membrane wing (bat, dragon, insect: the patch reaches the hand tip, scalloped)**; then `flapAt(FL, phase, up = 1.05, down = −0.95, downShare = 0.45)` and `wingPose(W, su, sv, elev, vel, open, fan)` and `wingToFigure(fig, W, primPart, wingPart, r = 1.2)` inside `fig.begin … fig.finish`. Flap rate 3–5 Hz cruising, 5–7 Hz take-off. Sizes from body length B: arm ≈ hand ≈ 0.25–0.35 B, primLen 0.3–0.45 B, chord 0.2–0.3 B. At ≥ 60 px: grid `size` ≥ box + 8, `march` ≈ half the thickest part; plates/rivets on top as batch primitives; cost ~0.15 ms at 56 px, ~0.6 ms at 104 px per tick.
2. **Batch primitives in a yawed body frame** (characters.md §9): `createBodyFrame`, `setBodyFrame(F, x0, y0, yaw, pitch)`, `bodyToWorld(F, x, y, z, out)` (`out[2]` = depth toward the camera), `yawFromFacing(faceS)`, `createGait(n, { stepDist, stepTime, lift, lookahead })` + `gaitSetHome`/`gaitPlace`/`gaitUpdate`/`gaitSupport`, `solveTwoBone(J, hipX, hipY, footX, footY, l1, l2, bend)`, `createChain` for the tail, `createStrandBank` for the mane. Draw order: far legs (z + 0.006, one step darker) → body (`outline` + `shade: 'round'`) → head → near legs (z − 0.006). This is the route for a boss that turns through a real front view.

`createQuadruped` + `quadrupedPlan(Q, { speed, walk, run, wallAt, poses })` gives idle / travel (walk→gallop by speed) / air / land / slide / wall / climb / swim / sit through `createHero({ rig: Q, plan })` — a wyvern-like four-legged flyer is that plus wings in `add`.

**Small monsters / critters.**
- **`drawTiny(b, x, y, H, C, o)`** — `H` clamped to 6..14; `C = { skin, hair, top, legs, topLit?, arm?, carry? }`; `o = { phase?, facing?, walk?, light? }` (`phase` 0..1 → 4 frames per cycle; `walk` 0 standing … 1 walking, default 1 when a phase is given; `light` −1 left / 1 right). You set the batch style yourself (`makeStyle({ z, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' })`). Values do the work: hair darker than skin, top one value apart from legs, `topLit` one step up. 6–8 px reads as "a person" only by its walk and a head row; 10–14 px carries hair, a top and a carried thing.
- **`createQuadruped` at `L: 20, legs: 0.34, snout: 0.35, headSize: 0.2, tailLen: 0.6, ears: 'up'`** for a small monster; keep `L ≥ 16`.
- **`createPlan` with `gait: { table: GAITS.hop, hop: true }`** for a hopper; `GAITS.tripod` / `tetrapod` for six/eight legs.
- **`live/critters.js` `createCritters({ spots | x, y, count, spacing, preset: 'birds'|'bats'|'fish'|'insects', colors, scare, back })`** is ambient life that perches, flees a body or impact, and returns — not a monster.
- Below 4 px wings: `wingPhase(tick, 3, offset)` two-pose toggle at 10 Hz; 3–14 px flyers: `wingToBatch(r.batch, W, x, y, facing, wingColour, featherColour)`.

---

## 9. What makes a figure read at 1× and 4×

From characters.md §0.6, §1, §2, §5:

- **Size first.** Hero 24–32 px at 360 (18–24 here), but see `FACE_MIN_H`. Head ≥ 7–8 px wide and tall at H ≥ 24; head share ≥ 0.22 between 20 and 40 px (≥ 0.30 for a small/cute figure). Head under 7×7 px cannot carry a face.
- **Value plan.** Neighbouring parts alternate: hair dark / skin light / top mid / legs dark, each 2+ steps from its neighbour. The whole figure's mean value sits ≥ 0.10 off the wall behind it — darker on a lit wall, lighter or rim-lit on a dark one. Hair 2+ steps darker than skin; a head mostly covered in hair reads as the back of a head.
- **Silhouette.** Draw people in 3/4, not strict profile (a torso is 0.25–0.3 H wide, not 0.15 H). Arms and legs must show OUTSIDE the body on at least one side; keep hands away from the torso in work poses. One 1 px dark outline around the union (createFigure does it; world art has none); above 32 px the lit side turns to the part's darkest step (selective outline).
- **Detail by height.** No part a single flat tone over 12+ px at H ≥ 24; ≥ 4 tones on the busiest part at H ≥ 24. A 28 px hero still has 4–5 tones per part, a head ≥ 30 % of H and 2–3 things that lag the body.
- **Under a strong coloured key** (fire, lamp, night): put the top OFF the key's hue and two steps under the skin; hair two steps under the skin; aim the form tones at the light (`R.fig.light`); keep the eye in the outline colour and add `brow`.
- **Tests** (§2): black fill (`drawDisplayList(b, fig.G.list, x, y, BLACK)`, `BLACK = fig.colors.map(() => 0)`) — kind, facing and action must read from the shape alone; limbs test mid-stride; `fig.stats()` against the §1 row; value separation ≥ 0.10; 4× crop of 8 frames; the full frame at 1× then 0.5×.

**Model sheet / turnaround workflow** (§19): `createPoseSheet({ cols, rows, view: [w,h], pad, label, floor })` + `createSheetCell()` + `sheetCell(S, i, C)` → `C.x` (root column), `C.floor`, `C.lx/C.ly`. Top row: `turnaroundView(C.col, S.cols, V)` → `p.yaw = V.yaw; p.mode = 'stand'; p.stride = 0`. Bottom row: `p.yaw = NaN; p.turn = 1; p.mode = 'walk'; p.stride = C.col / S.cols`. Then `R.build(); R.draw(r, C.x, C.floor)`. Labels with `uiText` in `drawUi`. Light it with `sheetEnv({ key: [−0.55, −0.83], ambient: 0.34, intensity: 0.75, warm: 0.3 })` passed to `renderer.setEnvironment({ palette, ...SHEET_ENV })` (no fog, no point lights, sun depth/cast shadows off). Check each view with `figureCheck(R.fig, { role: 'closeup' })` after its `build()`. Sheet figures stand ≥ 80 px where the cells allow, never under 40.

---

## 10. Verification

The scene must expose `boxes()` (and optionally `inspect(app)`); a rig with `name` reports itself through `actorBoxFrom` in `R.draw`, and `boxes() { return actorBoxes(); }` hands them to the page contract.

```js
boxes() { return [{ name: 'hero', role: 'hero', state: hero.states.state, ...boxOf(hero) }]; }
```

`__px.boxes()` returns `[{ name, x, y, w, h, vx, vy, role?, state? }]` (world px + view px). `__px.figures()` returns `checkActorsLit` rows for every actor reported with `actorBoxFrom` this frame: `{ name, ok, problems, edge, sep, range, faceMark, faceSep, parts: { head, body, legs: { px, contrast } } }`, or `null`.

Commands (run from the project dir; `$S` = `C:\Users\Lenovo\.trae-cn\skills\pixelcore`; `serve.mjs` starts automatically):

```powershell
node $S/scripts/shot.mjs index.html --out shots/hero.png --box hero
node $S/scripts/shot.mjs index.html --out shots/hero.png --at idle=10 --at run=40 --at jump=70 --box hero --json
node $S/scripts/shot.mjs index.html --out shots/frame.png --scale 4
node $S/scripts/round.mjs index.html --box hero
node $S/scripts/record.mjs index.html --out shots/chk.mp4 --seconds 6 --game --input steps.json
node $S/scripts/record.mjs index.html --out shots/chk.mp4 --seconds 4 --frames shots/frames --motion
node $S/scripts/refkit.mjs crop shots/frames/f0001.png out.png --scale 4
```

What the checks demand:
- `figureCheck(fig, { role, bg, scale, marks, head, skin, hair, minH })` on **albedo**: height ≥ role minimum, head ≥ 7×7, head share ≥ 0.22 (20–40 px), ≥ 4 tones at H ≥ 24, no 12+ px flat part, `sep` ≥ 0.10 from `bg`. With `marks: R.faceMarks` it also runs the face test.
- `figureCheckLit(img, box, { mask, face, ring, role, features, headShare, minMark, parts, minPart })` on the **lit frame**: `edge` ≥ 0.55, `sep` ≥ 0.05 (or `edge` ≥ 0.75), `range` ≥ 0.1, `faceMark` ≥ max(0.15, 0.5 × face luma), `faceSep` ≥ 0.1. `role: 'hero'` (or `features: true`) turns the face test on without a mask.
- `checkActorsLit(img, { camX, camY, names, roles, parts })` — pass the camera **unrounded** (a rounded camera puts the mask 1 px off).
- Per part, per state over a clip: a part counts as lost in a sample under 0.12 colour distance (`colorDistance`) or with under half its px showing; the row opens when that is over a third of a state's samples. `partGroups(fig)` groups by name word (`PART_GROUPS.head` / `.legs`); pass `parts: { cape: ['cape'] }` for your own.
- `ribbonCheckLit(img, xs, ys, n, { ox, oy, w, from, min: 0.12, share: 0.6 })` for a cloth tail; `figureCover` + `occlusionOverClip` / `createOcclusionMeter` for a hero hidden behind nearer layers.
- No-pop bands can be measured in Node with no browser (characters.md §13 `bands.mjs`).

---

## 11. Three complete examples

Ramps are placeholders; add every ramp to `buildPalette({ ramps })`. Create each figure once in the scene factory; step it in `update(dt)`, draw it in `render(r)`.

### (a) Top-down 3/4 heroine, 4 directions, walk + idle

```js
// heroine.js
import { createBiped, VIEWS, rampFrom, stridePhase, noSlideCycle, Z } from './engine/pixelcore.js';

export const SKIN  = rampFrom([0x2c1810, 0x6e4030, 0xb07858, 0xdcaa84, 0xf6dcc0], 6);
export const DRESS = rampFrom([0x101a34, 0x24386a, 0x3c5c9c, 0x6a8cc8, 0xa8c4e8], 6);
export const BOOT  = rampFrom([0x0c0a0c, 0x2a2228, 0x4a3e44], 3);
export const HAIR  = rampFrom([0x0a0808, 0x1c1210, 0x3a2418, 0x5c3a22], 4);

// screen direction → view. 'down' = toward the camera. (8 directions: add the 3/4 yaws.)
const YAW = { down: VIEWS.front, up: VIEWS.back, right: VIEWS.side, left: VIEWS.sideLeft };

export function createHeroine() {
  const H = 24;                                    // FACE_MIN_H: under it no face is asked for
  const R = createBiped({
    H, head: 0.32, build: 0.9, hem: 0.2, skin: SKIN, top: DRESS, legs: SKIN, shoes: BOOT,
    hair: HAIR, hairLen: 0.18, outline: 0x0b0a0e, brow: HAIR[0], face: true, name: 'hero', z: Z.HERO,
  });
  const HALF = H * 0.18, CYCLE = noSlideCycle(HALF, 0.62);   // px of travel per stride cycle
  const s = { x: 0, y: 0, phase: 0, t: 0, dir: 'down', moving: false };

  /** one fixed tick: the game's own top-down controller hands over feet position and velocity */
  function step(dt, x, y, vx, vy) {
    s.t += dt; s.x = x; s.y = y;
    const sp = Math.hypot(vx, vy);
    s.moving = sp > 6;                                        // px/s under which she idles
    if (s.moving) {
      // the engine has no 4-dir facing: pick the view from the dominant axis yourself
      s.dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'down' : 'up');
      s.phase = stridePhase(s.phase, sp * dt, CYCLE);
    }
  }
  /** in scene.render(r) */
  function draw(r) {
    const p = R.pose;
    p.yaw = YAW[s.dir];                                       // yaw wins over turn; NaN = use turn
    p.legs = s.moving ? 'walk' : 'stand';
    p.stride = s.phase; p.halfStride = HALF;
    p.dx = s.x - Math.round(s.x); p.air = 0;
    p.breath = s.moving ? 0 : Math.round(Math.sin(s.t * 2));  // ±0.5 px of shoulders and head
    p.blink = !s.moving && s.t % 3.7 < 0.1 ? 1 : 0;
    R.build();
    R.draw(r, s.x, s.y);                                      // figure, eyes, contact shadow, actor box 'hero'
  }
  return { R, s, step, draw };
}
// scene: const hero = createHeroine();
// update(dt): hero.step(dt, px, py, vx, vy);  render(r): hero.draw(r);
// depth on a top-down floor: hero.R.draw(r, x, y, z) with z from the row, e.g. Z.ACTOR - (y - yTop) * 0.0001
```

### (b) Side-view runner: run / jump / slide

```js
// runner.js — the short path: a controller publishes an anim record, the rig only shows it.
import { createHero, rampFrom } from './engine/pixelcore.js';
import { SKIN, HAIR } from './heroine.js';

export const COAT  = rampFrom([0x0e1420, 0x223448, 0x3c5a74, 0x6688a0, 0xa4c0cc], 6);
export const CLOTH = rampFrom([0x16130f, 0x34302a, 0x5a544a, 0x8a8474, 0xc8c2ae], 6);

/** @param {any} ctl  createPlatformer's hero (ctl.anim = { x, y, vx, vy, facing, grounded, state })
 *  @param {(x: number, y: number) => number} floorYAt  the floor row under (x, y), or NaN
 *  @param {{ sample: (x: number, y: number, out: Float32Array) => void } | null} wind  the scene's one wind */
export function createRunner(ctl, floorYAt, wind) {
  const hero = createHero({
    H: 26, head: 0.3, skin: SKIN, top: COAT, legs: CLOTH, hair: HAIR, outline: 0x0b0a0e,
    face: true, name: 'hero',
    machine: 'body',                                   // + slide, wall, swim and hero.act()
    states: { runSpeed: 110, half: 0.28, stance: 0.38, lift: 0.22, anticipate: 3, land: 9 },
    cloth: { joint: 'neck', color: 0xe07020, against: 0x2a3a48 },   // a scarf pushed off what is behind it
    ground: floorYAt,                                  // the contact shadow stays on the floor during a jump
  });
  hero.reset(ctl.anim.x, ctl.anim.y, ctl.anim.facing);
  return {
    hero,
    /** each fixed tick, after ctl.update(dt, input) */
    step(dt) { hero.update(dt, ctl.anim, wind ? wind.sample : null); },
    /** in scene.render(r) */
    draw(r) { hero.draw(r); },
    /** 'idle' | 'travel' | 'air' | 'land' | 'slide' | 'wall' | 'climb' | 'swim' (+ your act() names) */
    get state() { return hero.states.state; },
  };
}
// scene: world.update(dt); ctl.update(dt, app.input); runner.step(dt);
// boxes(): [{ name: 'hero', role: 'hero', state: runner.state, ...boxFromRunner() }]
```

`ctl.anim.state = 'slide'` (grounded) selects the slide pose; jumping sets `grounded: false` and the machine picks `air`, eased by `vy` (rise → apex → fall); touchdown plays `land`. A one-off (attack, hurt, cast) is `hero.act('strike', 0.3)` with a pose added through `states: { poses: { strike(vec, S) { … } } }`.

### (c) Stocky dwarf with hat and beard

```js
// dwarf.js
import { createBiped, rampFrom, loopSway, loopBlink, Z } from './engine/pixelcore.js';
import { SKIN, BOOT, HAIR } from './heroine.js';

export const TUNIC = rampFrom([0x2a2018, 0x5c4a30, 0x92784c, 0xc8aa6c, 0xf0dc9c], 6);
export const HAT   = rampFrom([0x2a0c0c, 0x6c1e18, 0xb43c24, 0xec7a40], 4);
export const BEARD = rampFrom([0x1a1a1e, 0x3c3c44, 0x6c6c78, 0xa8a8b4, 0xe4e4ec], 6);

export function createDwarf() {
  const H = 22;                                        // head 0.36 → 8 px: a face still fits
  const R = createBiped({
    H, head: 0.36, build: 1.3, hem: 0.34, belt: true, folds: 3,
    skin: SKIN, top: TUNIC, legs: HAIR, shoes: BOOT, hair: HAIR,
    outline: 0x0b0a0e, brow: HAIR[0], z: Z.ACTOR, name: 'dwarf',
    parts: { hat: { ramp: HAT, layer: 'head' }, beard: { ramp: BEARD, layer: 'head' } },
    add(fig, J, layer) {
      if (layer !== 'head') return;
      const u = J.headU, v = J.headV, r = J.headR;      // the head's centre and radius in rest space
      // a pointed cap: two capsules from the crown, leaning back; drawn over the hair in every view
      fig.capsule(u - r * 0.1, v + r * 0.75, u - r * 0.45, v + r * 1.5, r * 0.95, r * 0.6, fig.part.hat);
      fig.capsule(u - r * 0.45, v + r * 1.5, u - r * 1.3, v + r * 1.75, r * 0.6, r * 0.22, fig.part.hat);
      // a beard: only while the face can be seen (not from behind)
      if (fig.front > -0.2) fig.capsule(u + r * 0.3, v - r * 0.55, u + r * 0.15, v - r * 1.45, r * 0.72, r * 0.4, fig.part.beard);
    },
  });
  /** @param {any} r renderer (inside render) @param {number} x feet @param {number} y ground row @param {number} T loop s */
  function draw(r, x, y, T) {
    const p = R.pose;
    p.yaw = NaN; p.turn = 1; p.legs = 'stand';
    p.breath = loopSway(r.time, T, 2);                  // 2 breaths per loop
    p.blink = loopBlink(r.time, T, 3, 2);
    R.build();
    R.draw(r, x, y);                                   // figure, eyes, contact shadow, actor box 'dwarf'
  }
  return { R, draw };
}
```

---

## 12. Gotchas

- `setFrame(480, 270)` first, or kits built at module top level take 640 × 360 defaults.
- `figureCheck` needs `scale: 0.75` at 480 × 270 or it demands the 640 × 360 heights.
- `FACE_MIN_H = 24` does not scale: pass `H` explicitly (default is 23 here).
- `createStates` / `createHero` overwrite `pose.yaw` every tick; drive top-down yaw on a bare `createBiped`.
- At `yaw = ±π/2` the stride collapses; only lift shows.
- `fig.z(x)` stays set until the next `z` call — `fig.z(0)` before each centred mass.
- `fx` styles reset each frame, batch styles at `begin()`; re-apply hoisted styles every draw. Batch styles are sticky per field: always set all six.
- `createChain` starts at (0, 0): `chainReset` at the anchor on spawn. `strandStep` divides by dt: never call it with dt 0.
- Never hide the figure (hit-flash the interior, keep outline and eye); the figure is drawn on 60/60 ticks.
- No allocation per tick: typed arrays, hoisted style / fx-style / light objects that are mutated.

---

## UNVERIFIED / NOT SUPPORTED

| asked for | status | closest alternative |
|---|---|---|
| a true **top-down / overhead** view (body foreshortened from above) | **Not supported.** `yaw` only rotates about the vertical axis; there is no pitch-to-camera projection for figures. | Use the 8 yaws as an RPG-style 3/4 turnaround (standing figure, high implied camera): `VIEWS.front/back/side/sideLeft` + the four 3/4 values. |
| **4-dir or 8-dir `facing`** in the anim record | **Not supported.** `StateInput.facing` is `−1 \| 1`; `createStates` derives yaw only from that and from `state: 'climb'`. | Derive direction from `vx`/`vy` and set `pose.yaw` on a bare `createBiped` (or overwrite `hero.R.pose.yaw` + `R.build()` after `hero.update`). |
| **stride visible when walking toward / away from the camera** | **Not supported** — at `yaw = ±π/2` `turn = 0` and the foot offsets along u collapse. | Use the 3/4 views for diagonals; accept lift-only for straight up/down, or add your own lateral foot offset in `pose.feet`. |
| built-in **attack / hurt / sleep / cast / wave** states | **Not present** in `POSE_STATES` or `BODY_STATES`. | `bipedPlan(R, { poses })` + `hero.act(name, dur)` (needs `machine: 'body'`), or `createKeyLoop` over `pose.hands`/`pose.bow`, or direct pose fields (`blink = 1`, `nod`, `legs: 'sit'`). |
| a **`creature` constructor** | **Does not exist.** `creature.js` is helpers only. | `createPlan` / `createQuadruped` + `parts`/`add`, or batch primitives in a `createBodyFrame` (characters.md §9). |
| a **skirt / dress** as a swinging garment | **Not a built-in option.** `hem` only sets where the top ends. | Hair/skirt locks as capsule pairs (root `join`ed to the body, free end its own part, `loopSway` with a 0.04 phase lag per tuft), or wave cloth `pin: 'top'`, or `createClothTail({ joint: 'hip' })`. |
| **engine-lit normals on a figure** | **Not supported** for `createFigure`'s display list (drawn `shade: 'flat'`, `occ: 0`). | `R.fig.light(x, y)` re-aims the baked albedo form tones per frame; engine-lit plates via `r.batch` primitives with `shade: 'round'` / `'bevel'` on top; `createGlints` + `glintsDraw` for metal. |
| **per-row depth sorting on a top-down floor** | No helper in `anim/`. | `R.draw(r, x, y, z)` per call with your own z from the row; `room.rowZ(feetY)` on a one-point stage (`scenes.md` §8.27); `world/lanes.js` for depth planes. |
| `figureCheck` auto-scaling to the frame | **Not automatic** — `scale` defaults to 1. | Pass `scale: 0.75` (or `unitOf()`). |
