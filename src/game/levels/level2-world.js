// src/game/levels/level2-world.js — 第二关「黑森林奔逃」的世界：地形与障碍布局、调色板、夜林的光、分层烘焙。
// 横版卷轴：480×270 的画面在一张 9760×304 的场景里向右卷。三段地形（枯木林 / 荆棘谷 / 溪流断桥）+ 终点空地木屋。
import {
  bakeScene, parseGrid, gridBuilder, TILE, Z, PARALLAX, rampFrom, rampAt, buildPalette, registerPalette, hexToLinear,
  litRamp, veilTones, makeRng, hash2, valueNoise, emisGIOcc, shapeNormals, textureStep, treeTrunk, bladeFan,
  Plate, ridgeline, scallopLine, skyGradient, starField, discBody, cloudField, bakeRim, buildWall, buildRoof,
} from '../../../engine/pixelcore.js';
import { charRamps } from '../chars/index.js';

// ───────────────────────────── 尺寸 ─────────────────────────────
export const TILE_PX = 8, COLS = 1220, ROWS = 38;
export const W = COLS * TILE_PX, H = ROWS * TILE_PX;          // 9760 × 304
export const VIEW_W = 480, VIEW_H = 270;
export const GY = 232;            // 林地地面（第 29 行）
export const GY2 = 248;           // 荆棘谷的谷底
export const PIT_Y = 272;         // 坑底
export const WATER_Y = 250;       // 溪水水面
export const START_X = 56;
export const GOAL_X = 9196;       // 木屋门口
export const FOE_STOP_X = 8930;   // 杀手停下的地方（空地边缘）

export const SEGS = [
  { id: 1, name: '枯木林', x0: 300, x1: 2900 },
  { id: 2, name: '荆棘谷', x0: 3250, x1: 6000 },
  { id: 3, name: '溪流断桥', x0: 6350, x1: 8800 },
];
export const BREATHS = [[2900, 3250], [6000, 6350]];
export const VALLEY = [3280, 5904];       // 谷地（含两端的斜坡）
export const STREAM = [6560, 8560];       // 溪流（桥面在 GY，水面在 WATER_Y）
export const CLEARING = [8900, 9760];     // 林间空地

/** 速度倍率：1.0 → 1.35，全程逐渐加快。 */
export const multAt = (x) => 1 + 0.35 * Math.min(1, Math.max(0, (x - 300) / 8600));
export const BASE_SPEED = 100;

// ───────────────────────────── 调色板 ─────────────────────────────
const SKYT = rampFrom([0x050a14, 0x091420, 0x0e2030, 0x152e40, 0x1e4050, 0x2a5460, 0x3a6a70], 8);   // 夜空：顶 → 地平线
const CLOUD = rampFrom([0x142230, 0x22364a, 0x365064, 0x56768a], 4);
const STAR = [0x5a7088, 0x9ab0c8, 0xe8f4ff];
const MOON = rampFrom([0x8a9aa8, 0xc0ccd2, 0xe6e8de, 0xf8f8ec], 5);
const FAR = rampFrom([0x0c1c26, 0x132a36, 0x1a3844, 0x244858], 4);          // 远山
const MIDT = rampFrom([0x09141c, 0x0f2029, 0x162e38, 0x1f3e48], 4);         // 远树
const NEART = rampFrom([0x070e12, 0x0c181e, 0x12232a, 0x1a3038, 0x24404a], 5);   // 中景树干
const BARK = rampFrom([0x0a0e10, 0x17232a, 0x25363c, 0x395052, 0x546c6a, 0x7a9288], 6);   // 近处树干
const EARTH = rampFrom([0x0a0c0e, 0x151b1e, 0x20292b, 0x2e393a, 0x3f4b48, 0x556058], 7);
const MOSS = rampFrom([0x12201c, 0x1c3226, 0x2a4632, 0x3e5e3c, 0x5a7a4a, 0x7c9a5c], 6);
const LEAF = rampFrom([0x0c1a14, 0x172e22, 0x26482e, 0x3a6236, 0x587e42, 0x7ea056], 6);
const THORN = rampFrom([0x0e0c10, 0x1c181e, 0x30282e, 0x4a3c3c, 0x6a5448, 0x8c7258], 6);
const VINE = rampFrom([0x0e1612, 0x1a2a1e, 0x2a402c, 0x425c38, 0x607a48, 0x869a5c], 6);
const WATER = rampFrom([0x07101a, 0x0e1e2c, 0x18303e, 0x26485a, 0x3c6678, 0x5c8a98], 6);
const WOOD = rampFrom([0x14100e, 0x281e18, 0x403022, 0x5e462e, 0x82603c, 0xa88450], 6);
const CABIN = rampFrom([0x1a1410, 0x32241a, 0x503a26, 0x745636, 0x9a7648, 0xc09a62], 6);
const ROOF = rampFrom([0x0e1216, 0x1a2228, 0x2a363e, 0x3e4c54, 0x56646c], 5);
const LAMP = rampFrom([0x8a4a1a, 0xf0a040, 0xfff0c0], 4);
const FLY = [0x9a8a2a, 0xe8d060, 0xfff8c0];
const INKF = rampFrom([0x03050a, 0x070b12, 0x0c141c, 0x132028, 0x1c2e36], 5);   // 近景藤蔓
const MISTC = 0x6a9aa8;
// ── 可读性：三种"功能色"，背景一律不用 ──────────────────────────────────────────
const HAZJ = rampFrom([0x2a1404, 0x6a3408, 0xc86c14, 0xffac3c, 0xffe4a0], 5);   // 要跳的障碍：琥珀色顶边
const HAZS = rampFrom([0x26040e, 0x620c20, 0xb81c38, 0xff4c64, 0xffb4c0], 5);   // 要滑的障碍：绯红色底边
const RIM = rampFrom([0x3c5c68, 0x7aa4b4, 0xb8d8e4, 0xe8f8ff], 4);              // 能站的地面的月光边
const INKC = 0x04060a;                                                          // 障碍的墨色描边

const MOON_KEY = [0.5, 0.68, 1.0];
const WARM = hexToLinear(0xffb36b);
const FLYW = hexToLinear(0xe8d060);
/** 暖光落在木屋墙上的那几级（窗边、门边用） */
const CABW = litRamp(CABIN.slice(1, 5), WARM, { fill: [0.05, 0.07, 0.08], steps: 6, from: 0.2, to: 1 });

let ready = false;
function setup() {
  if (ready) return;
  const RAMPS = [SKYT, CLOUD, STAR, MOON, FAR, MIDT, NEART, BARK, EARTH, MOSS, LEAF, THORN, VINE, WATER, WOOD, CABIN, ROOF,
    LAMP, FLY, INKF, HAZJ, HAZS, RIM, ...charRamps('snow', 'assassin', 'wolf'),
    // 月光下的大面积材质（地面 / 苔面 / 树干）——冷白主光把固有色抬起来的那几级
    // （litRamp 返回的是"一条色阶"，不是色阶数组：不能展开）
    litRamp(EARTH.slice(2, 6), MOON_KEY, { fill: [0.05, 0.08, 0.09], steps: 6, from: 0.2, to: 0.9 }),
    litRamp(MOSS.slice(2, 6), MOON_KEY, { fill: [0.05, 0.08, 0.09], steps: 6, from: 0.2, to: 0.9 }),
    litRamp(BARK.slice(1, 5), MOON_KEY, { fill: [0.05, 0.08, 0.09], steps: 5, from: 0.2, to: 0.9 }),
    // 暖光（门口的马灯、萤火）落在地面 / 苔面 / 木屋 / 树干上的颜色
    litRamp(EARTH.slice(1, 5), WARM, { fill: [0.05, 0.07, 0.08], steps: 6, from: 0.15, to: 0.9 }),
    litRamp(MOSS.slice(1, 5), WARM, { fill: [0.05, 0.07, 0.08], steps: 6, from: 0.15, to: 0.9 }),
    CABW,
    litRamp(BARK.slice(1, 4), WARM, { fill: [0.05, 0.07, 0.08], steps: 5, from: 0.2, to: 0.9 }),
    litRamp(MOSS.slice(2, 5), FLYW, { fill: [0.05, 0.07, 0.08], steps: 5, from: 0.2, to: 0.9 }),
  ];
  registerPalette('forest', buildPalette({
    ramps: RAMPS,
    // 雾：半透明体积落在暗色林子上的那几级（单独的颜色，不是色阶）；以及每个角色的描边墨色
    colors: [0x0b0a10, INKC, ...veilTones([EARTH[1], BARK[1], MIDT[1], NEART[2]], MISTC, [0.16, 0.34], 'mix')],
  }));
  ready = true;
}

// ───────────────────────────── 光 ─────────────────────────────
export const ENV = {
  palette: 'forest',
  sky: { top: hexToLinear(0x050a14), bottom: hexToLinear(0x2a5460) },
  sun: { dir: [0.42, 0.9], color: MOON_KEY, intensity: 0.62, wrap: 0.7, face: 0.5, cast: { floor: 0.25, floorFar: 0.5 } },
  ambient: { near: [0.05, 0.08, 0.09], far: [0.09, 0.15, 0.17], form: 0.5 },
  gi: { sky: [0.035, 0.06, 0.07], skyBelow: 0.2, emissiveGain: 2.2 },
  fog: { near: hexToLinear(0x16303a), far: hexToLinear(0x2c5560), start: 0.52, density: 1.25, form: 0.5 },
  shafts: { mode: 'parallel', dir: [0.42, 0.9], color: [0.55, 0.78, 1], intensity: 0.22, levels: 3, streak: { contrast: 0.22 }, sky: 0.08, farGain: 0.9 },
  rim: { plane: true, width: 2, minThick: 6, gain: 0.9 },
  dark: 0.35, darkFar: 0.1, darkAmbient: 0.65,
  lights: { wobble: 0.12, dither: 0.02, normal: 0.5, soak: 40, shadow: 5, shadowMin: 0.35, penumbra: 0.2 },
  bloom: { threshold: 0.95, intensity: 1.25, radius: 6, halo: 0.06, emissive: 0.3, glow: { gain: 1.5, radius: 6 } },
  toe: [0.005, 0.007, 0.009, 5], toeAlbedo: [0.3, 0.014, 0], actorLight: [0.1, 0.13, 0.16],
  litClamp: 0.78, emissiveGain: 0.55, grade: { dither: 0.02, ditherFar: 0 },
};

// ───────────────────────────── 布局 ─────────────────────────────
/**
 * 地形与障碍。top[x] = 这一列的地面顶（-1 = 悬空：溪流上方）；deck[x] = 桥板。
 * 障碍的 hx0..hy1 是判定框（世界 px），kind 决定该跳还是该滑。
 */
function buildLayout() {
  const rng = makeRng(77031);
  const top = new Int16Array(W).fill(GY);
  const deck = new Uint8Array(W);
  // 荆棘谷：两端 45° 的斜坡
  for (let x = VALLEY[0]; x < VALLEY[0] + 16; x++) top[x] = GY + (x - VALLEY[0] + 1);
  for (let x = VALLEY[0] + 16; x < VALLEY[1] - 16; x++) top[x] = GY2;
  for (let x = VALLEY[1] - 16; x < VALLEY[1]; x++) top[x] = GY2 - (x - (VALLEY[1] - 16) + 1);
  // 溪流：桥面下的水
  for (let x = STREAM[0]; x < STREAM[1]; x++) { top[x] = -1; deck[x] = 1; }

  const obs = [];
  const flies = [];
  const logs = [];
  const gyAt = (x) => (deck[x] ? GY : top[x]);
  /** 加一个障碍；返回它的中心 x */
  const add = (kind, x, o = {}) => {
    const gy = gyAt(Math.round(x)) >= 0 ? gyAt(Math.round(x)) : GY;
    const e = { kind, x: Math.round(x), gy, seed: (rng() * 1e6) | 0, passed: false, hit: false, ...o };
    if (kind === 'log') { e.w = 17; e.h = 11; e.hx0 = e.x - 6; e.hx1 = e.x + 6; e.hy0 = gy - 10; e.hy1 = gy; }
    else if (kind === 'root') { e.w = 18; e.h = 10; e.hx0 = e.x - 7; e.hx1 = e.x + 7; e.hy0 = gy - 9; e.hy1 = gy; }
    else if (kind === 'vine') { e.w = 14; e.h = 12; e.hx0 = e.x - 6; e.hx1 = e.x + 6; e.hy0 = gy - 12; e.hy1 = gy; }
    else if (kind === 'branch') { e.w = 16; e.h = 0; e.hx0 = e.x - 7; e.hx1 = e.x + 7; e.hy0 = gy - 70; e.hy1 = gy - 13; }
    else if (kind === 'thorn') { e.w = 20; e.h = 0; e.hx0 = e.x - 9; e.hx1 = e.x + 9; e.hy0 = gy - 52; e.hy1 = gy - 13; }
    else if (kind === 'pit') { e.x0 = e.x - 14; e.x1 = e.x + 14; e.hx0 = e.x1; e.hx1 = e.x1; e.hy0 = gy; e.hy1 = gy; }
    else if (kind === 'gap') { e.x0 = e.x - 20; e.x1 = e.x + 20; e.hx0 = e.x1; e.hx1 = e.x1; e.hy0 = gy; e.hy1 = gy; }
    else if (kind === 'loggap') {
      e.x0 = e.x - 38; e.x1 = e.x + 38; e.hx0 = e.x1; e.hx1 = e.x1; e.hy0 = gy; e.hy1 = gy;
      logs.push({ cx: e.x, w: 44, amp: 4, phase: rng.range(0, 6.28), x: e.x - 22, y: GY, vx: 0 });
    }
    obs.push(e);
    return e;
  };
  const carve = (x0, x1) => { for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) { if (deck[x]) deck[x] = 0; else top[x] = PIT_Y; } };

  // ① 枯木林：慢速单障碍（教学）
  {
    const P = ['log', 'pit', 'branch', 'root', 'log', 'pit', 'branch', 'log'];
    let x = 430, i = 0;
    while (x < 2850) {
      const k = P[i % P.length], e = add(k, x);
      if (k === 'pit') carve(e.x0, e.x1);
      x += BASE_SPEED * multAt(x) * 1.05 + 42 + rng.range(0, 18);
      i++;
    }
  }
  // ② 荆棘谷：低矮荆棘滑铲 / 悬垂藤蔓跳跃，交替出现
  {
    const P = ['thorn', 'vine', 'thorn', 'vine', 'root', 'thorn', 'vine', 'thorn', 'vine', 'thorn'];
    let x = 3420, i = 0;
    while (x < 5950) {
      add(P[i % P.length], x);
      x += BASE_SPEED * multAt(x) * 0.8 + 36 + rng.range(0, 14);
      i++;
    }
  }
  // ③ 溪流断桥：缺口、浮木、缺口（浮木是给跳短了的人准备的落脚点；空中按住跳键可以滑翔过去）
  {
    const P = ['gap', 'loggap', 'gap', 'branch', 'gap', 'loggap', 'vine', 'gap', 'loggap', 'gap'];
    let x = 6610, i = 0;
    while (x < 8690) {
      const k = P[i % P.length], e = add(k, x);
      if (k === 'gap' || k === 'loggap') carve(e.x0, e.x1);
      x += BASE_SPEED * multAt(x) * 0.72 + 44 + rng.range(0, 14);
      i++;
    }
  }

  // 萤火（拾取物）：放在障碍之后，高度跟着"正确的动作"走
  for (let i = 0; i < obs.length; i++) {
    const e = obs[i], hole = e.kind === 'pit' || e.kind === 'gap' || e.kind === 'loggap';
    const n = hole ? 0.8 : 0.5;
    if (!rng.chance(n)) continue;
    const high = e.kind === 'log' || e.kind === 'root' || e.kind === 'vine' || e.kind === 'pit' || e.kind === 'gap';
    const x = e.kind === 'pit' || e.kind === 'gap' ? e.x : e.kind === 'loggap' ? e.x - 26 : e.x + 22;
    const gy = gyAt(Math.round(x)) >= 0 ? gyAt(Math.round(x)) : GY;
    flies.push({ x: Math.round(x), y: gy - (high ? 40 : 6), taken: false, seed: i });
  }
  // 喘息段与空地上的萤火：白送的一点点喘息
  for (const [a, b] of BREATHS) for (let k = 0; k < 3; k++) flies.push({ x: Math.round(a + 60 + k * 90), y: GY - 20 - (k % 2) * 14, taken: false, seed: 900 + k });
  for (let k = 0; k < 3; k++) flies.push({ x: 8990 + k * 70, y: GY - 22 - (k % 2) * 12, taken: false, seed: 950 + k });

  const wolves = [1480, 3760, 4700, 5560, 7450].map((at, i) => ({ at, seed: i + 1, on: false, x: 0, y: 0, t: 0, vx: 0, phase: 0, done: false }));
  return { top, deck, obs, flies, logs, wolves, gyAt };
}

export const L = buildLayout();
/** 这一列能不能站人（地面或桥板），返回脚底 y 或 NaN */
export function walkY(x) {
  const ix = Math.round(x);
  if (ix < 0 || ix >= W) return NaN;
  return L.deck[ix] ? GY : L.top[ix] >= 0 ? L.top[ix] : NaN;
}
/** 往前找一块能站的地方（掉坑 / 落水后的落脚点） */
export function safeX(x) {
  for (let ix = Math.max(0, Math.round(x)); ix < W - 24; ix++) {
    const y = walkY(ix);
    if (y === y && walkY(ix + 8) === y && walkY(ix + 16) === y && walkY(ix + 23) === y) return ix + 2;
  }
  return Math.min(W - 40, Math.round(x) + 8);
}
export function segAt(x) { for (const s of SEGS) if (x >= s.x0 && x < s.x1) return s.id; return x >= CLEARING[0] ? 4 : 0; }
export function inBreath(x) { for (const [a, b] of BREATHS) if (x >= a && x < b) return true; return false; }

// ───────────────────────────── 碰撞网格 ─────────────────────────────
export function buildGrid() {
  const g = gridBuilder(COLS, ROWS, '.');
  for (let tx = 0; tx < COLS; tx++) {
    const x = tx * TILE_PX, t = L.top[x];
    if (t >= 0) g.rect('#', tx, t >> 3, tx, ROWS - 1);
    else if (L.deck[x]) g.rect('#', tx, GY >> 3, tx, GY >> 3);
  }
  // 两端的 45° 斜坡（像素精确的坡形瓦片）
  const d0 = VALLEY[0] >> 3, d1 = (VALLEY[1] - 16) >> 3;
  g.put('\\', d0, GY >> 3).put('\\', d0 + 1, (GY >> 3) + 1);
  g.put('/', d1, (GY >> 3) + 1).put('/', d1 + 1, GY >> 3);
  return parseGrid(g.rows(), { '\\': [TILE.SLOPE_L, 1], '/': [TILE.SLOPE_R, 1] });
}

// ───────────────────────────── 烘焙 ─────────────────────────────
const ZO = Z.FRONT + 0.01;          // 障碍：画在主角前面（滑铲时从它下面钻过去）
const MOON_X = 600, MOON_Y = 44;

const LAYERS = [
  { name: 'sky', z: Z.SKY, parallax: PARALLAX.SKY },
  { name: 'far', z: Z.BG3, parallax: PARALLAX.BG3 },
  { name: 'mid', z: Z.BG2, parallax: PARALLAX.BG2 },
  { name: 'near', z: Z.BG1, parallax: PARALLAX.BG1 },
  { name: 'play', z: Z.SURFACE, parallax: 1, finish: true },
  { name: 'front', z: 0.2, parallax: 1.1 },
];

function paintSky(c) {
  const S = c.layers.sky, seed = c.seed;
  skyGradient(S, 0, 0, S.w, S.h, SKYT, { seam: 4, warp: 5, glow: { x: MOON_X, y: MOON_Y, r: 170, ry: 100, steps: 2 }, seed });
  const P = new Plate(S.w, S.h);
  cloudField(P, { top: 16, bottom: 130, cover: 0.34, cell: [96, 16], tones: { shade: 1, body: 2, lit: 3, rim: 4 }, light: [0.5, -0.8], seed: seed + 3 });
  starField(S, 0, 0, S.w, 150, STAR, { density: 9, seed, mask: (x, y) => P.get(x, y) === 0 && Math.hypot(x - MOON_X, y - MOON_Y) > 34 });
  P.flush(S, CLOUD);
  // 月亮：一个完整的圆盘（云不压它）
  discBody(S, MOON_X, MOON_Y, 13, MOON, { light: [0.4, -0.3], seed });
}

function paintFar(c) {
  const Lf = c.layers.far, seed = c.seed;
  const A = new Plate(Lf.w, Lf.h);
  ridgeline(A, { base: 0.52, amp: 0.17, tone: 4, lit: 4, dark: 3, seed, freq: 0.0042, ridge: 0.6 });
  ridgeline(A, { base: 0.66, amp: 0.13, tone: 2, lit: 3, dark: 1, seed: seed + 7, freq: 0.006 });
  A.flush(Lf, FAR);
}

function paintMid(c) {
  const Lm = c.layers.mid, seed = c.seed, rng = makeRng(seed + 11);
  const B = new Plate(Lm.w, Lm.h);
  const baseY = Math.round(Lm.h * 0.8);
  // 远处一排排的针叶树：尖顶 + 树干，越远越淡
  for (let pass = 0; pass < 2; pass++) {
    const tone = pass === 0 ? 4 : 2, step = pass === 0 ? 15 : 22;
    for (let x = -10; x < Lm.w + 10; x += step + rng.int(0, 8)) {
      const h = (pass === 0 ? 46 : 62) + rng.int(0, 34), w = h * (pass === 0 ? 0.34 : 0.42);
      const by = baseY + rng.int(-4, 6);
      B.spire(x, by, h, w, tone, rng.int(-3, 3));
      B.vspan(x, by, Lm.h - 1, tone);
    }
  }
  // 林下的暗带
  for (let x = 0; x < Lm.w; x++) { const t = B.topAt(x); if (t >= 0) B.vspan(x, Math.max(t, baseY + 8), Lm.h - 1, 1); }
  B.flush(Lm, MIDT);
}

function paintNear(c) {
  const Ln = c.layers.near, seed = c.seed, rng = makeRng(seed + 23);
  const P = new Plate(Ln.w, Ln.h);
  const foot = Ln.h - 1;
  let x = -20;
  while (x < Ln.w + 20) {
    const w = 13 + rng.int(0, 11), lean = rng.int(-5, 5), bend = rng.int(-3, 3);
    const tone = 1 + (rng.chance(0.4) ? 1 : 0);
    // 树干：往上略收，边缘有 1 px 的鼓包
    for (let y = 0; y <= foot; y++) {
      const u = 1 - y / foot, cx = x + lean * u + bend * Math.sin(Math.PI * u), hw = (w / 2) * (1 - 0.22 * u) + (valueNoise(y * 0.13, x * 0.01, seed) - 0.5) * 2;
      const x0 = Math.round(cx - hw), x1 = Math.round(cx + hw);
      P.hspan(x0, x1, y, tone);
      if (x1 - x0 > 3) { P.put(x1, y, Math.min(5, tone + 1)); P.put(x0, y, Math.max(1, tone - 1)); }   // 月光从右上：右缘亮
    }
    // 两三根高处的枝
    for (let k = 0; k < 3; k++) {
      const y0 = 20 + rng.int(0, 90), side = rng.chance(0.5) ? 1 : -1, len = 14 + rng.int(0, 26);
      P.limb([[x, y0], [x + side * len * 0.5, y0 - len * 0.35], [x + side * len, y0 - len * 0.5]], (t) => 2.2 * (1 - t * 0.7), tone);
    }
    x += 34 + rng.int(0, 46);
  }
  // 树冠：画面顶上压下来的暗叶
  for (let i = 0; i < Ln.w / 26; i++) {
    const cx = rng.int(0, Ln.w), cy = rng.int(-6, 16), r = 10 + rng.int(0, 12);
    P.blob(cx, cy, r, 1, 2, 0.5, 0.8, 0.2);
  }
  P.flush(Ln, NEART);
  bakeRim(Ln, { dir: [0.42, 0.9], color: 0x4a7080, width: 1, minThick: 8, flank: 2, steps: 1 });
}

// ── 障碍 ─────────────────────────────────────────────────────────────
/** 记下接下来画到 P 上的每一个像素（所有形状最终都走 put），用来给障碍描边 */
function recordCells(P) {
  const cells = [], own = Object.prototype.hasOwnProperty.call(P, 'put'), orig = P.put;
  P.put = function (x, y, color) { cells.push((y | 0) * 100000 + (x | 0)); return orig.call(this, x, y, color); };
  return { done() { if (own) P.put = orig; else delete P.put; return cells; } };
}

/**
 * 让一个障碍从背景里跳出来：一圈墨色描边 + 危险的那一条边用功能色点亮
 * （顶边 = 跳，琥珀色；底边 = 滑，绯红色）。背景里没有任何东西用这两种颜色。
 * 点亮的位置跟着碰撞盒走，而不是整个轮廓——藤拱上半截只是装饰，危险的是地上的结。
 */
function dressHazard(P, cells, accent, edge, box) {
  if (!cells.length) return;
  const set = new Set(cells), top = new Map(), bot = new Map();
  for (const k of cells) {
    const x = k % 100000, y = (k - x) / 100000;
    if (x < box.hx0 - 2 || x > box.hx1 + 2 || y < box.hy0 - 2 || y > box.hy1 + 2) continue;
    const t = top.get(x); if (t === undefined || y < t) top.set(x, y);
    const b = bot.get(x); if (b === undefined || y > b) bot.set(x, y);
  }
  P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (const k of cells) {
    const x = k % 100000, y = (k - x) / 100000;
    if (!set.has(k - 1)) P.put(x - 1, y, INKC);
    if (!set.has(k + 1)) P.put(x + 1, y, INKC);
    if (!set.has(k - 100000)) P.put(x, y - 1, INKC);
    if (!set.has(k + 100000)) P.put(x, y + 1, INKC);
  }
  P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: -0.7 });
  const m = edge === 'top' ? top : bot, d = edge === 'top' ? 1 : -1;
  for (const [x, y] of m) {
    if (!set.has((y + d) * 100000 + x)) continue;                 // 只有一像素厚的细枝不点亮
    P.put(x, y, rampAt(accent, 3));
    P.put(x, y + d, rampAt(accent, 2));
  }
}

function paintLog(P, e) {
  const x0 = e.x - (e.w >> 1), y0 = e.gy - e.h;
  P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (let yy = 0; yy < e.h; yy++) for (let xx = 0; xx < e.w; xx++) {
    if ((xx === 0 || xx === e.w - 1) && (yy === 0 || yy === e.h - 1)) continue;
    const step = 3 + textureStep(x0 + xx, y0 + yy, e.seed, { align: 'cols', course: 3, run: 14, mid: 0, small: 0.05 });
    P.put(x0 + xx, y0 + yy, rampAt(WOOD, step));
  }
  // 断口：一圈浅色的年轮
  P.rect(x0 + e.w - 4, y0 + 2, 3, e.h - 4, rampAt(WOOD, 5));
  P.rect(x0 + e.w - 3, y0 + 3, 1, e.h - 6, rampAt(WOOD, 3));
  shapeNormals(P, x0, y0, e.w, e.h, 'cylinderX', { tilt: [0.45, 0.8, 0.9] });
  // 背上的苔
  for (let xx = 1; xx < e.w - 5; xx++) if (hash2(xx, 7, e.seed) < 0.55) P.put(x0 + xx, y0, rampAt(MOSS, 4));
  P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: -0.7 });
  for (let xx = 2; xx < e.w - 6; xx++) if (hash2(xx, 9, e.seed) < 0.35) P.put(x0 + xx, y0 - 1, rampAt(MOSS, 3));
}

function paintRoot(P, e) {
  const hw = e.w / 2;
  P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (let xx = -hw; xx <= hw; xx++) {
    const u = xx / hw, top = Math.round(e.gy - e.h * (1 - u * u));
    for (let y = top; y < e.gy; y++) {
      const d = y - top;
      P.brush({ z: ZO, occ: 0, emis: 0, nx: u * 0.6, ny: d === 0 ? -0.75 : d < 3 ? -0.2 : 0.25 });
      P.put(Math.round(e.x + xx), y, rampAt(WOOD, d === 0 ? 4 : d < 3 ? 3 : 2));
    }
  }
  // 根须：往两边伸进地里
  for (const s of [-1, 1]) {
    P.capsule(e.x + s * hw, e.gy - 2, e.x + s * (hw + 5), e.gy, 1.6, 0.8, rampAt(WOOD, 2));
    P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: 0 });
  }
}

function paintVine(P, e) {
  // 悬垂的藤：从上方垂下来，在膝盖高的地方绕成一个结——要跳过去
  const x = e.x, gy = e.gy;
  P.brush({ z: Z.PROP + 0.01, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (const s of [-1, 1]) {
    const pts = [[x + s * 16, gy - 96], [x + s * 10, gy - 52], [x + s * 5, gy - 22], [x + s * 2, gy - 11]];
    for (let i = 0; i + 1 < pts.length; i++) P.capsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 1.6, 1.3, rampAt(VINE, 2));
    for (let k = 0; k < 5; k++) {
      const px = x + s * (7 + k * 2), py = gy - 30 - k * 13;
      P.ellipse(px + s * 3, py, 3.4, 2.1, rampAt(VINE, k % 2 ? 3 : 4));
    }
  }
  P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: 0 });
  // 藤结（判定区）
  for (let xx = -6; xx <= 6; xx++) {
    const top = Math.round(gy - 11 + (xx * xx) / 14);
    for (let y = top; y < gy; y++) P.put(x + xx, y, rampAt(VINE, y === top ? 5 : y - top < 3 ? 4 : 3));
  }
  P.ellipse(x, gy - 6, 5.5, 4.5, rampAt(VINE, 3));
  shapeNormals(P, x - 6, gy - 12, 13, 12, 'sphere', { tilt: [0.5, 0.8, 0.9] });
  P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (let k = 0; k < 4; k++) P.put(x - 4 + k * 3, gy - 12 - (k & 1), rampAt(VINE, 5));
}

function paintBranch(P, e) {
  // 低垂的树枝：从上方斜伸下来，枝叶垂到头顶——要滑铲
  const x = e.x, gy = e.gy, s = e.seed & 1 ? 1 : -1;
  const pts = [[x - s * 46, gy - 150], [x - s * 22, gy - 96], [x - s * 6, gy - 46], [x + s * 3, gy - 20]];
  P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (let i = 0; i + 1 < pts.length; i++) {
    const r0 = 5 - i * 1.2, r1 = 5 - (i + 1) * 1.2;
    P.capsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r0, r1, rampAt(BARK, 3));
  }
  // 垂下来的枝叶：底边在 gy-13
  const rng = makeRng(e.seed);
  for (let k = 0; k < 9; k++) {
    const px = x - 9 + rng.int(0, 18), py = gy - 22 - rng.int(0, 16);
    P.ellipse(px, py, 3.2 + rng() * 1.6, 2.2 + rng(), rampAt(LEAF, 2 + rng.int(0, 2)));
  }
  for (let k = 0; k < 5; k++) {
    const px = x - 8 + k * 4, py = gy - 18 - rng.int(0, 4);
    P.capsule(px, gy - 26, px, py, 0.9, 0.6, rampAt(BARK, 2));
    P.ellipse(px, py + 2, 2.2, 1.8, rampAt(LEAF, 3));
  }
  P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: -0.6 });
  for (let k = 0; k < 6; k++) P.put(x - 6 + k * 2, gy - 46 + k, rampAt(BARK, 5));
}

function paintThorn(P, e) {
  // 低矮荆棘：一丛带刺的藤拱，底下留一条缝——要滑铲
  const x = e.x, gy = e.gy, rng = makeRng(e.seed);
  // 后面（主角身后）扎进地里的老藤
  P.brush({ z: Z.PROP + 0.01, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (const s of [-1, 1]) {
    P.capsule(x + s * 13, gy, x + s * 9, gy - 22, 2.2, 1.6, rampAt(THORN, 2));
    P.capsule(x + s * 9, gy - 22, x + s * 2, gy - 34, 1.6, 1.2, rampAt(THORN, 2));
  }
  // 前面：从上方垂到 gy-13 的荆棘丛
  P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (let k = 0; k < 16; k++) {
    const px = x - 11 + rng.int(0, 22), py = gy - 16 - rng.int(0, 30), r = 3 + rng() * 2.5;
    P.ellipse(px, py, r, r * 0.72, rampAt(THORN, 2 + rng.int(0, 2)));
  }
  // 刺
  for (let k = 0; k < 26; k++) {
    const px = x - 11 + rng.int(0, 22), py = gy - 14 - rng.int(0, 30);
    P.put(px, py, rampAt(THORN, 5));
    P.put(px + 1, py - 1, rampAt(THORN, 4));
  }
  // 垂到头顶的几根细枝（底边恰在 gy-13）
  for (let k = 0; k < 7; k++) {
    const px = x - 9 + k * 3;
    P.capsule(px, gy - 24, px + rng.int(-1, 1), gy - 14, 0.9, 0.5, rampAt(THORN, 3));
  }
  P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: -0.6 });
  for (let k = 0; k < 8; k++) P.put(x - 8 + k * 2, gy - 44 - (k & 1) * 2, rampAt(THORN, 4));
}

function paintPitEdges(P, x0, x1, gy, seed) {
  // 坑沿：翻出来的断根和碎石
  P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (const [x, s] of [[x0, -1], [x1, 1]]) {
    P.capsule(x, gy + 1, x + s * 4, gy - 2, 1.8, 0.9, rampAt(EARTH, 4));
    P.put(x + s * 2, gy - 3, rampAt(MOSS, 4));
  }
  for (let k = 0; k < 3; k++) { const x = x0 + 3 + ((hash2(k, 5, seed) * (x1 - x0 - 6)) | 0); P.put(x, PIT_Y - 1, rampAt(EARTH, 2)); }
}

function paintBridge(P, seed) {
  // 断桥：桥板、桥桩、水
  const [a, b] = STREAM;
  // 水面以下
  for (let x = a - 6; x < b + 6; x++) {
    const d0 = 0;
    for (let y = WATER_Y + d0; y < H; y++) {
      const d = y - WATER_Y;
      const step = d === 0 ? 4 : d < 3 ? 3 : d < 9 ? 2 : 1;
      P.brush({ z: Z.SURFACE, occ: 0, emis: 0, nx: (valueNoise(x * 0.08, y * 0.3, seed) - 0.5) * 0.9, ny: -0.35 });
      P.put(x, y, rampAt(WATER, step + (hash2(x >> 1, y >> 1, seed + 4) < 0.12 ? 1 : 0)));
    }
  }
  // 水面的月光碎纹
  P.brush({ z: Z.SURFACE - 0.004, occ: 0, emis: 0, nx: 0, ny: -0.7 });
  for (let x = a; x < b; x++) {
    const w = valueNoise(x * 0.045, 0.5, seed + 9);
    if (w > 0.62) { const len = 2 + ((w - 0.62) * 22) | 0; P.hline(x, x + len, WATER_Y, rampAt(WATER, 5)); }
    if (valueNoise(x * 0.09, 3.5, seed + 12) > 0.7) P.put(x, WATER_Y + 4 + ((hash2(x, 2, seed) * 5) | 0), rampAt(WATER, 4));
  }
  // 桥板（有桥板的地方）与断口
  P.brush({ z: Z.SURFACE, occ: 255, emis: 0, nx: 0, ny: -0.72 });
  for (let x = a; x < b; x++) {
    if (!L.deck[x]) continue;
    const plank = (x - a) % 7 === 0, lip = !L.deck[x - 1] || !L.deck[x + 1];   // 断口处：板头用亮色
    for (let y = GY; y < GY + 4; y++) {
      const step = y === GY ? 4 : 3 - (plank ? 1 : 0);
      P.put(x, y, y === GY ? rampAt(lip ? HAZJ : RIM, lip ? 3 : 1) : rampAt(WOOD, step + (y === GY && hash2(x >> 2, 1, seed) < 0.3 ? 1 : 0)));
    }
  }
  // 断口处参差的板头
  P.brush({ z: Z.SURFACE, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (let x = a; x < b; x++) {
    if (L.deck[x]) continue;
    for (const s of [-1, 1]) {
      const nb = L.deck[x + s];
      if (!nb || !L.deck[x + s * 2]) continue;
      if (hash2(x, s, seed + 3) < 0.6) P.put(x, GY + 1 + (s > 0 ? 0 : 1), rampAt(WOOD, 2));
      if (hash2(x, s + 9, seed + 3) < 0.4) P.put(x, GY + 2, rampAt(WOOD, 1));
    }
  }
  // 桥桩：每隔一段插进水里
  for (let x = a + 14; x < b - 8; x += 46) {
    if (!L.deck[x] || !L.deck[x + 6]) continue;
    P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 });
    for (let y = GY + 4; y < H; y++) {
      P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: -0.5, ny: 0 });
      P.put(x, y, rampAt(WOOD, 2));
      P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0.5, ny: 0 });
      P.put(x + 1, y, rampAt(WOOD, 3));
      P.put(x + 2, y, rampAt(WOOD, 2));
    }
  }
  // 两岸的石头
  for (const [x, s] of [[a, -1], [b, 1]]) {
    P.brush({ z: ZO, occ: 0, emis: 0, nx: 0, ny: 0 });
    P.ellipse(x + s * 3, GY + 6, 6, 5, rampAt(EARTH, 3));
    P.ellipse(x + s * 8, GY + 3, 4, 3, rampAt(EARTH, 4));
  }
}

function paintCabin(P, c) {
  // 林间空地上的小木屋：石基、圆木墙、山墙屋顶、亮着灯的窗和门、门边的马灯、冒烟的烟囱
  const w = 88, wallH = 32, baseH = 5, roofH = 24, eave = 7;
  const x = GOAL_X - w / 2, gy = GY, top = gy - wallH;              // top = 墙顶
  const doorX = GOAL_X - 7, doorW = 14, doorH = 22, doorTop = gy - baseH - doorH;
  const winY = top + 8, winW = 13, winH = 12, winL = x + 9, winR = x + w - 22;
  const ridge = Math.round(x + w / 2);

  // ── 屋顶：山墙朝前，两坡在屋脊相交，檐口挑出墙外 ──
  P.brush({ z: Z.WALL - 0.004, occ: 0, emis: 0, nx: 0, ny: -0.5 });
  for (let j = 0; j < roofH; j++) {
    const half = Math.round(((j + 1) / roofH) * (w / 2 + eave)), y = top - roofH + j, row = j % 3;
    for (let i = -half; i <= half; i++) {
      const px = ridge + i, shift = (Math.floor(j / 3) % 2) * 3;
      const seam = (px + shift) % 6 === 0 || row === 2, rim = Math.abs(i) >= half - 1 || j === 0;
      P.put(px, y, rampAt(ROOF, rim ? 4 : seam ? 1 : 2 + (hash2(px >> 1, y, 43) < 0.3 ? 1 : 0)));
    }
  }
  P.brush({ z: Z.WALL - 0.004, occ: 0, emis: 0, nx: 0, ny: -0.8 });
  P.rect(ridge - 3, top - roofH - 1, 7, 2, rampAt(ROOF, 4));          // 屋脊
  P.rect(ridge - 2, top - roofH, 5, 1, rampAt(ROOF, 2));
  shapeNormals(P, x - eave, top - roofH, w + eave * 2, roofH, 'dome', { tilt: [0.4, 0.8, 0.9] });

  // ── 烟囱：从右坡伸出来 ──
  P.brush({ z: Z.WALL - 0.002, occ: 0, emis: 0, nx: 0, ny: 0 });
  const chX = x + w - 30, chY = top - roofH + 2;
  for (let j = 0; j < 16; j++) for (let i = 0; i < 9; i++) {
    const course = j % 5 === 4 || (i + (j / 5 | 0) * 4) % 8 === 0;
    P.put(chX + i, chY + j, rampAt(EARTH, course ? 2 : 4 + ((i * 5 + j * 3) % 7 === 0 ? 1 : 0)));
  }
  P.rect(chX - 1, chY - 2, 11, 2, rampAt(EARTH, 5));                  // 烟囱帽
  P.rect(chX + 1, chY - 1, 7, 1, rampAt(EARTH, 2));
  c.data.chimney = { x: chX + 4, y: chY - 3 };
  shapeNormals(P, chX, chY, 9, 16, 'box', { bevel: 1 });

  // ── 圆木墙：每根 5 px，端头露出年轮；靠窗、靠门的地方被暖光染亮 ──
  P.brush({ z: Z.WALL, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (let j = 0; j < wallH - baseH; j++) {
    const ly = j % 5;
    for (let i = 0; i < w; i++) {
      const px = x + i, py = top + j;
      const step = ly === 0 ? 1 : ly === 1 ? 4 : ly === 2 ? 3 : ly === 3 ? 3 : 2;
      // 暖光：离窗和门越近越亮
      const dl = Math.hypot(px - (winL + winW / 2), py - (winY + winH / 2)), dr = Math.hypot(px - (winR + winW / 2), py - (winY + winH / 2));
      const dd = Math.hypot(px - (doorX + doorW / 2), py - (doorTop + doorH / 2));
      const warm = Math.max(0, 1 - Math.min(dl, dr, dd) / 26);
      P.put(px, py, warm > 0.25 ? rampAt(CABW, Math.min(5, step + 1 + (warm > 0.6 ? 1 : 0))) : rampAt(CABIN, step));
    }
  }
  for (let k = 0; k < 5; k++) {                                       // 圆木端头
    const cy = top + k * 5 + 2;
    for (const ex of [x - 1, x + w]) {
      P.ellipse(ex, cy, 2.4, 2.4, rampAt(CABIN, 3));
      P.ellipse(ex, cy, 1.2, 1.2, rampAt(CABIN, 5));
    }
  }
  P.rect(x - eave + 2, top, w + eave * 2 - 4, 2, rampAt(CABIN, 0));   // 檐口的影子
  shapeNormals(P, x, top, w, wallH - baseH, 'box', { bevel: 1 });

  // ── 石基 ──
  P.brush({ z: Z.WALL, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (let j = 0; j < baseH; j++) for (let i = 0; i < w; i++) {
    const joint = j === baseH - 1 || (i + ((j / 2) | 0) * 5) % 9 === 0;
    P.put(x + i, gy - baseH + j, rampAt(EARTH, joint ? 2 : 4 + ((i * 7 + j * 3) % 5 === 0 ? 1 : 0)));
  }

  // ── 窗：亮框、十字窗棂、暖光、花箱 ──
  const windowAt = (wx) => {
    P.brush({ z: Z.WALL - 0.002, occ: 0, emis: 0, nx: 0, ny: 0 });
    P.rect(wx - 1, winY - 1, winW + 2, winH + 2, rampAt(CABIN, 5));
    P.brush({ z: Z.WALL - 0.002, occ: emisGIOcc(150), emis: 205, nx: 0, ny: 0 });
    P.rect(wx, winY, winW, winH, rampAt(LAMP, 1));
    P.rect(wx + 1, winY + 1, winW - 2, winH - 2, rampAt(LAMP, 2));
    P.rect(wx + 2, winY + 2, 4, 4, rampAt(LAMP, 3));                  // 灯芯
    P.brush({ z: Z.WALL - 0.002, occ: 0, emis: 0, nx: 0, ny: 0 });
    P.rect(wx + ((winW / 2) | 0), winY, 1, winH, rampAt(CABIN, 2));
    P.rect(wx, winY + ((winH / 2) | 0), winW, 1, rampAt(CABIN, 2));
    P.rect(wx - 2, winY + winH + 1, winW + 4, 3, rampAt(WOOD, 3));    // 花箱
    P.rect(wx - 2, winY + winH + 3, winW + 4, 1, rampAt(WOOD, 2));
    for (let i = 0; i < winW + 3; i += 2) {
      P.put(wx - 2 + i, winY + winH, rampAt(LEAF, 3 + (i % 4 === 0 ? 1 : 0)));
      if (i % 4 === 0) P.put(wx - 2 + i, winY + winH - 1, rampAt(FLY, 2));
    }
  };
  windowAt(winL); windowAt(winR);

  // ── 门：圆拱顶、门框、门上的小窗、把手，门前两级石阶 ──
  P.brush({ z: Z.WALL - 0.002, occ: 0, emis: 0, nx: 0, ny: 0 });
  P.rect(doorX - 2, doorTop - 1, doorW + 4, doorH + 1, rampAt(CABIN, 5));
  P.rect(doorX, doorTop, doorW, doorH, rampAt(WOOD, 3));
  P.rect(doorX + 1, doorTop - 1, doorW - 2, 1, rampAt(WOOD, 3));
  for (let i = 3; i < doorW; i += 4) P.rect(doorX + i, doorTop + 1, 1, doorH - 1, rampAt(WOOD, 2));
  P.brush({ z: Z.WALL - 0.002, occ: emisGIOcc(150), emis: 195, nx: 0, ny: 0 });
  P.rect(doorX + 4, doorTop + 4, 6, 5, rampAt(LAMP, 2));
  P.rect(doorX + 5, doorTop + 5, 3, 2, rampAt(LAMP, 3));
  P.brush({ z: Z.WALL - 0.002, occ: 0, emis: 0, nx: 0, ny: 0 });
  P.rect(doorX + 7, doorTop + 4, 1, 5, rampAt(WOOD, 2));
  P.rect(doorX + doorW - 3, doorTop + 12, 2, 2, rampAt(LAMP, 2));      // 把手
  P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: -0.72 });
  P.rect(doorX - 4, gy - 3, doorW + 8, 3, rampAt(EARTH, 4));          // 石阶
  P.rect(doorX - 7, gy - 1, doorW + 14, 2, rampAt(EARTH, 5));
  P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 });
  P.rect(doorX - 4, gy - 1, doorW + 8, 1, rampAt(EARTH, 2));
  P.rect(doorX - 7, gy, doorW + 14, 1, rampAt(EARTH, 2));

  // ── 门边的马灯（挂在墙上的铁架上）──
  const lx = doorX - 7, ly = top + 13;
  P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 });
  P.rect(lx - 1, ly - 5, 6, 1, rampAt(WOOD, 2));
  P.rect(lx + 4, ly - 5, 1, 3, rampAt(WOOD, 2));
  P.rect(lx - 2, ly - 2, 5, 1, rampAt(WOOD, 2));
  P.rect(lx - 2, ly + 4, 5, 1, rampAt(WOOD, 2));
  P.rect(lx - 3, ly - 1, 1, 5, rampAt(WOOD, 3));
  P.rect(lx + 2, ly - 1, 1, 5, rampAt(WOOD, 3));
  P.brush({ z: Z.PROP - 0.004, occ: emisGIOcc(150), emis: 215, nx: 0, ny: 0 });
  P.rect(lx - 2, ly - 1, 5, 5, rampAt(LAMP, 2));
  P.rect(lx - 1, ly, 3, 3, rampAt(LAMP, 3));
  c.data.lantern = { x: lx, y: ly + 1 };

  // ── 屋前：柴堆、木桩、一只木桶、几朵蘑菇 ──
  P.brush({ z: Z.PROP + 0.01, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (let k = 0; k < 6; k++) P.ellipse(x - 18 + (k & 1) * 6 + ((k >> 1) & 1) * 2, gy - 2 - (k >> 1) * 4, 3.4, 2.6, rampAt(WOOD, 3 + (k & 1)));
  shapeNormals(P, x - 24, gy - 12, 18, 12, 'sphere', { tilt: [0.5, 0.8, 0.9] });
  P.brush({ z: Z.PROP + 0.01, occ: 0, emis: 0, nx: 0, ny: -0.7 });
  P.ellipse(x + w + 8, gy - 5, 6, 7, rampAt(WOOD, 4));                // 木桶
  P.rect(x + w + 3, gy - 8, 11, 1, rampAt(EARTH, 4));
  P.rect(x + w + 3, gy - 3, 11, 1, rampAt(EARTH, 4));
  shapeNormals(P, x + w + 2, gy - 12, 12, 12, 'cylinder', { tilt: [0.3, 0.1, 0.6] });
  for (const [mx, my] of [[x - 30, gy - 1], [x - 26, gy - 1], [x + w + 16, gy - 1]]) {   // 蘑菇
    P.rect(mx, my - 2, 1, 3, rampAt(CABIN, 5));
    P.rect(mx - 1, my - 3, 3, 1, rampAt(FLY, 1));
    P.put(mx, my - 3, rampAt(FLY, 2));
  }

  // 小路：空地上被踩出来的一条浅色
  P.brush({ z: Z.SURFACE - 0.004, occ: 0, emis: 0, nx: 0, ny: -0.72 });
  for (let xx = CLEARING[0] + 20; xx < x + 34; xx++) {
    if (hash2(xx >> 1, 3, 77) < 0.5) P.put(xx, GY, rampAt(EARTH, 5));
    if (hash2(xx >> 1, 4, 77) < 0.25) P.put(xx, GY + 1, rampAt(EARTH, 4));
  }
}

function paintPlay(c) {
  const P = c.layers.play, seed = c.seed, rng = makeRng(seed + 5);
  const zb = Math.round(Z.SURFACE * 255);

  // ① 背景树干（墙的深度，不挡光）
  let x = 30;
  while (x < W - 40) {
    const ix = Math.round(x), gy = L.gyAt(ix) >= 0 ? L.gyAt(ix) : GY;
    const open = ix > CLEARING[0] - 40;                       // 空地上稀疏
    const dense = ix > SEGS[1].x0 && ix < SEGS[1].x1;         // 荆棘谷更密
    const w = 12 + rng.int(0, 10);
    P.brush({ z: Z.WALL, occ: 0, emis: 0, nx: 0, ny: 0 });
    const t = treeTrunk(P, {
      x: ix, y: gy + 3, h: gy + 3, w, top: w * 0.72, lean: rng.int(-6, 6), bend: rng.int(-4, 4), flare: w * 0.7,
      knees: rng.chance(0.5) ? 2 : 0, limbs: 2 + rng.int(0, 1), reach: 0.16, ramp: BARK, body: 1, furrow: 0.35, seed: rng.int(0, 9999),
    });
    // 枝梢上的叶团
    for (let k = 0; k < t.tips.length; k += 2) {
      P.brush({ z: Z.WALL - 0.004, occ: 0, emis: 0, nx: 0, ny: 0 });
      const cx = t.tips[k], cy = t.tips[k + 1];
      for (let j = 0; j < 5; j++) P.ellipse(cx + rng.int(-12, 12), cy + rng.int(-8, 6), 6 + rng.int(0, 5), 4 + rng.int(0, 3), rampAt(LEAF, 1));
    }
    x += (open ? 150 : dense ? 62 : 96) + rng.int(0, 60);
  }

  // ② 路径后面的灌木与蕨（道具深度）
  x = 10;
  while (x < W - 20) {
    const ix = Math.round(x), gy = L.gyAt(ix);
    if (gy >= 0 && !L.deck[ix]) {
      P.brush({ z: Z.PROP + 0.01, occ: 0, emis: 0, nx: 0, ny: 0 });
      if (rng.chance(0.55)) bladeFan(P, ix, gy + 1, { n: 5 + rng.int(0, 4), len: [8, 17], width: 3, spread: 1.9, droop: 0.5, ramp: LEAF, body: 1, seed: rng.int(0, 9999), lightX: 1 });
      else { P.ellipse(ix, gy - 3, 7 + rng.int(0, 4), 4 + rng.int(0, 2), rampAt(LEAF, 1)); shapeNormals(P, ix - 12, gy - 10, 24, 11, 'dome', { tilt: [0.5, 0.8, 0.9] }); }
    }
    x += 26 + rng.int(0, 44);
  }

  // ③ 溪流与断桥
  paintBridge(P, seed + 31);

  // ④ 地面：顶上一条受光的苔面，下面是带层理的土
  for (let ix = 0; ix < W; ix++) {
    const gy = L.top[ix];
    if (gy < 0) continue;
    const pit = gy === PIT_Y;
    for (let y = gy; y < H; y++) {
      const d = y - gy;
      if (d < 3 && !pit) {
        // 最上面一行是月光打亮的边：一眼看出"哪里能站"
        const step = 3 + textureStep(ix, y, seed, { align: 'none', mid: 0, small: 0.06 });
        P.brush({ z: Z.SURFACE, occ: 255, emis: 0, nx: (valueNoise(ix * 0.07, 0.5, seed + 2) - 0.5) * 0.5, ny: -0.72 });
        P.zb = zb - 2;
        P.put(ix, y, d === 0 ? rampAt(RIM, hash2(ix >> 1, 5, seed) < 0.35 ? 2 : 1) : rampAt(MOSS, step));
      } else {
        const band = Math.floor((d - 3) / 10 + valueNoise(ix * 0.018, 0.5, seed + 3) * 1.6);
        const step = 4 - Math.min(3, Math.max(0, band)) + textureStep(ix, y, seed + 1, { align: 'rows', course: 7, run: 34, mid: 0, small: 0.04 });
        P.brush({ z: Z.SURFACE, occ: 0, emis: 0, nx: (valueNoise(ix * 0.045, y * 0.045, seed + 5) - 0.5) * 0.9, ny: pit ? -0.2 : 0.05 });
        P.zb = zb + (pit ? 3 : 0);
        P.put(ix, y, rampAt(EARTH, pit ? Math.min(2, step) : step));
      }
    }
  }
  // 坑壁：一条暗缝
  P.brush({ z: Z.SURFACE, occ: 0, emis: 0, nx: 0, ny: 0 });
  for (let ix = 1; ix < W - 1; ix++) {
    if (L.top[ix] !== PIT_Y) continue;
    if (L.top[ix - 1] !== PIT_Y) P.vline(ix - 1, GY + 2, PIT_Y - 1, rampAt(EARTH, 1));
    if (L.top[ix + 1] !== PIT_Y) P.vline(ix + 1, GY + 2, PIT_Y - 1, rampAt(EARTH, 1));
  }

  // ⑤ 落叶：地面顶上的小叶片（暖色一点点）
  P.brush({ z: Z.SURFACE - 0.004, occ: 0, emis: 0, nx: 0, ny: -0.72 });
  for (let ix = 4; ix < W - 4; ix++) {
    const gy = L.gyAt(ix);
    if (gy < 0 || L.deck[ix]) continue;
    if (hash2(ix, 11, seed + 8) < 0.07) P.put(ix, gy, rampAt(THORN, 4 + (hash2(ix, 12, seed) < 0.5 ? 1 : 0)));
    if (hash2(ix, 13, seed + 8) < 0.03) P.put(ix, gy - 1, rampAt(MOSS, 5));
  }

  // ⑥ 障碍：先画形状，再描边 + 点上功能色（跳 = 琥珀色顶边，滑 = 绯红色底边）
  for (const e of L.obs) {
    if (e.kind === 'pit') { paintPitEdges(P, e.x0, e.x1, e.gy, e.seed); continue; }
    if (e.kind === 'gap' || e.kind === 'loggap') continue;
    const rec = recordCells(P);
    if (e.kind === 'log') paintLog(P, e);
    else if (e.kind === 'root') paintRoot(P, e);
    else if (e.kind === 'vine') paintVine(P, e);
    else if (e.kind === 'branch') paintBranch(P, e);
    else if (e.kind === 'thorn') paintThorn(P, e);
    const slide = e.kind === 'branch' || e.kind === 'thorn';
    dressHazard(P, rec.done(), slide ? HAZS : HAZJ, slide ? 'bottom' : 'top', e);
  }

  // ⑦ 木屋
  paintCabin(P, c);
  P.brush({ z: Z.SURFACE, occ: 255, emis: 0, nx: 0, ny: 0 });
  P.zb = zb;
}

function paintFront(c) {
  // 近景：压暗的藤蔓与蕨，只在画面上下两缘，不碰中间的动作带
  const F = c.layers.front, seed = c.seed, rng = makeRng(seed + 61);
  const P = new Plate(F.w, F.h);
  // 顶上垂下来的藤
  let x = 12;
  while (x < F.w - 10) {
    const len = 30 + rng.int(0, 60), n = 2 + rng.int(0, 2);
    for (let k = 0; k < n; k++) {
      const px = x + k * rng.int(5, 11), l = len - k * rng.int(4, 14);
      P.strip([[px, 0], [px + rng.int(-2, 2), l * 0.5], [px + rng.int(-4, 4), l]], 1, 2);
      for (let j = 6; j < l; j += 7 + rng.int(0, 5)) P.ellipse(px + rng.int(-2, 2), j, 3.2, 2.2, 1 + rng.int(0, 2));
    }
    x += 70 + rng.int(0, 110);
  }
  // 底下的蕨与草
  x = 0;
  while (x < F.w) {
    const n = 4 + rng.int(0, 4);
    for (let k = 0; k < n; k++) {
      const px = x + k * 4 + rng.int(-2, 2), l = 10 + rng.int(0, 16), lean = rng.int(-5, 5);
      P.strip([[px, F.h - 1], [px + lean * 0.4, F.h - 1 - l * 0.6], [px + lean, F.h - 1 - l]], 1, 1 + rng.int(0, 2));
    }
    x += 34 + rng.int(0, 70);
  }
  P.flush(F, INKF);
  F.brush({ z: 0.2, occ: 0, emis: 0, nx: 0, ny: 0 });
}

export function bakeWorld(seed) {
  setup();
  const stages = [
    { name: 'sky', paint: paintSky },
    { name: 'far', paint: paintFar },
    { name: 'mid', paint: paintMid },
    { name: 'near', paint: paintNear },
    { name: 'play', paint: paintPlay },
    { name: 'front', paint: paintFront },
  ];
  const baked = bakeScene({ seed, view: [VIEW_W, VIEW_H], size: [W, H], layers: LAYERS, stages, data: {} });
  return baked;
}
export { setup as setupPalette };
