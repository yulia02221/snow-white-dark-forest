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

/** 主角 / 敌人的通用外壳：刀根 / 刀尖的世界坐标（update / reset 之后有效） */
function makeHeroApi(hero, WPN, WRIST, id, H) {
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
  return api;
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
      button: { ramp: C.GOLD, layer: 'body', flat: true },
      strand: { ramp: sp.beard ?? sp.hair ?? C.BEARD_WHITE, base: 3, layer: 'head', flat: true },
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
        if (f > -0.2) {                                     // 两粒铜扣
          fig.z(0);
          fig.ellipse(J.chestU + 0.02 * H, J.chestV - 0.07 * H, 0.9, 0.9, fig.part.button, 0);
          fig.ellipse(J.chestU + 0.02 * H, J.chestV - 0.15 * H, 0.9, 0.9, fig.part.button, 0);
        }
      }
      if (layer === 'head') {
        const u = J.headU, v = J.headV;
        if (sp.ears) for (const s of [1, -1]) { fig.z(s * r * 0.98); fig.ellipse(u - r * 0.05, v - r * 0.05, r * 0.3, r * 0.42, fig.part.nose, 0); }
        if (sp.beard && f > -0.2) {
          fig.z(0);
          const top = v - r * (sp.beardW + 0.42);
          const bot = Math.min(top - r * 0.5, v - r * sp.beardLen);
          fig.capsule(u + r * 0.18, top, u + r * 0.08, bot, r * sp.beardW, r * sp.beardW * 0.55, fig.part.beard);
          fig.capsule(u + r * 0.34, top - 1, u + r * 0.26, bot + 1.5, 0.55, 0.4, fig.part.strand);
          fig.capsule(u - r * 0.02, top - 1.5, u - r * 0.06, bot + 2.5, 0.55, 0.4, fig.part.strand);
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

  const api = makeHeroApi(hero, WPN, WRIST, id, H);
  hero.reset(0, 0, 1);
  IDLE.set(hero.states.vec);
  api.blade();
  return api;
}

// ── 王子：由所选的小矮人变身而来（发色 / 腰带 / 披风镶边都跟着那位小矮人）────────────────────
/** 每位小矮人变成的王子长什么样：发色、腰带（帽子色）、披风镶边、剑的色阶 */
// 七位王子：同一位画师画的七个兄弟 —— 身高、体型、发型、披风长短、刀的长短粗细、身上的一个记号都不同，
// 远看剪影就能分出是谁（配色只用到 princeRampsOf 里登记的那几条色阶）。
export const PRINCE_LOOK = {
  doc: { hair: C.BEARD_WHITE, sash: C.HAT_TEAL, trim: C.GOLD, blade: C.STEEL, H: 40, build: 1.04, hairLen: 0.06, bladeLen: 0.46, bladeW: 1.25, cloakLen: 1, acc: 'glasses' },
  grumpy: { hair: C.HAIR_BLACK, sash: C.HAT_RED, trim: C.GOLD, blade: C.STEEL, H: 42, build: 1.2, hairLen: 0.03, bladeLen: 0.58, bladeW: 2.1, cloakLen: 0.75, acc: 'plume' },
  happy: { hair: C.BEARD_AUBURN, sash: C.HAT_ORANGE, trim: C.GOLD, blade: C.STEEL, H: 39, build: 1.0, hairLen: 0.1, bladeLen: 0.44, bladeW: 1.1, cloakLen: 0.55, acc: 'feather' },
  sleepy: { hair: C.BEARD_GREY, sash: C.HAT_LAVENDER, trim: C.GOLD, blade: C.STEEL, H: 43, build: 0.92, hairLen: 0.18, bladeLen: 0.5, bladeW: 0.9, cloakLen: 1.25, acc: 'ribbon' },
  bashful: { hair: C.BEARD_BROWN, sash: C.HAT_GREEN, trim: C.GOLD, blade: C.STEEL, H: 39, build: 1.0, hairLen: 0.06, bladeLen: 0.44, bladeW: 1.2, cloakLen: 1, acc: 'hood' },
  sneezy: { hair: C.BEARD_WHITE, sash: C.HAT_MUSTARD, trim: C.GOLD, blade: C.STEEL, H: 40, build: 1.08, hairLen: 0.08, bladeLen: 0.46, bladeW: 1.45, cloakLen: 0.9, acc: 'scarf' },
  dopey: { hair: C.BEARD_BROWN, sash: C.HAT_PURPLE, trim: C.GOLD, blade: C.STEEL, H: 36, build: 1.16, hairLen: 0.05, bladeLen: 0.34, bladeW: 1.7, cloakLen: 0.65, acc: 'bow' },
};
export function createSidePrince(id, o = {}) {
  const look = PRINCE_LOOK[id] ?? PRINCE_LOOK.doc;
  const H = look.H, hs = 0.28, bw = look.build, limb = 1.15, r = (hs * H) / 2, hw = 0.14 * H * bw;
  const DETAIL = { collar: C.CLOAK_WHITE, collarBase: 4, cuff: C.TUNIC_NAVY, cuffBase: 4, buckle: C.GOLD, buckleBase: 2, shine: look.hair, shineBase: 3, limb };
  const WPN = new Float64Array([0.9, look.bladeLen * H]);
  const WRIST = new Float64Array(2);
  const IDLE = new Float64Array(16);
  const US = new Float64Array(8), VS = new Float64Array(8);
  const poses = {};
  for (const name of Object.keys(HERO_KEYS)) poses[name] = poseFn(HERO_KEYS[name].pose, HERO_KEYS[name].blade, IDLE, H, WPN);
  const hero = createHero({
    H, head: hs, build: bw, hem: 0.34, belt: true, folds: 2, limb,
    skin: C.SKIN_FAIR, top: C.TUNIC_NAVY, legs: C.TROUSER, shoes: C.BOOT, hair: look.hair, hairLen: look.hairLen,
    outline: C.INK, face: true, z: Z.HERO, name: 'prince', machine: 'body',
    states: { runSpeed: 118, half: 0.27, stance: 0.4, lift: 0.2, kick: 0.7, anticipate: 2, land: 7, blend: 2, apex: 90, hardVy: 420, poses },
    parts: {
      cloak: { ramp: C.CLOAK_WHITE, layer: 'back' }, sash: { ramp: look.sash, layer: 'body' }, trim: { ramp: look.trim, layer: 'body', flat: true },
      blade: { ramp: look.blade, layer: 'front' }, hilt: { ramp: C.GOLD, layer: 'front' }, circlet: { ramp: C.GOLD, layer: 'head', flat: true },
      ...detailParts(DETAIL),
    },
    add(fig, J, layer) {
      drawDetail(fig, J, layer, hero.R.dims, DETAIL);
      const f = fig.front, side = 1 - Math.abs(f);
      if (layer === 'back') {                                    // 披风：从肩到地（长短因人而异）
        const cu = -0.5 * 0.17 * H * bw * side, sv = J.chestV + 0.02 * H;
        const cb = Math.min(0.62 * H, 0.2 * H + (1 - look.cloakLen) * 0.42 * H);
        fig.z(0); fig.solid(1.15 * bw);
        US[0] = cu - 0.17 * H * bw * 1.25; VS[0] = sv;
        US[1] = cu + 0.17 * H * bw * 1.15; VS[1] = sv;
        US[2] = cu + (hw + 0.1 * H) * (1.2 - 0.35 * side); VS[2] = cb;
        US[3] = cu - (hw + 0.12 * H) * (1.25 - 0.35 * side); VS[3] = cb - 0.03 * H;
        fig.poly(US, VS, 4, fig.part.cloak);
        fig.solid(0);
      }
      if (layer === 'body') {                                    // 腰带：那位小矮人的帽子色
        fig.z(0); fig.solid(1.15 * bw);
        US[0] = J.hipU - hw * 1.08; VS[0] = J.hipV + 0.1 * H;
        US[1] = J.hipU + hw * 1.05; VS[1] = J.hipV + 0.1 * H;
        US[2] = J.hipU + hw * 1.08; VS[2] = J.hipV + 0.03 * H;
        US[3] = J.hipU - hw * 1.1; VS[3] = J.hipV + 0.03 * H;
        fig.poly(US, VS, 4, fig.part.sash);
        fig.solid(0);
        if (f > -0.2) { fig.z(0); fig.ellipse(J.chestU + 0.01 * H, J.chestV - 0.03 * H, 1.1, 1.1, fig.part.trim, 0); }
      }
      if (layer === 'head') {                                    // 金色额环：一眼看得出是王子
        fig.z(0);
        fig.ellipse(J.headU - r * 0.04, J.headV + r * 0.55, r * 1.02, r * 0.12, fig.part.circlet, 0);
        if (f > -0.2) fig.ellipse(J.headU + r * 0.5, J.headV + r * 0.62, 0.9, 0.9, fig.part.circlet, 0);
        const u = J.headU, v = J.headV;                          // 每个人身上的一件记号
        switch (look.acc) {
          case 'glasses':                                        // 万事通：金丝眼镜
            if (f > -0.2) { fig.ellipse(u + r * 0.44, v + r * 0.08, r * 0.24, r * 0.19, fig.part.trim, 0); fig.ellipse(u + r * 0.04, v + r * 0.08, r * 0.2, r * 0.17, fig.part.trim, 0); }
            break;
          case 'plume':                                          // 爱生气：额环上一撮红缨
            fig.capsule(u - r * 0.1, v + r * 0.8, u - r * 0.95, v + r * 1.75, 1.7, 0.5, fig.part.sash);
            break;
          case 'feather':                                        // 开心果：一根向前翘的橙羽
            fig.capsule(u + r * 0.05, v + r * 0.85, u + r * 0.95, v + r * 1.65, 1.5, 0.4, fig.part.sash);
            break;
          case 'ribbon':                                         // 瞌睡虫：脑后垂下来的淡紫发带
            fig.capsule(u - r * 0.75, v + r * 0.25, u - r * 1.25, v - r * 1.5, 1.3, 0.8, fig.part.sash);
            break;
          case 'hood':                                           // 害羞鬼：把兜帽拉上来，只露出半张脸
            fig.solid(1.1); fig.ellipse(u - r * 0.5, v + r * 0.28, r * 0.82, r * 1.0, fig.part.cloak, 0); fig.solid(0);
            break;
          case 'scarf':                                          // 喷嚏精：脖子上一圈芥末黄围巾，尾巴往后飘
            fig.solid(1.15); fig.ellipse(J.neckU, J.neckV - 0.01 * H, hw * 0.95, 0.05 * H, fig.part.sash, 0); fig.solid(0);
            fig.capsule(J.neckU - hw * 0.6, J.neckV - 0.02 * H, J.neckU - hw * 1.35, J.neckV - 0.2 * H, 1.7, 1.0, fig.part.sash);
            break;
          case 'bow':                                            // 糊涂蛋：领口一个大蝴蝶结
            fig.ellipse(J.neckU - hw * 0.42, J.neckV, 2.3, 1.7, fig.part.sash, 0);
            fig.ellipse(J.neckU + hw * 0.42, J.neckV, 2.3, 1.7, fig.part.sash, 0);
            fig.ellipse(J.neckU, J.neckV, 1.1, 1.1, fig.part.trim, 0);
            break;
        }
      }
      if (layer === 'front') {
        const hu = fig.joint.eu, hv = fig.joint.ev, a = WPN[0], L = WPN[1];
        WRIST[0] = hu; WRIST[1] = hv;
        fig.z(J.sz);
        fig.capsule(hu, hv, hu + Math.cos(a) * L, hv + Math.sin(a) * L, look.bladeW, 0.5, fig.part.blade);
        fig.capsule(hu - Math.cos(a) * 1.6, hv - Math.sin(a) * 1.6, hu + Math.cos(a) * 1.4, hv + Math.sin(a) * 1.4, 1.15 + (look.bladeW - 1.25) * 0.5, 1.15 + (look.bladeW - 1.25) * 0.5, fig.part.hilt);
        fig.z(0);
      }
    },
    cloth: { joint: 'neck', ramp: C.CLOAK_WHITE, n: 7, seg: 2.4, w0: 9, w1: 4, gravity: 110, drag: 3, wind: 4, carry: 0.9, rise: 8, flutter: 12, z: Z.HERO + 0.004, knot: false },
    ground: o.ground,
  });
  const api = makeHeroApi(hero, WPN, WRIST, id, H);
  hero.reset(0, 0, 1);
  IDLE.set(hero.states.vec);
  api.blade();
  return api;
}


// ── 敌人 ──────────────────────────────────────────────────────────────────────────────────
// 四种敌人的造型都按"剪影要一眼认得出"来修：
//   影崽 = 大头 + 后弯的双角 + 破成三条的暗影下摆 + 一条往上飘的尾焰 + 红眼与爪尖
//   暗影仆从 = 兜帽 + 肩甲 + 破烂披风 + 一把带幽绿刃口的黑刃
//   荆棘兽 = 一排两段色的背刺 + 獠牙 + 苔背 + 尾刺
//   腐蝇 = 分节的虫身 + 发光的腹部 + 两帧翅膀 + 尾针
const FOE_SPECS = {
  shade: { name: 'shade', H: 30, head: 0.38, build: 1.3, hem: 0.2, ramp: SIDE_RAMPS.shade, eye: SIDE_RAMPS.eye, horns: true, blade: null,
    runSpeed: 90, tatter: 4, tail: true, claws: true, fangs: true, shoulder: true, hornK: 1.35, wings: true },
  servant: { name: 'servant', H: 33, head: 0.28, build: 1.05, hem: 0.36, ramp: SIDE_RAMPS.servant, eye: SIDE_RAMPS.glow, hood: true,
    blade: SIDE_RAMPS.servant, edge: SIDE_RAMPS.glow, runSpeed: 100, tatter: 4, pauldron: true },
};

function createBipedFoe(spec, o) {
  const H = spec.H, hs = spec.head, bw = spec.build, r = (hs * H) / 2, hw = 0.14 * H * bw;
  const WPN = new Float64Array([0.9, spec.blade ? 0.44 * H : 0]);
  const WRIST = new Float64Array(2);
  const IDLE = new Float64Array(16);
  const US = new Float64Array(8), VS = new Float64Array(8);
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
      hornTip: { ramp: spec.ramp, base: 4, layer: 'head', flat: true },
      hood: { ramp: spec.ramp, layer: 'head' },
      rim: { ramp: spec.ramp, base: 4, layer: 'body', flat: true },
      blade: { ramp: spec.blade ?? spec.ramp, layer: 'front' },
      edge: { ramp: spec.edge ?? spec.eye, layer: 'front', flat: true },
    },
    add(fig, J, layer) {
      const f = fig.front, u = J.headU, v = J.headV;
      if (layer === 'body') {
        // 破成几条的暗影下摆：让剪影不是一根柱子
        fig.z(0);
        const n = spec.tatter ?? 0;
        for (let i = 0; i < n; i++) {
          const u0 = J.hipU - hw * 1.1 + (2.2 * hw * i) / n, u1 = u0 + (2.2 * hw) / n;
          US[0] = u0; VS[0] = J.hipV + 0.02 * H; US[1] = u1; VS[1] = J.hipV + 0.02 * H;
          US[2] = (u0 + u1) / 2 + (i % 2 ? 1 : -1) * 0.03 * H; VS[2] = 0.02 * H + (i % 2 ? 0.07 : 0.02) * H;
          fig.poly(US, VS, 3, fig.part.rim === undefined ? fig.part.hood : fig.part.hood);
        }
        if (spec.tail) {                                          // 往上飘的尾焰：三段，越往上越细，尖端发亮
          fig.capsule(J.hipU - hw * 1.2, J.hipV + 0.04 * H, J.hipU - hw * 2.8, J.hipV + 0.2 * H, r * 0.4, r * 0.16, fig.part.hood);
          fig.capsule(J.hipU - hw * 2.8, J.hipV + 0.2 * H, J.hipU - hw * 3.4, J.hipV + 0.46 * H, r * 0.18, r * 0.07, fig.part.horn);
          fig.capsule(J.hipU - hw * 3.4, J.hipV + 0.46 * H, J.hipU - hw * 3.0, J.hipV + 0.66 * H, r * 0.08, r * 0.03, fig.part.hornTip);
        }
        if (spec.shoulder) {                                      // 肩刺：两根朝后上方翘的刺，把上身的剪影撑开
          fig.z(J.sz);
          fig.capsule(J.chestU - hw * 0.5, J.chestV + 0.02 * H, J.chestU - hw * 1.5, J.chestV + 0.13 * H, r * 0.3, r * 0.12, fig.part.horn);
          fig.capsule(J.chestU - hw * 1.5, J.chestV + 0.13 * H, J.chestU - hw * 1.9, J.chestV + 0.2 * H, r * 0.12, r * 0.03, fig.part.hornTip);
          fig.z(0);
        }
        if (spec.wings) {                                         // 小蝠翼：两片朝后上方的膜翼 + 一根亮色翼骨
          const su = J.chestU - hw * 0.7, sv = J.chestV + 0.08 * H;
          fig.z(-3);
          US[0] = su; VS[0] = sv;
          US[1] = su - hw * 2.6; VS[1] = sv + 0.3 * H;
          US[2] = su - hw * 2.0; VS[2] = sv + 0.02 * H;
          fig.poly(US, VS, 3, fig.part.hood);
          US[1] = su - hw * 1.6; VS[1] = sv + 0.34 * H;
          US[2] = su - hw * 2.6; VS[2] = sv + 0.14 * H;
          fig.poly(US, VS, 3, fig.part.horn);
          fig.z(0);
          fig.capsule(su, sv, su - hw * 2.6, sv + 0.3 * H, 0.8, 0.4, fig.part.hornTip);
          fig.capsule(su, sv, su - hw * 1.6, sv + 0.34 * H, 0.7, 0.3, fig.part.hornTip);
        }
        if (spec.pauldron) {                                      // 肩甲 + 腰链
          fig.z(J.sz);
          fig.ellipse(J.chestU - 0.02 * H, J.chestV + 0.03 * H, r * 0.62, r * 0.42, fig.part.rim, 0);
          fig.z(0);
          fig.capsule(J.hipU - hw * 1.05, J.hipV + 0.05 * H, J.hipU + hw * 1.02, J.hipV + 0.05 * H, 0.7, 0.7, fig.part.rim);
        }
      }
      if (layer === 'head') {
        fig.z(0);
        // 头顶与后脑的一道亮边：暗色怪在暗处也读得出轮廓
        fig.capsule(u - r * 0.55, v + r * 0.72, u + r * 0.35, v + r * 0.9, 0.7, 0.7, fig.part.hornTip);
        if (spec.horns) {                                         // 后弯的双角：暗色角身 + 亮色角尖（角越大越凶）
          const k = spec.hornK ?? 1;
          fig.capsule(u - r * 0.3, v + r * 0.7, u - r * 0.85 * k, v + r * 1.3 * k, r * 0.34, r * 0.22, fig.part.horn);
          fig.capsule(u - r * 0.85 * k, v + r * 1.3 * k, u - r * 1.25 * k, v + r * 1.55 * k, r * 0.22, r * 0.06, fig.part.hornTip);
          fig.capsule(u + r * 0.3, v + r * 0.75, u + r * 0.05 * k, v + r * 1.35 * k, r * 0.32, r * 0.2, fig.part.horn);
          fig.capsule(u + r * 0.05 * k, v + r * 1.35 * k, u - r * 0.3 * k, v + r * 1.62 * k, r * 0.2, r * 0.06, fig.part.hornTip);
          if (k > 1) {                                            // 第二对小角：长在耳后，让头的剪影更碎更凶
            fig.capsule(u - r * 0.75, v + r * 0.2, u - r * 1.3, v + r * 0.5, r * 0.2, r * 0.1, fig.part.horn);
            fig.capsule(u - r * 1.3, v + r * 0.5, u - r * 1.55, v + r * 0.8, r * 0.1, r * 0.03, fig.part.hornTip);
          }
        }
        if (spec.hood) {
          fig.solid(0.95);
          if (f < -0.25) fig.ellipse(u, v + r * 0.05, r * 1.1, r * 1.02, fig.part.hood, 0);
          else fig.ellipse(u - r * 0.06, v + r * 0.76, r * 1.1, r * 0.52, fig.part.hood, 0);
          fig.solid(0);
          fig.capsule(u - r * 0.45, v + r * 0.95, u - r * 1.35, v + r * 0.55, r * 0.42, r * 0.14, fig.part.hood);
          fig.capsule(u + r * 0.2, v + r * 1.0, u + r * 0.75, v + r * 0.72, r * 0.3, r * 0.1, fig.part.hornTip);   // 兜帽尖
        }
        // 眉骨：压住眼睛，让脸有怒意
        fig.capsule(u + r * 0.1, v + r * 0.42, u + r * 0.7, v + r * 0.3, r * 0.2, r * 0.12, fig.part.hood);
      }
      if (layer === 'front' && f > -0.25) {
        // 发光的眼睛：画在头的前半边（朝向的一侧），两点一线
        fig.z(0);
        fig.capsule(u + r * 0.24, v + r * 0.12, u + r * 0.6, v + r * 0.05, r * 0.16, r * 0.16, fig.part.eye);
        fig.ellipse(u + r * 0.36, v + r * 0.1, r * 0.1, r * 0.1, fig.part.edge, 0);
        if (spec.fangs) {                                         // 一排尖牙：一条暗色嘴角 + 三根朝下的亮牙
          fig.capsule(u + r * 0.16, v - r * 0.4, u + r * 0.84, v - r * 0.34, r * 0.12, r * 0.1, fig.part.hood);
          for (let i = 0; i < 3; i++) {
            const fu = u + r * (0.28 + i * 0.22), fv = v - r * 0.44;
            fig.capsule(fu, fv, fu + r * 0.05, fv - r * (0.3 - i * 0.06), r * 0.1, r * 0.02, fig.part.hornTip);
          }
        }
        if (spec.claws) {                                         // 爪尖
          const hu = fig.joint.eu, hv = fig.joint.ev;
          fig.z(J.sz);
          for (let i = -1; i <= 1; i++) fig.capsule(hu + i * 1.4, hv, hu + i * 2.0 + 1.0, hv + 3.4, 0.6, 0.2, fig.part.hornTip);
          fig.z(0);
        }
        if (spec.blade) {
          const hu = fig.joint.eu, hv = fig.joint.ev, a = WPN[0], L = WPN[1];
          WRIST[0] = hu; WRIST[1] = hv;
          fig.z(J.sz);
          fig.capsule(hu, hv, hu + Math.cos(a) * L, hv + Math.sin(a) * L, 1.35, 0.6, fig.part.blade);
          fig.capsule(hu + Math.cos(a) * L * 0.45, hv + Math.sin(a) * L * 0.45, hu + Math.cos(a) * L, hv + Math.sin(a) * L, 0.4, 0.25, fig.part.edge);   // 幽绿刃口（只在外半段）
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
    /** 眼睛的光晕（画在 fx 上） */
    glow(r) {
      const hx = Math.round(hero.x), hy = Math.round(hero.y);
      r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.2 });
      r.fx.glow(hx + (hero.facing >= 0 ? r * 0.4 : -r * 0.4), hy - H * (1 - hs * 0.45), 6 + r * 0.5, spec.eye[2], 0.35);
      r.fx.glow(hx, hy - H * 0.55, H * 0.55, spec.ramp[3], 0.14);          // 身上一圈幽光：暗处也读得出轮廓
    },
  };
}

/** 荆棘兽：四足，背上一排两段色的刺，獠牙、苔背、尾刺，绿眼。蓄力时后坐、压低，突进时伸长。 */
function createThornBeast(o) {
  const L = 42, HALF = 8.5, CYCLE = (2 * HALF) / 0.58;
  const R = createQuadruped({
    L, coat: SIDE_RAMPS.thorn, belly: SIDE_RAMPS.briar, dark: SIDE_RAMPS.thorn, outline: C.INK,
    legs: 0.34, girth: 0.46, headSize: 0.22, neck: 0.14, snout: 0.85, ears: 'round', earLen: 0.8, tailLen: 0.3, tailW: 0.06,
    z: Z.ACTOR, name: 'thorn',
    parts: {
      spike: { ramp: SIDE_RAMPS.briar, layer: 'body' }, spikeTip: { ramp: SIDE_RAMPS.briar, base: 4, layer: 'body', flat: true },
      rot: { ramp: SIDE_RAMPS.glow, layer: 'body', flat: true },
      eye: { ramp: SIDE_RAMPS.glow, layer: 'head', flat: true }, tusk: { ramp: SIDE_RAMPS.briar, base: 4, layer: 'head', flat: true },
    },
    add(fig, J, layer) {
      if (layer === 'body') {
        // 苔背：一整块深绿，压在背上
        fig.ellipse(J.bodyU - L * 0.04, J.backV - 3, L * 0.36, 4.2, fig.part.spike, 0);
        // 背刺：主排十一根，中间最高、奇数根再高一点 → 锯齿状剪影；刺身暗、刺尖亮
        for (let i = 0; i < 11; i++) {
          const k = i / 10, u = J.bodyU - L * 0.42 + k * L * 0.84, h = 5 + 7.5 * Math.sin(k * Math.PI) + (i % 2 ? 1.8 : 0);
          const top = J.backV - 2 - Math.abs(i - 5) * 0.5;
          fig.capsule(u, top, u - 2.4, top + h * 0.6, 2.2, 1.4, fig.part.spike);
          fig.capsule(u - 2.4, top + h * 0.6, u - 4.6, top + h, 1.4, 0.3, fig.part.spikeTip);
        }
        // 肩峰：前肩两根朝后的大刺，把前半身撑起来
        const su = J.bodyU + L * 0.3, sv = J.backV - 1;
        fig.capsule(su, sv, su - 3.5, sv + 6, 2.6, 1.6, fig.part.spike);
        fig.capsule(su - 3.5, sv + 6, su - 7, sv + 11, 1.6, 0.4, fig.part.spikeTip);
        // 肋侧的腐斑：几点幽绿，让身体在暗处也有细节
        for (let i = 0; i < 4; i++) fig.ellipse(J.bodyU - L * 0.28 + i * L * 0.17, J.bodyV + (i % 2 ? 1 : -1.5), 1.2, 1, fig.part.rot, 0);
        // 尾刺：尾巴末端两根
        fig.capsule(J.tailU, J.tailV + 1, J.tailU - L * 0.1, J.tailV + 5, 1.8, 0.4, fig.part.spikeTip);
        fig.capsule(J.tailU - L * 0.06, J.tailV, J.tailU - L * 0.15, J.tailV + 1.5, 1.5, 0.3, fig.part.spikeTip);
      } else if (layer === 'head') {
        const hr = J.headR, hu = J.headU, hv = J.headV;
        // 眉骨压住眼睛：凶相
        fig.capsule(hu + hr * 0.05, hv + hr * 0.62, hu + hr * 0.75, hv + hr * 0.38, hr * 0.24, hr * 0.16, fig.part.spike);
        fig.ellipse(hu + hr * 0.38, hv + hr * 0.18, hr * 0.2, hr * 0.17, fig.part.eye, 0);
        // 额角：朝后上方的一根
        fig.capsule(hu - hr * 0.1, hv + hr * 0.8, hu - hr * 0.75, hv + hr * 1.5, hr * 0.3, hr * 0.16, fig.part.spike);
        fig.capsule(hu - hr * 0.75, hv + hr * 1.5, hu - hr * 1.1, hv + hr * 1.95, hr * 0.16, hr * 0.04, fig.part.tusk);
        // 下颚 + 獠牙：嘴角往上翘的大牙 + 门牙
        fig.capsule(hu + hr * 0.3, hv - hr * 0.72, hu + hr * 1.25, hv - hr * 0.62, hr * 0.3, hr * 0.22, fig.part.spike);
        fig.capsule(hu + hr * 0.95, hv - hr * 0.55, hu + hr * 1.7, hv + hr * 0.3, hr * 0.24, hr * 0.06, fig.part.tusk);
        fig.capsule(hu + hr * 0.55, hv - hr * 0.78, hu + hr * 0.62, hv - hr * 1.1, hr * 0.14, hr * 0.04, fig.part.tusk);
      }
    },
  });
  const p = R.pose, s = { x: 0, y: 0, t: 0, phase: 0, f: 1 };
  const A = { name: '', t: 0, dur: 1 };
  return {
    R, H: L * 0.7, list: R.fig.G.list, flash: true,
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
    glow(r) {
      r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.2 });
      r.fx.glow(Math.round(s.x) + s.f * L * 0.42, Math.round(s.y) - L * 0.42, 5, 0x8cf07c, 0.2);
    },
  };
}

/** 腐蝇：三节腹部（带发光环）+ 胸 + 头（红眼、大颚）+ 四片翅膀 + 尾针（直接画在 fx 上，自己发一点绿光） */
function createRotFly() {
  const s = { x: 0, y: 0, f: 1, t: 0, wing: 0 };
  return {
    H: 13, list: null, flash: false,
    get x() { return s.x; }, get y() { return s.y; },
    reset(x, y, facing = 1) { s.x = x; s.y = y; s.f = facing; },
    act() {},
    update(dt, a) { s.t += dt; s.x = a.x; s.y = a.y; s.f = a.facing; s.wing = (s.t * 24) % 1; },
    draw(r, flash = 0) {
      const x = Math.round(s.x), y = Math.round(s.y), f = s.f > 0 ? 1 : -1, w = flash > 0;
      const W = w ? 0xffffff : 0;
      const A = { z: Z.ACTOR - 0.004, lit: false, blend: 'alpha', gain: 1 };
      const bob = Math.round(Math.sin(s.t * 9) * 0.8);
      r.fx.style(A);
      // 腹：三节，一节比一节小
      const bx = x - f * 6;
      r.fx.rect(bx - 3, y - 3 + bob, 6, 5, w ? W : 0x12281c, 1);
      r.fx.rect(bx - 2, y - 2 + bob, 4, 3, w ? W : 0x1c3a26, 1);
      r.fx.rect(bx - f * 4 - 2, y - 2 + bob, 4, 3, w ? W : 0x1c3a26, 1);
      r.fx.rect(bx - f * 7 - 1, y - 1 + bob, 2, 2, w ? W : 0x2a5a34, 1);
      r.fx.rect(bx - f * 9 - 1, y - 1 + bob, 2, 1, w ? W : 0x3c6a44, 1);            // 尾针
      // 胸
      r.fx.rect(x - 4, y - 4 + bob, 8, 7, w ? W : 0x12281c, 1);
      r.fx.rect(x - 3, y - 3 + bob, 6, 5, w ? W : 0x1c3a26, 1);
      r.fx.rect(x - 2, y - 4 + bob, 4, 1, w ? W : 0x3c6a44, 1);
      // 头 + 大颚
      const hx = x + f * 5;
      r.fx.rect(hx - 2, y - 6 + bob, 5, 5, w ? W : 0x2a5a34, 1);
      r.fx.rect(hx - 1, y - 5 + bob, 3, 3, w ? W : 0x3c6a44, 1);
      r.fx.rect(hx + f * 3 - (f > 0 ? 0 : 1), y - 2 + bob, 1, 3, w ? W : 0x0c1a12, 1);
      r.fx.rect(hx + f * 4 - (f > 0 ? 0 : 1), y + 0 + bob, 1, 2, w ? W : 0x0c1a12, 1);
      r.fx.rect(hx + f * 2 - (f > 0 ? 0 : 1), y - 4 + bob, 2, 2, 0xe0ffd0, 1);      // 眼
      r.fx.rect(hx + f * 2 - (f > 0 ? 0 : 1), y - 3 + bob, 1, 1, 0xff5040, 1);
      // 腿：三对，垂在胸下
      for (let i = 0; i < 3; i++) r.fx.rect(x - 3 + i * 3, y + 3 + bob, 1, 3 - (i === 1 ? 1 : 0), w ? W : 0x0c1a12, 1);
      // 翅膀：前后两对，两帧（先画一层不透明膜，再叠一层加法高光）；上帧是斜着张开的两片
      const up = s.wing < 0.5;
      const wing = (col, a, hi) => {
        for (let i = 0; i < 2; i++) {
          const wx = x - 4 + i * 5, hgt = up ? 10 - i * 2 : 2;
          for (let j = 0; j < hgt; j++) {
            const k = j / hgt, ww = k < 0.55 ? 4 : k < 0.85 ? 3 : 2, ox = k < 0.55 ? 0 : (i ? 1 : -1) * (k < 0.85 ? 1 : 2);
            r.fx.rect(wx + ox, y - 5 + bob - j, ww, 1, col, a);
          }
          if (hi) r.fx.rect(wx + (i ? 3 : 0), y - 5 + bob - hgt + 1, 1, hgt - 1, 0xc8ffa0, hi);
        }
      };
      r.fx.style(A);
      wing(w ? 0xffffff : 0x2a5a3a, 0.85, 0);
      r.fx.style({ z: Z.ACTOR - 0.004, lit: false, blend: 'add', gain: 1.0 });
      wing(0x8cd070, 0.28, 0.5);
      // 腹部发光环 + 整体光晕
      r.fx.rect(bx - 1, y - 2 + bob, 2, 2, 0x8cf07c, 0.85);
      r.fx.rect(bx - f * 4 - 1, y - 1 + bob, 2, 1, 0x8cf07c, 0.7);
      r.fx.glow(x, y - 2, 9, 0x8cd070, 0.18);
    },
  };
}

/**
 * @param {'shade' | 'servant' | 'thorn' | 'fly'} kind
 * @param {{ ground?: (x: number, y: number) => number }} [o]
 * @returns {{ kind: string, w: number, h: number, fly: boolean, body: any }}
 */
export function createSideFoe(kind, o = {}) {
  if (kind === 'thorn') return { kind, w: 38, h: 28, fly: false, body: createThornBeast(o) };
  if (kind === 'fly') return { kind, w: 16, h: 13, fly: true, body: createRotFly() };
  const spec = FOE_SPECS[kind];
  if (!spec) throw new Error(`createSideFoe: unknown kind ${kind}`);
  return { kind, w: 15, h: spec.H, fly: false, body: createBipedFoe(spec, o) };
}

// ── 女巫（第六关 BOSS 的第一形态）：王后的钟形长裙 + 铁冠 + 一根顶着幽绿魔球的法杖 ──────────
export function createSideWitch(o = {}) {
  const H = 44, hs = 0.27, bw = 0.95, limb = 1.1, r = (hs * H) / 2, hw = 0.14 * H * bw;
  const WPN = new Float64Array([1.25, 0.6 * H]);                 // 法杖：角度 / 长度
  const WRIST = new Float64Array(2);
  const IDLE = new Float64Array(16);
  const US = new Float64Array(8), VS = new Float64Array(8);
  const DETAIL = { cuff: C.GOWN_VIOLET, cuffBase: 4, trim: C.GOWN_VIOLET, trimBase: 1, shine: C.HAIR_BLACK, shineBase: 3, limb };
  const poses = {};
  for (const name of Object.keys(FOE_KEYS)) poses[name] = poseFn(FOE_KEYS[name].pose, FOE_KEYS[name].blade, IDLE, H, WPN);
  const hero = createHero({
    H, head: hs, build: bw, hem: 0.03, folds: 3, limb,
    skin: C.SKIN_PALE, top: C.GOWN_VIOLET, legs: C.GOWN_VIOLET, shoes: C.GOWN_VIOLET, hair: C.HAIR_BLACK,
    outline: C.INK, brow: C.HAIR_BLACK[0], face: true, z: Z.ACTOR, name: 'witch', machine: 'body',
    states: { runSpeed: 60, half: 0.27, stance: 0.4, lift: 0.2, kick: 0.7, anticipate: 0, land: 6, blend: 2, apex: 90, hardVy: 420, poses },
    parts: {
      crown: { ramp: C.CROWN_IRON, layer: 'head' }, collar: { ramp: C.GOWN_VIOLET, layer: 'body' },
      skirt: { ramp: C.GOWN_VIOLET, layer: 'body' }, brooch: { ramp: C.GOLD, base: 2, layer: 'body', flat: true },
      staff: { ramp: C.WOOD_SHAFT, layer: 'front' }, orb: { ramp: SIDE_RAMPS.glow, layer: 'front', flat: true },
      eyeGlow: { ramp: SIDE_RAMPS.glow, layer: 'head', flat: true },
      ...detailParts(DETAIL),
    },
    add(fig, J, layer) {
      drawDetail(fig, J, layer, hero.R.dims, DETAIL);
      const u = J.headU, v = J.headV, f = fig.front, side = 1 - Math.abs(f);
      if (layer === 'back' && f >= 0.5) {
        fig.z(0);
        fig.capsule(u, v - r * 0.2, u, v - r * 0.3 - 0.34 * H, r * 1.0, r * 0.8, fig.part.hair);
      }
      if (layer === 'body') {
        // 钟形长裙：从腰一直铺到地上
        fig.z(0); fig.solid(1.15 * bw);
        US[0] = J.hipU - hw * 0.95; VS[0] = J.hipV + 0.06 * H;
        US[1] = J.hipU + hw * 0.95; VS[1] = J.hipV + 0.06 * H;
        US[2] = J.hipU + (hw + 0.13 * H) * (1.15 - 0.4 * side); VS[2] = 0.04 * H;
        US[3] = J.hipU - (hw + 0.15 * H) * (1.2 - 0.4 * side); VS[3] = 0.02 * H;
        fig.poly(US, VS, 4, fig.part.skirt);
        fig.solid(0);
        // 裙摆的暗边：让长裙的轮廓在夜里也读得出来
        fig.capsule(J.hipU - (hw + 0.15 * H) * (1.2 - 0.4 * side), 0.03 * H, J.hipU + (hw + 0.13 * H) * (1.15 - 0.4 * side), 0.05 * H, 0.8, 0.8, fig.part.collar);
        if (f > -0.2) fig.ellipse(J.chestU + 0.01 * H, J.chestV - 0.02 * H, 1.4, 1.4, fig.part.brooch, 0);
      }
      if (layer === 'head') {
        fig.z(0);
        if (f < 0.5) {
          const cu = -0.6 * r * side, rr = 0.62 * r + 0.34 * r * (1 - side);
          fig.capsule(u + cu, v + r * 0.05, u + cu - 0.15 * r * side, v - r * 0.3 - 0.34 * H, rr, rr * 0.68, fig.part.hair);
        }
        fig.solid(0.95);
        fig.ellipse(u, v + r * 0.84, r * 0.98, r * 0.2, fig.part.crown, 0);
        fig.solid(0);
        fig.capsule(u, v + r * 0.95, u, v + r * 1.9, r * 0.3, r * 0.08, fig.part.crown);
        for (const s of [1, -1]) { fig.z(s * r * 0.58); fig.capsule(u, v + r * 0.9, u, v + r * 1.6, r * 0.28, r * 0.08, fig.part.crown); }
        fig.z(0);
        if (f > -0.2) fig.ellipse(u + r * 0.42, v + r * 0.08, 0.9, 0.9, fig.part.eyeGlow, 0);     // 施法时眼睛发绿光
      }
      if (layer === 'front') {
        const hu = fig.joint.eu, hv = fig.joint.ev, a = WPN[0], L = WPN[1];
        WRIST[0] = hu; WRIST[1] = hv;
        fig.z(J.sz);
        fig.capsule(hu - Math.cos(a) * 3, hv - Math.sin(a) * 3, hu + Math.cos(a) * L, hv + Math.sin(a) * L, 0.9, 0.8, fig.part.staff);
        fig.ellipse(hu + Math.cos(a) * (L + 1.5), hv + Math.sin(a) * (L + 1.5), 2.2, 2.2, fig.part.orb, 0);
        fig.z(0);
      }
    },
    cloth: { joint: 'neck', ramp: C.GOWN_VIOLET, n: 8, seg: 2.6, w0: 9, w1: 4, gravity: 120, drag: 3, wind: 4, carry: 0.9, rise: 8, flutter: 14, z: Z.ACTOR + 0.004, knot: false },
    ground: o.ground,
  });
  const api = makeHeroApi(hero, WPN, WRIST, 'witch', H);
  hero.reset(0, 0, 1);
  IDLE.set(hero.states.vec);
  api.blade();
  api.flash = true;
  /** 魔球的光晕（画在 fx 上）；t 越大越亮（施法时） */
  api.glow = (r, k = 0.3) => {
    r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.3 });
    r.fx.glow(api.tip[0], api.tip[1], 8 + 10 * k, 0x8cf07c, 0.3 + 0.5 * k);
  };
  return api;
}
