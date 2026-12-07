// src/game/levels/level6-world.js — 第六关的两个横版场景：城堡回廊（找两盏鬼火灯 → 黑焰封门）与塔顶（恶龙）。
import {
  bakeScene, parseGrid, gridBuilder, Z, PARALLAX, rampAt, hexToLinear, makeRng, hash2, valueNoise, textureStep,
  Plate, ridgeline, discBody, bakeRim,
} from '../../../engine/pixelcore.js';
import { FLOOR, WALL, CARPET, WOOD, BFLAME, GLASS, CLOTH, MOONR, CLOUD, PLAT, TOWER, CRYSTAL, WHITE } from './level6-data.js';

export const T = 8, ROWS = 34, H = ROWS * T, GY = 26 * T, VIEW_W = 480, VIEW_H = 270;

export const MAZE = {
  key: 'maze', name: '城堡回廊', cols: 300, seed: 611,
  braziers: [700, 1700], door: 2200, stairs: 2330,
  waves: [{ x: 400, foes: ['servant', 'servant'] }, { x: 1150, foes: ['servant', 'servant', 'shade'] }, { x: 1950, foes: ['servant', 'servant', 'fly'] }],
  ledges: [{ x: 520, y: 176, w: 56 }, { x: 1400, y: 168, w: 64 }],
};
export const ROOF_A = {
  key: 'roof', name: '塔顶', cols: 60, seed: 612,          // 60 × 8 = 480：整座塔顶就是一屏，龙永远整个在画面里
  dragon: 330, pillars: [70, 140, 210], ledges: [],
};
for (const a of [MAZE, ROOF_A]) a.W = a.cols * T;

/** 场景的碰撞网格：地面 + 两端的墙 */
export function buildGrid(a) {
  const g = gridBuilder(a.cols, ROWS, '.');
  g.rect('#', 0, GY / T, a.cols - 1, ROWS - 1);
  g.rect('#', 0, 0, 1, GY / T - 1);
  g.rect('#', a.cols - 2, 0, a.cols - 1, GY / T - 1);
  return parseGrid(g.rows());
}

export const ENV = {
  maze: {
    ambient: { near: [0.06, 0.05, 0.09], far: [0.08, 0.07, 0.12], form: 0.5 },
    sun: { dir: [0.3, 0.9], color: [0.5, 0.42, 0.9], intensity: 0.32, wrap: 0.7, cast: { floor: 0.2, floorFar: 0.4 } },
    gi: { sky: [0.03, 0.03, 0.05], emissiveGain: 2.2 }, dark: 0.5, darkFar: 0.3, darkAmbient: 0.6,
    lights: { wobble: 0.14, dither: 0.02, normal: 0.5, soak: 40, shadow: 5, shadowMin: 0.35, penumbra: 0.2, budget: 16 },
    bloom: { threshold: 0.92, intensity: 1.3, radius: 6, halo: 0.08, emissive: 0.3, glow: { gain: 1.6, radius: 6 } },
    toe: [0.005, 0.006, 0.009, 5], toeAlbedo: [0.3, 0.014, 0], actorLight: [0.12, 0.11, 0.16], litClamp: 0.78, emissiveGain: 0.55, grade: { dither: 0.02, ditherFar: 0 },
  },
  roof: {
    ambient: { near: [0.08, 0.09, 0.14], far: [0.1, 0.12, 0.2], form: 0.5 },
    sun: { dir: [0.42, 0.9], color: [0.6, 0.66, 1], intensity: 0.55, wrap: 0.7, cast: { floor: 0.25, floorFar: 0.5 } },
    gi: { sky: [0.04, 0.05, 0.09], emissiveGain: 2.2 }, fog: { near: hexToLinear(0x101830), far: hexToLinear(0x1c2a50), start: 0.5, density: 1.1, form: 0.5 },
    dark: 0.3, darkFar: 0.1, darkAmbient: 0.65,
    lights: { wobble: 0.12, dither: 0.02, normal: 0.5, soak: 40, shadow: 5, shadowMin: 0.35, penumbra: 0.2, budget: 16 },
    bloom: { threshold: 0.95, intensity: 1.3, radius: 6, halo: 0.08, emissive: 0.3, glow: { gain: 1.6, radius: 6 } },
    toe: [0.005, 0.007, 0.009, 5], toeAlbedo: [0.3, 0.014, 0], actorLight: [0.12, 0.13, 0.18], litClamp: 0.78, emissiveGain: 0.55, grade: { dither: 0.02, ditherFar: 0 },
  },
};

const LAYERS = [
  { name: 'sky', z: Z.SKY, parallax: PARALLAX.SKY },
  { name: 'far', z: Z.BG3, parallax: PARALLAX.BG3 },
  { name: 'mid', z: Z.BG2, parallax: PARALLAX.BG2 },
  { name: 'near', z: Z.BG1, parallax: PARALLAX.BG1 },
  { name: 'play', z: Z.SURFACE, parallax: 1, finish: true },
  { name: 'front', z: 0.2, parallax: 1.1 },
];
const NAMES = ['sky', 'far', 'mid', 'near', 'play', 'front'];

// ── 回廊 ────────────────────────────────────────────────────────────────────────────────
function paintMaze(c, which) {
  const seed = MAZE.seed, rng = makeRng(seed);
  if (which === 'sky') {                                    // 远处的石墙（室内没有天空）
    const S = c.layers.sky;
    for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) {
      const course = Math.floor(y / 10), off = (course & 1) * 13;
      const edge = (y % 10 === 0) || ((x + off) % 26 === 0);
      S.put(x, y, rampAt(WALL, edge ? 1 : 2 + ((hash2(((x + off) / 26) | 0, course, seed) * 3) | 0)));
    }
  } else if (which === 'far') {                             // 彩窗
    const F = c.layers.far, A = new Plate(F.w, F.h);
    for (let x = 60; x < F.w; x += 180) {
      for (let y = 30; y < 110; y++) for (let i = -10; i <= 10; i++) {
        if (y < 30 + Math.abs(i) * 1.4) continue;
        A.put(x + i, y, ((i + 20) % 8 < 1 || y % 22 < 1) ? 1 : 3 + ((hash2(i, y, seed) * 2) | 0));
      }
    }
    A.flush(F, GLASS);
  } else if (which === 'mid' || which === 'near') {         // 两排石柱
    const L = c.layers[which], P = new Plate(L.w, L.h), step = which === 'near' ? 170 : 120, tone = which === 'near' ? 1 : 2, w = which === 'near' ? 20 : 14;
    for (let x = 40 + (which === 'near' ? 60 : 0); x < L.w; x += step) {
      for (let y = 0; y < L.h; y++) {
        const hw = (w / 2) * (1 + 0.12 * Math.sin(y * 0.07 + x));
        P.hspan(Math.round(x - hw), Math.round(x + hw), y, tone + (y % 46 < 2 ? 1 : 0));
        P.put(Math.round(x + hw), y, tone + 2);
      }
    }
    P.flush(L, WALL);
  } else if (which === 'play') {                            // 石板地 + 血红地毯 + 平台 + 火盆 / 门框 / 楼梯
    const P = c.layers.play, zb = Math.round(Z.SURFACE * 255);
    for (const l of MAZE.ledges) {
      for (let i = 0; i < l.w; i++) {
        P.brush({ z: Z.SURFACE, occ: 255, emis: 0, nx: 0, ny: -0.72 }); P.zb = zb - 2;
        P.put(l.x + i, l.y, rampAt(FLOOR, 6)); P.put(l.x + i, l.y + 1, rampAt(FLOOR, 4));
        P.brush({ z: Z.SURFACE, occ: 0, emis: 0, nx: 0, ny: 0.1 }); P.zb = zb;
        P.put(l.x + i, l.y + 2, rampAt(FLOOR, 2)); P.put(l.x + i, l.y + 3, rampAt(FLOOR, 1));
      }
    }
    for (let ix = 0; ix < MAZE.W; ix++) {
      for (let y = GY; y < H; y++) {
        const d = y - GY, seam = ix % 24 === 0 || d === 8 || d === 20;
        P.brush({ z: Z.SURFACE, occ: d < 3 ? 255 : 0, emis: 0, nx: 0, ny: d < 3 ? -0.72 : 0.05 });
        P.zb = d < 3 ? zb - 2 : zb;
        const carpet = ix > 40 && ix < MAZE.W - 60 && d < 3;
        P.put(ix, y, d < 3 ? (carpet ? rampAt(CARPET, d === 0 ? 4 : 3) : rampAt(FLOOR, d === 0 ? 6 : 5))
          : rampAt(FLOOR, Math.max(1, Math.min(7, (seam ? 2 : 4) - Math.floor(d / 22) + textureStep(ix, y, seed, { align: 'rows', course: 9, run: 24, mid: 0, small: 0.05 })))));
      }
    }
    const solid = (x, y, w, h, ramp, step) => {
      P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: -0.6 }); P.zb = zb - 6;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P.put(x + i, y + j, rampAt(ramp, Math.max(0, Math.min(ramp.length - 1, step - (j > h - 3 ? 1 : 0)))));
    };
    for (const bx of MAZE.braziers) { solid(bx - 7, GY - 5, 14, 5, FLOOR, 4); solid(bx - 4, GY - 12, 8, 7, WOOD, 3); }
    solid(MAZE.door - 8, GY - 76, 4, 76, FLOOR, 3); solid(MAZE.door + 4, GY - 76, 4, 76, FLOOR, 3); solid(MAZE.door - 8, GY - 80, 16, 5, FLOOR, 4);
    for (let i = 0; i < 6; i++) solid(MAZE.stairs + i * 8, GY - (i + 1) * 5, 8, (i + 1) * 5, FLOOR, 4);   // 通往塔顶的楼梯
    P.brush({ z: Z.SURFACE, occ: 255, emis: 0, nx: 0, ny: 0 }); P.zb = zb;
  } else {                                                  // front：顶上垂下来的烧焦挂毯
    const Ff = c.layers.front, Q = new Plate(Ff.w, Ff.h);
    for (let x = 20; x < Ff.w; x += 90 + rng.int(0, 60)) {
      const len = 30 + rng.int(0, 40);
      for (let y = 0; y < len; y++) for (let i = -6; i <= 6; i++) if (y < len - Math.abs(i) * 2) Q.put(x + i, y, 1 + ((i + y) & 1));
    }
    Q.flush(Ff, CLOTH);
  }
}

// ── 塔顶 ────────────────────────────────────────────────────────────────────────────────
function paintRoof(c, which) {
  const seed = ROOF_A.seed, rng = makeRng(seed);
  if (which === 'sky') {                                    // 深蓝夜空 + 星 + 被蚀的月亮
    const S = c.layers.sky, cols = [0x04050c, 0x090c1c, 0x111832, 0x1b2648, 0x2a3860];
    for (let y = 0; y < S.h; y++) {
      const f = (y / S.h) * (cols.length - 1), i = Math.min(cols.length - 2, Math.floor(f)), t = f - i;
      for (let x = 0; x < S.w; x++) {
        const d = ((((x & 3) * 4 + (y & 3)) % 16) + 0.5) / 16 + (valueNoise(x * 0.03, y * 0.05, seed) - 0.5) * 0.25;
        S.put(x, y, t > d ? cols[i + 1] : cols[i]);
      }
    }
    for (let i = 0; i < 110; i++) S.put((hash2(i, 3, seed) * S.w) | 0, (hash2(i, 4, seed) * S.h * 0.6) | 0, i % 4 === 0 ? 0xffffff : 0x9c9cb0);
    discBody(S, 380, 58, 17, MOONR, { light: [0.4, -0.3], seed });
  } else if (which === 'far') {                             // 远处的尖塔
    const F = c.layers.far, A = new Plate(F.w, F.h);
    for (let x = 20; x < F.w; x += 70 + rng.int(0, 60)) {
      const w = 12 + rng.int(0, 10), h = 60 + rng.int(0, 60);
      for (let y = 0; y < h; y++) { const hw = y < 16 ? Math.max(1, Math.round((w / 2) * (1 - y / 16))) : w / 2; A.hspan(Math.round(x - hw), Math.round(x + hw), F.h - 60 - h + y, 2); }
    }
    A.flush(F, TOWER);
  } else if (which === 'mid' || which === 'near') {         // 云海
    const L = c.layers[which], B = new Plate(L.w, L.h), mid = which === 'mid';
    ridgeline(B, { base: mid ? 0.78 : 0.9, amp: (mid ? 12 : 16) / L.h, tone: mid ? 3 : 2, lit: 4, dark: 1, seed: seed + (mid ? 3 : 9), freq: 0.012, ridge: 0.3 });
    for (let x = 0; x < L.w; x++) { const t = B.topAt(x); if (t >= 0) B.vspan(x, t, L.h - 1, mid ? 2 : 1); }
    B.flush(L, CLOUD);
  } else if (which === 'play') {                            // 石平台 + 水晶柱
    const P = c.layers.play, zb = Math.round(Z.SURFACE * 255);
    for (let ix = 0; ix < ROOF_A.W; ix++) {
      for (let y = GY; y < H; y++) {
        const d = y - GY, seam = ix % 20 === 0 || d === 6 || d === 18;
        P.brush({ z: Z.SURFACE, occ: d < 3 ? 255 : 0, emis: 0, nx: 0, ny: d < 3 ? -0.72 : 0.05 });
        P.zb = d < 3 ? zb - 2 : zb;
        P.put(ix, y, d < 3 ? rampAt(PLAT, d === 0 ? 6 : 5) : rampAt(PLAT, Math.max(1, Math.min(6, (seam ? 2 : 4) - Math.floor(d / 20)))));
      }
    }
    for (const px of ROOF_A.pillars) {                      // 水晶柱：恶龙撞上去会头晕（线索）
      P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: -0.5 }); P.zb = zb - 6;
      for (let j = 0; j < 46; j++) { const hw = Math.max(1, Math.round(5 * (1 - j / 60))); for (let i = -hw; i <= hw; i++) P.put(px + i, GY - 46 + j, rampAt(CRYSTAL, i > 0 ? 3 : 2)); }
    }
    P.brush({ z: Z.SURFACE, occ: 255, emis: 0, nx: 0, ny: 0 }); P.zb = zb;
  } else {                                                  // front：脚下翻涌的云
    const Ff = c.layers.front, Q = new Plate(Ff.w, Ff.h);
    for (let i = 0; i < 14; i++) Q.blob(rng.int(0, Ff.w), Ff.h - rng.int(0, 14), 14 + rng.int(0, 16), 1, 2, 0.5, 0.8, 0.2);
    Q.flush(Ff, CLOUD);
  }
}

/** 烘焙回廊或塔顶。 */
export function bakeArea(key) {
  const a = key === 'maze' ? MAZE : ROOF_A, fn = key === 'maze' ? paintMaze : paintRoof;
  return bakeScene({
    seed: a.seed, view: [VIEW_W, VIEW_H], size: [a.W, H], layers: LAYERS, data: {},
    stages: NAMES.map((n) => ({ name: n, paint: (c) => fn(c, n) })),
  });
}

export { FLOOR, WALL, CARPET, WOOD, BFLAME, GLASS, CLOTH, MOONR, CLOUD, PLAT, TOWER, CRYSTAL, WHITE };
