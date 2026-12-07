// src/game/kit/sidecast.js — 横版战斗的角色：侧视矮人（主角）与四种敌人，全部是程序化骨骼，没有精灵图。
// 动作 = "关键帧姿态函数"：每个招式一张 createKeyLoop（16 维姿态向量相对站立的偏移 + 刀角 / 刀长）。
//   · 姿态函数里 keyLoopAt(K, c) 写主体，keyLoopAt(K, c - 0.05) 让远侧肢体滞后 —— 跟随动作（follow-through）
//   · tension: 1（Catmull-Rom）让出手"多冲一点再回来"，打出重量感
//   · 刀画在**实际手腕**（fig.joint.eu/ev，IK 已夹到可达范围）上，刀根 / 刀尖的世界坐标暴露给刀光
import { createHero, createQuadruped, createKeyLoop, keyLoopAt, BS, Z, VIEWS, rampFrom } from '../../../engine/pixelcore.js';
import { DWARF_SPECS } from '../chars/index.js';
import { detailParts, drawDetail } from '../chars/detail.js';
import * as C from '../chars/palette.js';

// 姿态向量 16 维（engine/anim/states.js）：脚 / 手是 rest 空间 px（u 向前 v 向上），(0,0) = 两脚间的地面
const FNU = 0, FNV = 1, FFU = 2, FFV = 3, HNU = 4, HNV = 5, HFU = 6, HFV = 7, CROUCH = 8, BOW = 9, LEAN = 10, SY = 11, BOB = 12, NOD = 13, TOE = 14, VIEW = 15;

/** 这一套角色要用的色阶（关卡把它们加进自己的调色板）。暗色敌人也带一点紫，夜里才读得出来 */
export const SIDE_RAMPS = {
  blade: rampFrom([0x384050, 0x7080a0, 0xb0c0e0, 0xe8f0ff], 5),      // 光刃
  shade: rampFrom([0x120e1e, 0x2a2048, 0x4c3a80, 0x7a5cc0, 0xa890e8], 5),      // 影崽
  servant: rampFrom([0x0c0a16, 0x1e1a30, 0x342c52, 0x544878, 0x7c6ca8], 5),    // 暗影仆从
  thorn: rampFrom([0x141016, 0x2a2230, 0x4a3c4c, 0x6e5a68, 0x94808a], 5),     // 荆棘兽的毛
  briar: rampFrom([0x12201c, 0x1c3226, 0x2a4632, 0x3e5e3c, 0x5a7a4a], 5),   // 荆棘兽的苔绿背刺
  eye: rampFrom([0xa01c1c, 0xff4030, 0xffc090], 3),                 // 影崽的红眼
  glow: rampFrom([0x1c6a2c, 0x3cb04c, 0x8cf07c], 3),                 // 仆从 / 荆棘兽的绿眼
};
export function sideRamps() { return Object.values(SIDE_RAMPS); }

// ── 关键帧表 ────────────────────────────────────────────────────────────────────────────────
// 一行 = [c, FNU, FNV, FFU, FFV, HNU, HNV, HFU, HFV, CROUCH, BOW, LEAN, SY, BOB, NOD, TOE, VIEW]
// px 维（脚 / 手 / CROUCH / BOB）以 H 为单位；BOW / LEAN / NOD 是弧度；SY 是缩放增量；TOE 0..1
const R0 = (c, a, b, d, e, f, g, h, i, j, k, l, m, n, o, p) => [c, a, b, d, e, f, g, h, i, j, k, l, m, n, o, p, 0];
const READY = R0(0, 0.02, 0, -0.02, 0, 0.10, 0.06, -0.06, -0.02, 0.0, 0.04, 0.02, 0.0, 0, 0.0, 0);

const HERO_KEYS = {
  // 一段：过顶斜劈。蓄力 4 tick → 出手 2 tick → 定格 → 收招
  atk1: {
    pose: createKeyLoop([
      READY,
      R0(0.22, -0.02, 0, -0.10, 0, -0.22, 0.20, -0.14, 0.02, 0.09, -0.20, -0.12, -0.08, 1, -0.08, 0),     // 蓄力：后仰、刀拉到脑后、压扁
      R0(0.42, 0.14, 0, -0.12, 0, 0.34, -0.04, 0.06, -0.08, 0.02, 0.30, 0.18, 0.06, -1, 0.08, 0.2),       // 出手：前倾、手臂伸直、拉长
      R0(0.58, 0.14, 0, -0.12, 0, 0.38, -0.10, 0.04, -0.10, 0.02, 0.34, 0.22, 0.02, 0, 0.10, 0.2),        // 保持 / 过冲
      R0(0.82, 0.06, 0, -0.05, 0, 0.14, 0.00, -0.04, -0.04, 0.02, 0.10, 0.06, 0.0, 0, 0.02, 0),            // 收招
      R0(0.95, 0.02, 0, -0.02, 0, 0.10, 0.06, -0.06, -0.02, 0.0, 0.04, 0.02, 0.0, 0, 0.0, 0),
    ], { tension: 1 }),
    blade: createKeyLoop([[0.00, 0.9, 0.42], [0.22, 2.1, 0.42], [0.42, -0.25, 0.44], [0.58, -0.4, 0.44], [0.82, 0.5, 0.42], [0.95, 0.9, 0.42]], { tension: 1 }),
  },
  // 二段：上挑。先把刀垂到身后，再从下往上撩起来
  atk2: {
    pose: createKeyLoop([
      READY,
      R0(0.20, 0.04, 0, -0.04, 0, -0.10, -0.14, -0.12, -0.06, 0.10, 0.16, 0.10, -0.06, 1, 0.10, 0),        // 蓄力：压低、刀垂到身后
      R0(0.36, 0.16, 0, -0.14, 0, 0.30, 0.22, 0.04, 0.02, 0.0, -0.16, -0.06, 0.08, -1, -0.10, 0.3),        // 出手：上挑、身体后仰
      R0(0.52, 0.16, 0, -0.14, 0, 0.34, 0.34, 0.06, 0.06, -0.02, -0.22, -0.10, 0.06, 0, -0.14, 0.3),       // 过冲：刀举高
      R0(0.80, 0.06, 0, -0.05, 0, 0.16, 0.14, -0.04, 0.00, 0.02, 0.04, 0.02, 0.0, 0, 0.0, 0),              // 收招
      R0(0.95, 0.02, 0, -0.02, 0, 0.10, 0.06, -0.06, -0.02, 0.0, 0.04, 0.02, 0.0, 0, 0.0, 0),
    ], { tension: 1 }),
    blade: createKeyLoop([[0.00, 0.9, 0.42], [0.20, -1.9, 0.42], [0.36, 0.9, 0.44], [0.52, 1.5, 0.44], [0.80, 1.1, 0.42], [0.95, 0.9, 0.42]], { tension: 1 }),
  },
  // 三段：终结跳劈。下蹲 → 腾空举刀 → 砸到地面 → 定格
  atk3: {
    pose: createKeyLoop([
      READY,
      R0(0.18, 0.00, 0.04, -0.06, 0.02, -0.12, 0.30, -0.12, 0.26, 0.04, -0.20, -0.12, -0.06, 0, -0.12, 0.6),   // 蓄力：下蹲、双手举刀过顶
      R0(0.34, 0.06, 0.16, -0.10, 0.12, -0.06, 0.42, -0.10, 0.38, -0.04, -0.26, -0.06, 0.10, 2, -0.16, 1),    // 腾空：拉长、脚离地
      R0(0.46, 0.18, 0.04, -0.14, 0.02, 0.36, 0.02, 0.10, 0.00, 0.06, 0.46, 0.22, 0.06, -2, 0.16, 0.2),       // 劈下
      R0(0.60, 0.18, 0, -0.14, 0, 0.38, -0.06, 0.08, -0.06, 0.10, 0.50, 0.24, 0.0, -2, 0.18, 0.2),             // 定格：压到最低
      R0(0.84, 0.08, 0, -0.06, 0, 0.18, 0.02, -0.02, -0.02, 0.04, 0.16, 0.08, 0.0, 0, 0.04, 0),                // 收招
      R0(0.96, 0.02, 0, -0.02, 0, 0.10, 0.06, -0.06, -0.02, 0.0, 0.04, 0.02, 0.0, 0, 0.0, 0),
    ], { tension: 1 }),
    blade: createKeyLoop([[0.00, 0.9, 0.42], [0.18, 2.5, 0.44], [0.34, 2.7, 0.46], [0.46, -0.5, 0.5], [0.60, -0.6, 0.5], [0.84, 0.3, 0.42], [0.96, 0.9, 0.42]], { tension: 1 }),
  },
  // 蓄力重击：深蹲后仰把光聚到刀上 → 贯穿一刺（刀身变长）
  charge: {
    pose: createKeyLoop([
      READY,
      R0(0.14, 0.00, 0, -0.08, 0, -0.14, 0.02, -0.14, 0.00, 0.10, 0.10, -0.06, -0.04, 0, 0.04, 0),
      R0(0.36, -0.02, 0, -0.14, 0, -0.22, 0.10, -0.20, 0.06, 0.16, -0.06, -0.14, -0.10, 1, -0.02, 0),      // 蓄满
      R0(0.44, 0.22, 0, -0.20, 0, 0.40, 0.02, 0.12, -0.04, 0.04, 0.42, 0.24, 0.10, -2, 0.12, 0.3),          // 突刺
      R0(0.56, 0.22, 0, -0.20, 0, 0.42, 0.00, 0.12, -0.06, 0.06, 0.44, 0.26, 0.04, -2, 0.14, 0.3),          // 定格
      R0(0.82, 0.08, 0, -0.08, 0, 0.18, 0.04, 0.00, -0.04, 0.04, 0.14, 0.08, 0.0, 0, 0.04, 0),
      R0(0.95, 0.02, 0, -0.02, 0, 0.10, 0.06, -0.06, -0.02, 0.0, 0.04, 0.02, 0.0, 0, 0.0, 0),
    ], { tension: 1 }),
    blade: createKeyLoop([[0.00, 0.9, 0.42], [0.14, 2.2, 0.42], [0.36, 2.6, 0.42], [0.44, 0.05, 0.7], [0.56, 0.0, 0.74], [0.82, 0.6, 0.42], [0.95, 0.9, 0.42]], { tension: 1 }),
  },
  // 冲刺：身体前压、双臂后摆、刀拖在身后
  dash: {
    pose: createKeyLoop([
      R0(0.00, 0.10, 0.02, -0.14, 0.04, -0.10, 0.04, -0.16, 0.02, 0.06, 0.20, 0.30, 0.04, 0, 0.06, 0.6),
      R0(0.40, 0.22, 0.06, -0.26, 0.10, -0.22, 0.06, -0.26, 0.04, 0.08, 0.26, 0.42, 0.06, 0, 0.10, 0.8),
      R0(0.75, 0.16, 0.02, -0.20, 0.04, -0.16, 0.04, -0.20, 0.02, 0.06, 0.18, 0.30, 0.02, 0, 0.06, 0.5),
      R0(0.95, 0.06, 0, -0.06, 0, 0.04, 0.04, -0.08, 0.00, 0.02, 0.08, 0.12, 0.0, 0, 0.02, 0.2),
    ], { tension: 1 }),
    blade: createKeyLoop([[0.00, 2.9, 0.42], [0.40, 3.0, 0.42], [0.75, 2.8, 0.42], [0.95, 1.6, 0.42]], { tension: 1 }),
  },
  // 受击：后仰、双臂甩开
  hurt: {
    pose: createKeyLoop([
      R0(0.00, 0.04, 0, -0.06, 0, 0.06, 0.10, -0.02, 0.08, 0.04, -0.18, -0.22, -0.04, 0, -0.20, 0),
      R0(0.30, -0.04, 0.02, -0.10, 0, -0.06, 0.18, -0.10, 0.14, 0.08, -0.28, -0.30, -0.06, 1, -0.26, 0),
      R0(0.70, 0.00, 0, -0.04, 0, 0.04, 0.08, -0.04, 0.04, 0.04, -0.10, -0.10, 0.0, 0, -0.08, 0),
      R0(0.95, 0.02, 0, -0.02, 0, 0.10, 0.06, -0.06, -0.02, 0.0, 0.04, 0.02, 0.0, 0, 0.0, 0),
    ], { tension: 1 }),
    blade: createKeyLoop([[0.00, 1.4, 0.42], [0.30, 1.9, 0.42], [0.70, 1.2, 0.42], [0.95, 0.9, 0.42]], { tension: 1 }),
  },
  // 倒下：膝盖一软 → 向前扑倒
  dead: {
    pose: createKeyLoop([
      READY,
      R0(0.30, -0.06, 0, -0.14, 0, -0.04, 0.10, -0.10, 0.04, 0.14, -0.10, -0.20, -0.04, 1, -0.20, 0),
      R0(0.65, -0.16, 0, -0.26, 0, 0.24, -0.14, 0.20, -0.15, 0.30, 1.05, 0.10, 0.0, -2, 0.30, 0),
      R0(0.95, -0.18, 0, -0.28, 0, 0.24, -0.15, 0.20, -0.16, 0.32, 1.10, 0.12, 0.0, -2, 0.32, 0),
    ], { tension: 1 }),
    blade: createKeyLoop([[0.00, 0.9, 0.42], [0.30, 1.6, 0.42], [0.65, -0.1, 0.42], [0.95, -0.15, 0.42]], { tension: 1 }),
  },
};

// 敌人的动作：预警（后仰、举起）→ 出手（前扑）→ 受击 → 倒下
const FOE_KEYS = {
  windup: {
    pose: createKeyLoop([
      READY,
      R0(0.35, -0.04, 0, -0.12, 0, -0.12, 0.26, -0.14, 0.22, 0.14, -0.26, -0.16, -0.08, 1, -0.10, 0),      // 后仰、双手举起
      R0(0.80, -0.06, 0, -0.14, 0, -0.16, 0.30, -0.18, 0.26, 0.18, -0.30, -0.20, -0.10, 1, -0.14, 0),      // 蓄满
      R0(0.97, -0.04, 0, -0.12, 0, -0.12, 0.26, -0.14, 0.22, 0.14, -0.26, -0.16, -0.08, 1, -0.10, 0),
    ], { tension: 1 }),
    blade: createKeyLoop([[0.00, 0.9, 0.42], [0.35, 2.3, 0.42], [0.80, 2.5, 0.42], [0.97, 2.3, 0.42]], { tension: 1 }),
  },
  strike: {
    pose: createKeyLoop([
      R0(0.00, 0.10, 0.02, -0.14, 0.04, 0.30, 0.02, 0.20, 0.00, 0.04, 0.34, 0.20, 0.08, -1, 0.10, 0.4),
      R0(0.40, 0.20, 0.04, -0.22, 0.08, 0.38, -0.06, 0.28, -0.06, 0.06, 0.42, 0.26, 0.10, -2, 0.14, 0.6),
      R0(0.80, 0.14, 0, -0.16, 0, 0.24, -0.04, 0.14, -0.04, 0.06, 0.26, 0.14, 0.04, -1, 0.06, 0.3),
      R0(0.97, 0.04, 0, -0.04, 0, 0.10, 0.02, 0.00, 0.00, 0.02, 0.06, 0.04, 0.0, 0, 0.0, 0),
    ], { tension: 1 }),
    blade: createKeyLoop([[0.00, 0.2, 0.42], [0.40, -0.5, 0.44], [0.80, 0.3, 0.42], [0.97, 0.9, 0.42]], { tension: 1 }),
  },
  hurt: {
    pose: createKeyLoop([
      R0(0.00, 0.04, 0, -0.06, 0, 0.06, 0.10, -0.02, 0.08, 0.04, -0.18, -0.22, -0.04, 0, -0.20, 0),
      R0(0.35, -0.04, 0.02, -0.10, 0, -0.06, 0.18, -0.10, 0.14, 0.08, -0.28, -0.30, -0.06, 1, -0.26, 0),
      R0(0.75, 0.00, 0, -0.04, 0, 0.04, 0.08, -0.04, 0.04, 0.04, -0.10, -0.10, 0.0, 0, -0.08, 0),
      R0(0.97, 0.02, 0, -0.02, 0, 0.08, 0.04, -0.04, 0.00, 0.0, 0.02, 0.0, 0.0, 0, 0.0, 0),
    ], { tension: 1 }),
    blade: createKeyLoop([[0.00, 1.4, 0.42], [0.35, 1.9, 0.42], [0.75, 1.2, 0.42], [0.97, 0.9, 0.42]], { tension: 1 }),
  },
  dead: {
    pose: createKeyLoop([
      READY,
      R0(0.30, -0.06, 0, -0.14, 0, -0.04, 0.10, -0.10, 0.04, 0.14, -0.10, -0.20, -0.04, 1, -0.20, 0),
      R0(0.65, -0.16, 0, -0.26, 0, 0.24, -0.14, 0.20, -0.15, 0.30, 1.05, 0.10, 0.0, -2, 0.30, 0),
      R0(0.95, -0.18, 0, -0.28, 0, 0.24, -0.15, 0.20, -0.16, 0.32, 1.10, 0.12, 0.0, -2, 0.32, 0),
    ], { tension: 1 }),
    blade: createKeyLoop([[0.00, 0.9, 0.42], [0.30, 1.6, 0.42], [0.65, -0.1, 0.42], [0.95, -0.15, 0.42]], { tension: 1 }),
  },
};

const TMP = new Float64Array(16), LAG = new Float64Array(16), TB = new Float64Array(2);

/**
 * 把一张关键帧表变成姿态函数。IDLE 是"站立"的姿态向量（reset 之后才有值，所以传同一个 Float64Array）。
 * WPN = [刀角, 刀长]（长度以 H 为单位）。
 */
function poseFn(K, KB, IDLE, H, WPN, lag = 0.05) {
  return (p, S) => {
    const c = S.v[BS.K];
    keyLoopAt(K, c, TMP);
    keyLoopAt(K, c - lag, LAG);
    keyLoopAt(KB, c, TB);
    for (let i = 0; i < 16; i++) p[i] = IDLE[i] + TMP[i] * H;
    p[HFU] = IDLE[HFU] + LAG[HFU] * H; p[HFV] = IDLE[HFV] + LAG[HFV] * H;      // 远侧肢体滞后
    p[SY] = IDLE[SY] + TMP[SY]; p[BOB] = IDLE[BOB] + TMP[BOB]; p[LEAN] = IDLE[LEAN] + TMP[LEAN];
    p[BOW] = IDLE[BOW] + TMP[BOW]; p[NOD] = IDLE[NOD] + TMP[NOD]; p[TOE] = IDLE[TOE] + TMP[TOE];
    WPN[0] = TB[0]; WPN[1] = TB[1] * H;
  };
}

// ── 主角：侧视矮人 ──────────────────────────────────────────────────────────────────────────
/**
 * @param {keyof typeof DWARF_SPECS} id
 * @param {{ ground?: (x: number, y: number) => number }} [o]
 */
export function createSideDwarf(id, o = {}) {
  const sp = DWARF_SPECS[id];
  if (!sp) throw new Error(`createSideDwarf: unknown dwarf ${id}`);
  const H = sp.H, hs = 0.36, bw = sp.build, limb = 1.3;
  const r = (hs * H) / 2, hw = 0.14 * H * bw;
  const DETAIL = { buckle: C.GOLD, buckleBase: 2, cuff: sp.tunic, cuffBase: 3, limb };
  const WPN = new Float64Array([0.9, 0.42 * H]);      // 刀角（弧度，0 = 向前，+π/2 = 向上）/ 刀长（px）
  const WRIST = new Float64Array(2);                  // 实际手腕（rest 空间），add() 里写
  const IDLE = new Float64Array(16);
  const poses = {};
  for (const name of Object.keys(HERO_KEYS)) poses[name] = poseFn(HERO_KEYS[name].pose, HERO_KEYS[name].blade, IDLE, H, WPN);

  const hero = createHero({
    H, head: hs, build: bw, hem: 0.3, belt: false, folds: 2, limb,
    skin: C.SKIN_ROSY, top: sp.tunic, legs: C.TROUSER, shoes: C.BOOT,
    hair: sp.beard ?? sp.hair, outline: C.INK, brow: sp.brow, face: { lift: sp.lift ?? 1 },
    z: Z.HERO, name: id, machine: 'body',
    states: {
      runSpeed: 118, half: 0.27, stance: 0.4, lift: 0.2, kick: 0.7, anticipate: 2, land: 7, blend: 2, apex: 90, hardVy: 420, poses,
    },
    parts: {
      hat: { ramp: sp.hat, layer: 'head' },
      band: { ramp: sp.hat, base: 4, layer: 'head', flat: true },
      beard: { ramp: sp.beard ?? sp.hair, layer: 'head' },
      nose: { ramp: sp.nose ?? C.SKIN_ROSY, layer: 'head' },
      pom: { ramp: C.BEARD_WHITE, layer: 'head' },
      belt: { ramp: C.LEATHER, layer: 'body' },
      blade: { ramp: SIDE_RAMPS.blade, layer: 'front' },
      hilt: { ramp: C.GOLD, layer: 'front' },
      ...detailParts(DETAIL),
    },
    add(fig, J, layer) {
      drawDetail(fig, J, layer, hero.R.dims, DETAIL);
      const f = fig.front;
      if (layer === 'body') {
        fig.z(0); fig.solid(1.15 * bw);
        fig.capsule(J.hipU - hw * 1.05, J.hipV + 0.05 * H, J.hipU + hw * 1.02, J.hipV + 0.05 * H, 0.75, 0.75, fig.part.belt);
        fig.solid(0);
      }
      if (layer === 'head') {
        const u = J.headU, v = J.headV;
        if (sp.ears) for (const s of [1, -1]) { fig.z(s * r * 0.98); fig.ellipse(u - r * 0.05, v - r * 0.05, r * 0.3, r * 0.42, fig.part.nose, 0); }
        if (sp.beard && f > -0.2) {
          fig.z(0);
          const top = v - r * (sp.beardW + 0.42);
          fig.capsule(u + r * 0.18, top, u + r * 0.08, Math.min(top - r * 0.5, v - r * sp.beardLen), r * sp.beardW, r * sp.beardW * 0.55, fig.part.beard);
        }
        if (f > -0.2) { fig.z(0); fig.capsule(u + r * 0.6, v - r * 0.1, u + r * 0.84, v - r * 0.15, r * 0.3, r * 0.26, fig.part.nose); }
        fig.z(0); fig.solid(0.95);
        fig.ellipse(u - r * 0.04, v + r * 0.85, r * 1.04, r * 0.5, fig.part.hat, 0);
        fig.solid(0);
        fig.ellipse(u - r * 0.04, v + r * 0.46, r * 1.08, r * 0.13, fig.part.band, 0);
        if (sp.hatStyle === 'low') fig.ellipse(u - r * 0.04, v + r * 0.44, r * 1.42, r * 0.16, fig.part.hat, 0);
        const L = sp.hatLen ?? 1;
        if (sp.hatStyle === 'pointed' || sp.hatStyle === 'low') {
          fig.capsule(u - r * 0.1, v + r * 0.95, u - r * 0.62, v + r * (0.95 + 0.72 * L), r * 0.7, r * 0.36, fig.part.hat);
          fig.capsule(u - r * 0.62, v + r * (0.95 + 0.72 * L), u - r * 1.15, v + r * (1.0 + 0.82 * L), r * 0.36, r * 0.14, fig.part.hat);
        } else if (sp.hatStyle === 'nightcap') {
          fig.z(-0.72 * r * Math.abs(f));
          fig.capsule(u - r * 0.15, v + r * 0.95, u - r * 0.85, v + r * 1.5, r * 0.66, r * 0.44, fig.part.hat);
          fig.capsule(u - r * 0.85, v + r * 1.5, u - r * 1.45, v + r * 0.72, r * 0.44, r * 0.28, fig.part.hat);
          fig.ellipse(u - r * 1.5, v + r * 0.5, r * 0.34, r * 0.34, fig.part.pom, 0);
          fig.z(0);
        } else if (sp.hatStyle === 'floppy') {
          fig.capsule(u - r * 0.05, v + r * 0.95, u - r * 0.35, v + r * 1.45, r * 0.82, r * 0.6, fig.part.hat);
          fig.capsule(u - r * 0.35, v + r * 1.45, u + r * 0.55, v + r * 1.5, r * 0.6, r * 0.24, fig.part.hat);
        }
      }
      if (layer === 'front') {
        // 光刃：从**实际手腕**（IK 夹过）伸出去；护手压在手前面
        const hu = fig.joint.eu, hv = fig.joint.ev, a = WPN[0], L = WPN[1];
        WRIST[0] = hu; WRIST[1] = hv;
        fig.z(J.sz);
        fig.capsule(hu, hv, hu + Math.cos(a) * L, hv + Math.sin(a) * L, 1.15, 0.5, fig.part.blade);
        fig.capsule(hu - Math.cos(a) * 1.4, hv - Math.sin(a) * 1.4, hu + Math.cos(a) * 1.1, hv + Math.sin(a) * 1.1, 1.05, 1.05, fig.part.hilt);
        fig.z(0);
      }
    },
    // 帽色的围巾：一条布带，把"跟随动作"画出来
    cloth: { joint: 'neck', ramp: sp.hat, n: 6, seg: 2.2, w0: 6, w1: 3, gravity: 90, drag: 3, wind: 4, carry: 0.9, rise: 10, flutter: 14, z: Z.HERO + 0.004, knot: false },
    ground: o.ground,
  });

  const A = new Float64Array(2), ROOT = [0, 0], TIP = [0, 0];
  const api = {
    hero, id, H, WPN, R: hero.R, list: hero.R.fig.G.list,
    get x() { return hero.x; }, get y() { return hero.y; },
    /** 刀根 / 刀尖的世界坐标（update / reset 之后有效） */
    root: ROOT, tip: TIP,
    reset(x, y, facing = 1) { hero.reset(x, y, facing); api.blade(); },
    /** 播一个一次性动作：dur 秒（按关卡的时间缩放走） */
    act(name, dur) { hero.act(name, dur, { air: true }); },
    update(dt, a) { hero.update(dt, a); api.blade(); },
    blade() {
      const R = hero.R, a = WPN[0], L = WPN[1], x = Math.round(hero.x), y = Math.round(hero.y);
      R.at(WRIST[0], WRIST[1], A); ROOT[0] = x + A[0]; ROOT[1] = y + A[1];
      R.at(WRIST[0] + Math.cos(a) * L, WRIST[1] + Math.sin(a) * L, A); TIP[0] = x + A[0]; TIP[1] = y + A[1];
    },
    draw(r) { hero.draw(r); },
  };
  hero.reset(0, 0, 1);
  IDLE.set(hero.states.vec);
  api.blade();
  return api;
}

// ── 敌人 ──────────────────────────────────────────────────────────────────────────────────
const FOE_SPECS = {
  // 影崽：小个暗色双足，大头、两只小角、一双红眼
  shade: { name: 'shade', H: 15, head: 0.46, build: 1.25, hem: 0.16, ramp: SIDE_RAMPS.shade, eye: SIDE_RAMPS.eye, horns: true, blade: null, runSpeed: 90 },
  // 暗影仆从：兜帽、披风、一把黑刃
  servant: { name: 'servant', H: 27, head: 0.26, build: 1.05, hem: 0.36, ramp: SIDE_RAMPS.servant, eye: SIDE_RAMPS.glow, hood: true, blade: C.STEEL, runSpeed: 100 },
};

function createBipedFoe(spec, o) {
  const H = spec.H, hs = spec.head, bw = spec.build, r = (hs * H) / 2;
  const WPN = new Float64Array([0.9, spec.blade ? 0.42 * H : 0]);
  const WRIST = new Float64Array(2);
  const IDLE = new Float64Array(16);
  const poses = {};
  for (const name of Object.keys(FOE_KEYS)) poses[name] = poseFn(FOE_KEYS[name].pose, FOE_KEYS[name].blade, IDLE, H, WPN);
  const hero = createHero({
    H, head: hs, build: bw, hem: spec.hem, belt: false, folds: 2, limb: 1.3,
    skin: spec.ramp, top: spec.ramp, legs: spec.ramp, shoes: spec.ramp, hair: spec.ramp,
    outline: C.INK, face: false, eyes: false, z: Z.ACTOR, name: spec.name, machine: 'body',
    states: { runSpeed: spec.runSpeed, half: 0.27, stance: 0.4, lift: 0.2, kick: 0.7, anticipate: 0, land: 6, blend: 2, apex: 90, hardVy: 420, poses },
    parts: {
      eye: { ramp: spec.eye, layer: 'front', flat: true },
      horn: { ramp: spec.ramp, base: 3, layer: 'head' },
      hood: { ramp: spec.ramp, layer: 'head' },
      blade: { ramp: spec.blade ?? spec.ramp, layer: 'front' },
    },
    add(fig, J, layer) {
      const f = fig.front, u = J.headU, v = J.headV;
      if (layer === 'head') {
        fig.z(0);
        if (spec.horns) {
          fig.capsule(u - r * 0.3, v + r * 0.7, u - r * 0.75, v + r * 1.35, r * 0.3, r * 0.1, fig.part.horn);
          fig.capsule(u + r * 0.25, v + r * 0.75, u + r * 0.05, v + r * 1.4, r * 0.3, r * 0.1, fig.part.horn);
        }
        if (spec.hood) {
          fig.solid(0.95);
          if (f < -0.25) fig.ellipse(u, v + r * 0.05, r * 1.1, r * 1.02, fig.part.hood, 0);
          else fig.ellipse(u - r * 0.06, v + r * 0.76, r * 1.1, r * 0.52, fig.part.hood, 0);
          fig.solid(0);
          fig.capsule(u - r * 0.45, v + r * 0.95, u - r * 1.35, v + r * 0.55, r * 0.42, r * 0.14, fig.part.hood);
        }
      }
      if (layer === 'front' && f > -0.25) {
        // 发光的眼睛：画在头的前半边（朝向的一侧）
        fig.z(0);
        fig.capsule(u + r * 0.28, v + r * 0.1, u + r * 0.62, v + r * 0.06, 0.8, 0.8, fig.part.eye);
        if (spec.blade) {
          const hu = fig.joint.eu, hv = fig.joint.ev, a = WPN[0], L = WPN[1];
          WRIST[0] = hu; WRIST[1] = hv;
          fig.z(J.sz);
          fig.capsule(hu, hv, hu + Math.cos(a) * L, hv + Math.sin(a) * L, 1.25, 0.6, fig.part.blade);
          fig.z(0);
        }
      }
    },
    cloth: spec.hood ? { joint: 'neck', ramp: spec.ramp, n: 7, seg: 2.4, w0: 8, w1: 4, gravity: 130, drag: 3, wind: 4, carry: 0.9, rise: 8, flutter: 12, z: Z.ACTOR + 0.004, knot: false } : false,
    ground: o.ground,
  });
  hero.reset(0, 0, 1);
  IDLE.set(hero.states.vec);
  return {
    hero, H, list: hero.R.fig.G.list, flash: true,
    get x() { return hero.x; }, get y() { return hero.y; },
    reset(x, y, facing = 1) { hero.reset(x, y, facing); },
    act(name, dur) { hero.act(name, dur, { air: true }); },
    update(dt, a) { hero.update(dt, a); },
    draw(r) { hero.draw(r); },
  };
}

/** 荆棘兽：四足，背上一排苔绿的刺，绿眼。蓄力时后坐、压低，突进时伸长。 */
function createThornBeast(o) {
  const L = 26, HALF = 5.5, CYCLE = (2 * HALF) / 0.58;
  const R = createQuadruped({
    L, coat: SIDE_RAMPS.thorn, belly: SIDE_RAMPS.briar, dark: SIDE_RAMPS.thorn, outline: C.INK,
    legs: 0.36, girth: 0.5, headSize: 0.2, neck: 0.12, snout: 0.8, ears: 'round', earLen: 0.7, tailLen: 0.22, tailW: 0.05,
    z: Z.ACTOR, name: 'thorn',
    parts: { spike: { ramp: SIDE_RAMPS.briar, layer: 'body' }, eye: { ramp: SIDE_RAMPS.glow, layer: 'head', flat: true } },
    add(fig, J, layer) {
      if (layer === 'body') {
        for (let i = 0; i < 6; i++) {
          const u = J.bodyU - L * 0.36 + i * (L * 0.145), top = J.backV - 1.5 - Math.abs(i - 2.5) * 0.5;
          fig.capsule(u, top, u - 1.6, top + 4.5, 1.5, 0.4, fig.part.spike);
        }
      } else if (layer === 'head') {
        fig.ellipse(J.headU + J.headR * 0.35, J.headV + J.headR * 0.2, 1, 1, fig.part.eye, 0);
      }
    },
  });
  const p = R.pose, s = { x: 0, y: 0, t: 0, phase: 0, f: 1 };
  const A = { name: '', t: 0, dur: 1 };
  return {
    R, H: L * 0.8, list: R.fig.G.list, flash: true,
    get x() { return s.x; }, get y() { return s.y; },
    reset(x, y, facing = 1) { s.x = x; s.y = y; s.f = facing; A.name = ''; R.build(); },
    act(name, dur) { A.name = name; A.t = 0; A.dur = Math.max(0.01, dur); },
    update(dt, a) {
      s.t += dt; s.x = a.x; s.y = a.y; s.f = a.facing;
      const sp = Math.abs(a.vx);
      s.phase = sp > 6 ? (s.phase + (sp * dt) / CYCLE) % 1 : 0.08;
      p.yaw = a.facing >= 0 ? VIEWS.side : VIEWS.sideLeft;
      p.dx = a.x - Math.round(a.x);
      p.mode = sp > 6 ? 'walk' : 'stand';
      p.stride = s.phase; p.halfStride = HALF;
      p.sy = 1; p.head = 0.1; p.tail = 0.2; p.ear = 0.2; p.lift = 0; p.pitch = 0;
      p.breath = sp > 6 ? 0 : Math.round(Math.sin(s.t * 2.6) * 2) / 2;
      if (A.name) {
        A.t += dt;
        const k = Math.min(1, A.t / A.dur);
        if (A.name === 'windup') { const e = Math.min(1, k * 1.8); p.mode = 'free'; p.feet.fill(0); p.lift = -3 * e; p.pitch = 0.24 * e; p.head = -0.6 * e; p.sy = 1 - 0.05 * e; }
        else if (A.name === 'strike') { p.mode = 'walk'; p.sy = 1.05; p.head = 0.5; p.tail = -0.5; p.halfStride = HALF * 1.5; }
        else if (A.name === 'hurt') { p.mode = 'free'; p.feet.fill(0); p.lift = -1.5; p.pitch = 0.18; p.head = -0.4; }
        else if (A.name === 'dead') p.mode = 'lie';
        if (k >= 1) A.name = '';
      }
      R.build();
    },
    draw(r) { R.draw(r, s.x, s.y, Z.ACTOR); },
  };
}

/** 腐蝇：几像素的小飞虫，直接画在 fx 上（不受光，自己发一点绿光） */
function createRotFly() {
  const s = { x: 0, y: 0, f: 1, t: 0, wing: 0 };
  return {
    H: 8, list: null, flash: false,
    get x() { return s.x; }, get y() { return s.y; },
    reset(x, y, facing = 1) { s.x = x; s.y = y; s.f = facing; },
    act() {},
    update(dt, a) { s.t += dt; s.x = a.x; s.y = a.y; s.f = a.facing; s.wing = (s.t * 22) % 1; },
    draw(r, flash = 0) {
      const x = Math.round(s.x), y = Math.round(s.y), f = s.f, w = flash > 0;
      r.fx.style({ z: Z.ACTOR - 0.004, lit: false, blend: 'alpha', gain: 1 });
      r.fx.rect(x - 2, y - 2, 4, 3, w ? 0xffffff : 0x1c3a26, 1);                    // 身体
      r.fx.rect(x + (f > 0 ? 2 : -3), y - 3, 2, 2, w ? 0xffffff : 0x2a5a34, 1);     // 头
      r.fx.rect(x + (f > 0 ? 3 : -3), y - 3, 1, 1, 0xe0ffd0, 1);                     // 眼
      r.fx.style({ z: Z.ACTOR - 0.004, lit: false, blend: 'add', gain: 1.1 });
      r.fx.rect(x - 1, y - (s.wing < 0.5 ? 5 : 0), 3, 3, 0x8cd070, 0.5);             // 翅膀（两帧）
      r.fx.glow(x, y - 1, 7, 0x8cd070, 0.25);
    },
  };
}

/**
 * @param {'shade' | 'servant' | 'thorn' | 'fly'} kind
 * @param {{ ground?: (x: number, y: number) => number }} [o]
 * @returns {{ kind: string, w: number, h: number, fly: boolean, body: any }}
 */
export function createSideFoe(kind, o = {}) {
  if (kind === 'thorn') return { kind, w: 24, h: 17, fly: false, body: createThornBeast(o) };
  if (kind === 'fly') return { kind, w: 9, h: 9, fly: true, body: createRotFly() };
  const spec = FOE_SPECS[kind];
  if (!spec) throw new Error(`createSideFoe: unknown kind ${kind}`);
  const w = kind === 'shade' ? 11 : 11;
  return { kind, w, h: spec.H, fly: false, body: createBipedFoe(spec, o) };
}
