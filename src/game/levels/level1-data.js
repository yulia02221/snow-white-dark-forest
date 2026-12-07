// src/game/levels/level1-data.js — 第一关「城堡回廊」的地图、摆设、巡逻路线与调色板。
// 地图部分不 import 引擎（Node 里可以直接校验连通性）；调色板部分只 import 引擎里不碰 DOM 的 palette.js。
// 坐标一律是瓦片（8 px 一格）。
import { rampFrom, mixRamps, hexToLinear } from '../../../engine/gfx/palette.js';
import { charRamps, GOLD, STEEL, TABARD_RED, IVORY } from '../chars/palette.js';
//
// 图例：'#' 墙 · '.' 地板 · 'o' 石柱 · 'c' 木箱（2×2）· 'A' 盔甲雕像 · 'b' 床 · 'G' 闸门（碰撞由关卡开关）
//       标记（不是碰撞体）：'S' 起点 · 'E' 出口小门
// 墙上的东西（火把 / 彩窗 / 挂毯 / 拉杆）不能写成字符标记，否则那格墙会漏掉碰撞，所以用下面的坐标表：
// 它们都挂在「南面是地板」的墙格上，(tx, ty) 就是那格墙。

export const MAP_W = 110, MAP_H = 56;

/** 碰撞用：哪些字符是实心的 */
export const SOLID_CHARS = '#ocAbGpBW';

export function buildRows() {
  const g = Array.from({ length: MAP_H }, () => new Array(MAP_W).fill('#'));
  const put = (ch, x, y) => { if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) g[y][x] = ch; };
  const rect = (ch, x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(ch, x, y); };
  const floor = (x0, y0, x1, y1) => rect('.', x0, y0, x1, y1);
  const crate = (x, y) => rect('c', x, y, x + 1, y + 1);

  // ── 房间 ──────────────────────────────────────────────────────────────────────────────
  floor(4, 21, 25, 34);        // 卧室（起点，安全区）
  floor(26, 26, 31, 29);       // 卧室门廊
  floor(34, 3, 75, 9);         // 礼拜堂（北厅）
  floor(40, 10, 43, 11);       // 礼拜堂西门
  floor(66, 10, 69, 11);       // 礼拜堂东门
  floor(34, 46, 75, 52);       // 挂毯厅（南厅）
  floor(40, 44, 43, 45);       // 挂毯厅西门
  floor(66, 44, 69, 45);       // 挂毯厅东门
  floor(80, 5, 91, 12);        // 拉杆密室（东北角）
  floor(78, 12, 79, 13);       // 密室门
  floor(80, 18, 91, 33);       // 门楼
  floor(78, 24, 79, 27);       // 东回廊 → 门楼
  rect('G', 84, 34, 87, 35);   // 闸门（通往出口大厅）
  floor(80, 36, 95, 51);       // 出口大厅
  rect('#', 88, 36, 89, 45);   // 大厅里的隔墙：进去要绕一下
  floor(96, 43, 99, 45);       // 东侧小门（门洞三格高，南侧那格被墙顶遮住一半）
  rect('e', 100, 42, 109, 45); // 小门外：月光下的林间小径，一直通到地图东缘（走到这里就算逃出去了）
  floor(96, 20, 105, 31);      // 储藏室（死路）
  floor(92, 28, 95, 29);       // 门楼 → 储藏室
  floor(5, 8, 13, 17);         // 西北死胡同
  floor(14, 12, 31, 14);       // 西北岔路

  // ── 回廊（围绕中央主楼的四段走廊）──────────────────────────────────────────────────────
  floor(32, 12, 36, 43);       // 西回廊
  floor(32, 12, 77, 16);       // 北回廊
  floor(32, 39, 77, 43);       // 南回廊
  floor(73, 12, 77, 43);       // 东回廊

  // ── 家具（实心）────────────────────────────────────────────────────────────────────────
  rect('b', 4, 21, 6, 23);     // 床
  crate(20, 21);               // 卧室木箱
  crate(35, 22);               // 西回廊
  crate(48, 12);               // 北回廊
  crate(50, 42);               // 南回廊
  crate(62, 42);               // 南回廊
  crate(76, 20);               // 东回廊
  crate(90, 5);                // 密室
  crate(80, 18);               // 门楼
  crate(80, 36);               // 出口大厅
  crate(94, 50);               // 出口大厅
  crate(96, 20);               // 储藏室
  crate(104, 20); crate(104, 30); crate(100, 30);   // 储藏室里的杂物
  crate(5, 8);                 // 西北死胡同
  for (const [x, y] of [[24, 24], [24, 31],
    [40, 4], [48, 4], [56, 4], [64, 4], [40, 8], [48, 8], [56, 8], [64, 8],   // 礼拜堂中殿两侧的柱列
    [83, 22], [88, 22], [83, 30], [88, 30], [84, 44], [92, 42]]) put('o', x, y);
  for (const [x, y] of [[35, 4], [74, 4], [91, 21], [91, 31], [95, 42], [95, 47]]) put('A', x, y);
  // 礼拜堂的长椅：两排，各四张（每张三格宽），中间留出中殿的地毯
  for (const x of [42, 50, 58, 66]) rect('p', x, 4, x + 2, 4);
  for (const x of [44, 50, 58, 66]) rect('p', x, 8, x + 2, 8);
  // 卧室的衣柜（靠西墙）与储藏室的木桶
  rect('W', 4, 26, 4, 27);
  for (const [x, y] of [[98, 20], [102, 20]]) put('B', x, y);

  // ── 标记 ──────────────────────────────────────────────────────────────────────────────
  put('S', 10, 28);
  put('E', 98, 44);

  return g.map((r) => r.join(''));
}

/** 墙上的火把（壁灯）：[tx, ty] = 墙格，火把挂在这格墙的南立面上 */
export const TORCHES = [
  [7, 20], [22, 20],             // 卧室
  [34, 11], [75, 11],            // 北回廊两端
  [42, 2], [66, 2],              // 礼拜堂
  [8, 7],                        // 西北死胡同
  [82, 4],                       // 密室
  [83, 17],                      // 门楼
  [44, 38], [68, 38],            // 南回廊（主楼南立面）
  [46, 45],                      // 挂毯厅
  [99, 19],                      // 储藏室
  [83, 35],                      // 出口大厅
];

/** 彩窗：冷月光从窗口斜射进来，在窗下的地板上投出蓝紫光斑 */
export const WINDOWS = [
  [8, 20], [16, 20],                   // 卧室
  [38, 2], [50, 2], [62, 2], [72, 2],  // 礼拜堂
  [12, 7],                             // 西北死胡同
  [89, 4],                             // 密室
  [90, 35],                            // 出口大厅
];

/** 挂毯 */
export const TAPESTRIES = [
  [36, 11], [52, 11], [60, 11], [72, 11],   // 北回廊（礼拜堂南墙）
  [36, 45], [52, 45], [62, 45], [72, 45],   // 挂毯厅
];

/** 墙上的盾徽：和挂毯一样挂在「南面是地板」的墙格上 */
export const SHIELDS = [
  [44, 11], [48, 11], [56, 11], [64, 11], [68, 11],   // 北回廊
  [50, 38], [56, 38], [62, 38], [72, 38],             // 南回廊（主楼南立面）
];

/** 拉杆：挂在密室北墙上，白雪站在它下面那一格按 E */
export const LEVER = [86, 4];

/** 闸门占的格子（rect，含端点） */
export const GATE = { x0: 84, y0: 34, x1: 87, y1: 35 };

/** 巡逻卫兵：路线是瓦片坐标，队伍走到头折返（ping-pong）。 */
export const GUARDS = [
  { id: 'north', route: [[38, 15], [70, 15]] },
  { id: 'west', route: [[34, 14], [34, 40]] },
  { id: 'south', route: [[38, 41], [70, 41]] },
  { id: 'east', route: [[75, 15], [75, 40]] },
  { id: 'gate', route: [[85, 21], [85, 31]] },
  { id: 'chapel', route: [[38, 6], [70, 6]] },
];

/**
 * 藏身处：tx,ty 是白雪站的那一格；ax,ay 是物件所在的格（木箱左上角 / 挂毯所在的墙格 / 柱子）。
 * kind: 'crate' 木箱 · 'curtain' 帘子 · 'pillar' 柱子后的阴影
 */
export const HIDES = [
  { kind: 'crate', tx: 20, ty: 23, ax: 20, ay: 21 },     // 卧室
  { kind: 'curtain', tx: 12, ty: 21, ax: 12, ay: 20 },   // 卧室帘子
  { kind: 'crate', tx: 34, ty: 22, ax: 35, ay: 22 },     // 西回廊
  { kind: 'crate', tx: 48, ty: 14, ax: 48, ay: 12 },     // 北回廊
  { kind: 'curtain', tx: 64, ty: 12, ax: 64, ay: 11 },   // 北回廊帘子
  { kind: 'pillar', tx: 40, ty: 3, ax: 40, ay: 4 },      // 礼拜堂柱影
  { kind: 'crate', tx: 50, ty: 41, ax: 50, ay: 42 },     // 南回廊
  { kind: 'crate', tx: 62, ty: 41, ax: 62, ay: 42 },     // 南回廊
  { kind: 'crate', tx: 75, ty: 20, ax: 76, ay: 20 },     // 东回廊
  { kind: 'crate', tx: 90, ty: 7, ax: 90, ay: 5 },       // 密室
  { kind: 'crate', tx: 80, ty: 20, ax: 80, ay: 18 },     // 门楼
  { kind: 'curtain', tx: 88, ty: 18, ax: 88, ay: 17 },   // 门楼帘子
  { kind: 'pillar', tx: 83, ty: 21, ax: 83, ay: 22 },    // 门楼柱影
  { kind: 'crate', tx: 80, ty: 38, ax: 80, ay: 36 },     // 出口大厅
  { kind: 'crate', tx: 96, ty: 22, ax: 96, ay: 20 },     // 储藏室
  { kind: 'crate', tx: 5, ty: 10, ax: 5, ay: 8 },        // 西北死胡同
];

/** 死路里的线索（ctx.clue） */
export const CLUES = [
  { id: 'l1-order', tx: 9, ty: 13, who: 'queen', source: '回廊西北角的死胡同',
    text: '王后的手令：今夜回廊加派守卫，天亮前不许任何人靠近东侧的小门。' },
  { id: 'l1-rotation', tx: 73, ty: 8, who: 'guard', source: '礼拜堂的角落',
    text: '守卫的换岗表：每一队只走一条回廊，走到头就折返。趁他们背过身时过去。' },
];

/** 死路里的恢复道具 */
export const ITEMS = [
  { id: 'l1-mint', tx: 102, ty: 25, name: '薄荷叶' },
];

/** 地毯（瓦片矩形，含端点） */
export const CARPETS = [
  { x0: 8, y0: 25, x1: 20, y1: 30, kind: 'rug' },       // 卧室
  { x0: 36, y0: 5, x1: 73, y1: 7, kind: 'runner' },     // 礼拜堂中殿
  { x0: 84, y0: 20, x1: 87, y1: 33, kind: 'runner' },   // 门楼：通向闸门
  { x0: 82, y0: 24, x1: 90, y1: 27, kind: 'runner' },   // 门楼：门口
  { x0: 96, y0: 43, x1: 99, y1: 44, kind: 'runner' },   // 一直铺到东侧小门：地毯指路
  { x0: 90, y0: 43, x1: 95, y1: 44, kind: 'runner' },   // 出口大厅：从小门往回铺一截
];

// ── 调色板 ──────────────────────────────────────────────────────────────────────────────
// 固有色都是未受光的中间调；明暗交给引擎。冷灰蓝的石头 + 暖橙的火把 + 蓝紫的窗光。
export const FLOOR = rampFrom([0x0c0e14, 0x2a2f3c, 0x545c6e, 0x8a93a6], 9);      // 冷色石板
export const WALL = rampFrom([0x08090e, 0x1e2230, 0x3c4458, 0x6a748c], 9);       // 更暗的蓝灰石墙
export const ROOF = rampFrom([0x0a0c16, 0x1c2234, 0x36405a, 0x5a6884], 8);       // 主楼的石板瓦屋顶
export const WOOD = rampFrom([0x1a1210, 0x5a3e2a, 0x9c7650, 0xdcc096], 8);       // 木箱、床架、小门
export const CARPET = rampFrom([0x2a0a14, 0x6a1626, 0xa02c3c, 0xd05a5a], 6);     // 红地毯
export const CLOTH = rampFrom([0x1c0a26, 0x4a1450, 0x8a2c6c, 0xc8588a], 6);      // 紫红挂毯
export const DRAPE = rampFrom([0x141030, 0x2c2468, 0x4c3c9c, 0x7c6cd0], 5);      // 帘子
export const GLASS = rampFrom([0x1a1440, 0x3a2c8c, 0x6a5ce0, 0xb0a8ff], 5);      // 彩窗玻璃
export const FIRE = rampFrom([0x8a4a1a, 0xf0a040, 0xfff0c0], 4);                 // 火焰
export const NIGHT = rampFrom([0x0a161a, 0x1a343c, 0x2f5e5c, 0x74b09c], 6);      // 城堡外：月光下的草地与石径
export const TORCH = hexToLinear(0xffb36b);                                       // 火把光（线性）
export const MOON = hexToLinear(0x8a8cff);                                        // 窗光（线性，蓝紫）

/** 本关调色板的规格；`extra` 是火把灯芯等要补进来的零散颜色。 */
export function paletteSpec(extra = []) {
  return {
    ramps: [
      FLOOR, WALL, ROOF, WOOD, CARPET, CLOTH, DRAPE, GLASS, FIRE, GOLD, NIGHT,
      ...charRamps('snow', 'guard'),
      // 火把照在石头与地毯上
      ...mixRamps([FLOOR.slice(3, 8), WALL.slice(3, 8), CARPET.slice(1, 5)], [[0.5, 1.4].map((k) => TORCH.map((c) => c * k))],
        { fill: [0.05, 0.06, 0.09], steps: 8, from: 0, to: 1 }),
      // 窗光落在地板上
      ...mixRamps([FLOOR.slice(3, 8)], [MOON.map((c) => c * 1.3)], { fill: [0.04, 0.05, 0.1], steps: 6, from: 0, to: 1 }),
    ],
    colors: [...extra, STEEL[0], IVORY[0], TABARD_RED[0]],
  };
}
