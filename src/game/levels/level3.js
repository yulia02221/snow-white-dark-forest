// src/game/levels/level3.js — 第三关「木屋疑踪」：顶视角木屋内部。
// 先打扫七间卧室（每间 1–2 个交互点），记下七个小矮人的习惯；矮人们回来后挨个问话，再走到长桌前指认冒牌货。
// 每局用 Math.random() 随机一名被顶替：他的回答与自己房间的线索对不上。
import {
  bakeScene, parseGrid, Z, rampFrom, rampAt, buildPalette, registerPalette, hexToLinear, mixRamps,
  createPlanks, blockNormal, BLOCK_N, textureStep, emisGIOcc, bakeOcclusion, createSprite, makeStyle,
  createLamp, createLife,
} from '../../../engine/pixelcore.js';
import { createGrid, createStage } from '../kit/topdown.js';
import { createSnow, createDwarf, DWARF_IDS, charRamps } from '../chars/index.js';
import {
  HAT_TEAL, HAT_RED, HAT_ORANGE, HAT_LAVENDER, HAT_GREEN, HAT_MUSTARD, HAT_PURPLE,
  LEATHER, STEEL, GOLD, WOOD_SHAFT, RIBBON_RED, CLOAK_BLUE, HANDKERCHIEF,
} from '../chars/palette.js';
import { CAST } from '../../story/cast.js';

// ───────────────────────── 色阶与调色板 ─────────────────────────
const FLOOR = rampFrom([0x1a1410, 0x3c2c20, 0x624830, 0x86683e, 0xa88a56], 9);   // 暖色木地板
const WALL = rampFrom([0x100b09, 0x2a1c13, 0x48301e, 0x664428, 0x845a32], 9);   // 原木墙
const STONE = rampFrom([0x121216, 0x32323a, 0x565660, 0x7e7e86, 0xa8a6aa], 8);   // 炉石
const FIRE = rampFrom([0x8a3a12, 0xe07020, 0xffb040, 0xfff0b8], 4);
const LINEN = rampFrom([0x2e2822, 0x5c5246, 0x8c8070, 0xbab09c, 0xe2dac6], 6);   // 桌布 / 床单
const PAPER = rampFrom([0x3a3020, 0x76644a, 0xb4a078, 0xe6dcc0], 4);
const HERB = rampFrom([0x0e1a10, 0x22401c, 0x426a2a, 0x6a923e, 0x9ab856], 5);   // 草药 / 干草
const CLAY = rampFrom([0x2a140e, 0x68301a, 0x9e4c26, 0xc67440], 4);             // 陶罐
const GLASS = rampFrom([0x1c2740, 0x3e587e, 0x7ea0cc, 0xc8e0f6], 4);            // 窗玻璃 / 晨光
const SOOT = rampFrom([0x0a0a0c, 0x1a1a1e, 0x2e2e34], 3);
const WARM = hexToLinear(0xffb36b).map((c) => c * 1.4);
const COOL = hexToLinear(0x9cc4f0);
const FILL = [0.08, 0.09, 0.12];

let ready = false;
function setup() {
  if (ready) return;
  registerPalette('cabin', buildPalette({
    ramps: [FLOOR, WALL, STONE, FIRE, LINEN, PAPER, HERB, CLAY, GLASS, SOOT,
      ...charRamps('snow', 'dwarfs'), LEATHER, STEEL, GOLD, WOOD_SHAFT,
      ...mixRamps([FLOOR.slice(3, 8)], [COOL], { fill: FILL, steps: 7, from: 0, to: 1 }),
      ...mixRamps([FLOOR.slice(3, 8), WALL.slice(3, 8)], [WARM], { fill: FILL, steps: 7, from: 0, to: 1 })],
  }));
  ready = true;
}

// ───────────────────────── 几何 ─────────────────────────
const T = 8, COLS = 64, ROWS = 44, WW = COLS * T, HH = ROWS * T;
const WH = 10;                 // 室内墙高（顶面向上平移这么多像素，正面画在南沿）
const BACK = 16;               // 北墙（背景墙）立面可见高度
const SOUTH = 336;             // 南墙只画顶面
/** 道具 / 角色的深度字节：越靠下越近（4 px 一个字节），全部比墙顶（95）更近 */
const zbOf = (y) => Math.max(6, Math.round(94 - (y / HH) * 86));
const zOf = (y) => zbOf(y) / 255;
const R = (ramp, i) => rampAt(ramp, i);

const DOORS = { n1: [8, 9], n2: [23, 24], n3: [38, 39], entry: [53, 54], s1: [6, 7], s2: [18, 19], s3: [30, 31], s4: [42, 43], store: [55, 56] };
const N_DOOR = new Set(['n1', 'n2', 'n3', 'entry']);

/** 家具：x, y, w, h 是地面占位（px），paint(P) 负责画，zy 是它排序用的脚底 y */
const PROPS = [];
function prop(x, y, w, h, paint, o = {}) {
  const p = { x, y, w, h, paint, solid: o.solid !== false, zy: o.zy ?? y + h - 1 };
  PROPS.push(p);
  return p;
}

/** 3/4 盒子：顶面（朝上）+ 正面（朝观众） */
function box(P, x, y, w, h, H, ramp, top = 5, front = 3, o = {}) {
  const zb = zOf(y + h - 1);
  P.brush({ z: zb, occ: 0, emis: 0, nx: 0, ny: -0.72 });
  P.rect(x, y - H, w, h, R(ramp, top));
  if (o.lip !== false) P.rect(x, y + h - 1 - H, w, 1, R(ramp, top + 1));
  P.brush({ nx: 0, ny: 0 });
  if (o.legs) {
    P.rect(x, y + h - H, w, 3, R(ramp, front));
    for (const lx of o.legs) P.rect(x + lx, y + h - H + 3, 3, H - 3, R(ramp, front - 1));
  } else P.rect(x, y + h - H, w, H, R(ramp, front));
  if (o.base !== false) P.rect(x, y + h - 1, w, 1, R(ramp, front - 1));
  return zb;
}

/** 一张床：床头板 + 床垫 + 枕头；被子留给「打扫」补丁（sleepy 的床被子直接画好） */
function paintBed(P, x, y, hat, staticQuilt) {
  box(P, x, y, 20, 4, 15, FLOOR, 6, 4);
  box(P, x, y + 4, 20, 24, 7, LINEN, 5, 3);
  P.brush({ z: zOf(y + 27), occ: 0, nx: 0, ny: -0.72 });
  P.rect(x + 3, y - 2, 14, 5, R(LINEN, 6));
  P.rect(x + 3, y + 2, 14, 1, R(LINEN, 4));
  if (staticQuilt) {
    const S = createSprite(20, 21, { z: zOf(y + 27) });
    quilt(S, hat, 3, true);
    P.blit(S, x, y + 4);
  }
}

/** 被子：tidy = 叠好的；否则是被扯歪、露出床单的一团 */
function quilt(S, hat, seed, tidy) {
  S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
  for (let j = 0; j < 17; j++) for (let i = 0; i < 20; i++) {
    if (tidy) S.put(i, j, R(hat, j < 3 ? 4 : j === 3 ? 2 : 3));
    else {
      const edge = 3 + ((i * 5 + seed) % 4);
      S.put(i, j, j < edge ? R(LINEN, 5) : R(hat, (i * 3 + j * 7 + seed) % 13 === 0 ? 2 : 3));
    }
  }
  S.brush({ nx: 0, ny: 0 });
  for (let j = 17; j < 21; j++) for (let i = 0; i < 20; i++) S.put(i, j, R(hat, j === 20 ? 2 : 3));
}

/** 一张小桌 / 床头柜 */
function paintStand(P, x, y, w, h, H, ramp = FLOOR, top = 6, front = 4) {
  box(P, x, y, w, h, H, ramp, top, front, { legs: [0, w - 3] });
}

/** 木桶 */
function paintBarrel(P, x, y, w, h) {
  const H = 14, zb = zOf(y + h - 1);
  P.brush({ z: zb, occ: 0, nx: 0, ny: -0.72 });
  P.rect(x + 1, y - H, w - 2, h, R(FLOOR, 6));
  P.rect(x + 2, y - H + 1, w - 4, h - 2, R(FLOOR, 5));
  P.brush({ nx: 0, ny: 0 });
  P.rect(x, y + h - H, w, H, R(FLOOR, 4));
  P.rect(x + 1, y + h - H, w - 2, H, R(FLOOR, 5));
  P.rect(x, y + h - H + 3, w, 1, R(STEEL, 3));
  P.rect(x, y + h - 4, w, 1, R(STEEL, 3));
  P.rect(x, y + h - 1, w, 1, R(FLOOR, 3));
}

/** 陶罐 / 碗 */
function paintPot(P, x, y, w, h, ramp = CLAY) {
  const zb = zOf(y + h - 1);
  P.brush({ z: zb, occ: 0, nx: 0, ny: -0.72 });
  P.rect(x, y - h, w, h, R(ramp, 3));
  P.brush({ nx: 0, ny: 0 });
  P.rect(x, y - 1, w, 1, R(ramp, 2));
}

/** 壁炉：石砌炉体 + 木台面 + 炉膛 + 柴 + 自发光的火 */
function paintHearth(P, x, y) {
  const w = 56, h = 8, H = 24, zb = zOf(y + h - 1);
  P.brush({ z: zb, occ: 0, nx: 0, ny: -0.72 });
  P.rect(x, y - H, w, h, R(WALL, 5));
  P.rect(x, y - H + h - 1, w, 1, R(WALL, 6));
  P.rect(x + 6, y - H + 2, 4, 3, R(LINEN, 5));              // 台面上的蜡烛与陶罐
  P.rect(x + 44, y - H + 1, 5, 5, R(CLAY, 3));
  P.brush({ nx: 0, ny: 0 });
  for (let j = 0; j < H; j++) for (let i = 0; i < w; i++) {
    const course = j % 6 === 5 || (i + (j / 6 | 0) * 7) % 13 === 0;
    P.put(x + i, y + h - H + j, R(STONE, course ? 2 : 4 + textureStep(x + i, y + j, 77, { mid: 0, small: 0.03 })));
  }
  P.rect(x, y + h - 1, w, 1, R(STONE, 2));
  P.rect(x, y + h - H, w, 1, R(STONE, 5));                  // 炉楣的亮边
  // 炉膛
  P.rect(x + 12, y + h - H + 6, 32, 17, R(SOOT, 1));
  P.rect(x + 12, y + h - H + 6, 32, 2, R(SOOT, 0));
  P.rect(x + 12, y + h - H + 6, 1, 17, R(SOOT, 0));
  P.rect(x + 43, y + h - H + 6, 1, 17, R(SOOT, 0));
  // 柴
  P.rect(x + 16, y + h - 5, 24, 4, R(WALL, 2));
  P.rect(x + 19, y + h - 8, 18, 4, R(WALL, 3));
  P.rect(x + 17, y + h - 4, 22, 1, R(FIRE, 0));
  // 火（自发光，GI 用固定档，火尖由每帧去闪）
  P.brush({ occ: emisGIOcc(160), emis: 220 });
  const fy = y + h - 9;
  P.rect(x + 19, fy - 4, 18, 5, R(FIRE, 1));
  P.rect(x + 21, fy - 8, 14, 5, R(FIRE, 1));
  P.rect(x + 23, fy - 11, 10, 4, R(FIRE, 1));
  P.rect(x + 26, fy - 14, 4, 4, R(FIRE, 2));
  P.rect(x + 21, fy - 4, 14, 4, R(FIRE, 2));
  P.rect(x + 23, fy - 8, 10, 4, R(FIRE, 2));
  P.rect(x + 25, fy - 11, 6, 3, R(FIRE, 2));
  P.rect(x + 23, fy - 3, 10, 3, R(FIRE, 3));
  P.rect(x + 25, fy - 7, 6, 3, R(FIRE, 3));
  P.rect(x + 27, fy - 10, 2, 2, R(FIRE, 3));
  P.brush({ occ: 0, emis: 0 });
}

/** 长桌：桌布 + 木裙 + 桌腿 + 七只碗 + 一支蜡烛 */
function paintTable(P, x, y, w, h, bowls) {
  const H = 10, zb = zOf(y + h - 1);
  P.brush({ z: zb, occ: 0, nx: 0, ny: -0.72 });
  P.rect(x, y - H, w, h, R(LINEN, 5));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((i + j) % 7 === 0) P.put(x + i, y - H + j, R(LINEN, 4));
  P.rect(x + 2, y - H + 2, w - 4, 1, R(RIBBON_RED, 2));
  P.rect(x + 2, y - H + h - 4, w - 4, 1, R(RIBBON_RED, 2));
  P.rect(x, y - H + h - 1, w, 1, R(LINEN, 6));
  P.brush({ nx: 0, ny: 0 });
  P.rect(x, y + h - H, w, 4, R(LINEN, 4));
  P.rect(x, y + h - H + 3, w, 1, R(LINEN, 3));
  P.rect(x + 1, y + h - H + 4, w - 2, 2, R(FLOOR, 5));
  for (const lx of [2, (w >> 1) - 2, w - 5]) P.rect(x + lx, y + h - H + 6, 3, 4, R(FLOOR, 4));
  P.brush({ nx: 0, ny: -0.72 });
  for (const b of bowls) {
    P.rect(b.x - 3, b.y - 3, 6, 2, R(LINEN, 6));            // 碗口
    P.rect(b.x - 1, b.y - 3, 2, 1, R(SOOT, 1));
    P.rect(b.x - 2, b.y - 1, 4, 2, R(LINEN, 4));            // 碗身
    P.rect(b.x + 5, b.y - 3, 3, 4, R(CLAY, 3));             // 木杯
    P.rect(b.x + 5, b.y - 3, 3, 1, R(CLAY, 2));
  }
  // 汤盆 + 面包 + 蜡烛
  P.rect(x + (w >> 1) - 5, y - H + 5, 10, 4, R(CLAY, 3));
  P.rect(x + (w >> 1) - 4, y - H + 6, 8, 1, R(HERB, 3));
  P.rect(x + (w >> 1) + 12, y - H + 6, 8, 4, R(CLAY, 2));
  P.rect(x + (w >> 1) + 13, y - H + 7, 6, 1, R(CLAY, 1));
  P.rect(x + (w >> 1) - 16, y - H + 6, 2, 5, R(LINEN, 6));
  P.brush({ occ: emisGIOcc(120), emis: 200 });
  P.rect(x + (w >> 1) - 16, y - H + 4, 2, 2, R(FIRE, 2));
  P.brush({ occ: 0, emis: 0 });
}

/** 凳子（坐垫）+ 靠背（靠背单独一件，深度更近，才会盖住坐在前面的人） */
function paintStool(P, x, y) {
  box(P, x - 5, y - 6, 10, 6, 6, WALL, 5, 3, { legs: [0, 7] });
}
function paintBack(P, x, y) {
  const zb = zOf(y + 3);
  P.brush({ z: zb, occ: 0, nx: 0, ny: 0 });
  P.rect(x - 5, y - 12, 10, 14, R(WALL, 4));
  P.rect(x - 5, y - 12, 10, 1, R(WALL, 6));
  P.rect(x - 4, y - 11, 8, 2, R(WALL, 3));
}

/** 厨房台面：灶 + 锅 + 案板 + 罐子 */
function paintCounter(P, x, y, w, h) {
  box(P, x, y, w, h, 10, WALL, 5, 4);
  const zb = zOf(y + h - 1);
  P.brush({ z: zb, occ: 0, nx: 0, ny: -0.72 });
  P.rect(x + 4, y - 9, 22, 12, R(SOOT, 2));                 // 灶台
  P.rect(x + 6, y - 8, 18, 10, R(SOOT, 1));
  P.rect(x + 9, y - 12, 12, 7, R(STEEL, 2));                // 锅
  P.rect(x + 10, y - 12, 10, 2, R(STEEL, 3));
  P.rect(x + 11, y - 10, 8, 3, R(HERB, 3));
  P.rect(x + 34, y - 7, 16, 9, R(WOOD_SHAFT, 2));           // 案板
  P.rect(x + 36, y - 6, 8, 4, R(CLAY, 3));                  // 面包
  P.rect(x + 37, y - 5, 6, 1, R(CLAY, 2));
  P.rect(x + 56, y - 10, 7, 9, R(CLAY, 3));                 // 罐子
  P.rect(x + 56, y - 10, 7, 2, R(CLAY, 2));
  P.rect(x + 66, y - 8, 6, 7, R(CLAY, 2));
  P.rect(x + 76, y - 9, 8, 8, R(LINEN, 5));                 // 一摞碗
  P.rect(x + 76, y - 4, 8, 1, R(LINEN, 3));
  P.brush({ nx: 0, ny: 0 });
}

/** 柴堆 */
function paintWoodpile(P, x, y, w, h) {
  box(P, x, y, w, h, 10, WALL, 4, 3);
  const zb = zOf(y + h - 1);
  P.brush({ z: zb, occ: 0, nx: 0, ny: -0.72 });
  for (let i = 0; i < w - 4; i += 7) {
    P.rect(x + 2 + i, y - 9, 6, 10, R(WOOD_SHAFT, 2));
    P.rect(x + 3 + i, y - 8, 4, 8, R(WOOD_SHAFT, 1));
    P.rect(x + 3 + i, y - 8, 4, 2, R(WOOD_SHAFT, 2));
  }
  P.brush({ nx: 0, ny: 0 });
  for (let i = 0; i < w - 4; i += 7) {
    P.rect(x + 2 + i, y + h - 9, 6, 8, R(WOOD_SHAFT, 2));
    P.rect(x + 3 + i, y + h - 8, 4, 6, R(WOOD_SHAFT, 1));
    P.rect(x + 3 + i, y + h - 8, 4, 2, R(WOOD_SHAFT, 2));
  }
}

/** 储藏间的货架（靠北墙） */
function paintShelf(P, x, y, w, h) {
  box(P, x, y, w, h, 12, WALL, 4, 3);
  const zb = zOf(y + h - 1);
  P.brush({ z: zb, occ: 0, nx: 0, ny: -0.72 });
  for (let i = 2; i < w - 8; i += 9) {
    const r = i % 18 === 2 ? CLAY : i % 27 === 11 ? HERB : LINEN;
    P.rect(x + i, y - 10, 6, 9, R(r, 3));
    P.rect(x + i, y - 10, 6, 2, R(r, 2));
  }
  P.brush({ nx: 0, ny: 0 });
  for (let j = 0; j < 12; j++) for (let i = 0; i < w; i++) if (j % 5 === 4) P.put(x + i, y + h - 12 + j, R(WALL, 2));
}

/** 麻袋 */
function paintSack(P, x, y, w, h) {
  const H = 9, zb = zOf(y + h - 1);
  P.brush({ z: zb, occ: 0, nx: 0, ny: -0.72 });
  P.rect(x + 1, y - H, w - 2, h, R(LINEN, 3));
  P.rect(x + 3, y - H + 2, w - 6, h - 4, R(LINEN, 4));
  P.brush({ nx: 0, ny: 0 });
  P.rect(x, y + h - H, w, H, R(LINEN, 3));
  P.rect(x + 1, y + h - H + 1, w - 2, H - 2, R(LINEN, 4));
  P.rect(x + 3, y + h - H, w - 6, 1, R(LEATHER, 2));
  P.rect(x, y + h - 1, w, 1, R(LINEN, 2));
}

/** 床尾的箱子：木箱 + 铁箍 + 锁扣 */
function paintChest(P, x, y, w, h) {
  const H = 11;
  box(P, x, y, w, h, H, FLOOR, 5, 4);
  const zb = zOf(y + h - 1);
  P.brush({ z: zb, occ: 0, emis: 0, nx: 0, ny: 0 });
  P.rect(x, y + h - H, w, 1, R(FLOOR, 6));                       // 箱盖的亮边
  P.rect(x, y + h - H + 4, w, 1, R(FLOOR, 2));                   // 箱盖的缝
  for (const bx of [2, w - 4]) { P.rect(x + bx, y + h - H, 2, H, R(STEEL, 3)); P.rect(x + bx, y + h - H, 1, H, R(STEEL, 4)); }
  P.rect(x + (w >> 1) - 1, y + h - H + 3, 3, 3, R(STEEL, 4));    // 锁扣
  P.rect(x, y + h - 1, w, 1, R(FLOOR, 2));
}

/** 凳子上的一支蜡烛（自发光，窗光之外的一点暖意） */
function paintCandle(P, x, y) {
  const zb = zOf(y + 8);
  P.brush({ z: zb, occ: 0, emis: 0, nx: 0, ny: -0.72 });
  P.rect(x - 1, y - 2, 3, 2, R(CLAY, 3));
  P.rect(x, y - 6, 1, 4, R(LINEN, 5));
  P.brush({ z: zb, occ: emisGIOcc(150), emis: 225, nx: 0, ny: 0 });
  P.rect(x, y - 9, 1, 3, R(FIRE, 2));
  P.put(x, y - 8, R(FIRE, 3));
}

/** 柳条筐：里面堆着苹果 */
function paintBasket(P, x, y, w, h) {
  const H = 9, zb = zOf(y + h - 1);
  P.brush({ z: zb, occ: 0, nx: 0, ny: -0.72 });
  P.rect(x + 1, y - H, w - 2, h, R(WOOD_SHAFT, 3));
  for (let i = 2; i < w - 3; i += 4) { P.rect(x + i, y - H - 2, 3, 3, R(RIBBON_RED, 3)); P.put(x + i + 1, y - H - 2, R(RIBBON_RED, 4)); }
  P.brush({ nx: 0, ny: 0 });
  for (let j = 0; j < H; j++) for (let i = 0; i < w; i++) P.put(x + i, y + h - H + j, R(WOOD_SHAFT, (i + j) % 3 === 0 ? 2 : 3));
  P.rect(x, y + h - H, w, 1, R(WOOD_SHAFT, 4));
  P.rect(x, y + h - 1, w, 1, R(WOOD_SHAFT, 1));
}

/** 靠在墙边的扫帚 */
function paintBroom(P, x, y, w, h) {
  const zb = zOf(y + h - 1);
  P.brush({ z: zb, occ: 0, emis: 0, nx: 0, ny: 0 });
  P.rect(x + (w >> 1), y - 26, 1, 22, R(WOOD_SHAFT, 3));
  P.brush({ z: zb, occ: 0, emis: 0, nx: 0, ny: -0.5 });
  P.rect(x, y - 5, w, 6, R(HERB, 3));
  P.rect(x + 1, y - 4, w - 2, 4, R(HERB, 4));
  P.rect(x, y - 6, w, 1, R(WOOD_SHAFT, 2));
}

// ───────────────────────── 房间与线索 ─────────────────────────
const n = (text) => ({ text });
const ROOMS = [
  {
    id: 'doc', hat: HAT_TEAL, bed: [22, 28], rug: [46, 48, 40, 22], win: [70, 3, 16, 10], light: [78, 44],
    points: [
      { x: 52, y: 42, label: '整理床铺', lines: [n('被子叠好了。枕边压着一本翻旧的书，页角折得整整齐齐。')],
        patch: { x: 22, y: 32, w: 20, h: 21, zy: 55, kind: 'quilt' } },
      { x: 78, y: 46, label: '收拾书桌', lines: [n('书按大小排好了。矿石笔记的每一页都画着图，页角折过无数次。放大镜的镜片上有划痕。')],
        patch: { x: 66, y: 18, w: 24, h: 16, zy: 41, kind: 'books' } },
    ],
    clue: { id: 'l3-doc', who: 'doc', text: '万事通：书按大小排好，矿石笔记的页角折过无数次，墙角放着一把磨旧的放大镜。说话偶尔结巴。', source: '来自万事通的房间' },
  },
  {
    id: 'grumpy', hat: HAT_RED, bed: [142, 28], rug: [166, 48, 40, 22], win: [196, 3, 16, 10], light: [204, 44],
    points: [
      { x: 172, y: 42, label: '整理床铺', lines: [n('被子揉成一团，枕头扔在床脚。他大概又发了一通脾气。')],
        patch: { x: 142, y: 32, w: 20, h: 21, zy: 55, kind: 'quilt' } },
      { x: 208, y: 46, label: '收拾磨刀石和弩', lines: [n('磨刀石上有一道深槽。弩弦松了，箭袋里的箭羽却理得整整齐齐。')],
        patch: { x: 194, y: 20, w: 28, h: 14, zy: 41, kind: 'grind' } },
    ],
    clue: { id: 'l3-grumpy', who: 'grumpy', text: '爱生气：屋里乱成一团，磨刀石和弩却保养得极好。脾气暴躁，嘴上总不饶人。', source: '来自爱生气的房间' },
  },
  {
    id: 'happy', hat: HAT_ORANGE, bed: [262, 28], rug: [286, 48, 40, 22], win: [306, 3, 16, 10], light: [314, 44],
    points: [
      { x: 292, y: 42, label: '整理床铺', lines: [n('被子一抖，掉出一颗水果糖。枕头上绣着一个笑脸。')],
        patch: { x: 262, y: 32, w: 20, h: 21, zy: 55, kind: 'quilt' } },
      { x: 318, y: 46, label: '摆好提琴和笑话书', lines: [n('提琴的弦换过很多次，琴身上刻着小小的笑脸。笑话书的页边沾着糖渣。')],
        patch: { x: 306, y: 18, w: 24, h: 16, zy: 41, kind: 'violin' } },
    ],
    clue: { id: 'l3-happy', who: 'happy', text: '开心果：提琴和笑话书都磨得发亮，枕头底下藏着水果糖。爱笑，一刻也停不下来。', source: '来自开心果的房间' },
  },
  {
    id: 'bashful', hat: HAT_GREEN, bed: [20, 276], rug: [44, 292, 40, 22], win: [52, 255, 16, 8], light: [60, 296],
    points: [
      { x: 50, y: 290, label: '整理床铺', lines: [n('被子叠得一丝不苟。床头的帘子拉得严严实实，屋里没有一面镜子。')],
        patch: { x: 20, y: 280, w: 20, h: 21, zy: 303, kind: 'quilt' } },
      { x: 84, y: 288, label: '扶好花盆', lines: [n('窗台上的花被照顾得很好，叶子上没有一点灰。')],
        patch: { x: 76, y: 262, w: 16, h: 12, zy: 281, kind: 'flower' } },
    ],
    clue: { id: 'l3-bashful', who: 'bashful', text: '害羞鬼：帘子总是拉着，房里没有镜子，只种了几盆花。被人盯着看就会脸红。', source: '来自害羞鬼的房间' },
  },
  {
    id: 'sneezy', hat: HAT_MUSTARD, bed: [116, 276], rug: [140, 292, 40, 22], win: [150, 255, 16, 8], light: [158, 296],
    points: [
      { x: 146, y: 290, label: '整理床铺', lines: [n('床头堆着一叠手帕，洗得发白，叠得整整齐齐。')],
        patch: { x: 116, y: 280, w: 20, h: 21, zy: 303, kind: 'quilt' } },
      { x: 182, y: 290, label: '叠好手帕', lines: [n('墙角堆着干草，窗户却常年开着。他明明过敏。')],
        patch: { x: 176, y: 262, w: 14, h: 12, zy: 281, kind: 'hanky' } },
    ],
    clue: { id: 'l3-sneezy', who: 'sneezy', text: '喷嚏精：床头一叠手帕，墙角堆着干草，窗户常年开着。花粉一来就喷嚏不停。', source: '来自喷嚏精的房间' },
  },
  {
    id: 'sleepy', hat: HAT_LAVENDER, bed: [212, 276], rug: [236, 292, 40, 22], win: [250, 255, 16, 8], light: [258, 296],
    points: [
      { x: 242, y: 290, label: '叠好三个枕头', lines: [n('三个枕头叠成一座小山。他大概随时随地都能睡着。')],
        patch: { x: 212, y: 270, w: 20, h: 12, zy: 303, kind: 'pillows' } },
      { x: 257, y: 290, label: '挂好夜帽', lines: [n('夜帽的绒球被压扁了，帽檐上还有没干的茶渍。')],
        patch: { x: 250, y: 266, w: 14, h: 12, zy: 283, kind: 'nightcap' } },
    ],
    clue: { id: 'l3-sleepy', who: 'sleepy', text: '瞌睡虫：床上叠着三个枕头，床边放着夜帽。随时都在打哈欠。', source: '来自瞌睡虫的房间' },
  },
  {
    id: 'dopey', hat: HAT_PURPLE, bed: [308, 276], rug: [332, 292, 40, 22], win: [340, 255, 16, 8], light: [348, 296],
    points: [
      { x: 338, y: 290, label: '整理床铺', lines: [n('地上散着五颜六色的小石子，摆成歪歪扭扭的一排。')],
        patch: { x: 308, y: 280, w: 20, h: 21, zy: 303, kind: 'quilt' } },
      { x: 378, y: 288, label: '靠好折断的镐', lines: [n('镐头断成了两截。他不会说话，只会咿呀咿呀地比划。')],
        patch: { x: 366, y: 262, w: 26, h: 12, zy: 281, kind: 'pick' } },
    ],
    clue: { id: 'l3-dopey', who: 'dopey', text: '糊涂蛋：地上散着小石子，墙角靠着一把折断的镐。他不会说话，只会咿呀作声。', source: '来自糊涂蛋的房间' },
  },
];

/** 「打扫」补丁：每间卧室两处，mess 画进烘焙，tidy 在整理后盖上去 */
const PATCH = {
  quilt: { mess: (S, hat, seed) => quilt(S, hat, seed, false), tidy: (S, hat, seed) => quilt(S, hat, seed, true) },
  books: {
    mess(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(2, 3, 4, 7, R(HAT_TEAL, 3)); S.rect(8, 9, 7, 4, R(RIBBON_RED, 3));
      S.rect(15, 2, 3, 8, R(CLOAK_BLUE, 2)); S.rect(5, 12, 6, 3, R(PAPER, 3));
      S.rect(17, 9, 5, 5, R(STEEL, 2)); S.rect(18, 10, 3, 3, R(GLASS, 2));
    },
    tidy(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      let x = 2;
      for (const [ramp, hh] of [[HAT_TEAL, 11], [RIBBON_RED, 10], [CLOAK_BLUE, 9], [LEATHER, 8], [PAPER, 7]]) {
        S.rect(x, 14 - hh, 3, hh, R(ramp, 3)); S.rect(x, 14 - hh, 3, 1, R(ramp, 4)); x += 4;
      }
      S.rect(19, 8, 4, 4, R(STEEL, 3)); S.rect(20, 9, 2, 2, R(GLASS, 3)); S.rect(21, 12, 1, 3, R(WOOD_SHAFT, 1));
    },
  },
  grind: {
    mess(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(2, 2, 10, 8, R(STONE, 4)); S.rect(4, 4, 6, 4, R(STONE, 2));      // 磨刀石歪在一边
      S.rect(14, 4, 12, 3, R(WOOD_SHAFT, 2)); S.rect(13, 2, 3, 7, R(STEEL, 2)); // 弩横在台面上
      S.rect(24, 9, 3, 3, R(LEATHER, 2));
    },
    tidy(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(3, 3, 12, 8, R(STONE, 5)); S.rect(5, 5, 8, 4, R(STONE, 3)); S.rect(8, 5, 2, 4, R(STONE, 2));
      S.rect(18, 2, 4, 10, R(WOOD_SHAFT, 2)); S.rect(17, 2, 6, 2, R(STEEL, 3)); // 弩靠好
      S.rect(23, 9, 3, 3, R(LEATHER, 3));
    },
  },
  violin: {
    mess(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(3, 4, 6, 9, R(WOOD_SHAFT, 2)); S.rect(4, 2, 4, 3, R(WOOD_SHAFT, 1)); S.rect(9, 8, 8, 3, R(WOOD_SHAFT, 1));
      S.rect(15, 3, 7, 5, R(PAPER, 3)); S.rect(16, 4, 5, 1, R(PAPER, 1));       // 笑话书摊开
      S.rect(18, 10, 3, 3, R(RIBBON_RED, 3));
    },
    tidy(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(4, 3, 5, 10, R(WOOD_SHAFT, 3)); S.rect(5, 1, 3, 3, R(WOOD_SHAFT, 2)); S.rect(5, 6, 3, 2, R(SOOT, 1));
      S.rect(13, 4, 8, 9, R(PAPER, 4)); S.rect(14, 5, 6, 1, R(PAPER, 2)); S.rect(14, 8, 5, 1, R(PAPER, 2));
      S.rect(20, 11, 3, 3, R(RIBBON_RED, 4));
    },
  },
  flower: {
    mess(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(3, 6, 8, 5, R(CLAY, 3)); S.rect(4, 5, 6, 2, R(SOOT, 1));           // 花盆倒了
      S.rect(11, 7, 4, 3, R(SOOT, 1)); S.rect(2, 3, 3, 3, R(HERB, 3)); S.rect(6, 2, 3, 2, R(HAT_GREEN, 4));
    },
    tidy(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(4, 5, 8, 6, R(CLAY, 3)); S.rect(5, 4, 6, 2, R(SOOT, 1));
      S.rect(5, 1, 2, 3, R(HERB, 3)); S.rect(8, 0, 2, 4, R(HERB, 4)); S.rect(10, 2, 2, 2, R(HERB, 3));
      S.rect(5, 0, 2, 2, R(HAT_GREEN, 4)); S.rect(8, 0, 2, 1, R(RIBBON_RED, 3)); S.rect(11, 1, 2, 2, R(HAT_GREEN, 4));
    },
  },
  hanky: {
    mess(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(1, 2, 5, 4, R(HANDKERCHIEF, 3)); S.rect(6, 6, 5, 4, R(HANDKERCHIEF, 2));
      S.rect(3, 8, 5, 3, R(HANDKERCHIEF, 3)); S.rect(9, 1, 4, 4, R(LINEN, 5));
    },
    tidy(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      for (let k = 0; k < 5; k++) { S.rect(3, 9 - k * 2, 8, 2, R(HANDKERCHIEF, k % 2 ? 2 : 3)); S.rect(3, 10 - k * 2, 8, 1, R(HANDKERCHIEF, 1)); }
      S.rect(4, 0, 6, 1, R(LINEN, 5));
    },
  },
  pillows: {
    mess(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(1, 2, 8, 5, R(LINEN, 6)); S.rect(10, 5, 8, 5, R(LINEN, 5)); S.rect(4, 8, 7, 4, R(LINEN, 4));
    },
    tidy(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(4, 8, 12, 4, R(LINEN, 4)); S.rect(5, 4, 10, 4, R(LINEN, 5)); S.rect(6, 0, 8, 4, R(LINEN, 6));
      S.rect(4, 11, 12, 1, R(LINEN, 2)); S.rect(5, 7, 10, 1, R(LINEN, 3));
    },
  },
  nightcap: {
    mess(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(2, 5, 8, 5, R(HAT_LAVENDER, 3)); S.rect(8, 3, 4, 4, R(HAT_LAVENDER, 2)); S.rect(11, 8, 2, 2, R(LINEN, 6));
    },
    tidy(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(3, 6, 8, 5, R(HAT_LAVENDER, 4)); S.rect(4, 3, 6, 3, R(HAT_LAVENDER, 3)); S.rect(6, 1, 3, 2, R(HAT_LAVENDER, 2));
      S.rect(9, 8, 3, 3, R(LINEN, 6));
    },
  },
  pick: {
    mess(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(2, 3, 12, 2, R(WOOD_SHAFT, 2)); S.rect(1, 1, 3, 6, R(STEEL, 3));
      S.rect(9, 8, 12, 2, R(WOOD_SHAFT, 2)); S.rect(20, 6, 3, 6, R(STEEL, 2));
      S.rect(15, 2, 2, 2, R(WOOD_SHAFT, 1));
    },
    tidy(S) {
      S.brush({ occ: 0, emis: 0, nx: 0, ny: -0.72 });
      S.rect(4, 3, 18, 2, R(WOOD_SHAFT, 3)); S.rect(3, 1, 3, 6, R(STEEL, 4));
      S.rect(4, 8, 18, 2, R(WOOD_SHAFT, 3)); S.rect(3, 6, 3, 6, R(STEEL, 3));
    },
  },
};

function patchSprite(p, hat, tidy) {
  const S = createSprite(p.patch.w, p.patch.h, { z: zOf(p.patch.zy) });
  PATCH[p.patch.kind][tidy ? 'tidy' : 'mess'](S, hat, p.patch.x + p.patch.y);
  return S;
}

// ───────────────────────── 家具摆放 ─────────────────────────
function buildProps() {
  PROPS.length = 0;
  // 厨房 / 餐厅
  prop(84, 96, 92, 16, (P) => paintCounter(P, 84, 96, 92, 16));
  prop(228, 96, 56, 8, (P) => paintHearth(P, 228, 96));
  prop(200, 152, 112, 16, (P) => paintTable(P, 200, 152, 112, 16, BOWLS));
  prop(20, 100, 40, 16, (P) => paintWoodpile(P, 20, 100, 40, 16));
  prop(444, 96, 48, 16, (P) => {
    box(P, 444, 96, 48, 16, 12, WALL, 5, 4);
    P.brush({ z: zOf(111), occ: 0, nx: 0, ny: -0.72 });
    P.rect(450, 86, 10, 8, R(LINEN, 5)); P.rect(450, 90, 10, 1, R(LINEN, 3));
    P.rect(466, 85, 7, 9, R(CLAY, 3)); P.rect(466, 85, 7, 2, R(CLAY, 2));
    P.rect(478, 88, 8, 6, R(HAT_GREEN, 3)); P.rect(479, 87, 6, 2, R(HERB, 3));
    P.brush({ nx: 0, ny: 0 });
  });
  prop(176, 232, 56, 14, (P) => paintStand(P, 176, 232, 56, 14, 8));
  prop(360, 228, 16, 18, (P) => paintBarrel(P, 360, 228, 16, 18));
  prop(380, 228, 16, 18, (P) => paintBarrel(P, 380, 228, 16, 18));
  // 门口
  prop(448, 26, 40, 12, (P) => paintStand(P, 448, 26, 40, 12, 7));
  // 储藏间（货架往下挪一排，别堵住门口）
  prop(404, 280, 66, 14, (P) => paintShelf(P, 404, 280, 66, 14));
  prop(404, 304, 16, 18, (P) => paintBarrel(P, 404, 304, 16, 18));
  prop(422, 304, 16, 18, (P) => paintBarrel(P, 422, 304, 16, 18));
  prop(446, 306, 20, 16, (P) => paintSack(P, 446, 306, 20, 16));
  prop(470, 304, 20, 16, (P) => paintSack(P, 470, 304, 20, 16));
  // 大厅里再添几件：长凳、苹果筐、扫帚、一袋粮食
  prop(56, 176, 44, 12, (P) => paintStand(P, 56, 176, 44, 12, 8));
  prop(150, 216, 22, 14, (P) => paintBasket(P, 150, 216, 22, 14));
  prop(476, 132, 6, 20, (P) => paintBroom(P, 476, 132, 6, 20));
  prop(420, 222, 20, 16, (P) => paintSack(P, 420, 222, 20, 16));
  // 七间卧室：床 + 床尾的箱子 + 一张放蜡烛的凳子 + 各自的私人物品
  for (const r of ROOMS) {
    const [bx, by] = r.bed;
    prop(bx, by, 20, 28, (P) => paintBed(P, bx, by, r.hat, r.id === 'sleepy'));
    prop(bx, by + 29, 20, 9, (P) => paintChest(P, bx, by + 29, 20, 9));
    prop(bx + 24, by + 31, 10, 8, (P) => { paintStand(P, bx + 24, by + 31, 10, 8, 7); paintCandle(P, bx + 29, by + 31 - 7); });
    for (const p of r.points) if (p.patch.kind !== 'quilt' && p.patch.kind !== 'pillows') {
      const q = p.patch;
      prop(q.x, q.y + 8, q.w, q.h - 8, (P) => paintStand(P, q.x, q.y + 8, q.w, q.h - 8, 8));
    }
  }
  // 瞌睡虫的夜帽放在床边的凳子上
  // （凳子已在上面按 patch 生成：x 250..263, y 274..285）
}

const BOWLS = [
  { x: 224, y: 146 }, { x: 256, y: 146 }, { x: 288, y: 146 },
  { x: 236, y: 155 }, { x: 276, y: 155 }, { x: 207, y: 151 }, { x: 304, y: 151 },
];
/** 窗：七间卧室各一扇（北墙或卧室的北墙），餐厅北墙一扇 */
const WINDOWS = [...ROOMS.map((r) => r.win), [340, 87, 16, 8]];
const SEATS = {
  doc: { x: 224, y: 150, face: 'down' }, grumpy: { x: 256, y: 150, face: 'down' }, happy: { x: 288, y: 150, face: 'down' },
  bashful: { x: 236, y: 172, face: 'up' }, sneezy: { x: 276, y: 172, face: 'up' },
  sleepy: { x: 192, y: 160, face: 'right' }, dopey: { x: 320, y: 160, face: 'left' },
};
const ACCUSE = { x: 256, y: 178 };
const HEARTH = { x: 256, y: 95 };

function buildRows(solid) {
  const m = [];
  for (let y = 0; y < ROWS; y++) m.push(new Array(COLS).fill('.'));
  const rect = (ch, x0, y0, x1, y1) => {
    for (let y = Math.max(0, y0); y <= Math.min(ROWS - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(COLS - 1, x1); x++) m[y][x] = ch;
  };
  rect('#', 0, 0, COLS - 1, 1); rect('#', 0, 42, COLS - 1, 43);
  rect('#', 0, 0, 1, 43); rect('#', 62, 0, 63, 43);
  rect('#', 2, 11, 61, 11); rect('#', 2, 32, 61, 32);
  for (const x of [16, 31, 46]) rect('#', x, 2, x, 10);
  for (const x of [13, 25, 37, 49]) rect('#', x, 33, x, 41);
  for (const k in DOORS) { const [a, b] = DOORS[k], y = N_DOOR.has(k) ? 11 : 32; rect('.', a, y, b, y); }
  if (solid) for (const p of PROPS) if (p.solid) rect('o', p.x >> 3, p.y >> 3, (p.x + p.w - 1) >> 3, (p.y + p.h - 1) >> 3);
  return m.map((r) => r.join(''));
}

// ───────────────────────── 问话 ─────────────────────────
const q = (who, text) => ({ who, text });
/** 每个小矮人两个问题：真身答得对，冒牌货答得与自己房间的线索对不上 */
const ASK = {
  doc: [
    { q: q('snow', '万事通，你屋里的书真多。'), a: q('doc', '是、是我自己抄的……每、每一本都按大小排好了。'), f: q('doc', '嗯，书是不少。我都读过，只是记不清了。') },
    { q: q('snow', '那本矿石笔记里画的是什么？'), a: q('doc', '是、是我在矿洞里采到的每一种矿石……我、我都画了下来。'), f: q('doc', '矿石笔记？……大概是讲怎么挖矿的吧。') },
  ],
  grumpy: [
    { q: q('snow', '爱生气，你的弩弦怎么松了？'), a: q('grumpy', '哼！还不是你们吵的！……算了，我晚上自己修。'), f: q('grumpy', '没关系，弦松了也无妨。我不介意。') },
    { q: q('snow', '磨刀石上的那道槽，是你磨出来的？'), a: q('grumpy', '哼，钝了当然要磨。你、你管得真宽。'), f: q('grumpy', '磨刀石？我很少碰它。') },
  ],
  happy: [
    { q: q('snow', '开心果，你今天好像不太一样？'), a: q('happy', '哈哈哈！哪里不一样？我每天都这样！'), f: q('happy', '……我今天不太想说话。') },
    { q: q('snow', '你抽屉里藏的是什么？'), a: q('happy', '嘘——是水果糖！别告诉其他人，我分你一半！'), f: q('happy', '抽屉？我房里没有糖。') },
  ],
  sleepy: [
    { q: q('snow', '瞌睡虫，你还好吗？'), a: q('sleepy', '……呼……还好……哈——欠——……'), f: q('sleepy', '我精神很好，一点也不困。') },
    { q: q('snow', '你床上怎么有三个枕头？'), a: q('sleepy', '……三个才够软……呼……'), f: q('sleepy', '枕头？我只用了一个。') },
  ],
  bashful: [
    { q: q('snow', '害羞鬼，你为什么把帘子拉着？'), a: q('bashful', '我、我……你别盯着我看……'), f: q('bashful', '我喜欢被人看着。帘子只是装饰。') },
    { q: q('snow', '你窗台上的花养得真好。'), a: q('bashful', '谢、谢谢……我、我只是每天浇一点水……'), f: q('bashful', '花？哦，我很久没管过它们了。') },
  ],
  sneezy: [
    { q: q('snow', '喷嚏精，你窗边堆着干草，不打喷嚏吗？'), a: q('sneezy', '阿——嚏！……抱歉，窗户我得开着，不然更糟。'), f: q('sneezy', '干草？我对花粉一点反应也没有。') },
    { q: q('snow', '床头那叠手帕是谁的？'), a: q('sneezy', '是、是我的……阿嚏！……一天要用好几条。'), f: q('sneezy', '手帕？我用不着那种东西。') },
  ],
  dopey: [
    { q: q('snow', '糊涂蛋，你的镐怎么断了？'), a: q('dopey', '咿呀……咿咿，呀？'), f: q('dopey', '镐断了，我明天再修。') },
    { q: q('snow', '地上那些小石子是你摆的吗？'), a: q('dopey', '咿呀！咿——咿！'), f: q('dopey', '是、是我摆的……大概吧。') },
  ],
};
const RETURN_LINES = [
  n('门响了。七个矮人提着矿灯回来了。'),
  n('他们围坐在长桌旁，像每一个傍晚一样。'),
  n('只是白雪公主知道——其中一个人，不是真的。'),
];

// ───────────────────────── 关卡 ─────────────────────────
export function createLevel3(app, ctx) {
  setup();
  buildProps();
  const wallRows = buildRows(false), solidRows = buildRows(true);
  const grid = createGrid(solidRows, T, { solidChars: '#o' });
  const parsed = parseGrid(wallRows, {});

  const hero = createSnow();
  const impostor = DWARF_IDS[Math.floor(Math.random() * DWARF_IDS.length)];
  const dwarfs = {};
  for (const id of DWARF_IDS) {
    const d = createDwarf(id), s = SEATS[id];
    d.step(0, s.x, s.y, 0, 0);
    d.face(s.face);
    d.s.fixed = { legs: 'sit', seat: 6 };
    d.s.aim = { x: HEARTH.x, y: HEARTH.y };
    dwarfs[id] = d;
  }

  const life = createLife({ view: [app.width, app.height], seed: 31 });
  const hearth = life.add(createLamp({
    x: HEARTH.x, y: HEARTH.y, color: 0xffb36b, radius: 104, intensity: 1.4, model: 'flame',
    important: true, name: 'hearth', flame: false,
  }));

  const ST_FLAME = makeStyle({ z: zOf(103) - 1 / 255, occ: 0, emis: 220, emisGI: 0, outline: null, shade: 'flat' });

  let phase = 'clean', busy = false, t = 0, asked = 0, roomsDone = 0;
  const askedSet = new Set();
  const points = [];
  for (const r of ROOMS) {
    r.filed = false;
    for (const p of r.points) { p.room = r; p.done = false; points.push(p); }
  }
  const dwarfEntries = [];

  const stage = createStage(app, ctx, {
    grid, hero, palette: 'cabin', speed: 62, start: { x: 432, y: 44 },
    hud: { objective: '打扫七间卧室（0/7）' },
    env: {
      ambient: { near: FILL, far: [0.11, 0.115, 0.14] },
      sun: { intensity: 0 },
      gi: { sky: [0, 0, 0], emissiveGain: 0.9 },
      dark: 0.4, darkFar: 0, darkAmbient: 0.6,
      lights: { wobble: 0.25, soak: 40, shadow: 2, normal: 0.5 },
      bloom: { threshold: 0.9, intensity: 1.4, radius: 8, halo: 0, glow: { gain: 1.6, radius: 8, window: 10 } },
      toe: [0.006, 0.005, 0.004, 5], actorLight: [0.12, 0.11, 0.1],
      litClamp: 0.65, emissiveGain: 0.5, warmCap: { clamp: 0.45, knee: 0.6, ratio: [1.15, 1.6] },
      grade: { saturation: 1, dither: 0, ditherFar: 0 },
    },
    bake(a) {
      return bakeScene({
        seed: 31, view: [app.width, app.height], grid: parsed,
        layers: [{ name: 'play', z: Z.SURFACE, parallax: 1, finish: true }],
        stages: [
          { name: 'floor', paint(c) {
            const Sf = c.surface, P = c.layers.play, seed = c.seed;
            const boards = createPlanks({ width: 9, length: 92, jitter: 0.5, seed });
            const zb = Math.round(Z.SURFACE * 255);
            for (let y = 0; y < Sf.h; y++) for (let x = 0; x < Sf.w; x++) {
              const i = y * Sf.w + x;
              if (Sf.solid[i]) continue;
              const b = boards.at(x, y);
              blockNormal(b, seed, { tilt: 0.4 });
              P.brush({ z: Z.SURFACE, occ: 0, nx: BLOCK_N.nx, ny: -0.72 });
              P.zb = zb + (b.joint ? 2 : 0);
              P.put(x, y, b.joint ? R(FLOOR, 3) : R(FLOOR, 4 + textureStep(x, y, seed, { block: b, mid: 0, small: 0.02 })));
            }
            // 炉前的石板
            P.brush({ z: Z.SURFACE, occ: 0, nx: 0, ny: -0.72 });
            for (let j = 0; j < 6; j++) for (let i = 0; i < 56; i++) {
              const joint = j === 0 || j === 5 || i % 14 === 0;
              P.put(228 + i, 104 + j, R(STONE, joint ? 2 : 4 + textureStep(i, j, 5, { mid: 0, small: 0.03 })));
            }
            // 地毯：长桌下一张大毯，卧室里各一张主人颜色的
            rug(P, 186, 136, 140, 56, RIBBON_RED, 7, true);
            for (const r of ROOMS) rug(P, r.rug[0], r.rug[1], r.rug[2], r.rug[3], r.hat, r.rug[0], false);
            rug(P, 416, 20, 30, 16, LINEN, 3, false);
            P.brush({ nx: 0, ny: 0, z: Z.SURFACE, occ: 255 });
          } },
          { name: 'walls', paint(c) {
            const Sf = c.surface, P = c.layers.play, seed = c.seed + 1;
            const zb = Math.round(Z.SURFACE * 255);
            const logs = createPlanks({ width: 5, length: 60, jitter: 0.3, seed });
            for (let y = 0; y < Sf.h; y++) for (let x = 0; x < Sf.w; x++) {
              const i = y * Sf.w + x;
              if (!Sf.solid[i]) continue;
              const ty = y - WH;
              if (ty < BACK || y < BACK) continue;             // 北墙立面交给 backwall
              if (Sf.dn[i] === 1 && y < SOUTH) {
                P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: 0 });
                P.zb = zb - 6;
                for (let k = 0; k < WH; k++) P.put(x, y - k, R(WALL, 3 + textureStep(x, y - k, seed, { block: logs.at(x, y), mid: 0, small: 0.02 })));
              }
              P.brush({ z: Z.PROP, occ: 255, nx: 0, ny: -0.72 });
              P.zb = zb - 12;
              P.put(x, ty, R(WALL, 5 + textureStep(x, ty, seed, { block: logs.at(x, ty), mid: 0, small: 0.02 })));
            }
            P.brush({ nx: 0, ny: 0, z: Z.SURFACE, occ: 255 });
          } },
          { name: 'backwall', paint(c) {
            const P = c.layers.play, seed = c.seed + 2;
            P.brush({ z: 100 / 255, occ: 0, nx: 0, ny: 0 });
            for (let y = 0; y < BACK; y++) for (let x = 0; x < WW; x++) {
              const course = y % 5;
              const st = course === 4 ? 1 : course === 0 ? 4 : course === 3 ? 2 : 3 + textureStep(x, y, seed, { mid: 0, small: 0.02, course: 5, run: 30 });
              P.put(x, y, R(WALL, st));
            }
            for (let x = 0; x < WW; x++) P.put(x, BACK - 1, R(WALL, 1));
            // 门框下的踢脚
            P.brush({ z: 99 / 255, occ: 0, nx: 0, ny: 0 });
            for (const w of WINDOWS) windowPane(P, w[0], w[1], w[2], w[3]);
            // 门口：正门 + 衣帽钩（七顶帽子）+ 门垫
            door(P, 424, 2, 16, 14);
            for (let k = 0; k < 7; k++) {
              const hx = 382 + k * 6, hat = ROOMS[k].hat;
              P.rect(hx, 5, 1, 2, R(WALL, 1));
              P.rect(hx - 1, 7, 3, 4, R(hat, 3));
              P.rect(hx - 1, 10, 3, 1, R(hat, 2));
              P.rect(hx, 11, 1, 2, R(hat, 1));
            }
            P.rect(378, 4, 44, 1, R(WALL, 5));
            // 万事通屋里的放大镜、爱生气屋里的弩、开心果屋里的提琴（挂在墙上）
            P.rect(96, 4, 5, 5, R(STEEL, 3)); P.rect(97, 5, 3, 3, R(GLASS, 3)); P.rect(98, 9, 1, 4, R(WOOD_SHAFT, 1));
            P.rect(224, 4, 12, 2, R(WOOD_SHAFT, 2)); P.rect(228, 2, 4, 8, R(STEEL, 3)); P.rect(229, 6, 2, 6, R(WOOD_SHAFT, 2));
            P.rect(342, 3, 5, 10, R(WOOD_SHAFT, 3)); P.rect(343, 1, 3, 3, R(WOOD_SHAFT, 2)); P.rect(343, 7, 3, 2, R(SOOT, 1));
            // 厨房与餐厅墙上的挂件：草药束、搁板
            for (let k = 0; k < 6; k++) {
              const hx = 186 + k * 7;
              P.rect(hx, 86, 1, 2, R(WALL, 1));
              P.rect(hx - 1, 88, 3, 5, R(HERB, 2 + (k % 3)));
              P.rect(hx - 1, 92, 3, 2, R(HERB, 1));
            }
            P.rect(322, 92, 94, 1, R(WALL, 5));
            for (let k = 0; k < 9; k++) {
              const hx = 326 + k * 10, r = k % 3 === 0 ? CLAY : k % 3 === 1 ? LINEN : HERB;
              P.rect(hx, 86, 6, 6, R(r, 3)); P.rect(hx, 86, 6, 1, R(r, 2));
            }
            P.brush({ nx: 0, ny: 0, z: Z.SURFACE, occ: 255, emis: 0 });
          } },
          { name: 'props', paint(c) {
            const P = c.layers.play;
            for (const p of PROPS) p.paint(P);
            for (const p of points) P.blit(patchSprite(p, p.room.hat, false), p.patch.x, p.patch.y);
            P.brush({ nx: 0, ny: 0, z: Z.SURFACE, occ: 255, emis: 0 });
          } },
          { name: 'lights', paint(c) {
            for (const r of ROOMS) c.addLight({ x: r.light[0], y: r.light[1], color: COOL, intensity: 1.3, radius: 72, kind: 'point', soft: true, aspect: 0.5, gi: 0.25, name: 'win-' + r.id });
            c.addLight({ x: 356, y: 128, color: COOL, intensity: 1.1, radius: 64, kind: 'point', soft: true, aspect: 0.5, gi: 0.2, name: 'win-hall' });
          } },
          { name: 'contact', paint(c) { bakeOcclusion(c.layers.play, { reach: 3 }); } },
        ],
      });
    },
    onEnter(a, st) {
      st.addDrawable({ y: () => hero.s.y, draw: (r) => hero.draw(r, zOf(hero.s.y)) });
      for (const id of DWARF_IDS) {
        const d = dwarfs[id];
        dwarfEntries.push(st.addDrawable({ y: () => d.s.y, draw: (r) => d.draw(r, zOf(d.s.y)) }));
        dwarfEntries[dwarfEntries.length - 1].on = false;
      }
      ctx.music('l3');
      ctx.ambience('fire', 0.45);
      ctx.hint('方向键移动 · <b>E</b> 互动 · <b>N</b> 翻看笔记', 9);
    },
    onUpdate(dt, a, st) {
      t += dt;
      life.update(dt, st.cam);
      // 主角的形体明暗朝向最近的光源（炉火或最近的窗）
      let lx = HEARTH.x, ly = HEARTH.y, bd = Math.hypot(st.heroX - HEARTH.x, st.heroY - HEARTH.y);
      for (const r of ROOMS) { const d = Math.hypot(st.heroX - r.light[0], st.heroY - r.light[1]); if (d < bd) { bd = d; lx = r.light[0]; ly = r.light[1]; } }
      hero.s.aim = { x: lx, y: ly };
      if (busy) { ctx.prompt(null); return; }
      const press = a.input.pressed('interact');
      if (phase === 'clean') {
        const p = nearestOf(points.filter((q2) => !q2.done), st.heroX, st.heroY, 18);
        ctx.prompt(p ? p.label : null, 'E');
        if (p && press) {
          busy = true; p.done = true;
          tidyPoint(p);
          ctx.sfx('pickup');
          ctx.say(p.lines).then(() => { busy = false; afterPoint(p, st); });
        }
      } else {
        const spots = DWARF_IDS.map((id) => ({ id, x: SEATS[id].x, y: SEATS[id].y, kind: 'dwarf' }));
        spots.push({ id: null, x: ACCUSE.x, y: ACCUSE.y, kind: 'accuse' });
        const s = nearestOf(spots, st.heroX, st.heroY, 17);
        if (!s) ctx.prompt(null);
        else if (s.kind === 'accuse') ctx.prompt('指认冒牌货', 'E');
        else ctx.prompt(askedSet.has(s.id) ? `再问${CAST[s.id].name}` : `问${CAST[s.id].name}话`, 'E');
        if (s && press) {
          busy = true;
          if (s.kind === 'accuse') {
            ctx.say([q('snow', '七个人里，有一个不是真的。是谁？')], {
              choices: DWARF_IDS.map((id) => ({ label: CAST[id].name, value: id })),
            }).then((pick) => {
              busy = false;
              if (!pick) return;
              if (pick === impostor) { ctx.audio.chime('good'); ctx.complete({ impostor }); }
              else ctx.fail('指认错了，真正的同伴还关在暗处');
            });
          } else {
            const d = dwarfs[s.id], ex = ASK[s.id][askedSet.has(s.id) ? 1 : 0], fake = s.id === impostor;
            d.faceToward(st.heroX, st.heroY);
            ctx.say([ex.q, fake ? ex.f : ex.a]).then(() => {
              busy = false;
              d.face(SEATS[s.id].face);
              if (!askedSet.has(s.id)) {
                askedSet.add(s.id); asked++;
                if (phase === 'ask' && asked >= 3) { phase = 'accuse'; ctx.objective('可以指认了：走到长桌前按 E'); }
                else if (phase === 'ask') ctx.objective(`挨个问话（${asked}/7），对照笔记找出破绽`);
              }
            });
          }
        }
      }
    },
    onRender(r, st) {
      life.lights(r);
      // 炉火：只有火尖在动（光是稳定的）
      const f = Math.floor(t * 9) % 3;
      r.batch.style(ST_FLAME);
      r.batch.rect(253 + (f === 0 ? 1 : f === 1 ? -1 : 0), 81, 2, 2, FIRE[2]);
      r.batch.rect(260 - (f === 2 ? 1 : 0), 83, 2, 2, FIRE[1]);
      r.batch.rect(247, 85 + (f === 1 ? 1 : 0), 2, 2, FIRE[1]);
      // 火星
      r.fx.style({ z: zOf(103) - 1 / 255, lit: false, blend: 'alpha' });
      for (let k = 0; k < 6; k++) {
        const ph = (t * 0.55 + k * 0.37) % 1;
        r.fx.pixel(HEARTH.x - 7 + ((k * 5) % 14) + Math.sin(t * 2 + k) * 2, 96 - ph * 15, 0xffc070, (1 - ph) * 0.85);
      }
      // 窗光里的浮尘
      r.fx.style({ z: 104 / 255, lit: false, blend: 'alpha' });
      for (const [i, rm] of ROOMS.entries()) {
        for (let k = 0; k < 4; k++) {
          const ph = t * 0.25 + i * 1.7 + k * 2.1;
          r.fx.pixel(rm.light[0] + Math.sin(ph) * 22, rm.light[1] + Math.cos(ph * 0.8) * 12, 0xd8ecff, 0.22 + 0.16 * Math.sin(ph * 3));
        }
      }
      // 可交互的标记
      r.fx.style({ z: 100 / 255, lit: false, blend: 'alpha', gain: 1.2 });
      const bob = Math.round(Math.sin(t * 3) * 1.2);
      if (phase === 'clean') {
        for (const p of points) if (!p.done) r.fx.star(p.x, p.y - 9 + bob, 3, 0xffe08a, 0.95, 1);
      } else {
        for (const id of DWARF_IDS) if (!askedSet.has(id)) r.fx.star(SEATS[id].x, SEATS[id].y - 26 + bob, 3, 0xffe08a, 0.9, 1);
        r.fx.star(ACCUSE.x, ACCUSE.y - 12 + bob, 3, 0xff9a70, 0.9, 1);
      }
    },
  });

  /** 整理完一处：把「整洁」补丁盖到烘焙层上 */
  function tidyPoint(p) {
    const P = stage.baked && stage.baked.buffers && stage.baked.buffers.play;
    if (!P) return;
    const q = p.patch;
    P.blit(patchSprite(p, p.room.hat, true), q.x, q.y);
    app.renderer.updateLayerRect('play', q.x, q.y, q.w, q.h);
  }

  /** 一间卧室整理完：发线索；七间都完成：矮人们回来 */
  function afterPoint(p, st) {
    const room = p.room;
    if (room.points.every((q2) => q2.done) && !room.filed) {
      room.filed = true; roomsDone++;
      ctx.clue(room.clue);
      ctx.audio.chime('clue');
      ctx.objective(roomsDone < 7 ? `打扫七间卧室（${roomsDone}/7）` : '打扫七间卧室（7/7）');
      if (roomsDone >= 7) {
        busy = true;
        ctx.sfx('door');
        ctx.say(RETURN_LINES).then(() => {
          busy = false; phase = 'ask';
          for (const e of dwarfEntries) e.on = true;
          ctx.music('l3b');
          ctx.objective('矮人们回来了。挨个问话（0/7），对照笔记找出破绽');
        });
      }
    }
  }

  const scene = stage.scene, inspect = scene.inspect;
  scene.inspect = () => ({
    ...inspect(), phase, impostor, order: DWARF_IDS, roomsDone, asked, points: points.map((p) => ({ x: p.x, y: p.y, done: p.done })),
    seats: SEATS, accuse: ACCUSE, hearth: HEARTH,
  });
  /** 截图 / 自测用的捷径（不属于玩法） */
  scene.dev = {
    teleport: (x, y) => stage.place(x, y),
    toAsk() {
      for (const r of ROOMS) { r.filed = true; for (const p of r.points) p.done = true; ctx.clue(r.clue); }
      roomsDone = 7; phase = 'ask';
      for (const e of dwarfEntries) e.on = true;
      ctx.music('l3b');
      ctx.objective('矮人们回来了。挨个问话（0/7），对照笔记找出破绽');
    },
  };
  return scene;
}

// ───────────────────────── 小工具 ─────────────────────────
function nearestOf(items, x, y, reach) {
  let best = null, bd = reach;
  for (const it of items) { const d = Math.hypot(it.x - x, it.y - y); if (d < bd) { bd = d; best = it; } }
  return best;
}

/** 地毯：深色边框 + 内框 + 菱形织纹（big = 长桌下那张大毯，用更沉的红） */
function rug(P, x, y, w, h, ramp, seed, big) {
  P.brush({ z: Z.SURFACE, occ: 0, nx: 0, ny: -0.72 });
  const lo = big ? 1 : 2, hi = big ? 2 : 3;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const edge = i === 0 || j === 0 || i === w - 1 || j === h - 1;
    const inner = i === 2 || j === 2 || i === w - 3 || j === h - 3;
    const dia = ((i + j + seed) % 8 === 0) || ((i - j + 400 + seed) % 8 === 0);
    const st = edge ? 0 : inner ? hi : dia ? hi - 1 : lo;
    P.put(x + i, y + j, R(ramp, st));
  }
}

/** 窗：木框 + 十字窗棂 + 发光的冷色玻璃 */
function windowPane(P, x, y, w, h) {
  P.brush({ z: 99 / 255, occ: 0, emis: 0, nx: 0, ny: 0 });
  P.rect(x - 1, y - 1, w + 2, h + 2, R(WALL, 5));
  P.rect(x - 1, y + h, w + 2, 1, R(WALL, 6));
  P.brush({ z: 98 / 255, occ: emisGIOcc(150), emis: 150 });
  P.rect(x, y, w, h, R(GLASS, 2));
  P.rect(x, y, w, 2, R(GLASS, 3));
  P.brush({ occ: 0, emis: 0 });
  P.rect(x + (w >> 1), y, 1, h, R(WALL, 4));
  P.rect(x, y + (h >> 1), w, 1, R(WALL, 4));
}

/** 正门：门框 + 门板 + 小窗 + 门闩 */
function door(P, x, y, w, h) {
  P.brush({ z: 99 / 255, occ: 0, emis: 0, nx: 0, ny: 0 });
  P.rect(x - 2, y - 1, w + 4, h + 1, R(WALL, 5));
  P.rect(x, y, w, h, R(WALL, 3));
  for (let k = 3; k < w; k += 5) P.rect(x + k, y, 1, h, R(WALL, 2));
  P.rect(x, y, w, 1, R(WALL, 4));
  P.brush({ occ: emisGIOcc(150), emis: 170 });
  P.rect(x + 5, y + 2, 6, 4, R(GLASS, 3));
  P.brush({ occ: 0, emis: 0 });
  P.rect(x + w - 4, y + (h >> 1), 2, 2, R(STEEL, 3));
}
