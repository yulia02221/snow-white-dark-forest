// src/game/levels/level6-dragon.js — 恶龙（BOSS）：createPlan 的躯干 + 头 + 四肢，翅膀用 createWing / wingToFigure，
// 尾巴 / 背刺 / 腹 / 角 / 下颚 / 口中绿焰 / 王后的脸在 parts + add 里画。体长约 124 px。
// 关卡每帧改 s（翅膀相位、尾巴摆动、下颚、脸……）后调 step() 与 draw()。
import { createPlan, GAITS, createWing, wingPose, flapAt, wingToFigure, createFlap, VIEWS, Z } from '../../../engine/pixelcore.js';
import { DRAGON_BLACK, DRAGON_WING, DRAGON_BELLY, HORN, FIRE_GREEN, SKIN_PALE, HAIR_BLACK } from '../chars/palette.js';

const TAU = Math.PI * 2;
const HALF = 7, CYCLE = (2 * HALF) / 0.6;          // 步幅与步态周期（px / 循环）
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
    size: [156, 116], march: 18,
    body: { ramp: DRAGON_BLACK, v: 30, ru: 26, rv: 13, across: 1.25, finish: 'gloss' },
    head: { ramp: DRAGON_BLACK, u: 30, v: 10, ru: 11, rv: 9, across: 1.0, neck: 8,
      snout: { len: 14, r: 5.5, drop: 2, ramp: DRAGON_BLACK } },
    eyes: { u: 4, v: 2, spread: 5, w: 2, h: 2, color: FIRE_GREEN[3], emis: 235, glint: 0xe0ffd0 },
    limbs: [
      { kind: 'leg', at: [17, -6, 8], len: [11, 11], bend: -1, r: [4.6, 3.2, 2.4], ramp: DRAGON_BLACK, foot: [7, 2.4], footRamp: HORN, home: 2, caps: true },
      { kind: 'leg', at: [-17, -6, 8], len: [12, 11], bend: 1, r: [5.6, 3.4, 2.4], ramp: DRAGON_BLACK, foot: [7, 2.4], footRamp: HORN, home: -2, caps: true },
    ],
    gait: { table: GAITS.walk, stance: 0.6, halfStride: HALF, lift: 4, bob: 1.5 },
    trim: HORN,
    parts: {
      // the tail is drawn in the 'back' pass, but it must be declared after the body part to be able to join it
      tail: { ramp: DRAGON_BLACK, layer: 'body', join: 'body' },
      wingF: { ramp: DRAGON_WING, layer: 'back', dim: 1 },
      belly: { ramp: DRAGON_BELLY, layer: 'body', join: 'body' },
      spine: { ramp: HORN, layer: 'body' },
      wingN: { ramp: DRAGON_WING, layer: 'body' },
      horn: { ramp: HORN, layer: 'head' },
      jaw: { ramp: DRAGON_BLACK, layer: 'head', join: 'head' },
      glow: { ramp: FIRE_GREEN, layer: 'head', flat: true },
      face: { ramp: SKIN_PALE, layer: 'head' },
      faceDark: { ramp: HAIR_BLACK, layer: 'head', flat: true },
    },
    add(fig, J, layer) {
      const bu = J.bodyU, bv = J.bodyV, hU = J.headU, hV = J.headV, s = st;
      if (layer === 'back') {
        // ── 尾巴：五节逐渐变细的胶囊 + 尾尖的骨刃 ──────────────────────────────
        fig.z(0);
        let tu = bu - 21, tv = bv - 1, r = 9.5;
        for (let i = 0; i < 5; i++) {
          const k = (i + 1) / 5;
          const nu = tu - 10.5, nv = tv - 1.8 - s.tailLift * k * 9 + Math.sin(s.tailPhase - k * 2.6) * s.tailSway * 7 * k;
          fig.capsule(tu, tv, nu, nv, r, r * 0.78, P.tail);
          tu = nu; tv = nv; r *= 0.78;
        }
        US[0] = tu + 2; VS[0] = tv + 5; US[1] = tu - 11; VS[1] = tv - 1; US[2] = tu + 2; VS[2] = tv - 6; US[3] = tu + 5; VS[3] = tv - 1;
        fig.poly(US, VS, 4, P.horn);
        // ── 远翼（在身体后面）────────────────────────────────────────────────
        fig.z(-7);
        wingPose(WF, bu + 5, bv + 9, FL.elev, FL.vel, s.open, FL.fan);
        wingToFigure(fig, WF, P.wingF, P.wingF, 1.5);
        fig.z(0);
      }
      if (layer === 'body') {
        // ── 腹：身体下半的一整块浅色 ───────────────────────────────────────────
        fig.z(0); fig.solid(1.1);
        fig.ellipse(bu + 2, bv - 5.5, 20, 7, P.belly, 0);
        fig.solid(0);
        // ── 背刺：从颈后到尾根的一排骨刺 ───────────────────────────────────────
        for (let i = 0; i < 8; i++) {
          const u = bu - 19 + i * 7.2, h = 3 + 3 * Math.sin((i / 7) * Math.PI);
          const top = bv + Math.sqrt(Math.max(0, 1 - ((u - bu) / 27) ** 2)) * 13;
          fig.capsule(u, top - 1.5, u - 1.8, top + h, 1.5, 0.4, P.spine);
        }
        // ── 近翼 ─────────────────────────────────────────────────────────────
        fig.z(7);
        wingPose(WN, bu + 5, bv + 9, FL.elev, FL.vel, s.open, FL.fan);
        wingToFigure(fig, WN, P.wingN, P.wingN, 1.7);
        fig.z(0);
      }
      if (layer === 'head') {
        // ── 角：两只后弯的角 ───────────────────────────────────────────────────
        for (const z of [3, -3]) { fig.z(z); fig.capsule(hU - 3, hV + 6, hU - 14, hV + 15, 2.5, 0.6, P.horn); }
        fig.z(0);
        // ── 眉骨：压在眼睛上的一小块 ───────────────────────────────────────────
        fig.capsule(hU + 0.5, hV + 5.5, hU + 9, hV + 4, 2.3, 1.4, P.jaw);
        // ── 下颚：张嘴时向下转 ─────────────────────────────────────────────────
        const jo = s.jaw;
        fig.capsule(hU + 3, hV - 6 - jo * 2.5, hU + 20, hV - 7 - jo * 6.5, 3.6, 2.3, P.jaw);
        if (jo > 0.05) { fig.z(0); fig.ellipse(hU + 15, hV - 4.5 - jo * 2.5, 5.5, 1.2 + jo * 2.6, P.glow, 0); }
        // ── 王后的脸（第三阶段浮现）────────────────────────────────────────────
        const fk = s.face;
        if (fk > 0.02) {
          fig.z(0); fig.solid(1);
          fig.ellipse(hU + 1.5, hV + 0.5, 8.6 * fk, 7.6 * fk, P.face, 0);
          fig.solid(0);
          // 黑发：从头顶披到下颌
          fig.capsule(hU - 5.5, hV + 4, hU - 8.5, hV - 9, 3.2 * fk, 2.2 * fk, P.faceDark);
          fig.capsule(hU - 2, hV + 6.5, hU + 6, hV + 6.5, 2 * fk, 1.2 * fk, P.faceDark);
          // 眼睛与嘴
          if (fk > 0.5) {
            fig.capsule(hU + 1.5, hV + 1.5, hU + 4.5, hV + 1.5, 1.0, 1.0, P.faceDark);
            fig.capsule(hU + 7.5, hV + 1.5, hU + 10, hV + 1.5, 1.0, 1.0, P.faceDark);
            fig.capsule(hU + 4, hV - 4, hU + 8.5, hV - 4.5, 0.7, 0.7, P.faceDark);
          }
        }
        fig.z(0);
      }
    },
  });
  const P = R.part;
  const WF = createWing({ arm: 30, hand: 28, chord: 26, primaries: 0, lean: 0.25, sweep: -0.1, scallops: 5 });
  const WN = createWing({ arm: 30, hand: 28, chord: 26, primaries: 0, lean: -0.45, sweep: -0.1, scallops: 5 });
  const FL = createFlap();
  const p = R.pose;
  const st = {
    x: 0, y: 0, vx: 0, vy: 0, sign: 1, yaw: VIEWS.side, phase: 0, t: 0, moving: false,
    flap: 0, flapHz: 1.1, open: 1, elevHold: NaN,           // 翅膀：扇动相位 / 频率 / 展开 / 固定仰角（NaN = 跟着扇动）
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
    flapAt(FL, st.flap, 1.05, -0.28, 0.45);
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
  function mouth() { R.at(R.J.headU + 20, R.J.headV - 4, MOUTH); MOUTH[0] += Math.round(st.x); MOUTH[1] += Math.round(st.y); return MOUTH; }
  /** 身体中心（受击判定用）的世界坐标 */
  const BODY = [0, 0];
  function bodyAt() { R.at(R.J.bodyU, R.J.bodyV, BODY); BODY[0] += Math.round(st.x); BODY[1] += Math.round(st.y); return BODY; }
  const HEAD = [0, 0];
  function headAt() { R.at(R.J.headU, R.J.headV, HEAD); HEAD[0] += Math.round(st.x); HEAD[1] += Math.round(st.y); return HEAD; }

  /** in scene.render(r) */
  function draw(r, z) {
    p.yaw = st.yaw; p.turn = 1;
    p.mode = st.moving ? 'walk' : 'stand';
    p.stride = st.phase; p.halfStride = HALF;
    p.dx = st.x - Math.round(st.x);
    p.breath = st.moving ? 0 : Math.round(Math.sin(st.t * 1.9) * 2) / 2;
    p.blink = st.face > 0.5 ? 1 : 0;
    if (st.aim) R.fig.light(st.aim.x - st.x, st.aim.y - (st.y - 34));
    R.build();
    R.draw(r, st.x, st.y, z);
    if (st.flash > 0) {                                     // 受击闪白：只盖在身体内部，轮廓和眼睛不动
      const b = R.bounds(st.x, st.y);
      r.fx.style({ z: 0, lit: false, blend: 'alpha' });
      r.fx.ellipse(Math.round(st.x), Math.round(st.y) - 30, b[2] * 0.34, b[3] * 0.3, 0xffffff, 0.5 * st.flash);
    }
  }
  return { R, s: st, pose: p, step, draw, face, mouth, bodyAt, headAt, FL, WN, WF, H: 52 };
}
