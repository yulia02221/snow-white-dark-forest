// src/game/chars/beasts.js — wolves, boars, deer and crows: four-legged actors with the same eight views as the
// people, and a crow small enough to be a few rects.
import { createQuadruped, Z, makeStyle, stridePhase, noSlideCycle, loopSway, VIEWS } from '../../../engine/pixelcore.js';
import * as C from './palette.js';
import { DIRS, dirIndex } from './actor.js';

const YAWS = [VIEWS.side, VIEWS.threeQuarter, VIEWS.front, VIEWS.threeQuarterLeft,
  VIEWS.sideLeft, VIEWS.threeQuarterBackLeft, VIEWS.back, VIEWS.threeQuarterBack];

/** A quadruped actor: the same contract as createActor (step / draw / face), with the four-legged pose fields. */
function createBeast(R, o = {}) {
  const HALF = o.halfStride ?? R.L * 0.13, CYCLE = noSlideCycle(HALF, o.stance ?? 0.62);
  const s = { x: 0, y: 0, vx: 0, vy: 0, speed: 0, yaw: VIEWS.side, dir: 0, phase: 0, t: o.seed ?? 0, moving: false, fixed: {}, aim: null };
  const p = R.pose;
  function step(dt, x, y, vx = 0, vy = 0) {
    s.t += dt; s.x = x; s.y = y; s.vx = vx; s.vy = vy;
    const sp = Math.hypot(vx, vy);
    s.speed = sp; s.moving = sp > (o.idle ?? 6);
    if (s.moving) { s.dir = dirIndex(vx, vy); s.yaw = YAWS[s.dir]; s.phase = stridePhase(s.phase, sp * dt, CYCLE); }
  }
  function face(dir) { s.dir = DIRS.indexOf(dir) >= 0 ? DIRS.indexOf(dir) : s.dir; s.yaw = YAWS[s.dir]; }
  function faceToward(tx, ty) { if (Math.abs(tx - s.x) + Math.abs(ty - s.y) > 0.5) { s.dir = dirIndex(tx - s.x, ty - s.y); s.yaw = YAWS[s.dir]; } }
  function draw(r, z) {
    p.yaw = s.yaw;
    p.mode = s.moving ? 'walk' : (s.fixed.mode ?? 'stand');
    p.stride = s.phase; p.halfStride = HALF;
    p.dx = s.x - Math.round(s.x);
    p.breath = s.moving ? 0 : Math.round(loopSway(s.t, 2.6, 1) * 2) / 2;
    for (const k in s.fixed) if (k !== 'mode') p[k] = s.fixed[k];
    R.build();
    R.draw(r, s.x, s.y, z);
  }
  return { R, s, pose: p, step, draw, face, faceToward, L: R.L };
}

/** A wolf: lean, long snout, pricked ears. `glow` paints the eyes so they read in the dark. */
export function createWolf(o = {}) {
  const R = createQuadruped({
    L: 30, coat: C.WOLF_GREY, belly: C.WOLF_GREY, dark: C.WOLF_GREY, outline: C.INK,
    legs: 0.44, girth: 0.4, headSize: 0.18, neck: 0.2, snout: 0.95, ears: 'up', earLen: 0.95, tailLen: 0.5, tailW: 0.07,
    z: Z.ACTOR, name: 'wolf',
  });
  return createBeast(R, { halfStride: 5, stance: 0.55, seed: 1.3, ...(o.actor || {}) });
}

/** A wild boar: heavy, short legs, a long snout. */
export function createBoar(o = {}) {
  const R = createQuadruped({
    L: 33, coat: C.BOAR, belly: C.BOAR, dark: C.BOAR, outline: C.INK,
    legs: 0.34, girth: 0.56, headSize: 0.2, neck: 0.1, snout: 0.7, ears: 'round', earLen: 0.6, tailLen: 0.2, tailW: 0.04,
    z: Z.ACTOR, name: 'boar',
  });
  return createBeast(R, { halfStride: 4, stance: 0.6, seed: 2.9, ...(o.actor || {}) });
}

/** A deer with antlers: ambient life for the forest levels (it bolts when the player comes near). */
export function createDeer(o = {}) {
  const R = createQuadruped({
    L: 35, coat: C.DEER, belly: C.DEER, dark: C.DEER, outline: C.INK,
    legs: 0.52, girth: 0.36, headSize: 0.15, neck: 0.3, snout: 0.7, ears: 'up', earLen: 0.8, tailLen: 0.12, tailW: 0.06,
    z: Z.ACTOR, name: 'deer',
    parts: { antler: { ramp: C.HORN, layer: 'head' } },
    add(fig, J, layer) {
      if (layer !== 'head') return;
      const u = J.headU, v = J.headV;
      for (const s of [1, -1]) {
        fig.z(s * 2.2);
        fig.capsule(u - 1.5, v + 3, u - 4, v + 9, 0.7, 0.5, fig.part.antler);
        fig.capsule(u - 4, v + 9, u - 1, v + 12, 0.5, 0.4, fig.part.antler);
        fig.capsule(u - 2.6, v + 6.4, u - 6, v + 7.6, 0.45, 0.35, fig.part.antler);
      }
      fig.z(0);
    },
  });
  return createBeast(R, { halfStride: 6, stance: 0.55, seed: 3.7, ...(o.actor || {}) });
}

/** A crow: seven pixels of bird. `flap` 0..1 (two poses), `facing` 1 right / −1 left, `perched` folds the wings. */
export function createCrow() {
  const S = makeStyle({ z: Z.ACTOR, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
  const [C0, C1, C2] = C.CROW;
  return function drawCrow(r, x, y, flap = 0, facing = 1, perched = false) {
    const b = r.batch, x0 = Math.round(x), y0 = Math.round(y), f = facing >= 0 ? 1 : -1;
    b.style(S);
    b.rect(x0 - 2, y0 - 3, 4, 3, C1);                       // body
    b.rect(x0 - (f > 0 ? 3 : -1), y0 - 2, 2, 1, C0);        // tail
    b.rect(x0 + (f > 0 ? 1 : -3), y0 - 5, 2, 2, C1);        // head
    b.rect(x0 + (f > 0 ? 3 : -4), y0 - 4, 1, 1, C2);        // beak
    if (perched) b.rect(x0 - 1, y0 - 2, 2, 2, C0);
    else if (flap < 0.5) b.rect(x0 - 1, y0 - 7, 3, 4, C0);  // wings up
    else b.rect(x0 - 1, y0 - 1, 3, 2, C0);                  // wings down
  };
}
