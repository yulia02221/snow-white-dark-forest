// src/game/kit/sidefight-moves.js — 横版战斗的招式帧数据（1 tick = 1/60 s）。
// 节奏模型来自 pixelfx 的 acting：蓄力（anticipation）→ 出手（strike）→ 命中定格（freeze）→ 收招（recovery）。
//
// 命中框 box = [ox, oy, w, h]：ox = 从身体中心向前的偏移（按朝向镜像），oy = 从脚底向上的偏移（负 = 向上），w/h = 宽高。
// hits[].stop = 命中顿帧（tick）· trauma = 震屏 · kick = 方向性冲击（px）· kb = 击退速度 [vx, vy] · spark = 火花类型。
// cancel = 取消窗口：从第 from tick 起可以接 into 里的招式。

export const HERO_MOVES = {
  // 一段：横扫。蓄力 4 tick → 出手 2 tick → 定格 3 tick → 收招
  atk1: {
    dur: 18, pose: 'atk1', sfx: 'whoosh',
    lunge: { t0: 5, t1: 9, vx: 180 },
    hits: [{ t0: 7, t1: 10, box: [5, -26, 38, 28], dmg: 1, kb: [70, -30], stop: 3, trauma: 0.15, kick: 2, spark: 'light' }],
    cancel: { from: 10, into: ['atk2', 'dash'] },
    trail: { t0: 5, t1: 13, life: 6, col: [0xffffff, 0xfff0c0, 0xffc060] },
  },
  // 二段：上挑（把敌人挑起来）
  atk2: {
    dur: 18, pose: 'atk2', sfx: 'whoosh',
    lunge: { t0: 4, t1: 8, vx: 200 },
    hits: [{ t0: 6, t1: 9, box: [5, -38, 35, 42], dmg: 1, kb: [50, -90], stop: 3, trauma: 0.15, kick: 2, spark: 'light' }],
    cancel: { from: 10, into: ['atk3', 'dash'] },
    trail: { t0: 4, t1: 12, life: 6, col: [0xffffff, 0xe0f0ff, 0x90c0ff] },
  },
  // 三段：终结（跳劈）。命中时推镜，击杀时慢动作
  atk3: {
    dur: 26, pose: 'atk3', sfx: 'whoosh', zoom: 1.06,
    lunge: { t0: 8, t1: 13, vx: 320 },
    hits: [{ t0: 11, t1: 15, box: [7, -38, 50, 45], dmg: 3, kb: [150, -120], stop: 6, trauma: 0.35, kick: 4, spark: 'heavy' }],
    cancel: { from: 18, into: ['dash'] },
    trail: { t0: 8, t1: 18, life: 9, col: [0xffffff, 0xfff4c8, 0xffa040] },
  },
  // 蓄力重击：长按攻击键，环形光收拢后贯穿一击
  charge: {
    dur: 30, pose: 'charge', sfx: 'hit', ring: true,
    lunge: { t0: 11, t1: 15, vx: 260 },
    hits: [{ t0: 12, t1: 16, box: [0, -33, 75, 50], dmg: 4, kb: [180, -140], stop: 8, trauma: 0.5, kick: 5, spark: 'blast' }],
    trail: { t0: 10, t1: 20, life: 10, col: [0xffffff, 0xfff4c8, 0xffd060] },
  },
  // 冲刺：前 8 tick 无敌，每 3 tick 留一个残影
  dash: { dur: 12, iframes: 8, vx: 210, ghosts: 3, cd: 24, sfx: 'whoosh' },
};

/** 敌人命中主角时的反馈 */
export const FOE_HIT = { stop: 5, trauma: 0.5, kick: 4, inv: 1.1 };
/** 敌人死亡 / BOSS 转阶段 */
export const FOE_DEATH = { stop: 4, trauma: 0.3 };
export const BOSS_PHASE = { stop: 20, trauma: 0.8, zoom: 1.1, slow: [0.2, 40] };

/** 每种火花的粒子数量与颜色 */
export const SPARKS = {
  light: { n: 6, col: [0xffffff, 0xfff0c0, 0xffc060], ring: 0 },
  heavy: { n: 12, col: [0xffffff, 0xfff4c8, 0xffa040], ring: 16 },
  blast: { n: 18, col: [0xffffff, 0xfff4c8, 0xffd060], ring: 30 },
  dark: { n: 10, col: [0xd8c8ff, 0x9a50ff, 0x3a1470], ring: 0 },
};
