// src/game/chars/actor.js — a top-down 3/4 actor: the game's controller hands over feet position and velocity,
// the actor picks one of the eight views, advances the walk by distance (feet never slide) and draws.
// The engine has no overhead projection: a "top-down" character is an upright figure whose yaw implies the camera.
import { VIEWS, stridePhase, noSlideCycle, loopSway, loopBlink } from '../../../engine/pixelcore.js';

/** Screen direction → view. Index = round(atan2(vy, vx) / 45°) with +y pointing down the screen. */
export const DIRS = ['right', 'downRight', 'down', 'downLeft', 'left', 'upLeft', 'up', 'upRight'];
const YAWS = [VIEWS.side, VIEWS.threeQuarter, VIEWS.front, VIEWS.threeQuarterLeft,
  VIEWS.sideLeft, VIEWS.threeQuarterBackLeft, VIEWS.back, VIEWS.threeQuarterBack];
const DIR_INDEX = Object.fromEntries(DIRS.map((d, i) => [d, i]));

export function dirIndex(vx, vy) {
  return ((Math.round(Math.atan2(vy, vx) / (Math.PI / 4)) % 8) + 8) % 8;
}

/**
 * @param {any} R a createBiped / createQuadruped rig
 * @param {{ half?: number, stance?: number, yaw?: number, idle?: number, breath?: number, blink?: number, seed?: number,
 *           legs?: string }} [o]
 */
export function createActor(R, o = {}) {
  const H = R.H ?? R.L ?? 24;
  const HALF = (o.half ?? 0.18) * H, CYCLE = noSlideCycle(HALF, o.stance ?? 0.62);
  const s = {
    x: 0, y: 0, vx: 0, vy: 0, speed: 0, yaw: o.yaw ?? VIEWS.front, dir: 2,
    phase: 0, t: o.seed ?? 0, moving: false,
    /** fields copied into the pose before every build (a sitting pose, held hands, a bow …) */
    fixed: {},
    /** where the key light is, so the baked form tones turn toward it (set every frame near a lamp) */
    aim: null,
  };
  const p = R.pose;
  const breath = o.breath ?? 3.2, blink = o.blink ?? 4.3;

  /** one fixed tick: feet position (world px) and velocity (px/s) */
  function step(dt, x, y, vx = 0, vy = 0) {
    s.t += dt; s.x = x; s.y = y; s.vx = vx; s.vy = vy;
    const sp = Math.hypot(vx, vy);
    s.speed = sp;
    s.moving = sp > (o.idle ?? 6);
    if (s.moving) {
      s.dir = dirIndex(vx, vy); s.yaw = YAWS[s.dir];
      s.phase = stridePhase(s.phase, sp * dt, CYCLE);
    }
  }
  /** turn to a named direction without moving */
  function face(dir) { s.dir = DIR_INDEX[dir] ?? s.dir; s.yaw = YAWS[s.dir]; }
  function faceToward(tx, ty) { if (Math.abs(tx - s.x) + Math.abs(ty - s.y) > 0.5) { s.dir = dirIndex(tx - s.x, ty - s.y); s.yaw = YAWS[s.dir]; } }

  /** in scene.render(r); z overrides the depth of this draw (per-row sorting on a top-down floor) */
  function draw(r, z) {
    p.yaw = s.yaw;
    p.legs = s.moving ? 'walk' : (s.fixed.legs ?? o.legs ?? 'stand');
    p.stride = s.phase; p.halfStride = HALF;
    p.dx = s.x - Math.round(s.x);
    p.breath = s.moving ? 0 : Math.round(loopSway(s.t, breath, 1) * 2) / 2;
    p.blink = s.moving ? 0 : loopBlink(s.t, blink, 1, 1, 0.12);
    const f = s.fixed;
    for (const k in f) if (k !== 'legs') p[k] = f[k];
    if (s.aim) R.fig.light(s.aim.x - s.x, s.aim.y - (s.y - H * 0.6));
    R.build();
    R.draw(r, s.x, s.y, z);
  }
  /** a joint (rest space) → world px */
  function at(u, v, out = [0, 0]) { return R.at(u, v, out); }
  return { R, s, pose: p, step, draw, face, faceToward, at, H };
}

/** Fixed pose presets shared by the cast (hands are [nearU, nearV, farU, farV] in rest space; NaN hangs). */
export function hands(u0, v0, u1 = NaN, v1 = NaN) { const h = new Float64Array(4); h[0] = u0; h[1] = v0; h[2] = u1; h[3] = v1; return h; }
