// src/game/levels/level2-cast.js — 第二关的角色（侧视）：奔跑的白雪、追在身后的杀手、扑出来的狼。
// 白雪：黑色长发 + 红丝带 + 象牙白裙 + 午夜蓝胸衣；奔跑时裙摆与头发用两条布带飘起来。
// 杀手：黑兜帽的暗色剪影，背着弩，一双冷眼。
import { createHero, createClothTail, Z, VIEWS } from '../../../engine/pixelcore.js';
import * as C from '../chars/palette.js';
import { createWolf } from '../chars/index.js';

/** 白雪（侧视，H = 26）。`ground(x, y)` = 脚下地面的 y（跳起来时影子留在地上）。 */
export function createSnowRunner(ground) {
  const H = 26, hs = 0.35, bw = 0.9;
  const hr = (hs * H) / 2;
  const hipV0 = (H - 2 * hr) * 0.47 + 0.5, shV0 = H - 2 * hr - 0.01 * H;
  const sw = 0.17 * H * bw, hw = 0.14 * H * bw;
  const US = new Float64Array(8), VS = new Float64Array(8);
  const HAIR_L = 0.3 * H;
  const hero = createHero({
    H, head: hs, build: bw, hem: 0.06, folds: 2, sleeve: 'long',
    skin: C.SKIN_FAIR, top: C.IVORY, legs: C.SHOE_DARK, shoes: C.SHOE_DARK,
    hair: C.HAIR_BLACK, outline: C.INK, face: true, name: 'snow', z: Z.HERO,
    parts: { bodice: { ramp: C.BODICE, layer: 'body' }, ribbon: { ramp: C.RIBBON_RED, layer: 'head' } },
    add(fig, J, layer) {
      const f = fig.front, side = 1 - Math.abs(f), u = J.headU, v = J.headV, r = J.headR;
      if (layer === 'body') {
        // 午夜蓝胸衣：圆肩到腰，和躯干同一块体量
        fig.z(0); fig.solid(1.15 * bw);
        fig.ellipse(J.chestU, J.chestV, sw * 1.02, 0.1 * H, fig.part.bodice, -J.bow);
        US[0] = J.chestU - sw * 0.95; VS[0] = J.chestV + 0.02 * H;
        US[1] = J.chestU + sw * 0.8; VS[1] = J.chestV + 0.02 * H;
        US[2] = J.hipU + hw * 1.02; VS[2] = J.hipV + 0.05 * H;
        US[3] = J.hipU - hw * 1.05; VS[3] = J.hipV + 0.05 * H;
        fig.poly(US, VS, 4, fig.part.bodice);
        fig.solid(0);
      }
      if (layer === 'head') {
        fig.z(0);
        // 长发：从后脑一直垂到背上
        const cu = -0.6 * r * side, rr = 0.62 * r + 0.34 * r * (1 - side);
        fig.capsule(u + cu, v + r * 0.05, u + cu - 0.15 * r * side, v - r * 0.3 - HAIR_L, rr, rr * 0.68, fig.part.hair);
        // 头顶的红丝带蝴蝶结
        const bu = u - r * 0.62, bv = v + r * 0.5;
        if (side > 0.5) {
          fig.ellipse(bu - r * 0.12, bv + r * 0.36, r * 0.4, r * 0.28, fig.part.ribbon, 0.5);
          fig.ellipse(bu - r * 0.12, bv - r * 0.2, r * 0.4, r * 0.28, fig.part.ribbon, -0.5);
          fig.ellipse(bu, bv + r * 0.08, r * 0.22, r * 0.22, fig.part.ribbon);
        } else {
          fig.ellipse(bu - r * 0.34 * (1 - side), bv + r * 0.16, r * 0.4, r * 0.3, fig.part.ribbon, 0.5);
          fig.ellipse(bu + r * 0.34 * (1 - side), bv + r * 0.16, r * 0.4, r * 0.3, fig.part.ribbon, -0.5);
          fig.ellipse(bu, bv, r * 0.2, r * 0.2, fig.part.ribbon);
        }
      }
    },
    machine: 'body',
    states: { runSpeed: 118, half: 0.27, stance: 0.4, lift: 0.2, kick: 0.7, anticipate: 2, land: 7, blend: 4, apex: 90, hardVy: 420 },
    // 裙摆：一条从腰后飘出去的象牙白布带
    cloth: { joint: 'hip', du: -hw * 0.5, dv: -0.08 * H, n: 6, seg: 2.3, w0: 9, w1: 5, gravity: 95, drag: 3, wind: 4, carry: 0.9,
      rise: 10, flutter: 16, ramp: C.IVORY, knot: false, z: Z.HERO + 0.004 },
    ground,
  });
  // 头发：第二条布带（createHero 只带一条，另一条自己跟）
  const hair = createClothTail({
    joint: 'head', du: -hr * 0.75, dv: -hr * 0.25, n: 7, seg: 2.2, w0: 5, w1: 2, gravity: 60, drag: 3, wind: 4, carry: 0.9,
    rise: 16, flutter: 18, ramp: C.HAIR_BLACK, knot: false, z: Z.HERO + 0.006,
  });
  hero.reset(0, 0, 1);
  return {
    hero, hair,
    /** 每个固定 tick，在 controller 之后调用 */
    step(dt, a) {
      hero.update(dt, a);
      hair.follow(hero.R, hero.x, hero.y, dt, a.vx, a.vy);
    },
    draw(r) { hair.draw(r); hero.draw(r); },
    reset(x, y) { hero.reset(x, y, 1); hair.reset(x, y, 1); },
  };
}

/** 杀手（侧视，H = 27）：黑兜帽、披风、背上的弩。`aim` = 0..1 把弩端平。 */
export function createAssassinRunner() {
  const H = 27, hs = 0.26, bw = 1.05, r = (hs * H) / 2;
  const US = new Float64Array(8), VS = new Float64Array(8);
  const hero = createHero({
    H, head: hs, build: bw, hem: 0.36, belt: true, folds: 2,
    skin: C.SKIN_TAN, top: C.NIGHT_BLACK, legs: C.NIGHT_BLACK, shoes: C.LEATHER, hair: C.NIGHT_BLACK,
    outline: C.INK, brow: C.NIGHT_BLACK[0], face: true, z: Z.ACTOR, name: 'assassin',
    parts: {
      hood: { ramp: C.NIGHT_BLACK, layer: 'head' }, bow: { ramp: C.WOOD_SHAFT, layer: 'front' },
      iron: { ramp: C.STEEL, layer: 'front' }, cape: { ramp: C.NIGHT_BLACK, layer: 'back' },
    },
    add(fig, J, layer) {
      const f = fig.front, u = J.headU, v = J.headV, side = 1 - Math.abs(f);
      if (layer === 'back' && f > -0.2) {
        // 披风：肩上一块暗色，侧面看往后拖
        const cu = -0.5 * 0.17 * H * bw * side, sv = H - 2 * r - 0.02 * H;
        fig.z(0); fig.solid(1.15 * bw);
        US[0] = cu - 0.17 * H * bw * 1.2; VS[0] = sv;
        US[1] = cu + 0.17 * H * bw * 1.1; VS[1] = sv;
        US[2] = cu + 0.2 * H * 0.9; VS[2] = 0.2 * H;
        US[3] = cu - 0.24 * H * 1.1; VS[3] = 0.16 * H;
        fig.poly(US, VS, 4, fig.part.cape);
        fig.solid(0);
      }
      if (layer === 'head') {
        fig.z(0); fig.solid(0.95);
        if (f < -0.25) fig.ellipse(u, v + r * 0.05, r * 1.1, r * 1.02, fig.part.hood, 0);
        else fig.ellipse(u - r * 0.06, v + r * 0.76, r * 1.1, r * 0.52, fig.part.hood, 0);
        fig.solid(0);
        if (f > -0.25) for (const s of [1, -1]) { fig.z(s * r * 0.98); fig.capsule(u - r * 0.1, v + r * 0.45, u - r * 0.05, v - r * 0.5, r * 0.3, r * 0.22, fig.part.hood); }
        fig.z(0);
        // 兜帽的尖顶
        fig.capsule(u - r * 0.45, v + r * 0.95, u - r * 1.35, v + r * 0.55, r * 0.42, r * 0.14, fig.part.hood);
      }
      if (layer === 'front') {
        // 弩：端在近手里
        const hu = J.handU[0], hv = J.handV[0];
        fig.z(J.sz);
        fig.capsule(hu - 2, hv, hu + 6, hv + 0.5, 0.7, 0.6, fig.part.bow);
        fig.capsule(hu + 5, hv - 3, hu + 5.6, hv + 3.6, 0.6, 0.6, fig.part.iron);
        fig.z(0);
      }
    },
    machine: 'body',
    states: { runSpeed: 118, half: 0.28, stance: 0.4, lift: 0.2, kick: 0.7, anticipate: 2, land: 7, blend: 4 },
    cloth: { joint: 'neck', color: 0x14141c, against: 0x0a1622, n: 8, seg: 2.5, w0: 8, w1: 4, gravity: 130, rise: 8, flutter: 12, z: Z.ACTOR + 0.004, knot: false },
  });
  hero.reset(0, 0, 1);
  const AIM = new Float64Array([0, 0]);
  return {
    hero,
    /** `aim` 0..1：拉弓时把近手端平、身子前倾 */
    step(dt, a, aim) {
      hero.update(dt, a);
      if (aim > 0) {
        const R = hero.R, p = R.pose, D = R.dims;
        const k = Math.min(1, aim);
        p.hands[0] = D.shNear + (0.2 * H) * k + p.hands[0] * (1 - k);
        p.hands[1] = D.shV - (0.02 * H) * k + p.hands[1] * (1 - k);
        p.bow += 0.12 * k;
        R.build();
      }
    },
    draw(r) { hero.draw(r); },
    /** 眼睛的世界坐标（画冷光用） */
    eye(out) { const e = hero.R.eye; out[0] = Math.round(hero.x) + e.x; out[1] = Math.round(hero.y) + e.y; return out; },
  };
}

/** 狼（侧视，朝左跑）：createWolf 的骨架，自己驱动姿势（扑击 / 奔跑）。 */
export function createWolfRunner() {
  const wolf = createWolf();
  const R = wolf.R, p = R.pose;
  return {
    R,
    /** phase 0..1 步态；air = 腾空（扑击） */
    draw(r, x, y, phase, air, z) {
      p.yaw = VIEWS.sideLeft;
      p.mode = 'walk';
      p.stride = phase;
      p.halfStride = air ? 8 : 6.5;
      p.dx = x - Math.round(x);
      p.sy = air ? 1.04 : 1;
      p.head = air ? 0.6 : 0.1;
      p.tail = air ? -0.6 : 0.2;
      p.ear = 0.2;
      p.breath = 0;
      R.build();
      R.draw(r, x, y, z ?? Z.ACTOR);
    },
  };
}
