// src/game/levels/level5-palette.js — 第五关的色阶与调色板（无 DOM，可在 Node 里数预算）：
//   node -e "import('./engine/gfx/palette.js').then(async (p) => { const m = await import('./src/game/levels/level5-palette.js'); console.log(p.paletteBudget(m.SPEC).message); })"
// 五片区域五种色调：营地暖橙、腐化林地暗紫 + 毒绿、水晶洞青蓝、迷雾沼泽灰绿、光之祭坛白金。
import { rampFrom, mixRamps, hexToLinear, buildPalette, registerPalette } from '../../../engine/pixelcore.js';
import { charRamps, GOLD, LEATHER, STEEL, WOOD_SHAFT } from '../chars/palette.js';
import { sideRamps } from '../kit/sidecast.js';

// ── 环境色阶（固有色 = 未受光的中间调，明暗交给引擎） ──────────────────────────────
export const MOSS = rampFrom([0x0b130d, 0x1b2a1a, 0x304428, 0x48603a, 0x668050, 0x869c68], 6);     // 林地
export const DIRT = rampFrom([0x15100b, 0x32251a, 0x523e29, 0x745d3d, 0x967c57], 5);              // 小路 / 营地
export const ROT = rampFrom([0x0f0a13, 0x251533, 0x3f254e, 0x5b3a64, 0x7b587e], 5);               // 腐化林地
export const CAVE = rampFrom([0x090d13, 0x17212d, 0x293949, 0x43576b, 0x657b8f, 0x8da3b3], 6);    // 水晶洞
export const MUD = rampFrom([0x0d110f, 0x1d2921, 0x324339, 0x4b5f51, 0x6b7f6f], 5);               // 迷雾沼泽
export const SHRINE = rampFrom([0x29292d, 0x4d4b4f, 0x79756b, 0xa7a18f, 0xd3cbb3, 0xf3ebd7], 6);  // 光之祭坛
export const LEAF = rampFrom([0x07110b, 0x132917, 0x234227, 0x395f33, 0x597f45, 0x7f9f5b], 6);      // 树冠
export const BARK = rampFrom([0x130d09, 0x2d1f17, 0x493525, 0x694d35, 0x8b6949], 5);              // 树干 / 树洞
export const CRYSTAL = rampFrom([0x0b283a, 0x1b5876, 0x3a98b6, 0x7ad6e6, 0xcff7fb], 5);           // 水晶
export const WATER = rampFrom([0x07131a, 0x0f282e, 0x1b4246, 0x2b5e5e], 4);                       // 沼泽水
export const FIRE = rampFrom([0x8a4a1a, 0xf0a040, 0xfff0c0], 4);                                  // 篝火
export const LIGHT = rampFrom([0x6a5a20, 0xc8a840, 0xf8e080, 0xfffce0], 4);                       // 光之碎片 / 圣光
export const SHADE = rampFrom([0x06050a, 0x120e1c, 0x221a34, 0x3a2c52, 0x5a4878], 5);             // 暗影生物
export const POISON = rampFrom([0x0a2a14, 0x1c6a2c, 0x3cb04c, 0x8cf07c], 4);                      // 毒雾 / 毒菇

// ── 灯光颜色（线性，full strength） ────────────────────────────────────────────────
export const SUN_AT = [1.9, 1.5, 0.86];                       // 黄昏的斜阳
export const LANTERN_AT = [1.25, 0.88, 0.5];                   // 提灯
export const CRYSTAL_AT = hexToLinear(0x7ad6e6).map((c) => c * 0.9);
export const SHRINE_AT = [1.1, 0.94, 0.6];
export const POISON_AT = hexToLinear(0x7affa0).map((c) => c * 0.7);
const FILL = [0.06, 0.09, 0.07];

export const SPEC = {
  ramps: [
    MOSS, DIRT, ROT, CAVE, MUD, SHRINE, LEAF, BARK, CRYSTAL, WATER, FIRE, LIGHT, POISON,
    ...charRamps('dwarfs'),
    ...sideRamps(),                                       // 横版战斗 kit 的角色色阶（光刃 / 影崽 / 仆从 / 荆棘兽 …）
    GOLD, LEATHER, STEEL, WOOD_SHAFT,                      // 提灯、腰带、镐头（charRamps('dwarfs') 里没有）
    ...mixRamps([MOSS.slice(1, 5)], [SUN_AT, LANTERN_AT], { fill: FILL, steps: 5, from: 0, to: 1, litClamp: 0.7 }),
    ...mixRamps([DIRT.slice(1, 4)], [LANTERN_AT], { fill: FILL, steps: 4, from: 0, to: 1, litClamp: 0.7 }),
    ...mixRamps([CAVE.slice(1, 5)], [CRYSTAL_AT], { fill: [0.04, 0.05, 0.07], steps: 5, from: 0, to: 1, litClamp: 0.6 }),
    ...mixRamps([SHRINE.slice(2, 6)], [SHRINE_AT], { fill: FILL, steps: 5, from: 0, to: 1, litClamp: 0.8 }),
    ...mixRamps([ROT.slice(1, 4)], [POISON_AT], { fill: [0.05, 0.04, 0.07], steps: 4, from: 0, to: 1, litClamp: 0.6 }),
  ],
  names: ['moss', 'dirt', 'rot', 'cave', 'mud', 'shrine', 'leaf', 'bark', 'crystal', 'water', 'fire', 'light', 'poison',
    'dwarfs', 'side', 'gold', 'leather', 'steel', 'shaft'],
  colors: [0x0b0a10, 0xff5040, 0xffe9a8, 0x9cf0a0],
};

let ready = false;
/** Register the level's palette once. */
export function setupLevel5Palette() {
  if (ready) return;
  registerPalette('l5', buildPalette(SPEC));
  ready = true;
}
