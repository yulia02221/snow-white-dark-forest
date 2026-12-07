// src/game/kit/sidefight-heroes.js — 七位小矮人 / 七位王子各自的攻击特效。
// 形状与时序取自 pixel-vfx-codex 的 Armory 包（附魔武器）与 Ultimates 包（冲击 / 余波）：
//   万事通 = 符文投影（rune-projector）  爱生气 = 烬火刀锋（cinder-edge）  开心果 = 残影连斩（echo-blade）
//   瞌睡虫 = 冰霜蔓延（frost-overgrowth） 害羞鬼 = 花瓣刃（petal-blade-storm） 喷嚏精 = 疾风（spiral-gale）
//   糊涂蛋 = 星光（starfall）
// 每一套都是「刀光四级色阶 + 命中时的形状 + 地面留痕」三件套，所以七个人打起来手感完全不同。
import { easeOutBack, hash } from './sidefight-vfx.js';

export const HERO_FX = {
  // 符文：金色刀光，命中时一个符文闪在敌人身上，地上投出一道金线
  doc: { label: '符文', trail: [0xffffff, 0xffe9a8, 0xe0b030, 0x7a5210], spark: [0xffffff, 0xffe9a8, 0xe0b030], ground: 0x2a1c08, crack: 0xffd36a },
  // 烬火：白热外缘转红，火舌向上烧，地面焦黑带余烬裂纹，灰烬上飘
  grumpy: { label: '烬火', trail: [0xffffff, 0xffe08a, 0xff7a2a, 0xa3301c], spark: [0xffffff, 0xffe08a, 0xff7a2a], ground: 0x140e12, crack: 0xff7a32 },
  // 残影：一刀带出三道延迟的月牙残影，越快间距越大
  happy: { label: '残影', trail: [0xffffff, 0x9fd8ff, 0x4f8fd0, 0x2a4a8a], spark: [0xffffff, 0x9fd8ff, 0x4f8fd0], ground: 0x101c30, crack: 0x9fd8ff },
  // 冰霜：冰晶弹出后碎成像素，地面结霜
  sleepy: { label: '冰霜', trail: [0xffffff, 0xbfefff, 0x6c9fd8, 0x2f5a9a], spark: [0xffffff, 0xbfefff, 0x6c9fd8], ground: 0x1c3a5a, crack: 0xbfefff },
  // 花瓣：粉红花瓣刃四散后飘落
  bashful: { label: '花瓣', trail: [0xffffff, 0xffc4de, 0xff8fc0, 0x8e3a86], spark: [0xffffff, 0xffc4de, 0xff8fc0], ground: 0x2a1024, crack: 0xff8fc0 },
  // 疾风：风环急扩，卷曲的风带碎片甩出去
  sneezy: { label: '疾风', trail: [0xffffff, 0xb4e5d5, 0x5fb0a0, 0x2a5a54], spark: [0xffffff, 0xb4e5d5, 0x5fb0a0], ground: 0x0e2420, crack: 0xb4e5d5 },
  // 星光：大小不一的四角星回弹弹出，星尘闪烁
  dopey: { label: '星光', trail: [0xffffff, 0xe6d8ff, 0xa870d8, 0x482270], spark: [0xffffff, 0xe6d8ff, 0xa870d8], ground: 0x1a1030, crack: 0xc8a8f0 },
};
const DEF = HERO_FX.doc;

/** 刀光四级色阶 [白芯, 亮色, 主色, 暗边] */
export function heroTrail(id) { return (HERO_FX[id] ?? DEF).trail; }
export function heroSpark(id) { return (HERO_FX[id] ?? DEF).spark; }
export function heroLabel(id) { return (HERO_FX[id] ?? DEF).label; }

/** 出手（刀开始挥）时：每种武器自己的起手 */
export function heroSwingFx(vfx, id, move, x, y, dir, ang) {
  const F = HERO_FX[id] ?? DEF;
  if (id === 'happy') {
    // 残影：三道延迟的月牙，沿刀路重演，间隔 0.07 s
    for (let k = 1; k <= 3; k++) {
      vfx.parts.spawn({ kind: 'arc', x: x + dir * (6 + k * 5), y, size: 15 + k * 2, rot: dir > 0 ? 0 : Math.PI, a0: -1.5, a1: 1.2,
        delay: k * 0.07, life: 0.2, col: k === 1 ? F.trail[1] : F.trail[2], drag: 0 });
    }
  } else if (id === 'grumpy') {
    for (let k = 0; k < 4; k++) vfx.parts.spawn({ kind: 'flame', x: x + dir * (4 + k * 5), y: y + 2, vy: -22, size: 3.5 + k * 0.6, life: 0.26, col: F.trail[1], col2: F.trail[2], drag: 2, rot: k });
  } else if (id === 'sleepy') {
    for (let k = 0; k < 4; k++) vfx.parts.spawn({ kind: 'shard', x: x + dir * (3 + k * 5), y: y - k * 2, size: 3 + (k % 2), rot: -0.6 + k * 0.5, life: 0.3, col: F.trail[1], col2: F.trail[2], drag: 1, grow: 0.6 });
  } else if (id === 'bashful') {
    for (let k = 0; k < 6; k++) vfx.parts.spawn({ kind: 'blade', x: x + dir * 4, y, vx: dir * (70 + k * 18), vy: -40 + k * 16, size: 2.6, life: 0.45, col: F.trail[1], col2: 0xffffff, drag: 3.5, g: 60, sway: 22 });
  } else if (id === 'sneezy') {
    for (let k = 0; k < 3; k++) vfx.parts.spawn({ kind: 'arc', x: x + dir * 6, y, size: 8 + k * 4, rot: dir > 0 ? 0 : Math.PI, a0: -0.9, a1: 0.9, vx: dir * (60 + k * 30), life: 0.24, col: F.trail[1], drag: 4, spin: dir * 9 });
  } else if (id === 'dopey') {
    for (let k = 0; k < 3; k++) vfx.parts.spawn({ kind: 'star', x: x + dir * (6 + k * 6), y: y - 4 + k * 3, size: 2.5 + k, life: 0.28, col: F.trail[1], drag: 0 });
  } else if (id === 'doc') {
    vfx.imp.glyph(x + dir * 14, y - 4, 5, F.trail[2], Math.floor(Math.random() * 3), 0.32);
  }
}

/** 命中时：每种武器自己的爆点。heavy = 重击（三段 / 蓄力） */
export function heroHitFx(vfx, id, x, y, dir, heavy, ang, floorY) {
  const F = HERO_FX[id] ?? DEF;
  const n = heavy ? 1.6 : 1;
  // 通用：斩痕 + 四角星（头两帧最大最亮）
  vfx.imp.mark(x, y, ang, (heavy ? 40 : 26) * (0.8 + 0.4 * hash(1, 2)), F.trail[1], heavy ? 0.22 : 0.16);
  vfx.imp.star(x, y, heavy ? 7 : 4.5, F.trail[1], 0.15);
  switch (id) {
    case 'doc': {                                              // 符文：三级硬边的符文 + 地上一道金线
      vfx.imp.glyph(x, y - 3, heavy ? 10 : 7, F.trail[2], Math.floor(Math.random() * 3), heavy ? 0.6 : 0.42);
      vfx.imp.scorch(x + dir * 8, floorY, heavy ? 34 : 22, F.ground, F.crack, heavy ? 1.4 : 0.9);
      if (heavy) vfx.imp.speedLines(x, y, 10, 8, 40, F.trail[2], 0.18);
      break;
    }
    case 'grumpy': {                                           // 烬火：火舌 + 焦土 + 灰烬
      const k = Math.round(5 * n);
      for (let i = 0; i < k; i++) vfx.parts.spawn({ kind: 'flame', x: x + (hash(i, 61) - 0.5) * 14, y: y + 4, vx: dir * (20 + hash(i, 62) * 50), vy: -30 - hash(i, 63) * 40, size: 3 + hash(i, 64) * 3, life: 0.3 + hash(i, 65) * 0.25, col: F.trail[1], col2: F.trail[2], drag: 2.5, rot: i });
      for (let i = 0; i < Math.round(6 * n); i++) vfx.parts.spawn({ kind: 'px', x: x + (hash(i, 71) - 0.5) * 18, y: floorY - 2, vy: -14 - hash(i, 72) * 12, size: 1, life: 0.9, col: 0x9a929a, drag: 0.5, sway: 10 });
      vfx.imp.scorch(x, floorY, heavy ? 40 : 26, F.ground, F.crack, heavy ? 2.0 : 1.3);
      if (heavy) { vfx.imp.jet(x, y, 8, F.trail[1], 16, 0.4); vfx.smoke.puff(x, y, 3, 0x2a2530, { size: 7, rise: 20, life: 0.8 }); }
      break;
    }
    case 'happy': {                                            // 残影：两道追加的月牙 + 集中线
      for (let k = 1; k <= 2; k++) vfx.parts.spawn({ kind: 'arc', x: x + dir * k * 7, y, size: 14 + k * 3, rot: dir > 0 ? 0 : Math.PI, a0: -1.3, a1: 1.1, delay: k * 0.06, life: 0.2, col: F.trail[1], drag: 0 });
      vfx.imp.speedLines(x, y, heavy ? 14 : 8, 8, heavy ? 46 : 32, F.trail[1], 0.18);
      vfx.imp.scorch(x, floorY, heavy ? 30 : 18, F.ground, F.crack, 0.9);
      break;
    }
    case 'sleepy': {                                           // 冰霜：冰晶弹出 → 碎成像素
      const k = Math.round(6 * n);
      for (let i = 0; i < k; i++) {
        const a = -Math.PI / 2 + (hash(i, 81) - 0.5) * 2.4, s = 90 + hash(i, 82) * 110;
        vfx.parts.spawn({ kind: 'shard', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 240, size: 3 + hash(i, 83) * 2.5, rot: a, spin: (hash(i, 84) - 0.5) * 16, life: 0.5 + hash(i, 85) * 0.25, col: F.trail[1], col2: F.trail[2], drag: 3 });
      }
      for (let i = 0; i < Math.round(8 * n); i++) vfx.parts.spawn({ kind: 'px', x: x + (hash(i, 91) - 0.5) * 20, y: y + (hash(i, 92) - 0.5) * 14, vx: (hash(i, 93) - 0.5) * 30, vy: 20 + hash(i, 94) * 20, g: 120, size: 1, life: 0.5, col: 0xdcf2ff, drag: 2 });
      vfx.imp.scorch(x, floorY, heavy ? 36 : 22, F.ground, F.crack, 1.5);
      break;
    }
    case 'bashful': {                                          // 花瓣：四散 → 飘落
      const k = Math.round(10 * n);
      for (let i = 0; i < k; i++) {
        const a = hash(i, 101) * Math.PI * 2, s = 80 + hash(i, 102) * 130;
        vfx.parts.spawn({ kind: 'blade', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, g: 55, size: 2.4 + hash(i, 103) * 1.6, life: 0.7 + hash(i, 104) * 0.5, col: i % 3 ? F.trail[1] : F.trail[2], col2: 0xffffff, drag: 3.2, sway: 30 });
      }
      vfx.rings.add(x, y, 3, heavy ? 26 : 18, 0.3, F.trail[1], 2, 0.7, 0, true);
      break;
    }
    case 'sneezy': {                                           // 疾风：风环 + 卷曲的风带碎片
      vfx.rings.add(x, y, 3, heavy ? 34 : 24, 0.28, F.trail[1], 2, 0.9, 0, true);
      const k = Math.round(6 * n);
      for (let i = 0; i < k; i++) {
        const a = hash(i, 111) * Math.PI * 2, s = 110 + hash(i, 112) * 90;
        vfx.parts.spawn({ kind: 'arc', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, size: 5 + hash(i, 113) * 4, rot: a, a0: -1.1, a1: 1.1, spin: (hash(i, 114) - 0.5) * 20, life: 0.45, col: i % 2 ? F.trail[1] : F.trail[2], drag: 3.5 });
      }
      for (let i = 0; i < Math.round(8 * n); i++) vfx.parts.spawn({ kind: 'px', x, y, vx: dir * (60 + hash(i, 121) * 90), vy: (hash(i, 122) - 0.5) * 60, size: 1, life: 0.4, col: 0xe2fbf2, drag: 4 });
      break;
    }
    case 'dopey': {                                            // 星光：大小四角星回弹弹出 + 星尘
      const k = Math.round(4 * n);
      for (let i = 0; i < k; i++) vfx.parts.spawn({ kind: 'star', x: x + (hash(i, 131) - 0.5) * 22, y: y + (hash(i, 132) - 0.5) * 18, size: [3, 5, 7][i % 3] * (heavy ? 1.3 : 1), life: 0.3 + hash(i, 133) * 0.2, col: i % 2 ? 0xffffff : F.trail[1], drag: 0 });
      for (let i = 0; i < Math.round(10 * n); i++) vfx.parts.spawn({ kind: 'px', x: x + (hash(i, 141) - 0.5) * 26, y: y + (hash(i, 142) - 0.5) * 20, vx: (hash(i, 143) - 0.5) * 40, vy: -10 - hash(i, 144) * 30, size: 1, life: 0.5 + hash(i, 145) * 0.4, col: i % 3 ? F.trail[1] : 0xffffff, drag: 2 });
      vfx.rings.add(x, y, 3, heavy ? 28 : 18, 0.3, F.trail[1], 2, 0.7, 4, true);
      break;
    }
  }
}

/** 蓄力时每帧调用：光点由四周加速汇聚到刀上（codex 的 Charge 模块） */
export function heroChargeFx(vfx, id, x, y, k, t) {
  const F = HERO_FX[id] ?? DEF;
  const n = Math.round(3 * k);
  for (let i = 0; i < n; i++) {
    const a = hash(i + Math.floor(t * 20) * 7, 151) * Math.PI * 2, d = 26 + hash(i + Math.floor(t * 20) * 7, 152) * 16;
    vfx.parts.spawn({ kind: 'streak', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.8, vx: -Math.cos(a) * d * 5, vy: -Math.sin(a) * d * 4, size: 1, life: 0.18, col: i % 2 ? 0xffffff : F.trail[1], drag: 0 });
  }
}
