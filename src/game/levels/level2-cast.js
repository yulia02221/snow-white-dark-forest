// src/game/levels/level2-cast.js — 第二关的角色（侧视）：奔跑的白雪、追在身后的杀手、扑出来的狼。
// 白雪：黑色长发 + 红丝带 + 象牙白裙 + 午夜蓝胸衣；奔跑时裙摆与头发用两条布带飘起来。
// 杀手：黑兜帽的暗色剪影，背着弩，一双冷眼。
import { createHero, createClothTail, createQuadruped, Z, VIEWS } from '../../../engine/pixelcore.js';
import * as C from '../chars/palette.js';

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

/** 杀手（侧视，H = 31）：黑兜帽、暗红围巾、钢肩甲、破披风，背上的箭袋，手里的弩。`aim` = 0..1 把弩端平。 */
export function createAssassinRunner() {
  const H = 31, hs = 0.25, bw = 1.1, r = (hs * H) / 2, hw = 0.14 * H * bw;
  const US = new Float64Array(8), VS = new Float64Array(8);
  const hero = createHero({
    H, head: hs, build: bw, hem: 0.34, belt: true, folds: 2,
    skin: C.SKIN_TAN, top: C.NIGHT_BLACK, legs: C.NIGHT_BLACK, shoes: C.LEATHER, hair: C.NIGHT_BLACK,
    outline: C.INK, brow: C.NIGHT_BLACK[0], face: true, z: Z.ACTOR, name: 'assassin',
    parts: {
      hood: { ramp: C.NIGHT_BLACK, layer: 'head' }, bow: { ramp: C.WOOD_SHAFT, layer: 'front' },
      iron: { ramp: C.STEEL, layer: 'front' }, cape: { ramp: C.NIGHT_BLACK, layer: 'back' },
      rim: { ramp: C.NIGHT_BLACK, base: 4, layer: 'body', flat: true },
      strap: { ramp: C.LEATHER, layer: 'body' }, scarf: { ramp: C.TABARD_RED, layer: 'body' },
      quiver: { ramp: C.LEATHER, layer: 'back' },
    },
    add(fig, J, layer) {
      const f = fig.front, u = J.headU, v = J.headV, side = 1 - Math.abs(f);
      if (layer === 'back' && f > -0.2) {
        // 披风：肩上一块暗色，侧面看往后拖，下摆撕成三条
        const cu = -0.5 * 0.17 * H * bw * side, sv = H - 2 * r - 0.02 * H;
        fig.z(0); fig.solid(1.15 * bw);
        US[0] = cu - 0.17 * H * bw * 1.2; VS[0] = sv;
        US[1] = cu + 0.17 * H * bw * 1.1; VS[1] = sv;
        US[2] = cu + 0.2 * H * 0.9; VS[2] = 0.2 * H;
        US[3] = cu - 0.24 * H * 1.1; VS[3] = 0.16 * H;
        fig.poly(US, VS, 4, fig.part.cape);
        fig.solid(0);
        // 箭袋：斜背在背上，露出几支箭羽
        fig.capsule(cu - 0.02 * H, sv + 0.04 * H, cu - 0.16 * H, sv - 0.2 * H, 1.8, 1.5, fig.part.quiver);
        for (let i = 0; i < 3; i++) fig.capsule(cu - 0.02 * H + i * 0.9, sv + 0.05 * H, cu + 0.01 * H + i * 0.9, sv + 0.12 * H, 0.5, 0.3, fig.part.iron);
      }
      if (layer === 'body') {
        // 钢肩甲 + 斜挎的皮带 + 腰间的匕首
        fig.z(J.sz);
        fig.ellipse(J.chestU - 0.01 * H, J.chestV + 0.06 * H, r * 0.78, r * 0.5, fig.part.iron, 0);
        fig.z(0);
        fig.capsule(J.chestU - hw * 0.85, J.chestV + 0.08 * H, J.hipU + hw * 0.8, J.hipV + 0.04 * H, 0.8, 0.8, fig.part.strap);
        fig.capsule(J.hipU - hw * 1.0, J.hipV + 0.02 * H, J.hipU - hw * 1.5, J.hipV - 0.1 * H, 0.9, 0.3, fig.part.iron);
        // 围巾：脖子上一圈暗红
        fig.capsule(J.chestU - hw * 0.75, J.chestV + 0.14 * H, J.chestU + hw * 0.8, J.chestV + 0.13 * H, 1.4, 1.4, fig.part.scarf);
        // 轮廓光：肩背一条亮边，暗处也读得出剪影
        fig.capsule(J.chestU - hw * 1.05, J.chestV + 0.1 * H, J.chestU - hw * 0.3, J.chestV + 0.17 * H, 0.6, 0.6, fig.part.rim);
        fig.capsule(J.chestU + hw * 0.95, J.chestV + 0.08 * H, J.hipU + hw * 0.85, J.hipV + 0.03 * H, 0.6, 0.6, fig.part.rim);
      }
      if (layer === 'head') {
        fig.z(0); fig.solid(0.95);
        if (f < -0.25) fig.ellipse(u, v + r * 0.05, r * 1.1, r * 1.02, fig.part.hood, 0);
        else fig.ellipse(u - r * 0.06, v + r * 0.76, r * 1.1, r * 0.52, fig.part.hood, 0);
        fig.solid(0);
        if (f > -0.25) for (const s of [1, -1]) { fig.z(s * r * 0.98); fig.capsule(u - r * 0.1, v + r * 0.45, u - r * 0.05, v - r * 0.5, r * 0.3, r * 0.22, fig.part.hood); }
        fig.z(0);
        // 兜帽的尖顶 + 顶上一道亮边
        fig.capsule(u - r * 0.45, v + r * 0.95, u - r * 1.45, v + r * 0.5, r * 0.42, r * 0.12, fig.part.hood);
        fig.capsule(u - r * 0.4, v + r * 1.02, u + r * 0.4, v + r * 1.08, 0.6, 0.6, fig.part.rim);
      }
      if (layer === 'front') {
        // 弩：端在近手里，木托 + 钢臂 + 弦 + 一支上了弦的箭
        const hu = J.handU[0], hv = J.handV[0];
        fig.z(J.sz);
        fig.capsule(hu - 3, hv - 0.5, hu + 8, hv + 0.5, 0.9, 0.7, fig.part.bow);
        fig.capsule(hu + 6.5, hv - 4.5, hu + 7.2, hv + 4.8, 0.7, 0.6, fig.part.iron);
        fig.capsule(hu + 6.8, hv - 4.5, hu + 3, hv, 0.3, 0.3, fig.part.iron);
        fig.capsule(hu + 6.8, hv + 4.8, hu + 3, hv, 0.3, 0.3, fig.part.iron);
        fig.capsule(hu + 2, hv, hu + 9.5, hv + 0.3, 0.5, 0.3, fig.part.rim);
        fig.z(0);
      }
    },
    machine: 'body',
    states: { runSpeed: 118, half: 0.28, stance: 0.4, lift: 0.2, kick: 0.7, anticipate: 2, land: 7, blend: 4 },
    cloth: { joint: 'neck', color: 0x14141c, against: 0x0a1622, n: 8, seg: 2.5, w0: 8, w1: 4, gravity: 130, rise: 8, flutter: 12, z: Z.ACTOR + 0.004, knot: false },
  });
  hero.reset(0, 0, 1);
  // 围巾的尾巴：第二条布带，暗红，是这个黑影身上唯一的颜色
  const scarf = createClothTail({
    joint: 'neck', du: -hw * 0.7, dv: -0.02 * H, n: 8, seg: 2.6, w0: 6, w1: 4, gravity: 70, drag: 3, wind: 4, carry: 0.9,
    rise: 14, flutter: 16, ramp: C.TABARD_RED, knot: false, z: Z.ACTOR - 0.006,
  });
  scarf.reset(0, 0, 1);
  return {
    hero, scarf,
    /** `aim` 0..1：拉弓时把近手端平、身子前倾 */
    step(dt, a, aim) {
      hero.update(dt, a);
      scarf.follow(hero.R, hero.x, hero.y, dt, a.vx, a.vy);
      if (aim > 0) {
        const R = hero.R, p = R.pose, D = R.dims;
        const k = Math.min(1, aim);
        p.hands[0] = D.shNear + (0.2 * H) * k + p.hands[0] * (1 - k);
        p.hands[1] = D.shV - (0.02 * H) * k + p.hands[1] * (1 - k);
        p.bow += 0.12 * k;
        R.build();
      }
    },
    draw(r) { hero.draw(r); scarf.draw(r); },
    /** 眼睛的世界坐标（画冷光用） */
    eye(out) { const e = hero.R.eye; out[0] = Math.round(hero.x) + e.x; out[1] = Math.round(hero.y) + e.y; return out; },
  };
}

/** 狼（侧视，朝左跑）：一头黑背狼 —— 鬃毛竖成锯齿、琥珀色的眼、龇着的白牙。骨架自己驱动姿势（扑击 / 奔跑）。 */
export function createWolfRunner() {
  const L = 40;
  const EYE = [0x6a3a08, 0xe89a20, 0xfff0a0];
  const R = createQuadruped({
    L, coat: C.WOLF_GREY, belly: C.WOLF_GREY, dark: C.WOLF_GREY, outline: C.INK,
    legs: 0.44, girth: 0.38, headSize: 0.19, neck: 0.2, snout: 0.95, ears: 'up', earLen: 1.0, tailLen: 0.5, tailW: 0.07,
    z: Z.ACTOR, name: 'wolf',
    parts: {
      mane: { ramp: C.WOLF_GREY, base: 4, layer: 'body', flat: true },
      eye: { ramp: EYE, layer: 'head', flat: true },
      fang: { ramp: C.IVORY, base: 4, layer: 'head', flat: true },
      maw: { ramp: C.WOLF_GREY, base: 0, layer: 'head', flat: true },
    },
    add(fig, J, layer) {
      if (layer === 'body') {
        // 鬃毛：从肩胛到尾根的一排倒竖的毛，越靠前越高
        for (let i = 0; i < 9; i++) {
          const k = i / 8, u = J.bodyU - L * 0.36 + k * L * 0.66, h = 3.5 + 4.5 * Math.sin(Math.PI * Math.min(1, k * 1.5)) + (i % 2 ? 1.2 : 0);
          const top = J.backV - 1.5;
          fig.capsule(u, top, u + 2.2, top + h * 0.6, 1.7, 1.0, fig.part.mane);
          fig.capsule(u + 2.2, top + h * 0.6, u + 4.2, top + h, 1.0, 0.3, fig.part.mane);
        }
        // 尾根的一撮
        fig.capsule(J.tailU, J.tailV + 1, J.tailU - 3, J.tailV + 5, 1.6, 0.5, fig.part.mane);
      } else if (layer === 'head') {
        const hr = J.headR, hu = J.headU, hv = J.headV;
        // 眉骨压住眼睛 + 琥珀色的眼
        fig.capsule(hu + hr * 0.05, hv + hr * 0.55, hu + hr * 0.8, hv + hr * 0.3, hr * 0.2, hr * 0.14, fig.part.maw);
        fig.ellipse(hu + hr * 0.4, hv + hr * 0.14, hr * 0.2, hr * 0.16, fig.part.eye, 0);
        // 龇牙：下颚一条暗线 + 一排白牙
        fig.capsule(hu + hr * 0.45, hv - hr * 0.62, hu + hr * 1.3, hv - hr * 0.55, hr * 0.16, hr * 0.12, fig.part.maw);
        for (let i = 0; i < 3; i++) {
          const fu = hu + hr * (0.62 + i * 0.24), fv = hv - hr * 0.6;
          fig.capsule(fu, fv, fu + hr * 0.04, fv + hr * 0.3, hr * 0.09, hr * 0.03, fig.part.fang);
        }
      }
    },
  });
  const p = R.pose;
  const E = [0, 0];
  return {
    R,
    /** phase 0..1 步态；air = 腾空（扑击） */
    draw(r, x, y, phase, air, z) {
      p.yaw = VIEWS.sideLeft;
      p.mode = 'walk';
      p.stride = phase;
      p.halfStride = air ? 9 : 7;
      p.dx = x - Math.round(x);
      p.sy = air ? 1.05 : 1;
      p.head = air ? 0.6 : 0.1;
      p.tail = air ? -0.6 : 0.2;
      p.ear = 0.2;
      p.breath = 0;
      R.build();
      R.draw(r, x, y, z ?? Z.ACTOR);
    },
    /** 眼睛的世界坐标（画凶光用） */
    eye(x, y, out) {
      R.fig.at(R.J.headU + R.J.headR * 0.4, R.J.headV + R.J.headR * 0.14, E);
      out[0] = Math.round(x) + Math.round(E[0]); out[1] = Math.round(y) + Math.round(E[1]);
      return out;
    },
  };
}
