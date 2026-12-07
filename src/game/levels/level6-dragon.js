// src/game/levels/level6-dragon.js — 恶龙（BOSS）：createPlan 的躯干 + 头 + 四肢，翅膀用 createWing / wingToFigure，
// 尾巴 / 背刺 / 颈鬃 / 腹 / 角 / 牙 / 下颚 / 口中绿焰 / 王后的脸在 parts + add 里画。
// 造型照剧情插画（l6-02-dragon-face / l4-03-dragon）：黑鳞、绿光从口与眼透出来、头后一排向后扫的长角与颈鬃、
// 巨大的蝠翼、带骨刃的长尾，王后的脸（白发、金耳坠、黑泪）从头顶浮现。
// 整条龙按 K 放大：体长约 250 px、翼尖离地约 155 px，占掉大半个屏幕 —— 压迫感来自体型。
// 关卡每帧改 s（翅膀相位、尾巴摆动、下颚、脸……）后调 step() 与 draw()。
import { createPlan, GAITS, createWing, wingPose, flapAt, wingToFigure, createFlap, VIEWS, Z } from '../../../engine/pixelcore.js';
import { DRAGON_BLACK, DRAGON_WING, DRAGON_BELLY, HORN, FIRE_GREEN, SKIN_PALE, HAIR_BLACK, CLOAK_WHITE, GOLD } from '../chars/palette.js';

const TAU = Math.PI * 2;
const K = 1.35;                                          // 整体放大倍数
const HALF = 8 * K, CYCLE = (2 * HALF) / 0.6;            // 步幅与步态周期（px / 循环）
const BODY = { v: 34 * K, ru: 32 * K, rv: 16 * K };
const HEAD = { u: 38 * K, v: 15 * K, ru: 23 * K, rv: 18 * K, neck: 17 * K };
const SNOUT = { len: 22 * K, r: 11 * K, drop: 4 * K };
/** 嘴（吐息起点）相对头心的静止坐标 */
const MOUTH_U = HEAD.ru * 0.5 + SNOUT.len * 0.82, MOUTH_V = -SNOUT.drop - SNOUT.r * 0.4;
const US = new Float64Array(8), VS = new Float64Array(8);

/** 屏幕方向 → 视角。左右用正侧面，上下用 3/4（否则正背面的翅膀会缩成一条线）。 */
export function dragonYaw(vx, vy, sign) {
  if (Math.abs(vx) >= Math.abs(vy) * 0.8) return vx >= 0 ? VIEWS.side : VIEWS.sideLeft;
  if (vy > 0) return sign >= 0 ? VIEWS.threeQuarter : VIEWS.threeQuarterLeft;
  return sign >= 0 ? VIEWS.threeQuarterBack : VIEWS.threeQuarterBackLeft;
}

export function createDragon() {
  const R = createPlan({
    outline: 0x05040a, name: 'dragon', z: Z.ACTOR, light: [-0.5, -0.85],
    size: [360, 216], march: 18,
    body: { ramp: DRAGON_BLACK, v: BODY.v, ru: BODY.ru, rv: BODY.rv, across: 1.25, finish: 'gloss' },
    head: { ramp: DRAGON_BLACK, u: HEAD.u, v: HEAD.v, ru: HEAD.ru, rv: HEAD.rv, across: 1.0, neck: HEAD.neck,
      snout: { len: SNOUT.len, r: SNOUT.r, drop: SNOUT.drop, ramp: DRAGON_BLACK } },
    eyes: { u: 7 * K, v: 2 * K, spread: 8 * K, w: 4, h: 3, color: FIRE_GREEN[3], emis: 255, glint: 0xe0ffd0 },
    limbs: [
      { kind: 'leg', at: [21 * K, -7 * K, 10 * K], len: [13 * K, 13 * K], bend: -1, r: [5.2 * K, 3.6 * K, 2.6 * K], ramp: DRAGON_BLACK, foot: [8 * K, 2.6 * K], footRamp: HORN, home: 2 * K, caps: true },
      { kind: 'leg', at: [-21 * K, -7 * K, 10 * K], len: [14 * K, 13 * K], bend: 1, r: [6.2 * K, 3.8 * K, 2.6 * K], ramp: DRAGON_BLACK, foot: [8 * K, 2.6 * K], footRamp: HORN, home: -2 * K, caps: true },
    ],
    gait: { table: GAITS.walk, stance: 0.6, halfStride: HALF, lift: 5 * K, bob: 2 * K },
    trim: HORN,
    parts: {
      // the tail is drawn in the 'back' pass, but it must be declared after the body part to be able to join it
      tail: { ramp: DRAGON_BLACK, layer: 'body', join: 'body' },
      wingF: { ramp: DRAGON_WING, base: 1, layer: 'back', dim: 1 },
      wingRim: { ramp: DRAGON_WING, base: 3, layer: 'back', flat: true },
      belly: { ramp: DRAGON_BELLY, layer: 'body', join: 'body' },
      spine: { ramp: HORN, layer: 'body' },
      spineTip: { ramp: HORN, base: 3, layer: 'body', flat: true },
      wingN: { ramp: DRAGON_WING, base: 2, layer: 'body' },
      horn: { ramp: HORN, layer: 'head' },
      jaw: { ramp: DRAGON_BLACK, layer: 'head', join: 'head' },
      glow: { ramp: FIRE_GREEN, layer: 'head', flat: true },
      glowHot: { ramp: FIRE_GREEN, base: 4, layer: 'head', flat: true },
      rim: { ramp: FIRE_GREEN, base: 3, layer: 'head', flat: true },
      scale: { ramp: DRAGON_BLACK, base: 4, layer: 'body', flat: true },
      tooth: { ramp: HORN, base: 3, layer: 'head', flat: true },
      face: { ramp: SKIN_PALE, layer: 'head' },
      hairW: { ramp: CLOAK_WHITE, layer: 'head' },
      faceDark: { ramp: HAIR_BLACK, layer: 'head', flat: true },
      tear: { ramp: GOLD, base: 2, layer: 'head', flat: true },
    },
    add(fig, J, layer) {
      const bu = J.bodyU, bv = J.bodyV, hU = J.headU, hV = J.headV, s = st;
      if (layer === 'back') {
        // ── 尾巴：六节逐渐变细的胶囊 + 背上一排小刺 + 尾尖的骨刃 ──────────────────────
        fig.z(0);
        let tu = bu - 26 * K, tv = bv - 1 * K, r = 11 * K;
        for (let i = 0; i < 6; i++) {
          const k = (i + 1) / 6;
          const nu = tu - 10.5 * K, nv = tv - 1.6 * K - s.tailLift * k * 10 * K + Math.sin(s.tailPhase - k * 2.6) * s.tailSway * 8 * K * k;
          fig.capsule(tu, tv, nu, nv, r, r * 0.8, P.tail);
          if (i < 5) fig.capsule((tu + nu) / 2, (tv + nv) / 2 + r * 0.7, (tu + nu) / 2 - 2.5 * K, (tv + nv) / 2 + r * 0.7 + 4.5 * K, 1.2 * K, 0.3 * K, P.spine);
          tu = nu; tv = nv; r *= 0.8;
        }
        US[0] = tu + 2 * K; VS[0] = tv + 7 * K; US[1] = tu - 14 * K; VS[1] = tv - 1 * K; US[2] = tu + 2 * K; VS[2] = tv - 8 * K; US[3] = tu + 6 * K; VS[3] = tv - 1 * K;
        fig.poly(US, VS, 4, P.horn);
        // ── 远翼（在身体后面）：翼骨上一道月光，黑翼在夜空里才有轮廓 ───────────────────
        fig.z(-9);
        wingPose(WF, bu + 6 * K, bv + 11 * K, FL.elev, FL.vel, s.open, FL.fan);
        wingToFigure(fig, WF, P.wingF, P.wingF, 1.6 * K);
        fig.capsule(WF.su, WF.sv, WF.wu, WF.wv, 0.8, 0.8, P.wingRim);
        fig.capsule(WF.wu, WF.wv, WF.hu, WF.hv, 0.7, 0.5, P.wingRim);
        fig.z(0);
      }
      if (layer === 'body') {
        // ── 腹：身体下半的一整块浅色 + 几道腹甲的横纹 ───────────────────────────────
        fig.z(0); fig.solid(1.1);
        fig.ellipse(bu + 2 * K, bv - 7 * K, 25 * K, 8.5 * K, P.belly, 0);
        fig.solid(0);
        for (let i = 0; i < 5; i++) fig.capsule(bu - 16 * K + i * 8 * K, bv - 12 * K, bu - 14 * K + i * 8 * K, bv - 4 * K, 0.8, 0.8, P.tail);
        // ── 鳞片的反光：侧腹上零星几粒亮点 + 背脊上一道月光，让大片黑有质感 ───────────
        for (let i = 0; i < 11; i++) {
          const u = bu - 26 * K + i * 5.2 * K, v = bv + 2 * K + Math.sin(i * 1.7) * 5 * K;
          fig.ellipse(u, v, 1.1, 1.1, P.spineTip, 0);
        }
        fig.capsule(bu - 24 * K, bv + 12.5 * K, bu + 22 * K, bv + 13.5 * K, 1, 1, P.scale);
        // ── 背刺：从肩到尾根的一排骨刺（暗色刺身 + 亮色刺尖）────────────────────────
        for (let i = 0; i < 9; i++) {
          const u = bu - 24 * K + i * 8.2 * K, h = (4 + 4.5 * Math.sin((i / 8) * Math.PI)) * K;
          const top = bv + Math.sqrt(Math.max(0, 1 - ((u - bu) / (33 * K)) ** 2)) * 16 * K;
          fig.capsule(u, top - 1.5 * K, u - 2.2 * K, top + h * 0.6, 1.7 * K, 1.0 * K, P.spine);
          fig.capsule(u - 2.2 * K, top + h * 0.6, u - 3.6 * K, top + h, 1.0 * K, 0.3 * K, P.spineTip);
        }
        // ── 颈鬃：插画里那一排向后扫的长刺，从后脑一直铺到肩胛 ───────────────────────
        const nx0 = hU - 9 * K, ny0 = hV + 8 * K, nx1 = bu + 16 * K, ny1 = bv + 15 * K;
        for (let i = 0; i < 8; i++) {
          const k = i / 7, u = nx0 + (nx1 - nx0) * k, v = ny0 + (ny1 - ny0) * k;
          const len = (11 + 12 * Math.sin(Math.PI * (0.15 + 0.85 * k))) * K;
          fig.capsule(u, v, u - len * 0.8, v + len * 0.6, 2.2 * K, 0.9 * K, P.tail);
          fig.capsule(u - len * 0.72, v + len * 0.54, u - len * 0.8, v + len * 0.6, 0.8 * K, 0.3 * K, P.spineTip);
        }
        // ── 近翼 ───────────────────────────────────────────────────────────────────
        fig.z(9);
        wingPose(WN, bu + 6 * K, bv + 11 * K, FL.elev, FL.vel, s.open, FL.fan);
        wingToFigure(fig, WN, P.wingN, P.wingN, 1.8 * K);
        fig.capsule(WN.su, WN.sv, WN.wu, WN.wv, 0.9, 0.9, P.scale);
        fig.capsule(WN.wu, WN.wv, WN.hu, WN.hv, 0.8, 0.5, P.scale);
        fig.z(0);
      }
      if (layer === 'head') {
        // ── 角与鬃：头后一整圈向后扫开的长刺（插画里那一圈黑刺）─────────────────────
        for (const z of [5, -5]) {
          fig.z(z * K);
          fig.capsule(hU - 6 * K, hV + 9 * K, hU - 24 * K, hV + 22 * K, 3.6 * K, 1.8 * K, P.jaw);
          fig.capsule(hU - 24 * K, hV + 22 * K, hU - 42 * K, hV + 31 * K, 1.8 * K, 0.4 * K, P.tooth);
        }
        fig.z(0);
        for (let i = 0; i < 7; i++) {                               // 颈鬃：从后脑一路铺到肩胛（黑刺 + 亮尖）
          const k = i / 6, u = hU - 9 * K - k * 20 * K, v = hV + 5 * K - k * 8 * K, len = (27 - 12 * k) * K;
          fig.capsule(u, v, u - len * 0.8, v + len * 0.6, 3.1 * K, 1.3 * K, P.jaw);
          fig.capsule(u - len * 0.72, v + len * 0.54, u - len * 0.8, v + len * 0.6, 0.9 * K, 0.3 * K, P.spineTip);
        }
        // ── 眉骨：压在眼睛上的一小块，让眼神更凶 ───────────────────────────────────
        fig.capsule(hU + 1 * K, hV + 8 * K, hU + 15 * K, hV + 6 * K, 3.2 * K, 1.9 * K, P.jaw);
        // ── 鼻梁上的绿光：口里的绿焰打在头上的反光 ─────────────────────────────────
        fig.capsule(hU + 10 * K, hV + 9 * K, hU + 30 * K, hV + 4 * K, 1, 0.7, P.rim);
        // ── 头顶到后脑的一道月光：黑龙头在夜空里要有轮廓 ─────────────────────────────
        fig.capsule(hU - 10 * K, hV + 13 * K, hU + 8 * K, hV + 14.5 * K, 1, 1, P.scale);
        // ── 上颚的牙 ───────────────────────────────────────────────────────────────
        for (let i = 0; i < 7; i++) { const u = hU + 9 * K + i * 3.4 * K; fig.capsule(u, hV - 11 * K, u + 0.6 * K, hV - 17 * K, 1.5, 0.3, P.tooth); }
        // ── 下颚：张嘴时向下转 ─────────────────────────────────────────────────────
        const jo = s.jaw;
        fig.capsule(hU + 1 * K, hV - 12 * K - jo * 3 * K, hU + 29 * K, hV - 14 * K - jo * 10 * K, 5 * K, 3.2 * K, P.jaw);
        for (let i = 0; i < 6; i++) { const u = hU + 9 * K + i * 3.4 * K; fig.capsule(u, hV - 10 * K - jo * 6 * K, u - 0.4 * K, hV - 5.5 * K - jo * 5 * K, 1.3, 0.3, P.tooth); }
        if (jo > 0.05) {                                          // 口中绿焰：三层，越往里越亮
          fig.z(0);
          fig.ellipse(hU + MOUTH_U - 3 * K, hV + MOUTH_V - jo * 3 * K, 11 * K, (2 + jo * 5) * K, P.glow, 0);
          fig.ellipse(hU + MOUTH_U - 2 * K, hV + MOUTH_V - jo * 3 * K, 7 * K, (1.4 + jo * 3.4) * K, P.glowHot, 0);
        }
        // ── 王后的脸（第二阶段起从头顶浮现）：白发、黑泪、金耳坠 ──────────────────────
        const fk = s.face;
        if (fk > 0.02) {
          const fu = hU + 1 * K, fv = hV + 16 * K, f = 1.3 * K * fk;      // f：脸上每个尺寸的基数
          fig.z(24); fig.solid(1);
          fig.capsule(fu - 2 * K, fv + 4 * K, fu - 15 * K, fv - 2 * K, 8 * f, 5 * f, P.hairW);   // 披向脑后的白发
          fig.capsule(fu + 2 * K, fv + 5 * K, fu + 12 * K, fv + 1 * K, 6 * f, 4 * f, P.hairW);
          fig.ellipse(fu, fv, 11 * f, 10 * f, P.face, 0);
          fig.solid(0);
          fig.capsule(fu - 9 * f, fv + 7.5 * f, fu + 9 * f, fv + 7.5 * f, 2.6 * f, 2.6 * f, P.hairW);  // 发际
          if (fk > 0.5) {
            fig.capsule(fu - 6.5 * f, fv + 1.5 * f, fu - 2.5 * f, fv + 1 * f, 1.3, 1.3, P.faceDark);    // 闭着的眼
            fig.capsule(fu + 2.5 * f, fv + 1 * f, fu + 6.5 * f, fv + 1.5 * f, 1.3, 1.3, P.faceDark);
            fig.capsule(fu - 2.5 * f, fv - 5.5 * f, fu + 2.5 * f, fv - 5.5 * f, 1.1, 1.1, P.faceDark);  // 嘴
            fig.capsule(fu - 5 * f, fv + 0.5 * f, fu - 5.5 * f, fv - 6 * f, 1.1, 0.6, P.faceDark);      // 黑泪
            fig.capsule(fu + 5 * f, fv + 0.5 * f, fu + 5.5 * f, fv - 6 * f, 1.1, 0.6, P.faceDark);
            fig.capsule(fu + 10.5 * f, fv - 1 * f, fu + 10.5 * f, fv - 7 * f, 1.8, 0.8, P.tear);        // 金耳坠
          }
          fig.z(0);
        }
        fig.z(0);
      }
    },
  });
  const P = R.part;
  const WF = createWing({ arm: 44 * K, hand: 46 * K, chord: 40 * K, primaries: 0, lean: 0.25, sweep: -0.1, scallops: 6 });
  const WN = createWing({ arm: 44 * K, hand: 46 * K, chord: 40 * K, primaries: 0, lean: -0.45, sweep: -0.1, scallops: 6 });
  const FL = createFlap();
  const p = R.pose;
  const st = {
    x: 0, y: 0, vx: 0, vy: 0, sign: 1, yaw: VIEWS.side, phase: 0, t: 0, moving: false,
    flap: 0, flapHz: 0.6, open: 1, elevHold: NaN, wingLow: 0.8,    // 翅膀：扇动相位 / 频率 / 展开 / 固定仰角（NaN = 跟着扇动）/ 扇到多低
    tailPhase: 0, tailSway: 0.5, tailLift: 0,               // 尾巴：摆动相位 / 幅度 / 上翘
    jaw: 0, face: 0, flash: 0, aim: null,
  };

  /** 一个固定 tick：脚底世界坐标 + 速度 */
  function step(dt, x, y, vx = 0, vy = 0) {
    st.t += dt; st.x = x; st.y = y; st.vx = vx; st.vy = vy;
    const sp = Math.hypot(vx, vy);
    st.moving = sp > 5;
    if (Math.abs(vx) > 4) st.sign = vx > 0 ? 1 : -1;
    if (st.moving) {
      st.yaw = dragonYaw(vx, vy, st.sign);
      st.phase = (st.phase + (sp * dt) / CYCLE) % 1;
    }
    st.flap += dt * st.flapHz;
    st.tailPhase += dt * 2.6;
    if (Number.isFinite(st.elevHold)) { FL.elev = st.elevHold; FL.vel = 0; FL.fan = 0.9; }   // 定格：翅膀举在一个角度上不动
    else flapAt(FL, st.flap, 1.05, st.wingLow, 0.5);                                       // 只在上半程扇：翼永远张在头顶上
  }

  /** 朝一个方向看（不移动）：dir = 'left' | 'right' | 'down' | 'up' */
  function face(dir) {
    if (dir === 'left') { st.sign = -1; st.yaw = VIEWS.sideLeft; }
    else if (dir === 'right') { st.sign = 1; st.yaw = VIEWS.side; }
    else if (dir === 'down') st.yaw = st.sign >= 0 ? VIEWS.threeQuarter : VIEWS.threeQuarterLeft;
    else st.yaw = st.sign >= 0 ? VIEWS.threeQuarterBack : VIEWS.threeQuarterBackLeft;
  }

  /** 嘴里（吐息起点）的世界坐标；build() 之后调用 */
  const MOUTH = [0, 0];
  function mouth() { R.at(R.J.headU + MOUTH_U, R.J.headV + MOUTH_V, MOUTH); MOUTH[0] += Math.round(st.x); MOUTH[1] += Math.round(st.y); return MOUTH; }
  /** 身体中心（受击判定用）的世界坐标 */
  const BODY_AT = [0, 0];
  function bodyAt() { R.at(R.J.bodyU, R.J.bodyV, BODY_AT); BODY_AT[0] += Math.round(st.x); BODY_AT[1] += Math.round(st.y); return BODY_AT; }
  const HEAD_AT = [0, 0];
  function headAt() { R.at(R.J.headU, R.J.headV, HEAD_AT); HEAD_AT[0] += Math.round(st.x); HEAD_AT[1] += Math.round(st.y); return HEAD_AT; }
  const EYE = [0, 0];
  function eyeAt() { R.at(R.J.headU + 7 * K, R.J.headV + 2 * K, EYE); EYE[0] += Math.round(st.x); EYE[1] += Math.round(st.y); return EYE; }

  /** in scene.render(r) */
  function draw(r, z) {
    p.yaw = st.yaw; p.turn = 1;
    p.mode = st.moving ? 'walk' : 'stand';
    p.stride = st.phase; p.halfStride = HALF;
    p.dx = st.x - Math.round(st.x);
    p.breath = st.moving ? 0 : Math.round(Math.sin(st.t * 1.9) * 2) / 2;
    p.blink = 0;
    if (st.aim) R.fig.light(st.aim.x - st.x, st.aim.y - (st.y - 40));
    R.build();
    R.draw(r, st.x, st.y, z);
    // 眼睛与口中的绿光（画在 fx 上）：眼睛一点闪烁，口张开时口边一团绿焰
    const e = eyeAt(), m = mouth();
    r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.3 });
    r.fx.glow(e[0], e[1], 9 + Math.sin(st.t * 7) * 1.5, 0x8cf07c, 0.55);
    if (st.jaw > 0.1) { r.fx.glow(m[0], m[1], 14 + 22 * st.jaw, 0x8cf07c, 0.35 + 0.45 * st.jaw); r.fx.star(m[0], m[1], 5 + 8 * st.jaw, 0xe0ffd0, 0.8, 2); }
    if (st.flash > 0) {                                     // 受击闪白：只盖在身体内部，轮廓和眼睛不动
      const b = R.bounds(st.x, st.y);
      r.fx.style({ z: 0, lit: false, blend: 'alpha' });
      r.fx.ellipse(Math.round(st.x) - 12, Math.round(st.y) - 50, b[2] * 0.3, b[3] * 0.26, 0xffffff, 0.45 * st.flash);
    }
  }
  return { R, s: st, pose: p, step, draw, face, mouth, bodyAt, headAt, eyeAt, FL, WN, WF, H: 66 * K };
}
