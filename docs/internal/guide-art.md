# guide-art — pixelcore implementation guide for "Snow White and the Seven Dwarfs: Dark Forest Adventure"

Internal. Every claim below is traceable to the pixelcore skill at `C:\Users\Lenovo\.trae-cn\skills\pixelcore`
(`references/*.md`, `assets/engine/**`). Where a number is quoted it is the number in those files. Nothing here is
invented; where the engine does not have something, it is listed in **UNVERIFIED / NOT SUPPORTED** at the end.

Frame: **480 × 270** internal. `new-project.mjs --size 480x270` already produced
`snow-white-dark-forest/` with the engine copied to `engine/` and `main.js` set to
`const FRAME = { width: 480, height: 270 }`, `const S = setFrame(FRAME.width, FRAME.height), px = S.px`.

Conventions used throughout:

- **Env colours are LINEAR** `[r, g, b]` (`hexToLinear(0xffb36b)`); drawing APIs take sRGB `0xRRGGBB`.
- A number **you** pass to the engine is px of *your* frame. Engine defaults are written as at a 360 px short side and
  scale with the frame (`S.px(n)`).
- Px numbers in the references are "as at a 360 px short side"; at 480×270 the unit is `270/360 = 0.75`.
- The six families: PLANE (`layerStack`, `bakeScene`), SHAPE (`shape*`), FORM (`form*`), MATERIAL (`patternOf`,
  `paintSurface`), LIGHT OPERATOR (`keyLight`, `addLight`, env), MOTION OPERATOR (`createPart`, `createWarp`,
  `createField`, `life.attach`).
- **Never paint light or shadow into albedo.** Albedo is unlit mid-tone material (luma ≈ .22–.30), whole ramp steps.
  The `light` debug view alone must show the picture's structure.

---

## 1. WORLD BUILDING — a scrolling TOP-DOWN world

### 1.1 Is the grid / surface top-down capable?

Yes, with one caveat. `parseGrid(rows, legend)` is a pure data model: 8 px tiles (`TILE_SIZE = 8`), a collision
**kind** per cell and an opaque **material id** (0..255) your painters interpret. It has no notion of "up".

```js
parseGrid(rows, legend, { seed, exits, useDefault })  // → { w, h, pxW, pxH, tile, seed, kinds, mats, marks, exits, rows }
TILE = { EMPTY:0, SOLID:1, ONEWAY:2, LADDER:3, SLOPE_R:4, SLOPE_L:5, HAZARD:6, WATER:7, WATER_SURFACE:8, CRUMBLE:9, BREAKABLE:10 }
DEFAULT_LEGEND = { '.': [EMPTY,0], ' ': [EMPTY,0], '#': [SOLID,1], '-': [ONEWAY,1], 'H': [LADDER,0] }
isSolidKind(k) = k === SOLID || k === CRUMBLE || k === BREAKABLE
gridBuilder(w, h, fill='.') → { put(ch,x,y), get(x,y), rect(ch,x0,y0,x1,y1) /*inclusive*/, under(...), fringe(ch,x0,x1,y0,max,phase), rows() }
```

Chars **not** in the legend become `grid.marks`: `Map<char, Array<{ tx, ty, x, y }>>` where `x = tx*8 + 4`,
`y = (ty+1)*8` (tile centre-bottom). That is how you place torches, spawns and anchors.

`ctx.surface` (null without a grid) is per px, row-major `i = y·S.w + x`:

| field | meaning | top-down reading |
|---|---|---|
| `solid[i]`, `back[i]` | material id of collision terrain / back structure (0 = none) | wall / crate / pillar material |
| `dist[i]`, `distOut[i]` | px to nearest air (inside solid) / to nearest solid (in air) | distance to the wall face / to the wall |
| `up dn lf rt [i]` | solid run to air in that direction; **1 = the surface px** (`up 1` = top row) | `dn[i] === 1` = the wall's **south** edge; `up[i] === 1` = north edge; `lf`/`rt` = west/east edges |
| `sky(x,y)`, `roofed(x,y)` | open-sky exposure 0..1; share of upward rays blocked | **side-view assumption** — three rays traced upward. Meaningless top-down; do not use |
| `tops undersides walls slopes ladders` | runs `{ x, y, len, mat, kind, side?, dir?, sky? }` | row/column runs — usable for dressers |
| `corners` | outline corners `{ x, y, convex, sx, sy }` (`cornerChips`) | usable |

So: `s.solid` is your wall mask, and `up/dn/lf/rt` are **direction-agnostic edge distances** — exactly what a 3/4
top-down box needs. `sky`/`roofed` are the only fields that assume a side view.

`maskSurface(mask, w, h, { cell, edgeSolid })` gives the same fields for **any** painted mask (a `Plate`'s `P.d`, or
`layerMask(pb, { zMin, zMax, colors })`), with no tile grid: `dist`, `distOut`, `up/dn/lf/rt`, `sky`, `roofed`,
`tops`/`undersides`/`walls`. No corners, slopes, ladders. `edgeSolid` (default `false` = outside is air) says which
borders the mass continues past; pass `{ top, bottom, left, right }` per side.

### 1.2 Layers for a top-down world

`bakeScene({ seed, view, grid | size, layers, stages, data, budgetMs, keepEmpty })` →
`{ layers, buffers, surface, lights, dynamic, stats, ctx }`.

- `layers`: **back → front**, `{ name, z, parallax, finish?, size?, brush? }`. Layers must differ by ≥ 0.045 in z.
  Default brush: the layer's z, `occ 255` on a parallax-1 layer in the play band (z ≤ WALL + .02 = .58), else `occ 0`.
  Or `layersFromDepth(DEPTH, ['BG3','BG2','SURFACE','NEAR'])`.
- `stages`: in order, `{ name, paint(ctx) }`. `ctx.rng` is forked from the **stage name** (adding or reordering a
  stage never reshuffles another); `ctx.fork(salt)` per item. A generator `paint` that `yield`s on `ctx.due()` lets
  `bakeSceneAsync` spread the bake over frames (`SLICE_BUDGET_MS = 8`).
- `ctx`: `layers` (PixelBuf by name), `defs`, `surface`, `grid`, `width`, `height`, `seed`, `toLayer`/`fromLayer`,
  `keep(x, y)`, `addLight`, `addDynamic`, `due()`, `warn`, `data`.
- `finish: true` on the play layer runs, after all stages: join pass (lone px and 1 px slivers under 4 px take a
  neighbour's colour), bevel normals on silhouettes and depth steps (thin marks ≤ 2 px stay flat), normal join.
  `{ despeckle: true }` adds the orphan fix inside the grid's solid mask.
- `stats.msPerScreen`: keep **< 250 ms** per view-sized screen.
- Edit after baking: change `result.buffers.<name>` and call `renderer.updateLayerRect(name, x, y, w, h)`.

A top-down maze needs **no background planes** — the floor covers every px. Use one parallax-1 play layer plus an
optional framing layer:

```js
const LAYERS = [
  { name: 'play',  z: Z.SURFACE, parallax: 1, finish: true },      // floor, walls, props, emitters
  { name: 'front', z: Z.NEAR,    parallax: PARALLAX.NEAR },        // framing ink / tree crowns over the top
];
```

Parallax bands (`DEPTH.parallaxOf(z)`): z < .10 → 1.25, < .22 → 1.10, ≤ .62 → 1, < .74 → .75, < .86 → .5, < .96 → .25,
then sky. **A background layer at parallax exactly 1 joins the play plane's scroll class whatever its z** — never do
that.

### 1.3 The z-test inside a bake (this bites top-down hardest)

A px is written **only when its slot is empty or the brush is as near or NEARER** (a tie: the later paint wins).
Paint order alone does not layer things. Consequences for top-down:

- A prop painted after its floor at a **farther** z is silently dropped. Give it a nearer z (one byte = 0.004 is
  enough: `brush({ z: Z.PROP - 0.004 })`) or `ztest: false`.
- "Things that stand ON land seen from above (bushes, stones, a path) must be **nearer** than the land, not at PROP
  behind it."
- A recess painted after its surround (a pool in a floor, mortar after blocks) needs `ztest: false`.
- `bakeScene(…).stats.hidden` counts the px each stage painted under nearer paint — a vanished detail shows up there.
- A brush's material is sticky: `paintSurface` resets it, your own `pb.brush({ mat })` does not.

### 1.4 Painting a top-down floor

`formPlane` **clamps its angles at 83°** (`clampA`), so there is no true `pitch: 90`. Its normal is
`nx = −sin(yaw)·tl`, `ny = −cos(yaw)·sin(pitch)·tl` with `tl = tilt/√2` (tilt default 0.6 → `tl ≈ 0.848`), so
`formPlane({ pitch: 83 })` gives `ny ≈ −0.84`: a strongly up-facing floor whose pattern still foreshortens slightly.

For a genuinely flat top-down floor use `formFlat()` (u, v = the px, normal `0,0` = faces the viewer) and set the
**brush normal** yourself. This is exactly what the engine's own "land seen from above" block does:

```js
// scenes.md §8.24 — land seen from above: faces up, casts nothing
P.brush({ z: Z.SURFACE, occ: 0, nx: tilt, ny: -0.72 });
P.put(x, y, rampAt(LEAF, 5 + textureStep(x, y, seed + strip, { mid: 0, small: 0.025, course: 2, run: 24, grain: 3 })));
```

The rule in that reference: **normals UP (`ny` −.7) and `occ 0`**, "or the key leaves it in half light and its body
casts shadow over itself". `occ 0` on the floor is the single most important top-down setting — see §1.6.

### 1.5 Walls as raised boxes seen from above (3/4 view)

A wall of height `WH` px is **two surfaces with two forms** (the rule: two faces of one fold are two surfaces):

- **the top** — face-up, `ny ≈ −0.72`, painted over the solid mask shifted **up** by `WH` px, at a z nearer than the
  floor (`zb − 12`);
- **the front (south) face** — upright, normal `0,0`, painted on the `WH` rows above the wall's south edge
  (`S.dn[i] === 1`), at a z between the floor and the top (`zb − 6`).

Give both real material structure (`createMasonry` + `blockNormal` + `textureStep` with `{ block: cell }`) so the
lamps' bands break on the blocks — see §3.6.

### 1.6 Collision, occlusion and light-blocking for top-down walls

**Collision.** `createTilemap(parseGrid(rows))` is a side-view collider: "Outside the grid: left/right are solid
walls, ABOVE is a solid ceiling (nothing can stand on top of row 0), below is empty (a pit)". Pass
`{ openExits: false }` for a closed box, `{ walls: false }` for no outer walls at all. For a top-down world either
**paint a solid border ring** in the grid (recommended — it also gives the bake a real wall to draw) or use
`{ walls: false }` and clamp the actor yourself. Note "A default `createTilemap` is solid above its grid, which
roofs the whole map" — that only matters for weather cover tests (`createWeather` cover), not for walking.

`phys/mover.js` is "the classic integer-AABB platformer model": an Actor is an integer-positioned AABB that "moves
one pixel at a time, X first then Y, and never overlaps geometry". `phys/platformer.js` is the ready side-view
controller (run/jump/coyote/buffer). **For top-down you write your own controller on top of `Actor.moveX` /
`Actor.moveY`** (axis-separated, no gravity) — see UNVERIFIED. `world/entity.js` gives `Entity` /
`EntityList` (deferred add/remove, spatial-hash `query(hitbox, out)`) for enemies and pickups; boxes are
`{ x, y, w, h }` with x, y = top-left.

**Occlusion / light-blocking (`occ` byte).** Three values, and they mean different things:

| `occ` | what it does | use for |
|---|---|---|
| `0` | casts nothing; a light passes straight through | back walls, fronts, fixtures, thin parts, **a top-down floor**, props that must show their form |
| `OCC_CAST` (176) | keeps the light its normals give it, is never shaded by its own body, throws its shadow `sun.cast.casterDist` px (48; 24–64) | a hull, an envelope, a tank, a boulder — a big body under a low key |
| `255` | a slab that blocks: point-light occlusion march, the GI, and the sun's play-plane cast shadow | ground, real solids, **a wall's top** |

Rules that follow:

- **"Never inside a solid."** A light whose position sits on a play-plane occluder px (`occ ≥ 128` at z ≤ .58) is
  blocked in every direction — a hard star-shaped core, the wall round it dark. The renderer names such lights once on
  the console (`stats.lightsInSolid`). So a torch's **post and flame must be `occ 0`**; only the wall top blocks.
- Back walls, pillars behind actors, counters, lamp fixtures, window frames, rails: `occ 0`. `bakeScene` warns
  (console + `stats.warnings`, share in `stats.wallOcc`) when ≥ 8 % of a parallax-1 layer is back-wall depth
  (z ≥ .52) at `occ 255`.
- Thin parts (teeth, rungs, railings, glazing bars) at `occ 255` make point-light streak fans that break into lone
  px. Bake them `occ 0` and use `lights: { shadow: 2, soak: 40 }` (measured: isolated px 3.6 % → 2.3 %).
- Emissive px use `occ: emisGIOcc(level)` — a small encoded byte that feeds the GI a **constant** level (0 = glows,
  casts nothing), so a flickering flame never boils the room.
- **Cast shadows on a floor seen from above are wrong by construction.** The play-plane cast shadow marches a solid
  2D mask toward the light; `scenes.md` §8.27 states plainly: "2D cast shadows fan across a receding floor the wrong
  way", and its fix is `occ 0` + a contact shadow. For top-down: floor `occ 0`, wall tops `occ 255` only if you want
  the key to throw a short shadow, and get the grounding from `bakeOcclusion` + a per-frame `contactShadow`.

**Contact and crevice occlusion** — `bakeOcclusion(pb, { reach, gap, contact, crevice, levels, thin, relief, from,
ox, oy, x, y, w, h, zMin, zMax })` reads depth bytes only, after painting, and writes the `ao` byte in flat `levels`
(2). Contact: a px within `reach` (default 3 px as at 360) of a px at least `gap` (4) depth bytes nearer. Crevice: a
px with nearer px on two or more of its four sides; a recess too narrow to hold a `thin`×`thin` (3 px) square whose
walls are no more than `relief` (12) bytes nearer is a **joint**, not a crevice, and takes none. `from`: another
buffer whose silhouette shades this one. The composite dims the fill by it and, less, the key:
`env.occlusion { fill: 0.6, key: 0.3 }`. Emissive px take none.

### 1.7 Complete minimal top-down bake

```js
import {
  createApp, STEP, setFrame, bakeScene, parseGrid, gridBuilder, TILE, Z, PARALLAX, OCC_CAST,
  rampFrom, buildPalette, registerPalette, hexToLinear, mixRamps, rampAt,
  createMasonry, blockNormal, textureStep, shapeNormals, emisGIOcc, bakeOcclusion,
  createSprite, stampSprite, createCamera, createTilemap, keyLight, mergeEnv,
} from './engine/pixelcore.js';

const W = 480, H = 270;
const S = setFrame(W, H);

// ---- palette (see §8) -------------------------------------------------------
const FLOOR = rampFrom([0x0c0e14, 0x2a2f3c, 0x545c6e, 0x8a93a6], 9);      // cold flagstones
const WALL  = rampFrom([0x08090e, 0x1e2230, 0x3c4458, 0x6a748c], 9);      // darker blue-grey masonry
const WOOD  = rampFrom([0x1a1210, 0x5a3e2a, 0x9c7650, 0xdcc096], 8);
const FIRE  = rampFrom([0x8a4a1a, 0xf0a040, 0xfff0c0], 4);
const TORCH = hexToLinear(0xffb36b);
registerPalette('castle', buildPalette({ ramps: [FLOOR, WALL, WOOD, FIRE,
  ...mixRamps([FLOOR.slice(3, 8), WALL.slice(3, 8)], [[0.5, 1.4].map((k) => TORCH.map((c) => c * k))],
    { fill: [0.05, 0.06, 0.09], steps: 8, from: 0, to: 1 })] }));

// ---- grid: 8 px tiles, a 3-view-wide maze ----------------------------------
const COLS = 180, ROWS = 68;                                   // 1440 x 544 px
const g = gridBuilder(COLS, ROWS, '.');                        // '.' = walkable floor
g.rect('#', 0, 0, COLS - 1, 1).rect('#', 0, ROWS - 2, COLS - 1, ROWS - 1)      // solid border ring
  .rect('#', 0, 0, 1, ROWS - 1).rect('#', COLS - 2, 0, COLS - 1, ROWS - 1)
  .rect('#', 20, 10, 60, 12).rect('#', 20, 12, 22, 40).rect('#', 90, 20, 92, 50)   // maze walls
  .rect('c', 40, 30, 41, 31);                                   // a crate: solid, material 2
g.put('T', 70, 24).put('T', 30, 44);                           // torches: chars not in the legend → marks
const GRID = parseGrid(g.rows(), { c: [TILE.SOLID, 2] });

const LAYERS = [
  { name: 'play',  z: Z.SURFACE, parallax: 1, finish: true },
  { name: 'front', z: Z.NEAR,    parallax: PARALLAX.NEAR },
];

const STAGES = [
  // 1. the floor: faces up, casts nothing, masonry structure so lamp bands break on the blocks
  { name: 'floor', paint(ctx) {
      const Sf = ctx.surface, P = ctx.layers.play, seed = ctx.seed;
      const flag = createMasonry({ courses: [8, 7, 9], joint: 18, seed });
      const zb = Math.round(Z.SURFACE * 255);
      for (let y = 0; y < Sf.h; y++) for (let x = 0; x < Sf.w; x++) {
        const i = y * Sf.w + x;
        if (Sf.solid[i]) continue;                              // walls and crates: the next stage
        const c = flag.at(x, y);
        blockNormal(c, seed, { tilt: 0.4 });
        P.brush({ z: Z.SURFACE, occ: 0, nx: BLOCK_N.nx, ny: -0.72 });   // normals UP, occ 0
        P.zb = zb + (c.joint ? 3 : 0);                          // joints 3 bytes deeper: the light finds them
        P.put(x, y, c.joint ? rampAt(FLOOR, 2)
                            : rampAt(FLOOR, 4 + textureStep(x, y, seed, { block: c, mid: 0, small: 0.02 })));
      }
      P.brush({ nx: 0, ny: 0, z: Z.SURFACE, occ: 255 });
  } },

  // 2. walls as 3/4 boxes: a face-up top shifted up by WH, an upright front face on the south edge
  { name: 'walls', paint(ctx) {
      const Sf = ctx.surface, P = ctx.layers.play, seed = ctx.seed + 1;
      const zb = Math.round(Z.SURFACE * 255), WH = 10;          // wall height in px
      const stone = createMasonry({ courses: [9, 7, 10], joint: 22, jitter: 6, tall: 0.25, seed });
      for (let y = 0; y < Sf.h; y++) for (let x = 0; x < Sf.w; x++) {
        const i = y * Sf.w + x;
        if (!Sf.solid[i]) continue;
        const c = stone.at(x, y - WH);
        if (Sf.dn[i] === 1) {                                   // south edge → the front face shows below the top
          P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: 0 });        // upright, lit by lamps, blocks nothing
          P.zb = zb - 6;
          for (let k = 0; k < WH; k++)
            P.put(x, y - k, rampAt(WALL, 2 + textureStep(x, y - k, seed, { block: c, mid: 0, small: 0.02 })));
        }
        P.brush({ z: Z.PROP, occ: 255, nx: 0, ny: -0.72 });    // the top: faces up, the one real solid
        P.zb = zb - 12;                                         // nearer than the floor and the face
        P.put(x, y - WH, c.joint ? rampAt(WALL, 1)
                                : rampAt(WALL, 5 + textureStep(x, y - WH, seed, { block: c, mid: 0, small: 0.02 })));
      }
      P.brush({ nx: 0, ny: 0, z: Z.SURFACE, occ: 255 });
  } },

  // 3. props: a crate stamped from a sprite, a pillar given cylinder normals
  { name: 'props', paint(ctx) {
      const P = ctx.layers.play;
      const crate = createSprite(16, 20, { z: Z.PROP, occ: 0 });
      crate.rect(0, 0, 16, 12, rampAt(WOOD, 5));                // its top
      crate.rect(0, 12, 16, 8, rampAt(WOOD, 3));                // its front
      shapeNormals(crate, 0, 0, 16, 12, 'box', { bevel: 2 });
      shapeNormals(crate, 0, 12, 16, 8, 'box', { bevel: 2 });
      stampSprite(ctx, crate, { x: 328, y: 250, layer: 'play', z: Z.PROP });
      P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: 0 }).rect(600, 180, 14, 40, rampAt(WALL, 4));
      shapeNormals(P, 600, 180, 14, 40, 'cylinder', { tilt: [0.3, 0.6, 0.85] });
      P.brush({ z: Z.SURFACE, occ: 255, nx: 0, ny: 0 });
  } },

  // 4. torches: post occ 0, flame emissive with a CONSTANT GI level
  { name: 'torches', paint(ctx) {
      const P = ctx.layers.play;
      for (const m of (ctx.grid.marks.get('T') ?? [])) {
        P.brush({ z: Z.PROP, occ: 0, emis: 0 }).rect(m.x - 1, m.y - 8, 2, 8, rampAt(WOOD, 2));
        P.brush({ z: Z.PROP - 0.004, occ: emisGIOcc(160), emis: 220 }).rect(m.x - 2, m.y - 12, 4, 4, rampAt(FIRE, 2));
      }
      P.brush({ z: Z.SURFACE, occ: 255, emis: 0 });
  } },

  // 5. contact shade last: the foot of every wall and prop on the floor
  { name: 'contact', paint(ctx) { bakeOcclusion(ctx.layers.play, { reach: S.px(4) }); } },
];

// ---- light (see §3.1) -------------------------------------------------------
const ENV = {
  palette: 'castle',
  ambient: { near: [0.05, 0.06, 0.09], far: [0.05, 0.06, 0.09], form: 0.5 },
  sun: { dir: [0.3, 0.95], color: [0.55, 0.65, 1], intensity: 0.3, wrap: 0.6, cast: { floor: 0.3, floorFar: 0.6 } },
  gi: { sky: [0.02, 0.03, 0.05], emissiveGain: 2.5 },
  dark: 0.5, darkFar: 0.5, darkAmbient: 0.7,
  lights: { wobble: 0.15, dither: 0.02, normal: 0.5, soak: 40, shadow: 6, shadowMin: 0.3, penumbra: 0.2 },
  bloom: { threshold: 0.9, intensity: 1.4, radius: 7, halo: 0, glow: { gain: 1.6, radius: 7 } },
  toe: [0.006, 0.0065, 0.009, 5], toeAlbedo: [0.3, 0.014, 0], actorLight: [0.1, 0.11, 0.14],
  litClamp: 0.6, emissiveGain: 0.5, grade: { dither: 0, ditherFar: 0 },
};

const TORCHES = (GRID.marks.get('T') ?? []).map((m, i) => ({ x: m.x, y: m.y - 10, i }));
const hero = { x: 300, y: 200, w: 10, h: 14, vx: 0, vy: 0, onGround: true };   // onGround: true → the view follows on Y
const cam = createCamera({ viewW: W, viewH: H, tuning: { FOCUS_OFFSET_Y: 0, LOOKAHEAD_X: 16, DEADZONE_X: 8 } });
const map = createTilemap(GRID, { walls: false });                // the grid's own border ring closes the world

const scene = (app) => ({
  camera: cam,
  enter() {
    const baked = bakeScene({ seed: app.seed, view: [W, H], grid: GRID, layers: LAYERS, stages: STAGES });
    app.renderer?.setEnvironment(ENV);
    app.renderer?.preloadPalette('castle');
    app.setLayers(baked.layers);
    cam.setScene({ pxW: GRID.pxW, pxH: GRID.pxH });
  },
  update(dt) { cam.update(dt, hero); },
  render(r) {
    for (const t of TORCHES)
      r.addLight({ x: t.x, y: t.y, color: TORCH, intensity: 1.4, radius: 90, kind: 'point', name: 'torch' + t.i });
    r.addLight({ x: hero.x + hero.w / 2, y: hero.y - 4, color: [1, 0.72, 0.4], intensity: 0.8,
      radius: 60, kind: 'point', soft: true, gi: 0.3, name: 'hero' });        // the light that follows the player
  },
});
const canvas = document.getElementById('view');
(await createApp({ canvas, width: W, height: H, seed: 7, scenes: { castle: scene }, initial: 'castle' })).start();
```

`BLOCK_N` is the output slot of `blockNormal(c, seed, { tilt, swap })` (paint/pattern.js), as named in `scenes.md` §6.
`createCamera`'s `tuning` entries are px of **your** view, taken as given.

---

## 2. SIDE-VIEW parallax

### 2.1 Depth bands and parallax factors

z runs 0 (nearest) … 1 (sky), stored as `round(z·255)` (1/255 ≈ 0.0039 per step; byte 0 = empty).

| band | z | byte | parallax | what lives there | light it gets |
|---|---|---|---|---|---|
| NEAR / FORE | .06 / .14 | 15 / 36 | 1.25 / 1.10 | framing silhouettes / foreground dressing | z < .18 = framing band: `env.frame` (one flat ink) when set, else `fgLight` (.1) of the key |
| FRONT | .30 | 77 | 1 | front edge of the play band | full 2D light |
| HERO / ACTOR | .36 / .38 | 92 / 97 | 1 | main actor / other actors (Batch default) | full |
| SURFACE | .42 | 107 | 1 | walkable surfaces, terrain (PixelBuf default) | full, occludes |
| PROP | .46 | 117 | 1 | props on / against surfaces | full |
| WALL | .56 | 143 | 1 | back wall of the play band | last depth that casts / receives play light |
| BG1 / BG2 / BG3 | .68 / .80 / .92 | 173 / 204 / 235 | .75 / .5 / .25 | background planes | frozen, rigid; with a fog block 24 / 48 / 70 % fog |
| SKY | 1.0 | 255 | .05 | painted sky | unlit, unfogged |

- Give each layer its own nominal z, **≥ 0.045 apart** (closer layers merge into one scroll class; the baker warns).
- Inside a layer, vary px z by up to ±0.03 for relief: caps and lips −4…−6 bytes (nearer), mortar and recesses
  +1…+6 bytes. Depth-offset shadows need **≥ 3 bytes** of gap.
- Play band = `FRONT − 0.05` … `WALL`. Beyond `WALL + 0.02` is "behind the play plane": constant, frozen light.
- Layer count: **games 5–7** (sky, 2–3 backgrounds, play, 1–2 foreground).

### 2.2 The layer stack

`layerStack({ planes, play, near, sky, haze, light, fog, ambient, quiet })` →
`{ layers, depth, env, planes, warnings, tone, between, apply }`.

- `planes`: a count (bg1 … bgN, nearest first, **1 to 7** — `STACK_MAX_PLANES = 7`) or
  `[{ name, depth | z, parallax, haze, color, detail, floor }]`. z is spread over .64 … .94, at least
  `STACK_MIN_DZ = 0.05` apart (closer throws). Parallax is a ramp of z in **1/16 steps**, .75 at z .68 to .25 at z .92
  (3 planes: .75 / .5 / .25; 4: .75 / .5625 / .4375 / .25; 5: .75 / .625 / .5 / .375 / .25) — **read it, never guess it**.
- `stack.planes[i]` (nearest first) = `{ name, band, z, parallax, haze, color, hex, slot, detail, floor }`. `band` is
  its key in `stack.depth.Z` (`BG4`); `detail` 1 nearest … 0.4 farthest; `floor` the sRGB value its black is lifted to.
- `stack.layers` back → front: `sky` (with `sky: true`), `bgN … bg1`, `surface` (the play layer takes its band's
  name), then the framing planes of `near: 0 | 1 | 2`: `fore`, `near`. `bakeScene` needs only `stack.layers`; the
  renderer needs `stack.depth` (`createRenderer(gl, { depth: stack.depth })` / `rendererOptions: { depth }`).
- `haze { color, near, from, to }`: one haze step per plane (three planes: 24 / 48 / 70 %). By DAY that washes the
  darks out: `haze: 'day'` or `{ preset: 'day', color }` fits the shares to **value floors**
  (`HAZE_DAY = { floor: { near: 0.1, far: 0.42 }, hue: 0.5, form: 0.5, keepShade: 0.5 }`); a stack warns when a floor
  passes `HAZE_DARK_LIMIT { near: 0.14, far: 0.5 }`.
- `light: 'day'` (or `{ cookie, shafts, shadows }`) lays `LIGHT_DAY` **under** the env's own sun/shafts fields:
  `sun.shadowLength 120`, `cast.dist 160`, `cookie { kind: 'cloud', contrast: 0.34, scale: 240, speed: 6 }`,
  `shafts { intensity: 0.6, levels: 3, sky: 0.15, streak.contrast 0.3 }`. `stack.apply(env)` keeps any field the env
  already sets and warns once naming every field where they differ.
- `stack.tone(name, color, strength = 0.5)`: a bake colour pulled toward that plane's haze — **add the toned colours
  to the palette**. `stack.between(a, b)` → `{ zNear, zFar }` for `shafts`, so a shaft volume sits between two planes.

### 2.3 Placement: what must be painted in layer px to stay rigid

- A layer px lands on screen at `L − floor(cam·p)`. Buffer size per layer:
  `layerSize = ceil(max(0, sceneW − viewW)·p) + viewW` (same for y); parallax 1 = the scene size.
- **Scrolling scene**: `ctx.toLayer(name, X, Y)` = `X·p + view/2·(1 − p)` maps a world point to layer px so the two
  line up **when the camera is centred on it**; `ctx.fromLayer` inverts it. Paint far art in layer px; anchor with it.
- **Per frame** (fx, Batch, lights that belong to a background layer): `liveFromLayer(out, lx, ly, p, r.camera)` gives
  the world px that lands on layer px (lx, ly) for **this** frame's camera; `liveToLayer` inverts it. **Not**
  `ctx.fromLayer` — that one assumes the camera centred on the point.
- **Per-axis parallax**: `parallax: [px, py]` (vertical scenes scroll y less).
- **Fixed camera** (scene = view): every layer px IS a screen px at any parallax; do not use `toLayer` (it shifts far
  art by up to `view/2·(1 − p)` px).

**The rigid rule.** Behind the play plane every light, haze, sky, fog, GI and dither term is a function of the pixel's
own **LAYER** position. Nothing there is recomputed per frame from the screen; a background layer may only translate
at its own parallax and be covered by nearer layers — and it must still look lit. What breaks it (your code):

- anything per frame over background layers that depends on the camera or screen (a glow disc behind a lamp, an fx
  beam in a scrolling scene — *test*: 27.5 % of the layer seen through a window re-formed on a 64 px pan);
- animating any bg field (`shafts` shape, `well`, `sky.glow`, `fog`) — shape changes also re-freeze (up to ~20 ms);
- strong bloom in dark scenes (halos are world-anchored and slide against the layers);
- **a background layer with parallax exactly 1.**

What may move over the background: bloom halos and particles. Draw weather and moving volumes under
`fx.style({ air: true })`; `rigid.mjs` counts that as light, `--air-planes` exempts small placed marks, `--noair` drops
it. **Gates per layer per pan: re-formed light ≤ 0.30 %, any change ≤ 7 %; content off its layer ≤ 0.1 % (`--max-off`,
at least 24 px).** Things that move IN TIME on a background plane are fine when placed in that plane's own layer px:
kits and painted art on a `plane`, sliding rows, cloud shadow with `cookie.far`.

### 2.4 A forest with tree layers, a ground slab, obstacles

- **Tree layers.** Far planes: tone indices on a `Plate`, shaped, flushed 2–4 tones per plane (farther = fewer, closer,
  lighter tones, smaller features), everything in the layer's own px. `scallopLine(P, { base, tone, lit, rMin, rMax,
  seed })` for round parts (tree lines, hedges); `ridgeline(P, { base, amp, tone, lit, dark, freq, slope, seed })` for
  landforms. `treeTrunk(pb, { flare: w·.6, limbs: 0, … })` returns the limb tips; `crownMass(pb, { clumps: 4,
  gaps: .25, droop: .25, flat: 0 })` (`flat: .5` = conifer tiers) — both take `surface: true` to build through
  `paintSurface`. `plateTexture(P, 1, 2, seed, { amount })` for broad streaks. Never two equal silhouettes in view:
  `varySet(n, spec, { tries: 10, window: 3 })` per instance, silhouette first.
- **Ground slab.** A grid solid with `erodeEdge(S, i, x, y, seed)` (`under` 6, `side` 3, `top` 0 px),
  `edgeStep(S, i, x, y, seed)` (`topRows` 2, `underRows` 1, `wallCols` 0: worn top +1, underside −1),
  `cornerChips(S, seed)` (`r` 2, `share` .7), `reliefZ(S, i)` (`lip` 4, `lipRows` 2, `deep` 2 past 10 px),
  `capColumn / capOwner / capZone` for growth on tops (one lump / 11 px, bald 6–10 %, depth 4–22 px).
  The ground is the one `occ 255` solid; the back wall behind it is `occ 0` at WALL depth.
- **Obstacles** (crates, pillars, stumps, rocks): paint ONE flat mid tone, then `shapeNormals(pb, x, y, w, h, kind, o)`
  with `kind` `'sphere' | 'dome' | 'cylinder' | 'cylinderX' | 'cone' | 'box'` — it writes only painted px inside the
  form and in `zMin..zMax`, but EVERY such px whatever the material, so size the box to the form. Props on the play
  plane: `occ 0` + a contact shadow (`contactShadow(fx, x, y, w, z, lift, alpha, steps, color)` under
  `fx.style({ on: [z0, z1] })` so it lands only on the ground band), or `createSprite` + `stampSprite`.
- **Framing plane** at z .2–.26 (`frameRock`, `frameMember`, `frameRail`, `frameLeaves`), 10–20 % of the frame, out of
  the action band, a break every `S.px(30)`–`S.px(60)`.
- **Composition numbers for a scrolling game**: scene 1.5–4 views wide; light pools spaced ≥ 80–110 px, ≤ 5 per view
  (≤ 2 in near-dark); one set piece per screen per plane, no kind twice in a row; the foreground frame denser at
  scene ends, never over a jump or a path, centre < 5 % dark. Every walkable top keeps a lighter worn edge or a dark
  seam; a back wall one step under the solid in front with a 2 px darker seam where they meet.

---

## 3. LIGHT RECIPES

### 3.0 The model, in one block

```
frame: gbuffer → extract → sun → gi → shafts → composite → fx → bloom → grade + palette snap → ui → present
L    = ambient(z) + sun·sunVis·(face + wrap·N·toLight) + GI·(1 + normal·N·giDir)     face = sun.face (1)
lit  = albedo·(L + Σ point lights), scaled down WHOLE (hue kept) till its brightest channel ≤ litClamp
       + albedo·emissive·4·emissiveGain
out  = mix(lit, fogColour(z), fog(z)) + albedo·keyModelling·fog(z)·fog.form + shafts·smoothstep(zNear, zFar, z)
sky  = sky pixels (z 255) are UNLIT: their colour × sky.gain + shafts
bloom: added in the grade; on a lit surface px 85 % of it lands as light (× albedo, bloom.land)
grade: × exposure × tint → shoulder → sRGB → contrast → saturation → palette snap (Oklab nearest + dither)
```

Light 1.0 shows the albedo as painted, ~.25 reads as shade. `ambient(z)` blends `ambient.near` at FRONT (.30) to
`ambient.far` at the last background band (.92): a back wall at WALL gets 42 % of `far`.

`addLight({ x, y, color, intensity = 1, radius = 64, kind, soft, aspect, gi, important, name })` — world px, linear
colour. Fluence ≈ `intensity` at `radius/9` with a 1/d tail; the analytic term reaches `cutoff · radius` (2 × radius).
A `'plain'` light makes a pool only with radius ≥ 24 and intensity ≥ `lights.pool.min` (.2). Call it every frame
between `begin` and `end` (up to 256 per frame). **Budget: 12 analytic lights shown in full** (`lights.budget`, max
16); past that, lights rank by distance from the view centre minus radius (sparks first, then `'point'`, `'glow'`,
pools last) and the last fade. `important: true` never fades. `stats.lightBudget` holds
`{ candidates, used, dropped, droppedIdx }`.

| kind | lights | use for |
|---|---|---|
| `'plain'` | GI only; a pool on surfaces once the scene is dark | soft bounce from an emitter |
| `'point'` | analytic falloff, occluded by solids, + GI, + `bloom.glow` | lamps, fires, the hero lights |
| `'point'` + `soft: true, aspect, gi` | a coreless pool where light from out of view lands | landing light: a patch under a roof opening, a window's pool |
| `'spark'` | 3 flat levels, weak only on the HERO band | a light an actor carries (draw the carrier at `Z.HERO`) |
| `'glow'` | smooth patch in its own colour, lit scenes too | magic, screens lighting a face |
| `addAreaLight(r, {…})` | SOFT `'point'` samples on an outline, spaced so they merge | windows, discs, screens, fire pits |

`soft`: NO CORE — a flat-topped pool that peaks at the second step, no `bloom.glow` halo, a GI disc spread over ~30 %
of the radius. `aspect`: pool height / width (.3–.5 a patch on a floor or bench; 2–3 a column on a wall). `gi`: the
light's share of the GI (0 = analytic only; .2–.5 for a landing patch).

`keyLight({ azimuth, elevation, behind, color, intensity, length, face, actor })` → a patch of existing env fields
(`sun.dir`, `sun.face`, `sun.wrap`, `sun.shadowLength`, `sun.cast.dist`, `sun.cast.actorDist`, and `rim` when
behind). `azimuth` is degrees round the picture (0 = the light stands to the right, 90 = straight above, 180 = to the
left); shadows fall the other way. `elevation` is degrees out of the picture plane (0 rakes, 90 straight on). Merge
with `mergeEnv(env, patch)` (nested blocks merge, not replace). `keyFace(elevation, behind)` is the `sun.face` it
writes (1 straight on, falling to 0.35 as the key rakes).

### 3.1 Prologue + Level 1 — castle at night, cold grey / dark blue stone, warm torches (TOP-DOWN)

CLOSED-ish dark and open: pools carry the picture. Derived from the "dark and open: pools carry the picture" row
(light.md §4) plus the interior dark knobs.

```js
const ENV_CASTLE = {
  palette: 'castle',
  // key: cool and weak, nearly overhead so tops read; cast floor raised so the umbra is not black
  sun: { dir: [0.3, 0.95], color: [0.55, 0.65, 1], intensity: 0.3, wrap: 0.6, cast: { floor: 0.3, floorFar: 0.6 } },
  ambient: { near: [0.05, 0.06, 0.09], far: [0.05, 0.06, 0.09], form: 0.5 },   // 0.05 / 0.1 cool
  gi: { sky: [0.02, 0.03, 0.05], emissiveGain: 2.5 },          // a 2 px cap needs ~2.5–3 to reach its radius
  fog: { near: [0.01, 0.012, 0.02], far: [0.02, 0.025, 0.04], start: 0.55, density: 0.9 },   // near black (bg only)
  dark: 0.5, darkFar: 0.2, darkAmbient: 0.7,
  lights: { wobble: 0.15, dither: 0.02, normal: 0.5, soak: 40, shadow: 6, shadowMin: 0.3, penumbra: 0.2 },
  bloom: { threshold: 0.9, intensity: 1.4, radius: 7, halo: 0, emissive: 0.3, glow: { gain: 1.6, radius: 7 } },
  toe: [0.006, 0.0065, 0.009, 5], toeAlbedo: [0.3, 0.014, 0], actorLight: [0.1, 0.11, 0.14],
  litClamp: 0.55, emissiveGain: 0.6, grade: { dither: 0, ditherFar: 0 },
};
// per frame: ≤ 8 pool-sized lights per screen; the one that must never fade is `important`
for (const t of TORCHES)
  r.addLight({ x: t.x, y: t.y, color: hexToLinear(0xffb36b), intensity: 1.6, radius: 90, kind: 'point',
    important: t.key, name: 'torch' + t.i });
```

Torch pools on stone **without rings** — the six steps of light.md §13:

1. **Structure at a mid scale**: blocks with joints (`createMasonry`), joints 2–4 depth bytes deeper. Every joint and
   every block step cuts a contour line, so the light's bands break on the material.
2. **Patches that are unions of the wall's own units**: `textureStep(x, y, seed, { block: cell })` or
   `patchStep(cell.cx, cell.cy, seed)` (stretched along the courses, `aspect` 2.5); `textureStep` defaults to
   `align: 'rows'` (`course` 10, `run` 38), `align: 'cols'` for vertical structure, `align: 'none'` only for soft
   organic matter.
3. **Each unit a little out of plane**: `blockNormal(cell, seed, { tilt: 0.4–0.5 })` — a whole-unit tilt plus 1 px
   bevels, so the lamp's value jumps at every seam.
4. **Mix ramps** for every lamp colour × wall material, **8–9 steps** for the wall that fills the frame.
5. **Light**: `wobble` .1–.15 once the wall is textured (.3–.4 only untextured), `lights.normal` .4–.6,
   `lights.dither` ≤ .1, `levels 0` for standing lamps, radius so pools leave dark between them.
6. **Relief** with a slab profile: `reliefNormals(L, S, { round: 5, bulge: 3, bumps: [[0.03, 1.2]] })` on
   `maskSurface(layerMask(L), L.w, L.h, { edgeSolid: true })`.

*Measured* (two warm lamps and a cool one on a 640 × 300 wall): one flat tone → contours round a lamp spread 3.4 px
(closed rings), the cool pool flipped hue 3.4 times per ray; masonry + `textureStep` + mix ramps + `wobble` .15 →
spread 5.1 px (broken on the blocks), 1.2 flips per ray.

### 3.2 Level 2 — SIDE-VIEW forest runner, deep green / brown, broken light spots, dense trees

OPEN, a dense medium lit from above with dapples. From the "a dense medium lit from above" row + the noon forms.

```js
const ENV_FOREST = {
  palette: 'forest',
  sky: { top: hexToLinear(0x1c3a2a), bottom: hexToLinear(0x86a868) },      // the pale band at the top of the frame
  sun: { dir: [0.35, 0.94], color: [1, 0.95, 0.75], intensity: 0.9, wrap: 0.7, face: 0.5,
    cast: { floor: 0.22, floorFar: 0.5 },
    cookie: { kind: 'dapple', scale: 140, contrast: 0.3, speed: 0, coverage: 0.55, softness: 0.5 } },  // speed 0: a moving dapple boils
  ambient: { near: [0.1, 0.12, 0.08], far: [0.2, 0.24, 0.14], form: 0.5 },      // 0.1 / 0.2 in the medium's hue
  gi: { sky: [0.1, 0.14, 0.08], skyBelow: 0.2 },
  fog: { near: hexToLinear(0x2a4a34), far: hexToLinear(0x86a868), start: 0.5, density: 1.6, form: 0.5 },
  shafts: { mode: 'parallel', dir: [0.35, 0.94], color: [1, 0.95, 0.7], intensity: 0.45, levels: 3,
    streak: { contrast: 0.25 }, sky: 0.15, farGain: 0.9 },
  bloom: { threshold: 1.0, intensity: 1.2, radius: 8, halo: 0.1 },
  litClamp: 0.8, emissiveGain: 0.4, grade: { dither: 0.03, ditherFar: 0 },
};
```

"Broken light spots" = `sun.cookie { kind: 'dapple' }` with **`speed: 0`** (a dapple with speed > 0 morphs and boils;
contrast ≤ .3). The *moving* key is `cookie.kind: 'cloud'`, which translates by whole px. Dapples are leaf light
under trees; a sky is cloud. Also note `sun.cookie` cannot cast a lattice — use the **darkness map** for that (§3.10).

### 3.3 Level 3 — top-down wooden cabin interior, warm yellow / wood brown, candlelight, cozy

CLOSED interior lamplight (light.md §4 "Interior lamplight"), retuned warm. **Back walls are `occ 0`.**

```js
const ENV_CABIN = {
  palette: 'cabin',
  ambient: { near: [0.07, 0.055, 0.04], far: [0.12, 0.09, 0.06] },
  sun: { intensity: 0 },                                   // no key: candles and the hearth carry it
  gi: { sky: [0, 0, 0], emissiveGain: 2.2 },               // closed: no skylight
  fog: { near: [0.2, 0.14, 0.08], far: [0.3, 0.2, 0.1], start: 0.5, density: 1.2 },
  dark: 0.4, darkFar: 0, darkAmbient: 0.6,
  lights: { wobble: 0.3, soak: 40, shadow: 2, normal: 0.5 },   // shadow 2 against speckle on thin parts
  bloom: { threshold: 0.9, intensity: 1.6, radius: 10, glow: { gain: 1.8, radius: 8, window: 10 } },
  toe: [0.006, 0.005, 0.004, 5], actorLight: [0.12, 0.1, 0.08],
  litClamp: 0.65, emissiveGain: 0.5, warmCap: { clamp: 0.45, knee: 0.6, ratio: [1.15, 1.6] },
  grade: { saturation: 1.05, dither: 0, ditherFar: 0 },
};
// per frame: the hearth is the key lamp and is `important`
r.addLight({ x: HEARTH.x, y: HEARTH.y, color: hexToLinear(0xffb36b), intensity: 1.4, radius: 100, kind: 'point',
  important: true, name: 'hearth' });
// candles: small, soft, low-GI; the pool on the table is the glow
for (const c of CANDLES)
  r.addLight({ x: c.x, y: c.y, color: hexToLinear(0xffc890), intensity: 0.4, radius: 34, kind: 'point',
    soft: true, gi: 0.15, name: 'candle' + c.i });
```

Small-emitter table (light.md §7): `bloom.halo` 0; `bloom.radius` 5–8; the lamp body's emissive byte **90–130**
(230 blooms a 3 × 5 lamp into a pale ~12 px disc); each lamp's light `soft: true`, radius 30–40, `gi` 0–.2,
intensity .3–.5. "Cozy / warm / inviting" → saturation p50 ≈ 0.35–0.45, fill low but not black, small bright accents.
A lamp colour that lifts each material along its own ramp is a **pale warm** `[1, .72, .4]`, not deep orange —
a deep saturated lamp has one palette entry and everything it lights snaps to it ("flat salmon").

### 3.4 Level 4 — cabin front door + window, dusk orange turning dark purple, edges pressing to black

OPEN, low warm key from one side turning to a violet dusk, plus a **framing band** for "edges pressing to black".
Use `blendEnv` from a DUSK env to a NIGHT env over the level (light.md §17).

```js
const DUSK = {
  palette: 'dusk',
  sky: { top: hexToLinear(0x4a3050), bottom: hexToLinear(0xe8a888) },   // + a skyRamp, or the bands jump hue
  well: { x: 600, parallax: 0.25 },                                       // FAR-LAYER px
  ambient: { near: [0.1, 0.08, 0.13], far: [0.3, 0.22, 0.28] },
  sun: { dir: [-0.82, 0.57], color: [1, 0.66, 0.36], intensity: 1.35, wrap: 0.5,
    cast: { floor: 0.18, floorFar: 0.5 }, farWell: 1 },
  gi: { sky: [0.12, 0.09, 0.1], skyBelow: 0.1 },
  fog: { near: [0.22, 0.12, 0.12], far: [0.55, 0.36, 0.28], start: 0.5 },
  shafts: { mode: 'parallel', dir: [-0.82, 0.57], color: [1, 0.66, 0.36], intensity: 0.3, levels: 2,
    streak: { contrast: 0.2 }, sky: 0, glowWeight: 0 },
  bloom: { threshold: 0.92, intensity: 1.4, radius: 10 },
  frame: hexToLinear(0x0a0a12),          // EVERY px nearer than z .18 becomes this one flat ink
  litClamp: 0.65, emissiveGain: 0.5, grade: { dither: 0.03, ditherFar: 0 },
};
const NIGHT = { ...DUSK,
  sky: { top: hexToLinear(0x120e22), bottom: hexToLinear(0x3a2440) },
  ambient: { near: [0.05, 0.05, 0.09], far: [0.14, 0.11, 0.2] },
  sun: { ...DUSK.sun, intensity: 0.25, color: [0.6, 0.55, 0.9] },
  fog: { near: [0.05, 0.04, 0.09], far: [0.1, 0.08, 0.16], start: 0.5 },
  shafts: { ...DUSK.shafts, intensity: 0.12 },
  dark: 0.5, darkFar: 0.3,
};
const env = blendEnv({}, DUSK, NIGHT, 0);        // keep the SHAPE of the frozen bg light the same in both
r.setEnvironment(env);
// per frame: blendEnv(env, DUSK, NIGHT, smoothstep(0, 40, t));
```

Keep the **shape** of the frozen background light identical in both envs (shafts geometry, `well`, `sky.glow`
position/radius/levels, fog start/density) — a changing shape re-freezes every frame. Blend colours and intensities
freely. A painted sky layer does not follow `sky.top`/`bottom`: recolour it between tone-index keys with
`createToneClock(layer, keys, { sweep: 0.85, dir: 'down' })`, never with an fx rect over it. The palette must hold
both ends: build it from both envs' ramps, or cross-fade two palettes with `paletteB` / `paletteMix`.

**"Edges pressing to black"** — see §3.11; there is no screen-space vignette operator.

### 3.5 Level 5 — top-down open dark forest, ink green turning gold; corrupted land with light breaking through; crystal cave; mist swamp

Four sub-moods, all top-down, all with the floor `occ 0` and normals up. Use the darkness map to make the corrupted
zones, and a **landing light** where the light breaks through.

```js
// (a) ink green → gold: a low warm key through a canopy, dapples held still, dark zones by map
const ENV_L5A = {
  palette: 'l5',
  sun: { dir: [-0.5, 0.87], color: [1, 0.8, 0.45], intensity: 1.1, wrap: 0.8, face: 0.55,
    cast: { floor: 0.25, floorFar: 0.5 },
    cookie: { kind: 'dapple', scale: 120, contrast: 0.3, speed: 0 } },
  ambient: { near: [0.06, 0.09, 0.07], far: [0.1, 0.14, 0.1], form: 0.5 },
  gi: { sky: [0.05, 0.08, 0.05], skyBelow: 0.2 },
  fog: { near: hexToLinear(0x0e1a14), far: hexToLinear(0x3a4a2a), start: 0.5, density: 1.2 },
  dark: 0.85, darkFar: 0.3, darkAmbient: 0.6,
  lights: { wobble: 0.2, soak: 40, shadow: 8, shadowMin: 0.3, penumbra: 0.2 },
  bloom: { threshold: 0.95, intensity: 1.3, radius: 8, halo: 0 },
  toe: [0.005, 0.007, 0.005, 5], litClamp: 0.7, emissiveGain: 0.5, grade: { dither: 0, ditherFar: 0 },
};
// "light breaking through" where it lands: a SOFT pool, no core, flat on the floor
r.addLight({ x: GAP.x, y: GAP.y, color: [1, 0.86, 0.55], intensity: 0.7, radius: 90, kind: 'point',
  soft: true, aspect: 0.6, gi: 0.25, name: 'breakthrough' });
// (b) crystal cave — CLOSED, emitters only
const ENV_L5B = {
  palette: 'l5', sun: { enabled: false },
  ambient: { near: [0.04, 0.05, 0.07], far: [0.05, 0.06, 0.08] }, gi: { sky: [0, 0, 0], emissiveGain: 1.2 },
  lights: { pool: { k: 2.4, reach: 1.8 }, wobble: 0.2, soak: 40, shadow: 2 },
  dark: 0.85, darkAmbient: 0.85, darkFar: 1,
  toe: [0.005, 0.006, 0.009, 5], toeAlbedo: [0.3, 0.014, 0],
  litClamp: 0.45, emissiveGain: 0.6, bloom: { threshold: 0.9, intensity: 1.4, radius: 6, halo: 0, emissive: 0.3 },
  grade: { dither: 0, ditherFar: 0 },
};
// a plain light at each crystal emitter: intensity 0.5
// (c) mist swamp — a dense medium: fog heavy, shafts from above, mist as fx veils
const ENV_L5C = { ...ENV_L5A,
  fog: { near: hexToLinear(0x243428), far: hexToLinear(0x6a7a5a), start: 0.46, density: 1.6, mist: 0.05 },
  shafts: { mode: 'parallel', dir: [0.2, 1], color: [0.8, 0.9, 0.7], intensity: 0.35, levels: 3,
    streak: { contrast: 0.3 }, sky: 0.15 },
  ambient: { near: [0.1, 0.13, 0.1], far: [0.2, 0.25, 0.18], form: 0.5 },
};
```

Cave transport knobs: `gi.absorption .012`, `gi.solidDepth 6–12` (defaults .008 / 4). Without a `toe` a cave goes to
murk — *test*: 62 % of px in the dark plane, 45 % of 8 × 8 blocks dead; with `toe` ≈ the linear value of the
second-darkest step of your dark ramp (≈ .004–.01) at K 5 plus `toeAlbedo [.3, .014, 0]` and `darkAmbient` .6–.85 it
holds. Add the toe **last, small**: toe .016 at K 5 turned a cave into one flat slate (flat share 2 % → 56 %).

### 3.6 Level 6a — corrupted castle maze, dark purple / blood red, green fire

CLOSED, emitters only, with a **second accent hue**. An accent reads when it is ≥ 40° of hue from the scene's dominant
light.

```js
const ENV_L6 = {
  palette: 'l6',
  sun: { enabled: false },                                   // dark and closed: emitters only
  ambient: { near: [0.05, 0.035, 0.07], far: [0.06, 0.04, 0.09], form: 0.5 },   // 0.04 / 0.05 violet
  gi: { sky: [0, 0, 0], emissiveGain: 1.2 },
  lights: { pool: { k: 2.4, reach: 1.8 }, wobble: 0.15, dither: 0.02, normal: 0.5, soak: 40, shadow: 6,
    shadowMin: 0.35, penumbra: 0.2 },
  dark: 0.85, darkAmbient: 0.85, darkFar: 1,
  toe: [0.007, 0.004, 0.008, 5], toeAlbedo: [0.3, 0.014, 0], actorLight: [0.1, 0.07, 0.12],
  litClamp: 0.45, emissiveGain: 0.6,
  bloom: { threshold: 0.9, intensity: 1.5, radius: 6, halo: 0, emissive: 0.3, glow: { gain: 1.6, radius: 6 } },
  grade: { dither: 0, ditherFar: 0, saturation: 1.05 },
};
// green fire: emissive px + a real light in its own colour; keep the GI level CONSTANT, flicker the shape
P.brush({ z: Z.PROP - 0.004, occ: emisGIOcc(160), emis: 220 }).rect(x - 2, y - 5, 4, 7, GREEN[2]);   // ≥ 2×2 px source
r.addLight({ x, y: y - 2, color: hexToLinear(0x7affa0), intensity: 0.5, radius: 70, kind: 'point', name: 'greenfire' });
```

A green light on purple stone will snap to unrelated entries unless the palette holds **green × purple-stone** mixes:
add `mixRamps([STONE.slice(2, 7)], [GREENFIRE_AT_FULL], { fill: ENV.ambient.near, steps: 7, from: 0, to: 1 })`, and a
`litRamp` of the material's **darkest** steps (`from: 0, to: .5`) for each emitter colour, or a dim fire-lit stone snaps
to the darks of a night-sky ramp.

### 3.7 Level 6b — circular rooftop boss arena under churning black clouds

OPEN sky, weak cool key, heavy cloud masses that **move in their own layer px**, plus a flashing key for the boss.

```js
const ENV_ROOF = {
  palette: 'roof',
  sky: { top: hexToLinear(0x0a0c18), bottom: hexToLinear(0x2a2438) },     // painted sky layer preferred (§8.9)
  sun: { dir: [0.4, 0.9], color: [0.6, 0.65, 0.9], intensity: 0.35, wrap: 0.7, face: 0.5,
    cast: { floor: 0.3, floorFar: 0.6 } },
  ambient: { near: [0.07, 0.07, 0.1], far: [0.14, 0.14, 0.2], form: 0.5 },
  gi: { sky: [0.04, 0.04, 0.07], skyBelow: 0.2 },
  fog: { near: [0.04, 0.04, 0.07], far: [0.09, 0.09, 0.14], start: 0.5, density: 1.1, form: 0.5 },
  dark: 0.5, darkFar: 0.2, darkAmbient: 0.7,
  bloom: { threshold: 0.95, intensity: 1.3, radius: 7, halo: 0, emissive: 0.3 },
  toe: [0.006, 0.006, 0.009, 5], litClamp: 0.6, emissiveGain: 0.5, grade: { dither: 0, ditherFar: 0 },
};
// churning clouds: a kit on the sky plane (band = the plane's own width), in THAT layer's px
life.add(createCloudDrift({ x: 0, y: 20, w: skyLayer.w, h: 70, count: 9, speed: 5, kind: 'mix',
  colors: [CLOUD[0], CLOUD[2], CLOUD[4]], plane: stack.planes[stack.planes.length - 1] }));
// the key seen to move: cloud shadow in whole px, on the play plane and (far) on the planes behind
ENV_ROOF.sun.cookie = { kind: 'cloud', contrast: 0.4, scale: 260, speed: 8, far: 0.6 };
// a boss flash that stays local: steady light for the GI + a flash part with gi 0
const flash = 0.5 + 0.5 * wave(t, 2, 1);
r.addLight({ x: BOSS.x, y: BOSS.y, color: hexToLinear(0xff8a3a), intensity: 0.7, radius: 150, kind: 'point' });
r.addLight({ x: BOSS.x, y: BOSS.y, color: hexToLinear(0xff8a3a), intensity: 0.9 * flash, radius: 150, kind: 'point', gi: 0 });
```

*Measured*: a flash split this way changes 0.00 % of px on the far side of the room (0.31 % unsplit), while its own
side still swings 67 %. A **dapple** cookie with speed > 0 boils; a **cloud** cookie translates by whole px, so only
its edges change. For a film/loop set `env.loop = T` (`periodicEnv(env, T)`) so every period snaps to a divisor.

### 3.8 Finale — campfire + moonlight, warm yellow / moon white

OPEN, a cool moon key + one warm pool. Two accents of different hue, each lighting its own area.

```js
const ENV_FINALE = {
  palette: 'finale',
  sky: { top: hexToLinear(0x0a0e1c), bottom: hexToLinear(0x1c2440) },
  sun: { dir: [-0.45, 0.89], color: [0.62, 0.72, 1], intensity: 0.55, wrap: 0.8, face: 0.5,
    cast: { floor: 0.25, floorFar: 0.5 } },                       // moonlight: a weak cool key
  ambient: { near: [0.06, 0.07, 0.11], far: [0.12, 0.14, 0.22], form: 0.5 },
  gi: { sky: [0.04, 0.05, 0.09], skyBelow: 0.2, emissiveGain: 2.5 },
  fog: { near: [0.03, 0.04, 0.08], far: [0.07, 0.09, 0.16], start: 0.5, density: 1.0, form: 0.5 },
  dark: 0.4, darkFar: 0.2, darkAmbient: 0.7,
  lights: { wobble: 0.2, dither: 0.02, normal: 0.5, soak: 40, shadow: 12, shadowMin: 0.35, penumbra: 0.2 },
  bloom: { threshold: 0.9, intensity: 1.5, radius: 8, halo: 0, glow: { gain: 1.8, radius: 8 } },
  toe: [0.006, 0.007, 0.011, 5], toeAlbedo: [0.3, 0.014, 0], actorLight: [0.1, 0.12, 0.18],
  litClamp: 0.6, emissiveGain: 0.5, grade: { dither: 0, ditherFar: 0 },
};
const fire = life.add(createLamp({ x: FIRE.x, y: FIRE.y, color: 0xffb36b, radius: 96, intensity: 1.3,
  model: 'flame', important: true, name: 'campfire', colors: [FIRE[1], FIRE[2], FIRE[3]],
  spill: { w: 120, h: 90, falloff: 0.7, onMaterial: 0.6 } }));
```

A **campfire** is: emissive px (≥ 2×2; a flame that must read as fire needs ≥ 30–40 px at luma ≥ .70) + a real light
with radius 2–4× the accent + `bloom.glow` (gain ≤ 2, radius 7–10) + `embers` particles. **Flicker the shape, not the
light**: the cast light breathes ≤ 1 % (FLICKER `breath`), the swing is a second light with `gi: 0` at ±10 % of a 30 %
share in 6 held steps a second (`model: 'flame'`). A whole-room light that steps visibly reads as a strobe: *measured*,
±13 % flicker changed 5.6 % of the frame every frame. Keep a smooth swing within ±5 %, or ≤ ±10 % in a few steps per
second (`stepFlicker(t, T, hz, seed, amp)`).

### 3.9 A light that follows the player

There is no automatic follower; you place the light each frame. Three documented ways:

```js
// (a) a plain per-frame point light at the actor's position (any band)
r.addLight({ x: hero.x + hero.w / 2, y: hero.y - 4, color: [1, 0.72, 0.4], intensity: 0.8, radius: 60,
  kind: 'point', soft: true, gi: 0.3, name: 'hero' });

// (b) a CARRIED light: 3 flat levels, weak only on the HERO band — draw the carrier at Z.HERO
r.addLight({ x: hero.x + hero.w / 2, y: hero.y, color: [1, 0.8, 0.5], intensity: 1, radius: 48, kind: 'spark' });
//   env: lights.spark { k: 0.5, reach: 1.5, lit: 0.12, self: 0.2, levels: 3, dither: 0.1, wobble: 0.35 }

// (c) a createLamp that follows a position read every tick (the spill stays at x, y)
const lamp = life.add(createLamp({ x: 0, y: 0, color: 0xffc890, radius: 70, model: 'flame',
  follow: heroPos /* Float32Array [x, y] or { x, y } */, spill: { w: 100, h: 80 } }));
lamp.moveTo(hero.x, hero.y);        // also available: lamp.ignite(), lamp.douse(), lamp.lit, lamp.level, lamp.state
```

`createLamp` options (all optional except x, y): `color` (0xRRGGBB or linear), `radius` 80, `intensity` 1, `kind`
'point', `model` (a FLICKER name, default `steady`), `lit` true, `preset`
(`wall | hanging | beacon | timed | remote | day` — your fields win), `igniteOn[]` / `douseOn[]` event names + `when`
filter, `proximity { radius, hold }` (from a body box's **centre**), `follow`, `timer { delay, travel, duration, rearm,
gutter }`, `switch { layer, rects, off, steps }`, `spill { w, h, shape: 'pool' | 'column', gain, dx, dy, color,
falloff, onMaterial }`, `gi`, `soft`, `important`, `name`, `id`, `seed`, `fade` (douse time s, 0.2), `flame`, `colors`
(flame ramp), `z`, `front`, `events`, `fixture` ('bracket' | 'post' | 'lantern' or its fields), `daylight`, `cap`,
`warm`, `palette`, `plane`, `view`.

FLICKER models: `steady` (base 1, breath .006 / 5.2 s, share 0), `flame` (share .3, wave 'step', 6 Hz, amp .1,
reach .45), `gutter` (base .4, share .6, 'drop', 5 Hz, amp .5), `pulse` (base .4, share .6, 'sine', 1/2.4 Hz),
`neon` (base .65, share .35, 'drop', 12 Hz, amp .25), `strobe` (base 0, share 1, 'square', 2 Hz). States:
OFF → (fuse: `timer.delay` + distance / `timer.travel`) → KINDLING (12 ticks: radius .3× → 1.1× → 1×) → LIT →
GUTTER → SPENT; emits `lamp:lit` / `lamp:out` with `{ id, x, y, lamp }`. Presets: `wall { model: 'flame', radius: 80 }`,
`hanging { model: 'flame', radius: 64 }`, `beacon { model: 'pulse', radius: 110, important: true }`,
`timed { model: 'flame', lit: false, timer: { duration: 8, gutter: 1.5, rearm: 2 } }`,
`remote { model: 'steady', lit: false, timer: { delay: 0.2, travel: 240 } }`, `day { model: 'flame', radius: 80,
daylight: true, cap: 0.3 }`. `DAYLIGHT = { intensity: .4, radius: .6, spill: .5, spillGain: .45, gi: .5, glass: .65,
warm: .5, cap: .3 }`. `FIXTURES = { bracket: { w: 5, h: 7, arm: 5, post: 0 }, post: { w: 5, h: 7, arm: 0, post: 22 },
lantern: { w: 6, h: 8, arm: 0, post: 0 } }`; the glass glows at `[0, 90, 150, 210]` by step.

`createHanger({ x, y, len, chain: 'rope' | 'chain' | 'rod', bob: { w, h, draw }, bump: true, light })` — presets
`lantern, sign, crate, bell, hook`; idle sway + a pendulum that rings when pushed (`push(vx)`), `tip`, `glow`;
`light` takes the lamp options above. **A hanger's spill is anchored at the bob's REST point** (pivot x,
pivot y + `len` + half the bob), never the swinging bob — so the planes behind stay rigid.

### 3.10 Darkness: map, gobos, caster rects

```js
env.dark = 0.85; env.darkFar = 0;                  // 255 in the map = dark 0.85; the background stays lit
const cols = 120, rows = 45, dark = new Uint8Array(cols * rows);   // 8 px tiles over a 960 × 360 scene
for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
  dark[y * cols + x] = Math.max(0, Math.min(255, (x - 50) * 32));
r.setDarkMap(cols, rows, dark, { x: 0, y: 0, tile: 8 });       // once, after setLayers
```

- Read **bilinearly at each play-plane / foreground px's WORLD position**; the background uses `env.darkFar` only
  (eased at `darkFarRate` 3.5 / s). **Set `darkFar` explicitly** or the background takes `env.dark` in full.
- With `dk = dark × map`: the key dims by dk, the skylight share of the GI by dk, the fill by `darkAmbient × dk`
  (default .6: 40 % of the fill survives, form stays). **Point lights and emitter GI are not dimmed** — they make
  pools. The array is NOT copied: mutate it and call `setDarkMap` again; `clearDarkMap()` on a scene change.
- **Gobo** (lattice, blinds, leaves): the shadow model cannot cast a lattice — cast shadows march a solid 2D mask and
  depth-offset shadows extrude. Use the darkness map at **1 px per texel** with a transmission function, and reuse
  that function for beams, motes and mist. `tile > 1` blurs thin bars; make the lattice itself `occ 0`.
- **Caster rects**: `r.setCasterRects(new Float32Array([x, y, w, h, …]), n)` — static solids objects own (a gate, a
  hatch), max 64, values copied, call again when the set changes. Movers do not belong here.
- Lit fx (`fx.style({ lit: true })`) dim with the map too.

### 3.11 "Edges pressing to black" — the vignette question

There is **no screen-space vignette operator in the engine** (see UNVERIFIED). `style.md` §13 lists vignettes among
the generic pixel-art clichés to avoid ("Smooth radial gradients, airbrushed glows, lens flares, vignettes, soft drop
shadows, glow discs round every light"). The engine's own answer to "the edges go dark" is three mechanisms:

1. **`env.frame`** — `[r, g, b]` or `{ color, z }`: EVERY px nearer than z (default .18: NEAR .06 and FORE .14 join
   it) outputs that one flat colour — no light, no bloom, no dither. `frame: { color, z: 0.1 }` moves the line (NEAR
   flat, FORE lit). A near layer that must show lit detail goes **past** it: between .18 and .28 it gets `fgLight`
   (.1) of the key and GI rising to full at .28 — give it its own emitters or rim light, or set `fgLight` .3–.5.
2. **Framing masses** at z .2–.26 — `frameRock` (facets), `frameMember` (beams, posts), `frameRail`, `frameLeaves`
   (pointed-leaf clusters), 10–20 % of the frame, anchored at the corners and ends, out of the action band, a break
   every `S.px(30)`–`S.px(60)`, `occ 0`. Or unlit ink in two or three tones: `inkPost`, `inkCoil`, `inkRope`,
   `inkChain`, `inkLeaves`, `inkForm` with `inks: [darkest, +1, +2]` on a layer at z .2 (`ink*` write flat normals
   and FINAL tones; give them `emis: 4–10` if a strong key still lifts them). In a **dark** scene a weak key cannot
   model z .2–.26: rim the masses from a light near them (a soft `'point'` placed so its edge grazes them) or keep
   them flat ink with a 1 px lit edge row toward the light.
3. **The darkness map** for darkness that belongs to *places* (world px) — a corridor mouth, the corrupted land, the
   far end of a hall. It is world-anchored, so on a scrolling top-down world it reads as "this region is dark", not
   "the screen edge is dark".

---

## 4. MATERIAL / SURFACE RECIPES

### 4.1 One call

```js
paintSurface(pb, shape, form, material, { z, clip, part, ztest, shade, origin })   // → px written
paintSurfaces(pb, [{ shape, form, material, z, clip, part, shade }, …], { z, dz, ztest, origin })
```

Per px of the shape the form gives a frame (`u, v, du, dv, nx, ny, dz, k`); the material's pattern returns a whole
ramp step in `u, v`; wear adds its marks; the px is written with the form's normal, the material's occluder, emission
and light props, and a depth byte = base `z` + form `dz` + pattern `dz`, kept within ±6 bytes (`RELIEF_BYTES`).
`origin: [x, y]` is where a FREE form's (`formFlat()` with no origin, `formRelief`, `formBevel`) inside is counted
from — give a thing drawn at several places its own foot and its pattern, bumps and wear come out the same wherever
it stands (`paintRecipe` does this per instance).

`Material = { ramp, body?, pattern?, wear?, vary?, emis?, occ?, light?, detail?, seed?, unit? }`

| field | meaning |
|---|---|
| `ramp` | YOUR colours, dark → light; the same ramp serves every form |
| `body` | the step the surface sits on (default the middle) — mid-tone, leave steps above and below |
| `pattern` | `(FRAME, material) => whole step offset`, laid in `u, v`; `null` = plain |
| `wear` | 0..1 or `{ amount, step, run, cluster }`: ragged marks 2 … `run` px long, one or two rows tall, in patches; off below `detail` 0.67 |
| `vary` | 0..1: how much whole cells differ in tone (0.3) |
| `emis` | emission byte 0..255 |
| `occ` | 0 casts nothing · `OCC_CAST` a form · 255 a slab |
| `light` | `LightProps { receive, gloss, transl, reflect, unlit }` |
| `detail` | 0..1, the plane's level of detail (`stack.planes[i].detail`) |

### 4.2 `patternOf` kinds (all twelve)

`patternOf(kind, { cell, joint, jitter, seed, step, relief, … })`; `patternSum(a, b, …)` adds steps and depth.
`cell` is `[along u, along v]` in **surface** px or ONE number = the unit's **short side** (the kind keeps its own
proportions). `step` = the joint's offset (−1), `relief` = depth bytes a joint sits back (2; 0 = none).
`PATTERN_MIN_PX = 3`: where a cell would be under 3 screen px along one axis the pattern drops the joints crossing
that axis and keeps the lines running along it; under 3 px both ways, or `detail` < 0.34, it keeps only the drift.

| kind | lays | extra options | default cell `[u, v]` @360 |
|---|---|---|---|
| `'courses'` | blocks in courses, staggered + jittered joints, some two courses tall | `jitter` 0..0.5, `tall` 0..1 | [18, 8] |
| `'boards'` | long members side by side with butt ends | `along: 'u' \| 'v'`, `jitter` | [34, 5] |
| `'panels'` | a grid of plates with seams | `stagger`, `bevel` | [24, 16] |
| `'tiles'` | panels with every other row shifted half a cell | `stagger`, `bevel` | [12, 12] |
| `'scales'` | rows of overlapping rounded lobes, each shading the row under it | — | [10, 8] |
| `'weave'` | strands over and under | — | [6, 6] |
| `'clumps'` | small rounded lumps with creases between | `gap`, `lightV` | [11, 8] |
| `'streaks'` | long thin lenses of another tone | `along`, `amount` | [70, 5] |
| `'cells'` | angular cut cells, a share of their borders cracked | `cracks` 0..1, `shear` | [17, 28] |
| `'grain'` | texture at three scales: patches that follow courses, lumps, flecks | `align: 'rows' \| 'cols' \| 'facets' \| 'none'`, `small` | [38, 10] |
| `'marks'` | sparse 2 px flecks only | `amount` | — |
| `'none'` | nothing | — | — |

`patternMark(kind, c)` is the mark size a check reads from a cell `c` (the geometric mean of the unit's two sides).
A plan file takes the same twelve kinds (`PLAN_PATTERNS`) with `cell` as a fraction of the frame's shorter side.
Write your own pattern when no kind fits: `(F, M) => step` reading `F.u, F.v`, setting `PAT.dz / PAT.nx / PAT.ny /
PAT.emis`; `frameHash(F, cell, seed)` gives a seeded value per cell; `facingPattern({ light, lit, shade })` steps
the albedo by which way the form faces (for an unlit surface, and far masses that must hold form under haze).

### 4.3 Which form for which thing

| kind | call | when the thing… |
|---|---|---|
| face-on | `formFlat({ origin })` | faces the viewer squarely; far cut-outs; UI plates; **a top-down floor** (plus a brush normal) |
| a tilted plane | `formPlane({ origin, pitch, yaw, roll, horizon, vanish, axes, normal, tilt, depth, span })` | is flat and turned away. `pitch > 0` faces up (top edge farther), `< 0` down; `yaw > 0` faces left, `< 0` right; `roll` turns it in the picture; `horizon` (a y) makes rows converge; `vanish: [x, y]` the same for a wall running into depth; `axes: [ax, ay, bx, by]` gives the projection outright with `normal: [nx, ny]` — **use it for an oblique box top, a sheared side, the top and side of a box seen from above**. Angles clamp at 83° |
| round | `formRound({ of: 'sphere' \| 'dome' \| 'cylinder' \| 'cylinderX' \| 'cone', box, bands, light, cut, tilt, frontal, depth })` | turns continuously about an axis or a centre. u wraps (arc length), so patterns crowd toward the limb. Tone falls in **bands that follow the form** toward `light` (default `[-0.5, -1]`); `bands: 0` picks 3/4/5 by the box; `cut: [a, b, …]` sets your own band limits; `tilt: [lit, …, shade]` sets how hard the key models each band (a soft mass wants `[0.6, -0.3]`). Never ring × sector cells |
| an organic mass | `formRelief({ shape, round, bulge, bumps, facets, tilt, grain, ledges, seed, depth })` | is irregular: relief from its own outline |
| an edge profile | `formBevel(shape, { width, profile: 'bevel' \| 'chamfer' \| 'round' \| 'ridge' \| 'groove', tilt, facets, depth })` | is a slab, a board, a sunk panel, a blade, a fold. `ridge` = the whole shape slopes up from its edge to its middle line (**a hipped or pitched mass seen from above**) |
| a height field | `formHeight(base, { height: (u, v) => px, gain, facets, tilt, depth })` | has relief you can write as a function |
| ridges on a base | `formRidged(base, { along: 'u' \| 'v', period, profile: 'round' \| 'saw' \| 'step' \| 'vee', depth, tilt, jitter, seed })` | is fluted, pleated, lapped, stepped, furrowed |
| facets on a base | `formFacet(base, { cell, seed, tilt, shear })` | is cut into angular faces |
| built forms | `shapeNormals(pb, x, y, w, h, 'sphere' \| 'dome' \| 'cylinder' \| 'cylinderX' \| 'cone' \| 'box', o)` | one flat mid tone first, then a quantised normal field. Over 40 px on the short side, sphere/dome switch by themselves to `bandNormal` (bands that follow the form). `bands: n` at any size; `bands: 0` keeps the cells |

`formRelief`, `formFacet`, `formRidged` **drop out under 3 px** and the base form stands alone — do not fight it with
a smaller period. Two faces of one fold are two surfaces with two forms: the difference in their normals is what
makes the key separate them.

### 4.4 Edge treatments

```js
shapeEdge(shape, { kind: 'wobble' | 'chip' | 'scallop' | 'step', amp, cell, seed, share, sides })   // → Shape
```

`wobble` wanders in by 0..`amp` px over `cell` px (hand-cut, worn); `chip` takes whole-px bites from a `share` of the
cells; `scallop` is a row of arcs `cell` wide and up to `amp` deep; `step` sets runs of `cell` px back by 0..`amp`.
Defaults: `amp` 2, `cell` 8 (as at 640×360, scaled), `share` .35, `sides: 'all'` (`'top' | 'bottom' | 'left' |
'right'`). An edge only **removes** px, so make the source generous. Break a silhouette at three scales: the big
outline (the source), the middle (lobes, an `or` of a second shape, a `sub` of a notch) and the small (`shapeEdge`).

Grid-surface brushes (need `ctx.surface` or a `maskSurface`): `erodeEdge`, `edgeStep`, `depthFalloff`, `reliefZ`,
`cornerChips`, `capColumn / capOwner / capZone`, `scatterRuns(S.tops)`. `skySmooth`, `backEdge` for exposure and a
ragged back-structure outline.

### 4.5 Material recipes worth reusing

| material | recipe |
|---|---|
| **stone courses** | `createMasonry({ courses: [11, 9, 12, 10], joint: 26, jitter: 7, tall: 0.2, seed })` → `wall.at(x, y)` = `{ joint, id, lx, ly, cx, cy, … }`; `blockNormal(c, seed, { tilt: 0.4 })` → `BLOCK_N`; `L.brush({ z, occ: 0, nx: BLOCK_N.nx, ny: BLOCK_N.ny })`; `L.zb = zb + (c.joint ? 3 : 0)`; `rampAt(R, 5 + textureStep(x, y, seed, { block: c, mid: 0, small: 0.02 }))`. Or as a material: `patternOf('courses', { cell: [18, 8], jitter, tall })` + `patternSum(…, patternOf('streaks'))` for a second scale |
| **wood planks** | `createPlanks({ width: 12, length: 150, jitter: 0.5, seed })`; `boards.at(y, x)` for vertical boards (`c.ly` across the board), `blockNormal(c, seed, { tilt: 0.5, swap: true })`, `textureStep(…, { block: { cx: c.cy, cy: c.cx }, align: 'cols' })`. As a pattern: `patternOf('boards', { along: 'u' \| 'v', cell: 5 })`. Floors: `patternOf('boards')` on `formFlat`/`formPlane` |
| **grass** | floor `occ 0`, normals up `ny ≈ -0.7`, patches tilted ± .25 in `nx` so the LIGHT makes the patchwork; `textureStep` with `course: 2, run: 24`; `clumpTone(x, y, seed)` (`cell` 8, `aspect` 1.4, `gap` .14) for stones/clods/leaf clusters as lit forms; `patternOf('clumps')`; `bladeFan(pb, x, y, { n, len, width, spread, droop })` for tufts |
| **dirt / forest floor** | `patternOf('clumps', { gap, lightV })` + `patternOf('marks', { amount })`, `clusterGate(x, y, seed)` (`quiet` .62 ≈ 30 % detail, patches ~35 × 22 px) to place the detail, `strata` for lenses |
| **foliage** | `crownMass(pb, { clumps, gaps, droop, flat })` (normals per clump) or `scallopLine(P, { rMin, rMax, gap, lit })` on a Plate for tree lines, `markMass(pb, mask, { mark: [3, 2], minDist: 2.2, cell: 10 })` for ivy/scales/shingles/gravel, `bladeFan` for leaves. `patternOf('scales')` for overlapping lobes |
| **water / liquid** | `light: { reflect, receive, gloss }` + a reflection of each plane in that plane. Baked: `bakeReflection(dst, src, { axis: 'y', line, x, y, w, h, shift, tone, gap, jitter, row, stretch, smear, fade, strength, emis, field, t, keep, onMat, mode, side, seed })` **after** everything it shows is painted (`mode: 'tint'` recolours existing px, `'put'` writes empty px too). Live: `createReflection({ axis, line, …, src: [zNear, zFar], field, hz, lift, streaks })` → `update`, `light(x, y, color, radius)`, `drawFx`. Per frame: `fx.mirror(x, y, w, h, srcY, tint, alpha, phase)` with `fx.mirrorStyle({ row, jitter, gap, stretch, src })`. Each plane mirrors **itself** (`bakeReflection(L, L, { line: ctx.toLayerY(name, lineWorldY) })`); one screen-space mirror of the whole frame slides against every far plane. `tone(c, under, reflect)` decides what a mirrored colour becomes — a mix toward the surface's own colour; identity reads as a second object lying on the floor. Ripples on dark water are reflections, not lit surfaces: `lit: false`, coloured from what they reflect |
| **crystal** | `patternOf('cells', { cracks, shear })` or `formFacet(base, { cell, seed, tilt, shear })` for cut faces, `light: { gloss: 0.5, receive: 0.5 }`, `emis` on the faces that glow (a few, small), a real light at the cluster, `bloom.emissive` low. In a dark cave the `gi.emissiveGain` 1.2–3 makes a 2 px cap's pool reach its radius |
| **clouds / mist** | `cloudField(P, { top, bottom, cover, cell: [90, 22], tones: { shade, body, lit, rim }, light, seed })` (tone indices on a Plate, lit edge toward the light, shaded bellies); `cloudBank` on the horizon; `heapFloor(pb, x, y, w, h, tones, { lightX, far, lobe, form })` for a floor of mist seen from above (tones `[valley, body, rim, sparkle]`, the valley tone ONLY in the valleys); `fogBank(P, { top, depth, roll, cell, light, lights, wisps })` for a band with a rolling lobed top; per-frame `fx.veilRect` / `fx.plume` volumes with `veilTones(behind, color, amounts, mode, absorb)` in the palette |
| **cloth** | `formRidged(formPlane({ origin, yaw }), { along: 'v', profile: 'vee', period })` with `light: { transl: 0.4 }` (thin, lit from behind); `patternOf('weave')`; `buildCanvas(pb, x, y, w, h, { ramp, shape, seam, seamStep, patches, ragged, crown })`; `createNet` for a cloth grid in the wind |
| **metal** | `light: { gloss: 0.3–0.8 }` + a normal (a flat fill has no highlight): `shapeNormals(…, 'cylinder' | 'cylinderX' | 'box')` or `formBevel`; silhouettes near strong lights in steps 0–1 of their ramp or they turn brown; `weatherStains` / `weatherRuns` for rust and grime hanging down in clusters (`amount` .3, limit with `z: [z0, z1]` / `only(c)`) |

### 4.6 How a material answers light

`light: { receive, gloss, transl, reflect, unlit }` is written through the buffer's brush as a **material id**: 32
rows a page, values held in steps of 1/16 (`materialId(props)`; it throws past 32 — merge materials that differ by
less than a step).

| prop | range | the composite does | start |
|---|---|---|---|
| `receive` | 0..2 (1) | `L = fill + receive × (key + bounce + lamps)` | 0.3–0.6 to keep its own ramp under a coloured light |
| `gloss` | 0..1 (0) | adds the LIGHT'S OWN colour in at most two flat levels where the normal faces the light's mirror direction, under the bloom threshold | 0.3–0.8 |
| `transl` | 0..1 (0) | adds albedo × transl × (the key its front does not get + the area glow at its own layer position) | 0.3–0.7; needs a source behind |
| `reflect` | 0..1 (0) | a reflection lands only where `reflect > 0`, by that share | 0.4–0.8 |
| `unlit` | bool | albedo is the final tone: no key, fill, bounce, lamps, toe, bloom or dither; haze and fx still apply; wins over `env.frame` | `true` for framing ink and plates |

`--view material` shows the ids (0 dark grey, every other id its own flat hue).

### 4.7 Recipes, sets and fields — repeated things

**Rule: nothing is stamped twice.** A thing that appears more than once is a recipe drawn with a new variation each
time.

```js
createRecipe(parts /* (v, R) => RecipePart[] */, spec /* your knobs */, { size, lean, sag })   // → Recipe
recipeVary(recipe, n, { seed, window, tries })                 // → n variations, each unlike the `window` before it
paintRecipe(pb, recipe, v, { x, y, k, w, h }, { z, detail, contrast, seed, ztest })   // one instance → { box, px, parts, v }
stampSet(pb, recipe, places, { seed, window, detail, contrast, z, distinct, retries, twin })   // → Instance[]
objectSpread(instances, { window })                            // → 0..1; 0 = two are the same thing; a clean set is over 0.12
rampContrast(ramp, contrast, mid)
fieldOn(pb, form, shape, recipe, { minDist, density, bands, size, contrast, detail, thin, z, depth, minK, max, mask })
scatterSurface(form, shape, { minDist, density, seed, max, minK, mask })   // → Float32Array rows [x, y, k, u, v], far → near
massRecipe({ ramp, edge: 'soft' | 'hard', size, shade, lit, light, lobes, tones, tilt, pattern, wear, cast, props, flat, cell, frontal })
massField(pb, x, y, w, h, { ramp, edge, ground, body, size, scale, bands, minDist, thin, seed, z, recipe })
```

- A part is `{ shape, form, material, z | dz, lod, keep, edge, far, clip }`. `place.x, y` is the **middle of the
  instance's foot**. `size` is `[w, h]` as at a 360 px short side; `place.k` scales it; `place.w, h` set it outright.
- `spec` entries are `[min, max]` or `[min, max, 'int']` and arrive as `v.<name>`. Put the differences a viewer would
  notice in the spec: proportions, how many of a feature, whether a feature exists (`R.has`), where it sits.
- `places` for `stampSet` is a list of `{ x, y, k?, detail?, contrast?, z? }` or the rows `scatterSurface` returns.
  `stampSet` **re-draws an instance while it reads as a copy of a neighbour** (`distinct`, `twin`).
- `fieldOn` needs a form with `to` (flat, plane, round). `bands` (4) cut drawn size into steps so the eye counts depth
  planes; `contrast: [far, near]` (`[0.55, 1]`) and `detail: [far, near]` (`[0.25, 1]`) fall with them;
  `thin: [far, near]` (`[0.5, 1]`) keeps a far band from turning to noise; `depth` = bytes from the nearest band to
  the farthest (6). `fieldOn` **paints OVER what is there** — lay it first.
- `massRecipe`: `shade` (0.34) and `lit` (0.24) are shares of each form's px, so the shade side has that width at any
  size; `tones > 0` also steps the albedo by band (a mass behind the play plane needs that to hold its form).
- `massField` is the commonest field in one call: a ground plane to the horizon with `massRecipe` scattered on it by
  `fieldOn`. Its result carries one entry per size band (`lineY`, `crestY`, `v`, `lit`, `body`) — what a row-driven
  kit reads: `createPerspPlane({ ...crestRows(field) })` or a `createWarp` over a band's rows.

**Is it a copy?** `regionSign(src, box | shape, { grid, zMin, zMax, bg })`, `signLikeness(a, b, { flip })` →
`{ shape, inner, all, flipped }`, `regionLikeness`, `likenessTable(signs)`. `all ≥ LIKENESS_TWIN` (0.88) means the
same thing drawn twice; the measure ignores place, size and frame, counts a mirrored copy as a copy, and averages out
speckle. For a rendered frame: `refkit objects <img>` and `refkit regions … --plan`.

---

## 5. LIVING KITS

One manager, one wind. `createLife({ wind, particles, events, collider, emit, view, seed, disturbers, loop })`;
`life.add(kit)`; `life.actor(box, vx, vy)` before `life.update(dt, camera)`; per frame
`life.draw(r.batch, 0, r.camera)` (pass 0 behind the actors) → draw the actors → `life.draw(r.batch, 1)`;
`ps.drawInto(r.batch, r.fx, amb.styles)`; `life.drawFx(r.fx)`; `life.lights(r)`; `life.areas(env)`.
`window.__px.life = () => life.stats`.

Shared options: `seed`, `colors` (0xRRGGBB from your ramps, in the kit's own order), `preset`, `z`, `front` (the
share of instances, or ≥ 0.5 = the whole kit, drawn in pass 1), `density`, `windGain`, `plane`, `unit`. An unknown
lamp preset throws. Every length in the table is the DEFAULT as at a 360 px short side; a length you pass is px of
your own frame.

| factory | key options (default) | presets | what it does / where it fits |
|---|---|---|---|
| `createBlades(o)` | `x, y, w, count, height` 7, `heightVar` .35, `stiff` 65, `damp` 7, `reach` 9 | grass, reeds, wheat, sprouts | ≤ 48 three-point blades on the line y, one spring each; they lean away from a body and spring back. L2 forest floor, L5 forest |
| `createStrands(o)` | `x, y, w` 0, `len`, `lenVar` .3, `nodes` 5, `loops`, `leaves`, `gain` 1 | vine, rope, chain, ribbon, root, beads | `w: 0` one strand, a width a curtain (~18 per 100 px); the tip lags the root. L2 vines, L1/L6 chains, L3 roots |
| `createFringe(o)` | `x, y, w, len, sway` 1, `rows`, `shape` | moss, cloth, icicle (rigid), beads | a ragged mass under an edge; rows shear by whole px, in sections. Moss under ledges, cloth under a canopy |
| `createSpan(o)` | `x0, y0, x1, y1, sag` (len/8), `strands`, `dangle`, `fray`, `riders[]` or `every` + `rider`, `sim` false | cable, rope, garland, bulbs | a line between two points: closed form, or a verlet rope with `sim: true`; riders: bulb, flag, bead, drop |
| `createHanger(o)` | `x, y, len, chain` rope / chain / rod, `bob { w, h, draw }`, `bump` true, `light` | lantern, sign, crate, bell, hook | idle sway + a pendulum that rings when pushed; `tip`, `glow`; `light` = lamp options. L1/L6 castle lanterns, L3 hanging lamp |
| `createNet(o)` | `x, y, w, h, cols, rows, pin` top / corners / sides / four, `fill`, `windResponse` | net, banner, sail, awning | a cloth grid in the wind, dragged by bodies; lines or filled cells |
| `createLamp(o)` | see §3.9 | wall, hanging, beacon, timed, remote, day | off → kindling → lit → gutter → spent; emits `lamp:lit`, `lamp:out`. **Torches, candles, the campfire, the green fire** |
| `createCritters(o)` | `spots[]` or `x, y, count, spacing`; `scare` 56 (px, a body box's centre to the home), `back` 1.7, `perch` top / under / none | birds, bats, fish, insects | perch, flee, away, return; `scatter(x, y, r)`; perches snap to the collider. Bats under arches (L1/L6), birds on the roof (L6b), fireflies/insects (L2/L5) |
| `createAmbience(ps, rows, { plane })` | row: `source` shaft / opening / view / emitter / light, `emit`, `rate`, `x, y, w, y0, y1`, `mask`, `lamp`, `parallax` | – | emitters bound to lit places; alpha masked by distance to the shaft or the lamp. Motes in the breakthrough light (L5), dust round a candle (L3) |
| `createRotor(o)` | `x, y, r, blades, speed` (rad/s), `windGain, inertia, squash` 1, `steps`; `colors [spar, panel, hub]` | sail, prop, wheel | blades round a hub; `spin(dw)`, `moveTo`. A castle windmill / a wheel |
| `createDrifter(o)` | `path` or `x, y, dx, dy`; `speed` px/s, `mode` wrap / ping, `bob { amp, period }`, `w, h, shape` crate / hull / pod / buoy, `draw(b, x, y, kit)`, or `art: { layer, name, art }` | – | a body that travels, closed-form in scene time; `carry(kit, dx, dy)`, `tie(span, end, dx, dy)` |
| `createBobber(o)` | rest `x, y`, `bob, sway, lean, press`, `moor: [{ x, y, dx, dy, slack }]`, body as a drifter | – | a moored body: bobs, leans, dips under a load |
| `createCloudDrift(o)` | band `x, y, w, h`, `count` (w / 90), `speed`, `kind` wisp / puff / mix, `size` (wisps 44–120 px, puffs 26–64), `shear` .5; `colors [shade, body, light]` | – | clouds that cross a band and wrap, the rows sliding past each other: **make the band the plane's own width**. L6b churning clouds |
| `createPainted(o)` | `layer` (the baked buffer), `name`, `art` (a sprite), `x, y, anchor, mode` z / over / under, `z, tilt, flip, follow` | – | painted art moved in whole px **inside its own layer**, so it is lit, hazed and scrolled as the layer is; `moveTo`, `tiltTo`, or carried by any mover |
| `liftArt(layer, x, y, w, h, o)`, `createRowDrift(o)` | `{ z, where, keep }`; `layer, name, rows: [{ y, h, speed, z }]`, `tile` mirror / repeat | – | cut what the bake painted out as a sprite to move; rows of a baked field that slide past each other, 1–3 px/s apart (mist, far water) |
| `createDeck(world, o)` | `w, h` 4, `oneWay` true, `lip` 2, `tilt` 3 | – | the COLLISION of a ride (a mover-world solid); `standing(actor)`, `lift(x)`, `riders` |
| `createFloater(o)` | `water, x, w, h, draft, sink` 1.5, `heel` .05, `recoil` .25, `speed, stroke, range, tilt` 3 | – | a body afloat in a `createWaterSurface`'s line (the swamp) |
| `createSafeSpot(world, o)` | `margin` 24, `drop` 3, `decks` ride / shore | – | `note(actor)` every tick, `restore(hero)` after a fall |

Simulated effects (`fxkit/`):

| name | signature | notes |
|---|---|---|
| presets | `emitterPreset(name, over)`, `defineEmitters(ps, { name: over })` → ids | `smoke steam fire embers sparks rain snow leaves petals dust motes spores drip splash spray bubbles ash`; all greys until `colors`; sparks, drip, rain and snow report contacts in `ps.hits` |
| weather | `createWeather(ps, { kind, density, sheets, collider, splash, water, colors, view, seed, lit, actors })` → + `refresh()` | `kind`: `rain, snow, leaves, petals, ash, dust`. Closed-form drops on sheets at depths, wrapped round the view, drawn as fx air. Sheets `[{ parallax, share, z? }]` nearest first, shares sum to 1 (default `[{ parallax: 1, share: .6 }, { parallax: .6, share: .4 }]`). Only the play sheet collides |
| pour | `createPour({ x, y, width, rate, colors, emissive, light, water })` | a falling column; with `light`, one light rides the head down and one sits at the landing |
| jet, puffs | `createJet({ x, y, dir, len, idle, tell, active, push, preset, puff })`, `createPuffs({ x, y, preset, colors, len, rate, sizes, plane })` | a vent on a clock; smoke/steam as opaque stepped blobs lit by the scene (`colors [lit, body, shade]`), never alpha discs |
| water | `createWaterSurface({ x, y, w, cols, tension, damping, spread, amp, depth, colors, mirror, splash })` | coupled springs: `splash(x, v)`, `heightAt(x)`, `floatOn`, `press`, `wake` |
| collider | `createCollider({ tilemap, heightfields, rects, water, mask })` | one `solidAt / waterAt / surfaceY`; `addRect`, `moveRect` |
| cells | `createCells({ x, y, w, h, layer, renderer, palette })` | sand, water, smoke, fire as cells in the play layer (≤ 16 384 cells). Fire cells change the emissive byte — keep the region small or it boils the GI |
| plane | `createPerspPlane({ horizonY, baseY, pFar, pNear, marks, on, view, rigid, rowY })` | crest / tuft / streak marks to the horizon over a baked plate. Keep `pNear` > `pFar` |

**The bridge**: `bridgeLife(events, life, table)` — one row per event type: `puff: [r, speed, life?]`,
`burst: [name, count?, angle?, spread?]`, `disturb: [r, v?]`, `scatter: r`, `when: (e) => boolean`.
`splitTable(table)` → `{ feel, life }` when the table also carries `createFeel` keys.

**Planes.** Every kit above (ambience keeps its own row `parallax`) and `createPuffs` takes `plane`: a `layerStack`
plane, a LayerDef or `{ parallax, z, scale }`. Its x, y and sizes are then THAT layer's px; the manager draws it at the
plane's depth and scrolls it with the layer to the pixel, so `rigid.mjs` passes with it moving. Give it the plane's
tones (`stack.tone`). It feels no body; behind the play plane a lamp is its glass and its spill only.

**Budgets**: kits updated / drawn / lit within `S.px(40)` / `S.px(96)` / `S.px(160)` of the view; **10 lamps lit per
frame** (`maxLights`, nearest to the view centre, `important` first) and the engine's own 12 lights in full — a flame
lamp is 2; **8 spill areas** (`env.areas`, `maxAreas`), never culled by the view; blades 48 per patch, strands ~18
per 100 px; 16 disturbers a tick; particles = the pool's `capacity` (weather takes none of it).

`round.mjs` rows: `life` passes when the page sets `__px.life = () => life.stats`, `active ≥ 6`, and for a game
`reactive > 0` and `reacted > 0` after a piloted run. `motion cover`: ≥ 45 % of 16×9 screen tiles and ≥ 20 % of each
depth plane change at a still camera. `motion by area`: every plane over 8 % of the frame moves ≥ 6 % of its own px
(under 1 % = static → STILL MASS).

---

## 6. AUDIO

### 6.1 The graph and the API on the app / scene

```text
music tracks ─▶ duck ─▶ [music] ─┐
stingers ───────────────▶ [music] ├▶ low-pass ─┐
ambience ─────────────▶ [ambience]┘            ├▶ [master] ─▶ limiter ─▶ out
sfx voices (gain ▶ pan) ─▶ [sfx] ───────────────┤
ui voices ───────────────▶ [ui] ────────────────┘
```

`createApp({ …, audio: { manifestUrl | manifest, storageKey, pauseWhenHidden, preloadSfx, voiceBudgets, muted,
stream, sfxCapMB, seed, trace } })` creates `app.audio` (or accepts an instance: anything with a `play` function).
`createApp` moves the listener to the camera centre every frame and plays a scene's `score` from the scene clock.

| member | does |
|---|---|
| `app.audio.play(id, { x, y, gain, pitch, pan, delay, bus })` | one-shot; returns a voice token for `stop(token, fade)`. With `x, y`: pans over ±340 px, **no attenuation within 150 px, silent beyond 780 px** |
| `app.audio.stop(token, fade)` | stop a one-shot |
| `app.audio.loop(id, { x, y, gain, pitch, fadeIn })` | a loop bed → handle `{ id, playing, pending, stop(fade = 0.12), setPosition(x, y), setGain(g, time = 0.05) }` |
| `app.audio.sfxLoop({ id, key, on, x, y })` | the same by key (handy from an event) |
| `app.audio.setScene(id, o)` | cross-fades music + ambience, decodes the scene's sound set |
| `app.audio.preloadScene(id)` / `preload(ids)` | opens the next scene's streams and fetches its sounds ahead of a transition |
| `app.audio.stinger(id, o)` | one-shot music cue that ducks the music under it |
| `app.audio.duck(amount = 0.35, hold = 1, attack = 0.08, release = 0.9)` | dip the music |
| `app.audio.setLowpass(mode, time = 0.25)` | `'off' \| 'pause' \| 'underwater' \| Hz` (pause 900 Hz, underwater 520 Hz) |
| `app.audio.setVolume(bus, v)` | `master \| music \| ambience \| sfx \| ui`; defaults 1 / .8 / .8 / 1 / .9; persisted to `localStorage` under `storageKey` |
| `app.audio.note(voice, n, { len, gain, delay })` | one synth note on the MUSIC bus; returns its length (0 = not played: before the gesture, muted, or 32 notes already sounding) |
| `app.audio.setListener(x, y)` | world px (createApp does it) |
| `app.audio.stats()` / `idStats(id)` | `{ state, music, ambience, failed, fallbacks, fallbackIds, missing, sfxMB }` / `{ calls, starts, limited }` |
| `app.audio.enabled` | `false` with `?mute=1`, no Web Audio, or `opts.muted` — the same API as silent no-ops |

Voices: **24 sfx + 6 ui**. Per id: at most `max` at once (default 3, the oldest fades), `cooldown` .02 s, and a token
bucket of `rate` starts per second (12) with `burst` 3. The context is created lazily and resumed on the first
pointer/key/touch; what was asked for before that starts on unlock (the scene's music and ambience, and every
`loop()`); one-shots asked for before the gesture are dropped. Audio suspends while the tab is hidden.

**A looping music track per chapter** — the manifest route:

```js
// scene.enter:
app.audio.setScene('ch3');            // cross-fades to scenes.ch3.music + .ambience and decodes scenes.ch3.sfx
```

**One-shot sfx positioned in the world** — `app.audio.play('gate_slam', { x: 300, y: 200 })` from `update()` or an
event. **Wiring facts to sound**: `createFeel({ events, audio, camera, loop, burst, table })` with rows like
`land: { sfx: (e) => (e.fall >= 48 ? 'land_hard' : 'land'), particles: 'dust' }`; the feel bridge handles the `sfx`
and `sfxLoop` events. Footsteps come from the rig's foot contacts, not a timer. Use keyed loops for anything that runs
while a state holds: `app.events.emit('sfxLoop', { id: 'machine_hum', key: 'm1', on: true, x, y })`.

### 6.2 Synth recipes (no files at all)

`SYNTH_RECIPES` (one-shots): `jump land land_hard whoosh hit hurt pickup ignite ui_move ui_select ui_back dash step
blip error death splash growl explosion generic`. `SYNTH_LOOPS` (beds): `hum machine rain wind water fire` — any other
looped id gets a soft filtered-noise bed. `resolveSynth(id)` → `[recipe, pitch]` by (1) exact recipe, (2) alias
(`footstep_metal` → step × 1.6, `coin` → pickup × 1.2, `thunder` → explosion × .5, `creak` → growl × 1.8 …),
(3) keyword (`step|foot`, `jump|bounce|hop`, `hit|smash|break|slam`, `pickup|chime|coin`, `select|confirm|open`,
`back|cancel|close`, `splash|water|drip`, `roar|growl|rumble|creak`), (4) a generic blip pitched from a hash of the id.
Map a project id explicitly with `registerSynthAlias('door_open', 'ignite', 0.8)`.

Low-level: `playSynth(ctx, dest, id, { gain, pitch, when })` → duration; `startSynthLoop(ctx, dest, id, { gain })` →
`{ stop(fade) }`; `noiseBuffer(ctx)` (one second of deterministic white noise per context).
A recipe is `(ctx, out, t, pitch, gain) => duration` built from two helpers:

```js
tone(ctx, out, type, t, f0, f1, dur, peak, attack = 0.004)     // oscillator with a pitch sweep + percussive envelope
noise(ctx, out, ftype, t, f0, f1, q, dur, peak, attack = 0.003, offset = 0)   // filtered noise burst with a filter sweep
```

**One complete sfx recipe** (verbatim from `audio/synth.js`, the `hit` entry — "crunchy impact"):

```js
hit(ctx, out, t, p, g) {
  noise(ctx, out, 'highpass', t, 900, 2400, 0.7, 0.07, 0.42 * g, 0.001, 0.12);
  tone(ctx, out, 'square', t, 210 * p, 80 * p, 0.09, 0.22 * g, 0.001);
  tone(ctx, out, 'sine', t, 95 * p, 50 * p, 0.12, 0.4 * g, 0.001);
  return 0.13;
}
```

Measured: `hit` .13 s, peak −2.6 dB, RMS −28.7 dB; `pickup` .4 s, peak −11.9 dB; an unknown id's blip peaked at
−14.4 dB. Synth sounds are placeholders — thin, and the same every time. Replace the ones heard most first.

### 6.3 Music without files: voices + the step sequencer

`SYNTH_VOICES`: `pluck bass lead pad bell organ bowed` (pitched) · `kick snare clap hat` (drums; freq > 0 tunes
them, 0 = their own tuning). Default lengths .3 / .28 / .25 / 1.2 / .1 (+1.4 s ring) / .4 / .6 / .25 / .16 / .14 /
.05 s. `noteMidi('Bb3')` 58 · `noteFreq('A4')` 440 · `voiceLength(voice)` · `playVoice(ctx, dest, voice, freq,
{ len, gain, when })`.

```js
createSequencer({ bpm, stepsPerBeat = 4, swing = 0, start = 0, tracks })
// → { bpm, stepsPerBeat, stepDur, tracks, played, update(t, audio), seek(t), stepAt(t), beat(t), mute(k, on) }
// SeqTrack = { voice, steps, note?, notes?, gain?, len?, mute? }
```

Steps: a string (`'x'` hit, `'X'` accent ×1.4, `'.'` or `'-'` rest; spaces and `'|'` are ignored) or an array (a note
name / MIDI number plays it, `null` / `'.'` rests). A string hit plays the track's `note`, or walks `notes` in order
(one per hit, wrapping). Each track loops over its own length (polymeter is fine). `update(t)` plays every step that
starts before `t + one tick` with `delay` = how far ahead it is, so notes land on the exact step time; nothing is
allocated per update. `len` is in **STEPS**.

**One complete short music loop** — a 2-bar, 4.8 s A-minor loop (the shape of the reference example, ready to swap
for your chapter's key):

```js
const seq = createSequencer({ bpm: 100, stepsPerBeat: 4, tracks: [            // 16th steps; 2 bars of 16 = 4.8 s
  { voice: 'kick',  steps: 'x...|....|x.x.|....' },                            // '|' and spaces are only for reading
  { voice: 'snare', steps: '....|x...|....|x...', gain: 0.8 },
  { voice: 'hat',   steps: '..x.|..x.|..x.|..xX', gain: 0.5 },                 // X = accent (x 1.4)
  { voice: 'bass',  steps: ['A1', null, null, 'A1', null, null, 'E2', null], len: 2 },   // len in STEPS
  { voice: 'pluck', steps: 'x.x.x.xx', notes: ['A3', 'C4', 'E4', 'A4', 'G4', 'E4'] },   // hits walk the list
] });
// scene.update (fixed tick):  seq.update(app.sceneTick / 60, app.audio);
// scene.time(t) (a seek):      seq.seek(t);
// a pulse on the beat:         const k = 1 - seq.beat(t);   seq.stepAt(t) for patterns in the picture
// layers in and out at story beats: seq.mute(k, false)
```

Measured (4.8 s, five tracks, 52 notes): record `--audio` peak −0.7 dBFS, RMS −13.8 dBFS — that is loud: set
`app.audio.setVolume('music', 0.6)` under sound effects, or give tracks `gain` 0.5–0.8. Change the patterns at a fact
(`createSequencer` again with `start` = the bar's time), not per tick. What it is not: a finished soundtrack (raw
oscillators, no reverb).

### 6.4 The manifest (files)

`audio: { manifestUrl: 'audio/manifest.json', storageKey: 'myproject.audio' }`; paths are relative to the manifest.
Validate with `parseManifest(json)` → `{ errors, warnings }`.

```json
{
  "meta": { "musicLufs": -18, "ambienceLufs": -18, "sfxPeakDb": -3 },
  "music": {
    "theme": { "file": "music/theme.mp3", "duration": 11.77, "loop": true, "loopXfade": 2, "loopStart": 1.5, "loopEnd": 10.5, "gain": 0.8 }
  },
  "ambience": {
    "room": { "file": "amb/room.mp3", "duration": 6.5, "loop": true, "loopXfade": 0.5, "gain": 0.5 }
  },
  "sfx": {
    "hit": { "files": ["sfx/hit_1.mp3"], "gain": 0.31, "pitchVar": 0.06, "category": "impact" },
    "step": { "files": ["sfx/hit_1.mp3"], "gain": 0.12, "pitchVar": 0.1, "max": 2, "rate": 6, "category": "foley" }
  },
  "sets": { "core": ["hit", "step"] },
  "scenes": { "main": { "music": "theme", "ambience": "room", "sfx": ["hit", "step"] } },
  "aliases": { "impact": "hit" }
}
```

| field | meaning |
|---|---|
| `music` / `ambience` `{ file, duration, loop, loopXfade, loopStart, loopEnd, gain, duckAmbience }` | streamed tracks; a loop cross-fades `loopXfade` s inside [`loopStart`, `loopEnd`]: the first pass plays from 0, later passes start at `loopStart` |
| `sfx.<id>.files` | variants; one is picked per play (seeded). `gains` = per-variant multiplier |
| `gain`, `pitchVar`, `gainVar` | level and random variation per play |
| `max`, `cooldown`, `rate`, `burst`, `maxLoops` | per-id limits |
| `loop: true` | the file is a seamless whole-file loop |
| `category` | voice budgets and set patterns (`category:foley`) |
| `hz: 22050` | decode at half rate, half the memory, for dull sounds |
| `stream: true` | a long, rare one-shot through a media element |
| `sets.core` | decoded before the first gesture and never evicted |
| `sets.common`, `scenes.<id>.sfx` | decoded on `setScene` |
| `sets.<name>` (any other) | on demand: the first request for one member decodes the whole set |
| `aliases` | other names for an id |

Loudness targets (write each id's `gain` from measurement: `gain = 10 ^ ((target − measured) / 20)`, capped at 1.25):
footsteps −31 LUFS-M · UI −29 · idle creature −29 · movement (jump, dash) −27 · cues/pickups −26 · world (doors,
machines) −24 · hurt reactions −23 · attacks/deaths −21 · hits/telegraphs −20 · stingers −19 · player hurt −18 ·
big events −17 · music −22 LUFS-I · ambience −28. Music/ambience/stingers **stream** (no PCM); sfx decode in sets
with an LRU cap of 16 MB. For a single-file build use `stream: false` (or `?audiostream=0`) — streamed music bypasses
the embed shim and plays nothing.

### 6.5 A score (sound on the scene clock)

For films and loops driven by `r.time` alone, give the scene a `score`:

```js
const score = createScore({
  loop: 8,                                            // seconds; 0 = a film, no wrap
  beds: [{ id: 'fire', gain: 0.5 }, { id: 'hum', gain: 0.2 }],
  cues: [
    { at: 0.25, play: 'whoosh', gain: 0.7 },
    { at: [1.0, 1.4, 5.2], play: 'hit', gain: 0.4, vary: 0.08 },
    { every: 2, at: 0.5, play: 'step', gain: 0.3, pan: -0.4 },
    { at: 3, note: 'bell', n: 'E5', len: 0.4, gain: 0.5 },
  ],
  parts: [createSequencer({ bpm: 120, tracks: [{ voice: 'pluck', steps: 'x.x.x...', notes: ['A3', 'C4', 'E4'] }] })],
});
const scene = { score, time() {}, render(r) { /* … */ } };
```

`vary` 0–0.5 = a per-hit pitch and gain spread, deterministic per loop. A part's pattern length × step must divide
`loop`. In your own code: `renderScore(score, { from, seconds })` → `{ buffer, seamless }`, then `encodeWav(buffer)`;
`score.events(t0, t1)` lists the cues as trace events. For a ticking game, `record.mjs --audio` traces the audio calls
`update` makes instead (`?audiotrace=1`).

**Checks**: after a key press so the context unlocks, read `__px.app.audio.stats()` — pass when `state: 'running'`,
the scene's music and ambience ids are playing, `failed: 0`, and `missing` lists only ids you mean to leave as synth.
`idStats(id)` finds floods (many calls, few starts) and dead ids (0 calls).

---

## 7. QUALITY CHECKS

### 7.1 Commands

```sh
S=<skill folder>                                   # absolute path
node $S/scripts/serve.mjs --port $PX_PORT --detach
node $S/scripts/shot.mjs index.html --out shots/v.png --view final,albedo,normal,light,occlusion,material
node $S/scripts/shot.mjs index.html --out shots/sweep.png --vary base= --vary 'k2={"lights":{"k":2}}'
node $S/scripts/round.mjs                          # after every 2–3 changes, from the first lit frame on
node $S/scripts/round.mjs --plan plan.json         # one row per named region + rounds/rNN/regions.png
node $S/scripts/round.mjs --note "…" "…" "…"       # the 3 biggest differences, biggest first
node $S/scripts/rigid.mjs index.html --out shots/rigid/r.png
node $S/scripts/look.mjs shots/final/a.png --ref ref/closest.png --maps shots/final/maps
node $S/scripts/refkit.mjs regions <render> [ref] --plan plan.json --sheet shots/regions.png
node $S/scripts/refkit.mjs objects <render>
node $S/scripts/record.mjs index.html --out clips/rest.mp4 --seconds 4 --motion
```

`shot.mjs --view` accepts any of `DEBUG_VIEW_NAMES`: `final prelut albedo depth normal emissive occluder scene sun gi
shafts fog light lightstops hdr bloom haze material occlusion shadow`. `light` = the light × .5 (light 2 = white,
above 2 a diagonal hatch whose density is the stop); `lightstops` = every doubling one equal step of grey, never
clips. `--vary label=<JSON LightEnv patch>` shoots variants into one labelled sheet; an env patch does **not** reach
palettes built at load from env values — build those from `withUrlEnv(ENV)`.

### 7.2 `round.mjs` rows and their thresholds

| row | passes when |
|---|---|
| `light range` / `ambient share` | ≥ **0.9 stops** (log2(p90/p10) of the `light` view over the play band), floor ≤ **54 %** of the key; `stats.ambientCeiling` 0. Measured: lamp-lit rooms 2.5–5.4, exteriors 1.3–2.9, a high-key desert 1.04, flat-lit test pages 0–0.5 |
| `value structure` (with a reference) | dark share (Oklab L < 0.2) within **3 points or 40 %**, L p5 within **6**, edge density not **15 %** under |
| `layout dE` (with a reference) | under **22 %** of the 64×36 grid off by 14 or more |
| `far band` / `mid plane %` | spread no more than **25 %** short of the reference's, darks no more than **7 L** above; mid share within **4 points or 35 %** |
| `repetition %` | ≤ **14 %** of a plane's or region's shapes (or the reference's worst + 10 points). A shape with 3+ twins is repeated; rows of equal scallops measured 18–32 % against a reference's 0 |
| `objects %` | under **4 %** of the frame, and no area at 3 or more places; no plan `group` with twins |
| `regions` (`--plan`) | per region the worst of edge direction, mark size, shade share, tone |
| `LIGHT BY PLANE` | per depth plane **≥ 50 %** of px carry a non-flat normal (**25 %** on the play plane); light range ≥ 0.5 stops unless the albedo is flat too; some of the play plane in the key's cast shadow. Hints, never a FAIL |
| `motion cover` | ≥ **45 %** of 16×9 screen tiles and ≥ **20 %** of every depth plane change at a still camera |
| `motion by area` | each mass ≥ **6 %** of its own px changing (under 1 % = static → STILL MASS) |
| `key motion` | ≥ **3 %** of the static px change in the `sun` view; gated only when the page claims a drifting cookie that does not show (KEY STILL) |
| `life` | `__px.life = () => life.stats`; `active ≥ 6`; a game: `reactive > 0` and `reacted > 0` after a piloted run |
| `figures / clip` | no problem and no part under 0.12 `colorDistance` in over a third of a state's samples |
| boil at rest | ≤ ~**0.4 %** of the frame changes per frame with lamps lit and nothing meant to move |
| frame time | p95 well under 16.7 ms; keep p95 ≤ ~8 ms on the dev machine |
| `rigid` | light re-formed ≤ **0.30 %**, anything changed ≤ **7 %**, content off its layer ≤ **0.1 %** (≥ 24 px) per background layer; with `--still`, light changed ≤ 1 % |

### 7.3 `look.mjs` style metrics (generic band / `--dark` / `--calm`)

| metric | what it measures | generic | `--dark` | `--calm` |
|---|---|---|---|---|
| `isolated` | px with no equal 4-neighbour | ≤ 2.5 % | ≤ 2.5 % | ≤ 2.5 % |
| `flat` | share of 9×9 windows with L range < .04 | ≤ 22 % | ≤ 22 % | ≤ 50 % |
| `contrast` | median 9×9 L range | ≥ .11 | ≥ .06 | ≥ .05 |
| `largestFlat` | largest one-colour region | ≤ 2.5 % | ≤ 2.5 % | ≤ 2.5 % |
| `planeDark / Mid / Light` | share of L < .135 / .135–.36 / ≥ .36 | dark ≤ 40 % | info | dark ≤ 40 % |
| `black` | L < .045 | info | 5–30 % | info |
| `hueEntropy` | hue spread, 10° bins | ≥ 2.1 bits | ≥ 1.5 bits | ≥ 2.1 bits |
| `dead8` | 8×8 blocks with L range < .02 and mean < .135 | ≤ 15 % | ≤ 35 % | ≤ 30 % |
| `frameVsScene` | near frame median L − scene median L | ≤ +.02 | ≤ +.02 | ≤ +.02 |
| `hot` | L > .75 and S > .5 | ≤ .5 % | ≤ 1 % | ≤ .5 % |
| `palette` | distinct colours | ≤ 256 | ≤ 256 | ≤ 256 |
| `calmSteps` | value steps the flat areas hold | info | info | ≥ 3 |

Luma L is Rec.709 of sRGB bytes (0..1). Use `--dark` for night and cave scenes, `--calm` for frames with big calm
areas on purpose (and both together). `--frame x,y,w,h` or `--frame near` declares framing ink so `dead8` and `flat`
measure the scene, not the frame. With `--ref`, each band is the reference set's range widened by 15 % plus slack;
`isolated`, `largestFlat` and `palette` always use the generic band. Exit codes: 0 pass, 1 a metric failed, 2 bad
arguments, `--no-fail` always 0.

Detail-density numbers (scenes.md §10): ~70 % calm / 30 % detail; marks ≥ 2 px; isolated px ≤ 2.5 %; flat ≤ 22 %;
median 9×9 L range ≥ 0.11; largest single-colour region ≤ 2.5 %; 2–4 tones per background plane ≥ 0.15 albedo L
apart; no stretch of a mid plane wider than ~180 px left empty; a silhouette repeated (correlation ≥ 0.8) reads as
copy-paste; props 9–18 px; emitters ≥ 2×2 px (a flame that must read as fire ≥ 30–40 px at high value); dither only
in seams ≤ 6 px wide.

### 7.4 The top 15 common misses and their fixes (`style.md` §16)

1. **Tone patches as round blobs ("camouflage")** on a wall, floor or cliff — patches cut from a free noise threshold
   are round whatever the surface is. Fix: patches are unions of the surface's own units — `textureStep` (aligned to
   courses by default, `align: 'cols'` for vertical structure, `{ block: cell }` for blocks), `patchStep` stretched
   along courses, `blockNormal` per block; a coating breaks block by block (`blockBreak`); few, large, aligned.
2. **A big flat plane** (a wall, cliff, hull or ground strip as one tone with marks painted on) — flat normals, so the
   key lifts it evenly. Fix: mask → `maskSurface` → three-scale silhouette → `reliefNormals` with `ledges` →
   `shadeNormals` under overhangs; domes/columns/pipes/boxes take `shapeNormals`; under a high sun `sun.face` below
   1 and `fog.form`; check the `light` view alone.
3. **Calm areas with nothing in them** — "calm" read as "empty". Fix: 2–3 large soft shapes with narrow seams
   (`softField`), lines that follow the surface (`streakField`), distant silhouettes a step off the haze, moving light
   (`fx.shimmer`, `fx.caustic`), a few motes; dark areas keep black-on-black form (2–3 tones); judge with
   `look.mjs --calm` (`calmSteps ≥ 3`).
4. **Crude figures** — hand-built from primitives or sized by eye. Fix: copy a body plan first (`createBiped`,
   `createQuadruped`, a work loop from `createKeyLoop`, `drawTiny` for 6–14 px figures); a game hero 24–32 px at a
   360 px short side; check each with `figureCheck` at 1×.
5. **Framing ink as round blobs** — ellipses or noise-threshold bubbles along an edge. Fix: shaped masses that catch
   light: `frameRock`, `frameMember`, `frameRail`, `frameLeaves` at z 0.2–0.26, anchored at corners and ends, out of
   the action band, 10–20 % of the frame, a break every `S.px(30)`–`S.px(60)`.
6. **A dead dark frame** — a band of near-black with nothing in it, because everything nearer than `env.frame`'s z is
   flattened. Fix: keep framing layers at z ≥ 0.2 so the key models them (or move the cut-off:
   `env.frame: { color, z }`); give the band members, a rim from the nearest light and 2–3 dark tones; declare it to
   `look.mjs --frame`.
7. **An overlay instead of light** — a shaft as additive triangles in front of the actors, a glow as rings, a pool
   painted on. Fix: a landing light (`addLight({ soft: true, aspect })`) for light from an opening; a soft beam
   (plume with `turn: 'axis'`) drawn behind the actors; area lights with their samples left out.
8. **Far planes washed to pale boxes in daylight**; a shaded band flattened to one value. Fix: the high-key daylight
   recipe (`fog.hue`, `fog.form`, each far plane its own hue a step off the haze); key shade with `castKeyShade` /
   `paintKeyShade`, which keeps relief inside the shade.
9. **A flash that boils the whole frame**; steam that turns to grey film. Fix: a steady light plus a flash part with
   `gi: 0`; vapour `lit: true` with `absorb` .2–.4.
10. **Hard star-shaped cores** round lamps on a wall, pools that light only a thin band — the back wall was painted as
    a solid (`occ 255`, the play layer's default). Fix: back walls, building fronts and furniture take `occ 0`; only
    ground and real solids block. The round prints "light(s) inside a play-plane occluder".
11. **The key lamp vanishes** after one more fill light — more lights than the budget. Fix:
    `addLight({ important: true, name })` on the key; merge strings of small lamps into a few lights; ≤ 8 pool-sized
    lights per screen.
12. **Grey or violet rings and discs** round small lamps, lit windows and bright openings — glow added over a dark
    surface lands between ramps. Fix: glow lands on the wall by default (`bloom.land` .85); if a disc remains:
    `halo 0`, radius 5–8, emissive 90–130, no neutral grey ramp in the palette.
13. **The same tree, rock or house again and again** — one recipe copied with a new x. Fix: per-instance knobs
    (`varySet`): height, lean, crown, gaps, a dead one; tall trees as lit masses (`treeTrunk`, `crownMass`); never
    two equal silhouettes in view.
14. **A veil or smoke over a saturated sky turning grey or mauve** — the alpha mix of two far-apart hues lands on a
    grey the palette snaps to. Fix: `fx.style({ blend: 'mix' })` with `veilTones(…, 'mix')`; for engine shafts and
    fog, `airRamps`.
15. **A one-time event that resets at the loop seam** (lights all go out, then cascade on). Fix: a rolling relight
    (`staggerOn`), the event and its reverse inside the loop (`loopSpan`), or the reset hidden behind an occluder.

Two more worth carrying into a game: **a time change faked by one darkening rect** → tone-index plates +
`createToneClock` for the sky, `createEmitterSwitch` for windows that light one by one; and **a hard black cone
behind a figure next to a lamp** → figures stay `occ: 0` with `contactShadow` / `wallShadow`, and `lights.shadowMin`
lifts the floor of every cast shadow.

---

## 8. PALETTE

### 8.1 Building one from ramps

```js
rampFrom(anchors, steps, { spread })     // → number[] 0xRRGGBB, dark → light
greyRamp(n = 16, lo = 0.15, hi = 0.96)   // neutral, even in Oklab L
buildPalette({ ramps, colors, grey })    // → number[]; THROWS past 256
paletteBudget(spec, { near = 224, twin = 0.012 })   // → { count, left, colors, ramps, twins, ok, message }
registerPalette(name, colors); getPalette(name); paletteNames()
litRamp(ramp, light, { fill, steps = 6, levels = 12, from = 0.15, to = 0.85, litClamp = 0.7, fog, fogAmount, grade })
mixRamps(ramps, lights, o)                // litRamp for every pair → number[][]
airRamps(behind, env, { levels, fogAt, add, sky })   // the colours the AIR makes
gradeColor(rgbLinear, env.grade)          // what the grade sends to the snap
nearestPaletteColor(colors, hex); hexToOklab(hex); oklabToHex(L, A, B)
```

- `rampFrom` interpolates **in Oklab** at equal parameter steps along the anchor polyline: 2 anchors = a straight
  gradient, 3+ = a bent one (hue shift across the ramp, e.g. cool shadows → warm lights). One anchor spreads
  ±`spread` (default 0.3) in L with chroma tapering toward both ends.
- A ramp is **4–10 unlit steps**, Oklab **ΔL 0.06–0.15** between steps. The snap's dither-partner limit
  `MAX_DITHER_DIST = 0.25` must exceed the step or neighbours silently stop dithering. Hue shifts along the ramp:
  darks drift cooler toward one shared near-black, lights drift warmer; saturation peaks in the middle. **All ramps
  share their darks** (step 0 near the same ink).
- `buildPalette` flattens ramps and loose colours, duplicates removed, order kept, **at most 256**. `ramps` entries
  may be colour arrays or `{ anchors, steps, spread }` specs; `colors` are single entries (accents, the darkest
  tone); `grey` adds a neutral ramp.
- `paletteBudget` is `buildPalette`'s own count without the throw: `count`, `left`, what each ramp **adds** after
  duplicates (`names` labels them), near-twins, and a `message` that names the biggest additions and what to cut.
  Keep the spec in a DOM-free module so Node can count it:
  ```sh
  node -e "import('./engine/gfx/palette.js').then(async (p) => { const { SPEC } = await import('./palette-spec.js'); console.log(p.paletteBudget(SPEC).message); })"
  ```

### 8.2 The two hard limits

| limit | value | what happens past it |
|---|---|---|
| **palette colours** | **256** per page | `buildPalette` throws `paletteBudget`'s message; `paletteBudget` warns from 224 |
| **material rows** | **32** per page (ids 1…31; values held in steps of 1/16) | `materialId` throws; merge materials that differ by less than a step. A page that builds kits at top level calls `setFrame(w, h)` first; past either limit the page throws when it loads (`plan-check` warns) |

Budget for the mixes: **materials × lights × steps** (2 × 3 × 6 = 36). Give `mixRamps` only the materials a light
covers in **big** areas; small props snap fine to their own ramps. Slice each ramp to the steps a plane **really
paints** (`body ± 2`) before `mixRamps` / `litRamp`, and pass `from: 0, to: 1` — one step off sends the lighter
patches of a far plane to the next plane's fogged greys. The wall that fills the frame under a lamp wants **8–9
steps**, not 6.

### 8.3 A chapter palette, and swapping it

```js
// palette-ch3.mjs — no DOM, so Node can count it
import { rampFrom, mixRamps, litRamp } from './engine/pixelcore.js';
export const WOOD = rampFrom([0x1a1210, 0x5a3e2a, 0x9c7650, 0xdcc096], 8);
export const CANDLE = hexToLinear(0xffc890);
export const SPEC = {
  ramps: [WOOD,
    ...mixRamps([WOOD.slice(2, 7)], [CANDLE.map((c) => c * 1.4 * 3 * 0.5)], { steps: 8, from: 0, to: 1 })],
  names: ['wood', 'wood under candle'],
};
```

```js
// main.js, per chapter
registerPalette('ch3', buildPalette(SPEC));       // replacing a name drops its cached LUT
ENV.palette = 'ch3';
app.renderer?.preloadPalette('ch3');              // LUT 35–70 ms; do it early, it is cached per palette
```

**Swapping when switching chapters** — three documented routes:

1. **Register one palette per chapter** and set `env.palette` on scene enter (`registerPalette` replaces a name and
   drops its cached LUT; `preloadPalette(name)` builds it ahead of the transition).
2. **Cross-fade two palettes**: `env.palette` / `env.paletteB` / `env.paletteMix` (0..1). The palette must hold both
   ends — build it from both envs' ramps (`litRamp` per env) or cross-fade.
3. **One palette holding every chapter** is possible but expensive: 24–96 colours is the working size (a full scene
   uses 82–90), and every entry is a snap target for every lit px — a palette that is mostly one hue band cannot hold
   an accent hue. Prefer one palette per chapter plus `paletteB`/`paletteMix` for a transition.

Rules that keep the snap honest:

- **Every colour the light makes must have a home.** For each light × material pair covering a large area, add that
  mix as a ramp, measured from the unsnapped frame:
  ```sh
  node $S/scripts/shot.mjs index.html --out shots/a.png --view final,prelut
  node $S/scripts/refkit.mjs crop shots/a_prelut.png shots/lit.png 320 200 160 95
  node $S/scripts/refkit.mjs palette shots/lit.png --n 10
  ```
- **Sky, fog, glow and plane tones are palette entries.** `planeTones` / `compressTones` / `stack.tone` colours left
  out of the palette merge into neighbouring ramps. The env sky is a linear-rgb lerp: put the lerp's own colours in
  the palette (or build the sky on a z 1.0 layer with `skyGradient`).
- **The colours the air makes**: `airRamps(behind, env, { fogAt: [Z.BG2, Z.BG3] })` for engine shafts and fog;
  `veilTones(behind, color, amounts, mode)` for fx volumes.
- **Adding a ramp moves other areas** — new entries are candidates for every px; re-shoot the whole frame after each
  palette change.
- **Light above the lightest neutral snaps to the hottest hue.** Keep haze below ≈ 0.75 linear or give the palette a
  pale cream / near-white; give the emitter its own ramp up to near-white.
- **Saturation is low except accents**: frame saturation p50 ≈ 0.3–0.43 (HSV), only emissives above ~0.6. Fill and
  `grade.tint` stay near neutral; hue comes from albedo, far layers, fog and emitters.
- **White under a warm key** needs `litClamp` 1–1.1, a NEUTRAL white ramp, and `litRamp(white, key, { litClamp })`
  in the palette — at .7 a white peak can never be brighter than light grey and its warm tint is lost.
- **Dark materials under small warm lights** need their own lit-dark entries: `litRamp` of the darkest steps
  (`from: 0, to: 0.5`) per emitter colour.
- Test the palette before painting: `getPalette('scene')`, the step ΔL list, `nearestPaletteColor(PAL, 0x7e8696)`;
  and snap a reference to it with `refkit quantize` (mean ΔE ≤ ~2–3) before trusting it.

---

## UNVERIFIED / NOT SUPPORTED

Everything below is something the brief asked about that the engine does **not** appear to provide, with the closest
documented alternative. Each is a real gap, not a style preference.

1. **A screen-space vignette.** There is no vignette operator anywhere in the engine (no `vignette` symbol in
   `assets/engine/**`), and `style.md` §13 lists vignettes among the generic clichés to avoid. Closest:
   `env.frame` (flat ink for every px nearer than z, default .18) + framing masses at z .2–.26
   (`frameRock` / `frameMember` / `frameRail` / `frameLeaves`, or the unlit `ink*` painters) + the **darkness map**
   for darkness that belongs to places. A screen-anchored radial darkening would have to be drawn by you and would
   fail `rigid.mjs` on a scrolling scene.
2. **A top-down mode for `parseGrid` / `ctx.surface`.** The fields are direction-agnostic and usable (`solid`,
   `dist`, `distOut`, `up/dn/lf/rt`, `tops`/`walls`, `corners`), but `sky(x, y)` and `roofed(x, y)` trace rays
   **upward** — a side-view assumption that is meaningless top-down. Do not use them in a top-down world.
3. **A top-down camera.** `createCamera` is documented as "Follow camera for side views: dead-zone window +
   committed look-ahead on X, platform-snapping on Y". It will follow on both axes when the target reports
   `onGround` / `camAnchored: true`, and `tuning` lets you zero `FOCUS_OFFSET_Y` and shrink `LOOKAHEAD_X` /
   `DEADZONE_X` — but there is **no Y look-ahead** and no top-down preset. `createPathCamera(keys)` (keyframed
   `{ x, y }`) is the other option.
4. **A top-down mover controller.** `phys/mover.js` is "the classic integer-AABB platformer model" and
   `phys/platformer.js` is a side-view controller with gravity. `Actor.moveX` / `moveY` are axis-separated AABB moves
   against a tilemap and are usable for top-down, but the controller (input → velocity → move) is yours to write.
5. **A closed world on all four sides.** `createTilemap` treats outside the grid as solid left/right, **solid above**,
   **empty below**. Paint a solid border ring in the grid, or pass `{ walls: false }` and clamp yourself. Also "a
   default `createTilemap` is solid above its grid, which roofs the whole map" — that affects `createWeather` cover,
   so outdoors give the collider `createTilemap(grid, { walls: false })`.
6. **`formPlane({ pitch: 90 })`.** Angles clamp at 83° (`clampA`). A truly top-down floor is `formFlat()` plus a
   brush normal (`ny ≈ −0.7`), or `formPlane({ pitch: 83 })` (`ny ≈ −0.84`) when you want the pattern to foreshorten
   slightly.
7. **Projected cast shadows on a floor seen from above.** The play-plane cast shadow marches a solid 2D mask toward
   the light; `scenes.md` §8.27 says outright that "2D cast shadows fan across a receding floor the wrong way" and
   prescribes `occ 0` + a contact shadow. For top-down: floor `occ 0`, wall tops `occ 255` only where you want a short
   key shadow, and get grounding from `bakeOcclusion` + per-frame `contactShadow`. A **lattice / gobo** cannot be cast
   at all — use the darkness map.
8. **A light that follows an actor automatically.** You call `r.addLight({ x, y, … })` every frame with the actor's
   position, or use `createLamp({ follow })`, or `kind: 'spark'` for a carried light. `addLight` `'spark'` is "weak
   only on the HERO band" — draw the carrier at `Z.HERO` or its own light floods it.
9. **Reflections off a non-axis-aligned line.** `bakeReflection` / `createReflection` are axis-aligned rows
   (`axis: 'y'`) or columns (`axis: 'x'`) only; "no refraction". For a top-down puddle the mirror line is a row of
   the buffer, which works, but a rotated pool does not.
10. **Smooth zoom, dolly or a perspective camera.** `r.setZoom(k, cx, cy)` takes a **whole** `k`, is a cut and never a
    move; "a layer draws 1 texel = 1 px". Depth moves are parallax trucks and cranes (`createPathCamera`).
11. **Finished-quality audio from code.** The synth is "placeholder quality: raw oscillators and filtered noise, no
    reverb"; the sequencer is for prototypes, jingles and reactive layers. For a finished soundtrack generate files
    (`references/sound.md` §5) and keep the same cue sheet. A score's `parts` must repeat a whole number of times per
    loop or `createScore` throws.
12. **Sprite sheets, image textures, blitted bitmaps.** Law 2: a pasted image has its light painted in and no normals
    or depth. References are measured, never used as textures. Props are `createSprite` + `stampSprite` or a recipe.
13. **More than 12 lights in full / 10 lamps lit / 8 spill areas.** The rest fade (`stats.lightBudget`) or are refused;
    `env.areas` past 8 keeps the first added and warns once. Design for ≤ 8 pool-sized lights per screen (≤ 2 in
    near-dark).
14. **Light on things just behind the play plane.** Past z .58 a px gets no point light and only the constant
    background GI. Put small pale things in the gap band z .565–.575, or give them a little `emis`
    (*test*: mean luma 22 at z .585 → 45 at z .565).
15. **A shadow that is not rigid on a far plane.** Behind the play plane nothing casts per frame; use `bakeCast`,
    `castKeyShade` / `paintKeyShade` + `sun.farShadow`, and `bakeRim`.
