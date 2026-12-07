// src/game/levels/level6-data.js — 第六关「城堡决战」的地图、摆设表与两套调色板（回廊 'l6' / 塔顶 'roof'）。
// 地图部分不 import 引擎（Node 里可以直接校验连通性）；调色板部分只 import 引擎里不碰 DOM 的 palette.js。
// 坐标一律是瓦片（8 px 一格）。
import { rampFrom, mixRamps, hexToLinear } from '../../../engine/gfx/palette.js';
import {
  STEEL, GOLD, WOOD_SHAFT, FIRE_GREEN, DARK_SERVANT, CROWN_IRON, DRAGON_BLACK, DRAGON_WING, DRAGON_BELLY,
  HORN, SKIN_PALE, GOWN_VIOLET, HAIR_BLACK, SKIN_ROSY, SKIN_FAIR, CLOAK_WHITE, TUNIC_NAVY, TROUSER, BOOT, LEATHER, NOSE_RED, HANDKERCHIEF, BEARD_WHITE,
  BEARD_AUBURN, BEARD_GREY, BEARD_BROWN, HAT_TEAL, HAT_RED, HAT_ORANGE, HAT_LAVENDER, HAT_GREEN, HAT_MUSTARD, HAT_PURPLE, INK,
} from '../chars/palette.js';

//
// 图例：'#' 墙 · '.' 地板 · 'o' 石柱 · 'c' 木箱（2×2）· 'A' 盔甲雕像 · 'D' 黑焰封门（碰撞由关卡开关）
//       标记（不是碰撞体）：'S' 起点 · 'E' 塔顶楼梯口 · 'L' 鬼火灯（互动点亮）· 'x' 地刺陷阱
// 墙上的东西（彩窗 / 挂毯）不能写成字符标记，否则那格墙会漏掉碰撞，所以用下面的坐标表：
// 它们都挂在「南面是地板」的墙格上，(tx, ty) 就是那格墙。

export const MAP_W = 96, MAP_H = 56;

/** 碰撞用：哪些字符是实心的（'D' 黑焰门在封着的时候是实心的，烘焙用的 parseGrid 不认它） */
export const SOLID_CHARS = '#ocAD';

/** 地刺陷阱：瓦片矩形（含端点）+ 相位（秒）。每组周期升起一次，升起前地面有预警。 */
export const SPIKES = [
  { x0: 23, y0: 24, x1: 24, y1: 25, ph: 0.0 },     // 西回廊
  { x0: 34, y0: 11, x1: 35, y1: 13, ph: 1.1 },     // 北回廊（西段）
  { x0: 56, y0: 11, x1: 57, y1: 13, ph: 2.2 },     // 北回廊（东段）
  { x0: 38, y0: 42, x1: 39, y1: 44, ph: 0.6 },     // 南回廊（西段）
  { x0: 58, y0: 42, x1: 59, y1: 44, ph: 1.7 },     // 南回廊（东段）
  { x0: 67, y0: 24, x1: 68, y1: 25, ph: 0.4 },     // 东回廊
  { x0: 37, y0: 24, x1: 38, y1: 25, ph: 1.4 },     // 礼拜堂（西侧）
  { x0: 54, y0: 24, x1: 55, y1: 25, ph: 2.6 },     // 礼拜堂（东侧）
];
export const SPIKE_PERIOD = 3.2, SPIKE_WARN = 0.75, SPIKE_UP = 0.75;

/** 黑焰封门占的格子（rect，含端点） */
export const DOOR = { x0: 71, y0: 41, x1: 73, y1: 43 };

export function buildRows() {
  const g = Array.from({ length: MAP_H }, () => new Array(MAP_W).fill('#'));
  const put = (ch, x, y) => { if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) g[y][x] = ch; };
  const rect = (ch, x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(ch, x, y); };
  const floor = (x0, y0, x1, y1) => rect('.', x0, y0, x1, y1);
  const crate = (x, y) => rect('c', x, y, x + 1, y + 1);

  // ── 房间 ──────────────────────────────────────────────────────────────────────────────
  floor(4, 22, 18, 34);        // 门厅（起点）
  floor(19, 27, 21, 29);       // 门厅 → 西回廊
  floor(22, 10, 26, 45);       // 西回廊
  floor(22, 10, 70, 14);       // 北回廊
  floor(22, 41, 70, 45);       // 南回廊
  floor(66, 10, 70, 45);       // 东回廊
  floor(36, 19, 56, 33);       // 礼拜堂（主楼里）
  floor(45, 15, 47, 18);       // 礼拜堂北门
  floor(74, 6, 90, 20);        // 东北厅（第一盏鬼火灯）
  floor(71, 12, 73, 14);       // 东回廊 → 东北厅
  floor(74, 34, 90, 50);       // 楼梯厅
  rect('D', DOOR.x0, DOOR.y0, DOOR.x1, DOOR.y1);   // 黑焰封门（通往楼梯厅）

  // ── 地刺 ──────────────────────────────────────────────────────────────────────────────
  for (const s of SPIKES) rect('x', s.x0, s.y0, s.x1, s.y1);

  // ── 家具（实心）────────────────────────────────────────────────────────────────────────
  crate(15, 22); crate(4, 32);                 // 门厅
  crate(25, 12); crate(23, 43);                // 回廊拐角
  crate(69, 30);                               // 东回廊
  crate(36, 19); crate(55, 32);                // 礼拜堂
  crate(76, 6); crate(88, 18);                 // 东北厅
  crate(76, 34); crate(88, 48);                // 楼梯厅
  for (const [x, y] of [[39, 22], [43, 22], [49, 22], [53, 22], [39, 30], [43, 30], [49, 30], [53, 30]]) put('o', x, y);
  for (const [x, y] of [[78, 14], [86, 14], [78, 42], [86, 38], [11, 23], [11, 33], [46, 33]]) put('o', x, y);
  for (const [x, y] of [[5, 22], [17, 34], [37, 32], [55, 19], [79, 7], [88, 44]]) put('A', x, y);

  // ── 标记 ──────────────────────────────────────────────────────────────────────────────
  put('S', 8, 28);
  put('E', 86, 42);
  put('L', 82, 10);           // 鬼火灯一（东北厅）
  put('L', 46, 26);           // 鬼火灯二（礼拜堂正中）

  return g.map((r) => r.join(''));
}

/** 鬼火盆（装饰用的绿色火）：瓦片坐标。灯立在地板上，不挡路。 */
export const BRAZIERS = [
  [6, 24], [16, 32],                 // 门厅
  [22, 16], [22, 36],                // 西回廊
  [28, 10], [48, 10], [64, 10],      // 北回廊（贴北墙）
  [28, 45], [48, 45], [64, 45],      // 南回廊（贴南墙）
  [70, 18], [70, 34],                // 东回廊
  [42, 20], [50, 20], [46, 31],      // 礼拜堂
  [78, 8], [86, 18],                 // 东北厅
  [78, 36], [86, 48],                // 楼梯厅
];

/** 彩窗：暗紫的玻璃，冷月光从窗口斜射进来 */
export const WINDOWS = [
  [7, 21], [11, 21], [15, 21],                    // 门厅北墙
  [26, 9], [40, 9], [54, 9], [68, 9],             // 北回廊北墙
  [30, 40], [50, 40], [62, 40],                   // 南回廊北墙
  [38, 18], [42, 18], [50, 18], [54, 18],         // 礼拜堂北墙
  [76, 5], [82, 5], [88, 5],                      // 东北厅北墙
  [76, 33], [82, 33], [88, 33],                   // 楼梯厅北墙
];

/** 挂毯（被腐化得发黑、下摆烧焦） */
export const TAPESTRIES = [
  [9, 21], [13, 21],
  [32, 9], [46, 9], [60, 9],
  [26, 40], [36, 40], [44, 40], [54, 40], [64, 40],
  [40, 18], [52, 18],
];

/** 地毯（瓦片矩形，含端点） */
export const CARPETS = [
  { x0: 6, y0: 26, x1: 16, y1: 29 },       // 门厅：通向门廊
  { x0: 44, y0: 19, x1: 48, y1: 30 },      // 礼拜堂中殿
  { x0: 80, y0: 40, x1: 88, y1: 44 },      // 楼梯厅：通向楼梯口
];

/** 暗影仆从的巡逻路线（瓦片坐标，走到头折返） */
export const SERVANTS = [
  { id: 'west', route: [[24, 12], [24, 43]] },
  { id: 'north', route: [[30, 12], [62, 12]] },
  { id: 'south', route: [[30, 43], [62, 43]] },
  { id: 'east', route: [[68, 14], [68, 38]] },
  { id: 'chapel', route: [[40, 26], [52, 26]] },
];

/** 死路 / 角落里的线索（ctx.clue） */
export const CLUES = [
  { id: 'l6-pillar', tx: 46, ty: 21, who: 'queen', source: '第六关 · 礼拜堂的祭坛',
    text: '恶龙撞上水晶柱就会头晕眼花——它最怕的不是光，是自己收不住的力气。' },
  { id: 'l6-mirror', tx: 82, ty: 12, who: 'queen', source: '第六关 · 东北厅的残镜',
    text: '王后的力量全来自那面魔镜。镜子碎了，她也就散了。' },
];

// ── 调色板：回廊 ────────────────────────────────────────────────────────────────────────
// 固有色都是未受光的中间调；明暗交给引擎。紫黑的石头 + 幽绿的鬼火 + 一点暗红的血迹。
export const FLOOR = rampFrom([0x0a0810, 0x221a30, 0x44385a, 0x706488], 9);      // 紫黑石板
export const WALL = rampFrom([0x07060c, 0x161224, 0x2e2446, 0x52486c], 9);       // 更暗的紫灰石墙
export const ROOF = rampFrom([0x06060e, 0x12162a, 0x242c4a, 0x424c74], 8);       // 主楼的石板瓦屋顶
export const CARPET = rampFrom([0x1a0608, 0x480c14, 0x7a1822, 0xa42e38], 6);     // 血红地毯
export const WOOD = rampFrom([0x140e0c, 0x38281f, 0x5a4232, 0x86684c], 6);       // 木箱
export const BFLAME = rampFrom([0x040308, 0x100a1a, 0x221636, 0x3e2e58, 0x64508c], 5);   // 黑焰
export const GLASS = rampFrom([0x120c26, 0x2a1c52, 0x4a3484, 0x7c64c0], 5);      // 彩窗玻璃（暗紫）
export const CLOTH = rampFrom([0x0c0814, 0x1e1430, 0x34244c, 0x50386c], 5);      // 烧焦的挂毯

export const GREEN_AT = hexToLinear(0x7affa0);      // 鬼火（线性）
export const LANTERN_AT = hexToLinear(0xffc890);    // 提灯（线性）
export const MOON_AT = hexToLinear(0x6a5ce0);        // 窗光（线性，蓝紫）
export const FILL_MAZE = [0.05, 0.035, 0.07];

/** 回廊调色板的规格；`heroRamps` 是主角那一位小矮人用到的色阶，`extra` 是灯芯等零散颜色。 */
export function mazePaletteSpec(heroRamps, extra = []) {
  return {
    ramps: [
      FLOOR, WALL, ROOF, CARPET, WOOD, BFLAME, GLASS, CLOTH, FIRE_GREEN, STEEL, GOLD,
      ...heroRamps, DARK_SERVANT, CROWN_IRON, WOOD_SHAFT,
      // 鬼火照在石头与地毯上
      ...mixRamps([FLOOR.slice(2, 7), WALL.slice(2, 7), CARPET.slice(1, 5)], [GREEN_AT.map((c) => c * 0.9)],
        { fill: FILL_MAZE, steps: 7, from: 0, to: 1, litClamp: 0.45 }),
      // 提灯照在石头上
      ...mixRamps([FLOOR.slice(2, 7)], [LANTERN_AT.map((c) => c * 1.2)],
        { fill: FILL_MAZE, steps: 7, from: 0, to: 1, litClamp: 0.45 }),
      // 窗光落在地板上
      ...mixRamps([FLOOR.slice(2, 7)], [MOON_AT.map((c) => c * 1.2)],
        { fill: FILL_MAZE, steps: 5, from: 0, to: 1, litClamp: 0.45 }),
    ],
    colors: [...extra, INK, STEEL[0], DARK_SERVANT[0], BFLAME[0]],
  };
}

// ── 调色板：塔顶 ────────────────────────────────────────────────────────────────────────
export const SKY = rampFrom([0x04050c, 0x090c1c, 0x111832, 0x1b2648, 0x2a3860], 8);       // 深蓝夜空
export const MOONR = rampFrom([0x2c2c3a, 0x5c5c70, 0x9c9cb0, 0xd8d8e4, 0xffffff], 5);     // 被蚀的月亮
export const CLOUD = rampFrom([0x080a14, 0x131828, 0x222a42, 0x36405e, 0x525e80], 6);      // 云海
export const PLAT = rampFrom([0x0a0a12, 0x1e1e2a, 0x3a3a48, 0x64646e], 8);                // 圆形石平台
export const TOWER = rampFrom([0x06080f, 0x10141f, 0x1e2434], 4);                          // 远处的尖塔
export const CRYSTAL = rampFrom([0x0a1626, 0x184468, 0x3888b0, 0x88d4f0, 0xdcf6ff], 5);   // 水晶柱
export const WHITE = rampFrom([0x7c7c94, 0xbcbcd0, 0xececf6, 0xffffff], 4);                // 光柱 / 白光

export const MOONKEY_AT = hexToLinear(0x9aa8ff);    // 月光主光（线性）
export const FILL_ROOF = [0.07, 0.07, 0.1];

/** 塔顶调色板的规格 */
export function roofPaletteSpec(heroRamps, extra = []) {
  return {
    ramps: [
      SKY, MOONR, CLOUD, PLAT, TOWER, CRYSTAL, WHITE, BFLAME, FIRE_GREEN, GOLD, STEEL,
      ...heroRamps, DARK_SERVANT, CROWN_IRON, WOOD_SHAFT,
      DRAGON_BLACK, DRAGON_WING, DRAGON_BELLY, HORN, SKIN_PALE, GOWN_VIOLET, HAIR_BLACK,
      // 月光照在石平台上
      ...mixRamps([PLAT.slice(2, 7)], [MOONKEY_AT.map((c) => c * 0.55)],
        { fill: FILL_ROOF, steps: 7, from: 0, to: 1, litClamp: 0.6 }),
      // 绿焰照在石平台上
      ...mixRamps([PLAT.slice(2, 7)], [GREEN_AT.map((c) => c * 0.9)],
        { fill: FILL_ROOF, steps: 6, from: 0, to: 1, litClamp: 0.6 }),
    ],
    colors: [...extra, INK, STEEL[0], DRAGON_BLACK[0], BFLAME[0]],
  };
}

/** 主角那一位小矮人用到的全部色阶（只放真正出场的角色，调色板才够用）。 */
export function heroRampsOf(spec) {
  const out = [SKIN_ROSY, TROUSER, BOOT, LEATHER, GOLD, STEEL, spec.hat, spec.tunic, spec.beard ?? spec.hair];
  if (spec.nose) out.push(spec.nose);
  if (spec.ears) out.push(SKIN_ROSY);
  out.push(BEARD_WHITE, HANDKERCHIEF);
  return out;
}

// 王子：由所选的小矮人变身而来 —— 发色与腰带（帽子色）都跟着那位小矮人
const PRINCE_HAIR = { doc: BEARD_WHITE, grumpy: HAIR_BLACK, happy: BEARD_AUBURN, sleepy: BEARD_GREY, bashful: BEARD_BROWN, sneezy: BEARD_WHITE, dopey: BEARD_BROWN };
const PRINCE_SASH = { doc: HAT_TEAL, grumpy: HAT_RED, happy: HAT_ORANGE, sleepy: HAT_LAVENDER, bashful: HAT_GREEN, sneezy: HAT_MUSTARD, dopey: HAT_PURPLE };
/** 王子用到的全部色阶 */
export function princeRampsOf(id) {
  return [SKIN_FAIR, CLOAK_WHITE, TUNIC_NAVY, GOLD, STEEL, TROUSER, BOOT, PRINCE_HAIR[id] ?? BEARD_WHITE, PRINCE_SASH[id] ?? HAT_TEAL];
}
