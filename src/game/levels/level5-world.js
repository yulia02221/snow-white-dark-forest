// src/game/levels/level5-world.js — 第五关的四个横版场景：营地（hub）+ 三段试炼。
// 每个场景一次烘焙（sky / far / mid / near / play / front 六层）；地面、平台、道具的位置在这里定，关卡只管玩法。
import {
  bakeScene, parseGrid, gridBuilder, Z, PARALLAX, rampAt, hexToLinear, makeRng, hash2, valueNoise, textureStep,
  treeTrunk, bladeFan, shapeNormals, Plate, ridgeline, bakeRim,
} from '../../../engine/pixelcore.js';
import { MOSS, DIRT, ROT, CAVE, MUD, SHRINE, LEAF, BARK, CRYSTAL, WATER, FIRE, LIGHT, POISON } from './level5-palette.js';

export const T = 8, ROWS = 34, H = ROWS * T, GY = 26 * T, VIEW_W = 480, VIEW_H = 270;

/** 四个场景的尺寸与摆设（x 都是世界 px） */
export const AREAS = {
  camp: {
    name: '营地', cols: 90, seed: 511,
    hollow: 44, fire: 360, seats: [250, 285, 320, 400, 435, 470, 505], altar: 660,
    signs: [{ x: 120, to: 'rot', name: '腐化林地' }, { x: 185, to: 'cave', name: '水晶洞' }, { x: 575, to: 'swamp', name: '迷雾沼泽' }],
    ledges: [],
  },
  rot: {
    name: '腐化林地', cols: 400, seed: 512, shard: 3080,
    waves: [{ x: 300, foes: ['shade', 'shade', 'shade'] }, { x: 1100, foes: ['shade', 'shade', 'thorn'] },
      { x: 1900, foes: ['thorn', 'thorn', 'shade'] }, { x: 2600, foes: ['shade', 'shade', 'shade', 'thorn'] }],
    ledges: [{ x: 640, y: 176, w: 56 }, { x: 1480, y: 168, w: 64 }, { x: 2280, y: 176, w: 56 }],
  },
  cave: {
    name: '水晶洞', cols: 400, seed: 513, shard: 3080, door: 2880,
    crystals: [900, 1700, 2500],
    waves: [{ x: 500, foes: ['fly', 'fly', 'fly'] }, { x: 1300, foes: ['shade', 'shade', 'fly', 'fly'] }, { x: 2100, foes: ['fly', 'fly', 'fly', 'shade', 'shade'] }],
    ledges: [{ x: 760, y: 176, w: 56 }, { x: 1560, y: 168, w: 64 }, { x: 2360, y: 176, w: 56 }],
  },
  swamp: {
    name: '迷雾沼泽', cols: 400, seed: 514, shard: 3080,
    slabs: [1200, 1900, 2600],
    waves: [{ x: 500, foes: ['fly', 'fly'] }, { x: 1400, foes: ['thorn', 'fly', 'fly'] }, { x: 2200, foes: ['thorn', 'thorn', 'fly', 'fly'] }],
    ledges: [{ x: 820, y: 176, w: 56 }, { x: 1640, y: 168, w: 64 }, { x: 2420, y: 176, w: 56 }],
  },
};
for (const k of Object.keys(AREAS)) { AREAS[k].key = k; AREAS[k].W = AREAS[k].cols * T; }

/** 每个场景的色调：天空三段、远景、中景、近景、地面顶 / 地面体、树干、叶、雾色 */
const THEME = {
  camp: { sky: [0x0b130d, 0x1b2a1a, 0x304428, 0x523e29, 0x967c57, 0xf8e080], far: MOSS, mid: BARK, near: BARK, top: MOSS, body: DIRT, leaf: LEAF, mist: 0x6a9aa8, trunk: BARK, rim: 5 },
  rot: { sky: [0x07060a, 0x120e1c, 0x251533, 0x3f254e, 0x5b3a64, 0x7b587e], far: ROT, mid: BARK, near: BARK, top: ROT, body: ROT, leaf: POISON, mist: 0x7affa0, trunk: BARK, rim: 4 },
  cave: { sky: [0x05080c, 0x090d13, 0x17212d, 0x293949, 0x43576b, 0x657b8f], far: CAVE, mid: CAVE, near: CAVE, top: CAVE, body: CAVE, leaf: CRYSTAL, mist: 0x7ad6e6, trunk: CAVE, rim: 5 },
  swamp: { sky: [0x070b09, 0x0d110f, 0x1d2921, 0x324339, 0x4b5f51, 0x6b7f6f], far: MUD, mid: BARK, near: BARK, top: MUD, body: MUD, leaf: LEAF, mist: 0x8aa090, trunk: BARK, rim: 4 },
};

export const ENV = {
  camp: {
    ambient: { near: [0.09, 0.1, 0.08], far: [0.12, 0.13, 0.1], form: 0.5 },
    sun: { dir: [0.4, 0.9], color: [1.2, 0.95, 0.6], intensity: 0.5, wrap: 0.7, cast: { floor: 0.25, floorFar: 0.5 } },
    gi: { sky: [0.05, 0.06, 0.05], emissiveGain: 2.2 }, fog: { near: hexToLinear(0x16303a), far: hexToLinear(0x2c5560), start: 0.52, density: 1.1, form: 0.5 },
    dark: 0.3, darkFar: 0.1, darkAmbient: 0.65,
    lights: { wobble: 0.12, dither: 0.02, normal: 0.5, soak: 40, shadow: 5, shadowMin: 0.35, penumbra: 0.2, budget: 16 },
    bloom: { threshold: 0.95, intensity: 1.25, radius: 6, halo: 0.06, emissive: 0.3, glow: { gain: 1.5, radius: 6 } },
    toe: [0.005, 0.007, 0.009, 5], toeAlbedo: [0.3, 0.014, 0], actorLight: [0.14, 0.14, 0.12], litClamp: 0.78, emissiveGain: 0.55, grade: { dither: 0.02, ditherFar: 0 },
  },
};
const FOG = { rot: [0x241634, 0x4a2c5c], cave: [0x0c1820, 0x1c3444], swamp: [0x16241e, 0x34483c] };
for (const k of ['rot', 'cave', 'swamp']) {
  ENV[k] = { ...ENV.camp, ambient: { near: [0.07, 0.07, 0.09], far: [0.1, 0.1, 0.13], form: 0.5 }, dark: k === 'cave' ? 0.5 : 0.42, darkAmbient: 0.6,
    fog: { near: hexToLinear(FOG[k][0]), far: hexToLinear(FOG[k][1]), start: 0.5, density: 1.2, form: 0.5 } };
}

/** 场景的碰撞网格：地面 + 两端的墙 */
export function buildGrid(a) {
  const g = gridBuilder(a.cols, ROWS, '.');
  g.rect('#', 0, GY / T, a.cols - 1, ROWS - 1);
  g.rect('#', 0, 0, 1, GY / T - 1);
  g.rect('#', a.cols - 2, 0, a.cols - 1, GY / T - 1);
  return parseGrid(g.rows());
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 天空：几条色带之间用 4×4 有序抖动过渡（像素画的天空，不占调色板的新色） */
function paintSky(S, cols, seed) {
  const n = cols.length;
  for (let y = 0; y < S.h; y++) {
    const f = (y / S.h) * (n - 1), i = Math.min(n - 2, Math.floor(f)), t = f - i;
    for (let x = 0; x < S.w; x++) {
      const d = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 + (valueNoise(x * 0.03, y * 0.05, seed) - 0.5) * 0.25;
      S.put(x, y, t > d ? cols[i + 1] : cols[i]);
    }
  }
}

function paintFar(L, th, seed) {
  const A = new Plate(L.w, L.h);
  ridgeline(A, { base: 0.5, amp: 0.16, tone: 4, lit: 4, dark: 3, seed, freq: 0.004, ridge: 0.6 });
  ridgeline(A, { base: 0.64, amp: 0.12, tone: 2, lit: 3, dark: 1, seed: seed + 7, freq: 0.006 });
  A.flush(L, th.far);
}

function paintMid(L, th, seed, cave) {
  const B = new Plate(L.w, L.h), rng = makeRng(seed + 11), baseY = Math.round(L.h * 0.8);
  if (cave) {                                             // 洞顶垂下来的钟乳石
    for (let x = -10; x < L.w + 10; x += 14 + rng.int(0, 12)) {
      const h = 30 + rng.int(0, 50), w = 8 + rng.int(0, 10);
      for (let y = 0; y < h; y++) { const k = 1 - y / h, hw = Math.max(1, Math.round((w / 2) * k)); B.hspan(Math.round(x) - hw, Math.round(x) + hw, y, y < 3 ? 3 : 1); }
    }
    for (let x = 0; x < L.w; x++) B.vspan(x, 0, 8 + rng.int(0, 3), 1);
    B.flush(L, th.mid);
    return;
  }
  for (let pass = 0; pass < 2; pass++) {
    const tone = pass === 0 ? 4 : 2, step = pass === 0 ? 15 : 22;
    for (let x = -10; x < L.w + 10; x += step + rng.int(0, 8)) {
      const h = (pass === 0 ? 46 : 62) + rng.int(0, 34), w = h * (pass === 0 ? 0.34 : 0.42), by = baseY + rng.int(-4, 6);
      B.spire(x, by, h, w, tone, rng.int(-3, 3));
      B.vspan(x, by, L.h - 1, tone);
    }
  }
  for (let x = 0; x < L.w; x++) { const t = B.topAt(x); if (t >= 0) B.vspan(x, Math.max(t, baseY + 8), L.h - 1, 1); }
  B.flush(L, th.mid);
}

function paintNear(L, th, seed, cave) {
  const P = new Plate(L.w, L.h), rng = makeRng(seed + 23), foot = L.h - 1;
  if (cave) {                                             // 洞壁：几根粗大的石柱
    for (let x = 20; x < L.w; x += 90 + rng.int(0, 70)) {
      const w = 16 + rng.int(0, 12);
      for (let y = 0; y <= foot; y++) { const hw = (w / 2) * (1 + 0.25 * Math.sin(y * 0.05 + x)); P.hspan(Math.round(x - hw), Math.round(x + hw), y, 1 + (y % 40 < 3 ? 1 : 0)); }
    }
    P.flush(L, th.near);
    return;
  }
  let x = -20;
  while (x < L.w + 20) {
    const w = 13 + rng.int(0, 11), lean = rng.int(-5, 5), bend = rng.int(-3, 3), tone = 1 + (rng.chance(0.4) ? 1 : 0);
    for (let y = 0; y <= foot; y++) {
      const u = 1 - y / foot, cx = x + lean * u + bend * Math.sin(Math.PI * u), hw = (w / 2) * (1 - 0.22 * u) + (valueNoise(y * 0.13, x * 0.01, seed) - 0.5) * 2;
      const x0 = Math.round(cx - hw), x1 = Math.round(cx + hw);
      P.hspan(x0, x1, y, tone);
      if (x1 - x0 > 3) { P.put(x1, y, Math.min(5, tone + 1)); P.put(x0, y, Math.max(1, tone - 1)); }
    }
    x += 34 + rng.int(0, 46);
  }
  for (let i = 0; i < L.w / 26; i++) P.blob(rng.int(0, L.w), rng.int(-6, 16), 10 + rng.int(0, 12), 1, 2, 0.5, 0.8, 0.2);
  P.flush(L, th.near);
  bakeRim(L, { dir: [0.42, 0.9], color: 0x4a7080, width: 1, minThick: 8, flank: 2, steps: 1 });
}

/** 道具：火堆 / 路标 / 祭坛 / 树洞 / 水晶座 / 石板 —— 都画在 play 层，位置见 AREAS */
function paintProps(P, a, th, seed) {
  const zb = Math.round(Z.SURFACE * 255);
  const solid = (x, y, w, h, ramp, step) => {
    P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: -0.6 }); P.zb = zb - 6;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P.put(x + i, y + j, rampAt(ramp, Math.max(0, Math.min(ramp.length - 1, step - (j > h - 3 ? 1 : 0)))));
  };
  if (a.key === 'camp') {
    // 篝火：两根交叉的柴 + 一团火（火焰在 render 里动）
    solid(a.fire - 7, GY - 3, 14, 3, BARK, 2);
    solid(a.fire - 4, GY - 6, 8, 3, BARK, 3);
    for (const s of a.signs) {                             // 路标：一根木桩 + 一块指向右边的木牌
      solid(s.x, GY - 16, 2, 16, BARK, 2);
      solid(s.x - 5, GY - 24, 13, 7, DIRT, 3);
      P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zb - 7;
      for (let i = 0; i < 9; i++) P.put(s.x + 5 + (i >> 1), GY - 21 + (i & 1), rampAt(DIRT, 1));
    }
    // 光之祭坛：三级石阶 + 一块刻着符文的白石
    solid(a.altar - 20, GY - 4, 40, 4, SHRINE, 3);
    solid(a.altar - 14, GY - 9, 28, 5, SHRINE, 4);
    solid(a.altar - 8, GY - 22, 16, 13, SHRINE, 4);
    P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zb - 7;
    for (let i = 0; i < 5; i++) P.put(a.altar - 2, GY - 20 + i * 2, rampAt(CRYSTAL, 3));
    // 树洞：一棵粗树 + 一个黑洞口
    P.brush({ z: Z.WALL, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zb - 12;
    treeTrunk(P, { x: a.hollow, y: GY + 3, h: GY + 3, w: 30, top: 22, lean: 0, bend: 0, flare: 8, knees: 2, limbs: 2, reach: 0.1, ramp: BARK, body: 2, furrow: 0.5, seed: 77 });
    P.brush({ z: Z.WALL - 0.004, occ: 255, emis: 0, nx: 0, ny: 0 }); P.zb = zb - 14;
    for (let j = 0; j < 15; j++) for (let i = -6; i <= 6; i++) if ((i * i) / 36 + ((j - 7) * (j - 7)) / 56 <= 1) P.put(a.hollow + i, GY - 17 + j, (i * i) / 36 + ((j - 7) * (j - 7)) / 56 > 0.72 ? rampAt(BARK, 3) : 0x0b0a10);
  }
  if (a.crystals) for (const cx of a.crystals) {           // 水晶座：底座 + 一根暗水晶（点亮后在 render 里发光）
    solid(cx - 8, GY - 4, 16, 4, CAVE, 3);
    P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: -0.5 }); P.zb = zb - 6;
    for (let j = 0; j < 16; j++) { const hw = Math.max(1, Math.round(4 * (1 - j / 18))); for (let i = -hw; i <= hw; i++) P.put(cx + i, GY - 20 + j, rampAt(CRYSTAL, i > 0 ? 2 : 1)); }
  }
  if (a.slabs) for (const sx of a.slabs) solid(sx - 9, GY - 3, 18, 3, SHRINE, 3);   // 石板
  if (a.door) {                                            // 石门（开了之后在 render 里消失）
    solid(a.door - 5, GY - 60, 10, 60, CAVE, 2);
    P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zb - 7;
    for (let j = 0; j < 60; j += 6) for (let i = -4; i < 5; i++) P.put(a.door + i, GY - 60 + j, rampAt(CAVE, 1));
  }
}

function paintPlay(c, a, th, seed) {
  const P = c.layers.play, zb = Math.round(Z.SURFACE * 255), rng = makeRng(seed + 5), cave = a.key === 'cave';
  // 背景里的树干 / 石柱（墙的深度，不挡光）
  for (let x = 30; x < a.W - 40; x += (cave ? 110 : 96) + rng.int(0, 60)) {
    const w = 12 + rng.int(0, 10);
    P.brush({ z: Z.WALL, occ: 0, emis: 0, nx: 0, ny: 0 });
    const t = treeTrunk(P, {
      x, y: GY + 3, h: GY + 3, w, top: w * 0.72, lean: rng.int(-6, 6), bend: rng.int(-4, 4), flare: w * 0.7,
      knees: rng.chance(0.5) ? 2 : 0, limbs: 2 + rng.int(0, 1), reach: 0.16, ramp: th.trunk, body: 1, furrow: 0.35, seed: rng.int(0, 9999),
    });
    if (!cave) for (let k = 0; k < t.tips.length; k += 2) {
      P.brush({ z: Z.WALL - 0.004, occ: 0, emis: 0, nx: 0, ny: 0 });
      for (let j = 0; j < 5; j++) P.ellipse(t.tips[k] + rng.int(-12, 12), t.tips[k + 1] + rng.int(-8, 6), 6 + rng.int(0, 5), 4 + rng.int(0, 3), rampAt(th.leaf, 1));
    }
  }
  // 平台（单向）：一条受光的木 / 石板
  for (const l of a.ledges) {
    for (let i = 0; i < l.w; i++) {
      P.brush({ z: Z.SURFACE, occ: 255, emis: 0, nx: 0, ny: -0.72 }); P.zb = zb - 2;
      P.put(l.x + i, l.y, rampAt(th.top, th.rim)); P.put(l.x + i, l.y + 1, rampAt(th.top, 3));
      P.brush({ z: Z.SURFACE, occ: 0, emis: 0, nx: 0, ny: 0.1 }); P.zb = zb;
      P.put(l.x + i, l.y + 2, rampAt(th.body, 1)); if (i % 7 === 3) P.put(l.x + i, l.y + 3, rampAt(th.body, 1));
    }
  }
  // 地面：顶上一条受光的边（一眼看出哪里能站）+ 带层理的土
  for (let ix = 0; ix < a.W; ix++) {
    for (let y = GY; y < H; y++) {
      const d = y - GY;
      if (d < 3) {
        const step = 3 + textureStep(ix, y, seed, { align: 'none', mid: 0, small: 0.06 });
        P.brush({ z: Z.SURFACE, occ: 255, emis: 0, nx: (valueNoise(ix * 0.07, 0.5, seed + 2) - 0.5) * 0.5, ny: -0.72 });
        P.zb = zb - 2;
        P.put(ix, y, d === 0 ? rampAt(th.top, hash2(ix >> 1, 5, seed) < 0.35 ? th.rim : th.rim - 1) : rampAt(th.top, step));
      } else {
        const band = Math.floor((d - 3) / 10 + valueNoise(ix * 0.018, 0.5, seed + 3) * 1.6);
        const step = 4 - Math.min(3, Math.max(0, band)) + textureStep(ix, y, seed + 1, { align: 'rows', course: 7, run: 34, mid: 0, small: 0.04 });
        P.brush({ z: Z.SURFACE, occ: 0, emis: 0, nx: (valueNoise(ix * 0.045, y * 0.045, seed + 5) - 0.5) * 0.9, ny: 0.05 });
        P.zb = zb;
        P.put(ix, y, rampAt(th.body, Math.max(0, Math.min(th.body.length - 1, step))));
      }
    }
  }
  // 地面上的草 / 落叶
  for (let ix = 6; ix < a.W - 6; ix++) {
    if (hash2(ix, 11, seed + 8) < 0.08) { P.brush({ z: Z.SURFACE - 0.004, occ: 0, emis: 0, nx: 0, ny: -0.72 }); P.put(ix, GY, rampAt(th.leaf, 3 + (hash2(ix, 12, seed) < 0.5 ? 1 : 0))); }
    if (hash2(ix, 13, seed + 8) < 0.04) { P.brush({ z: Z.SURFACE - 0.004, occ: 0, emis: 0, nx: 0, ny: -0.72 }); P.put(ix, GY - 1, rampAt(th.top, th.rim)); }
  }
  // 路径后面的灌木
  for (let x = 10; x < a.W - 20; x += 26 + rng.int(0, 44)) {
    P.brush({ z: Z.PROP + 0.01, occ: 0, emis: 0, nx: 0, ny: 0 });
    if (rng.chance(0.55)) bladeFan(P, x, GY + 1, { n: 5 + rng.int(0, 4), len: [8, 17], width: 3, spread: 1.9, droop: 0.5, ramp: th.leaf, body: 1, seed: rng.int(0, 9999), lightX: 1 });
    else { P.ellipse(x, GY - 3, 7 + rng.int(0, 4), 4 + rng.int(0, 2), rampAt(th.leaf, 1)); shapeNormals(P, x - 12, GY - 10, 24, 11, 'dome', { tilt: [0.5, 0.8, 0.9] }); }
  }
  paintProps(P, a, th, seed);
  P.brush({ z: Z.SURFACE, occ: 255, emis: 0, nx: 0, ny: 0 }); P.zb = zb;
}

function paintFront(c, a, th, seed) {
  const F = c.layers.front, rng = makeRng(seed + 61), P = new Plate(F.w, F.h);
  for (let x = 12; x < F.w - 10; x += 30 + rng.int(0, 50)) {   // 顶上垂下来的藤
    const len = 26 + rng.int(0, 50);
    for (let k = 0; k < 2; k++) {
      const px = x + k * rng.int(5, 11), l = len - k * rng.int(4, 14);
      P.strip([[px, 0], [px + rng.int(-2, 2), l * 0.5], [px + rng.int(-4, 4), l]], 1, 2);
      for (let j = 6; j < l; j += 7 + rng.int(0, 5)) P.ellipse(px + rng.int(-2, 2), j, 3.2, 2.2, 1 + rng.int(0, 2));
    }
  }
  P.flush(F, [0x03050a, 0x070b12, 0x0c141c, 0x132028, 0x1c2e36]);
}

const LAYERS = [
  { name: 'sky', z: Z.SKY, parallax: PARALLAX.SKY },
  { name: 'far', z: Z.BG3, parallax: PARALLAX.BG3 },
  { name: 'mid', z: Z.BG2, parallax: PARALLAX.BG2 },
  { name: 'near', z: Z.BG1, parallax: PARALLAX.BG1 },
  { name: 'play', z: Z.SURFACE, parallax: 1, finish: true },
  { name: 'front', z: 0.2, parallax: 1.1 },
];

/** 烘焙一个场景。返回 bakeScene 的结果（layers / stats）。 */
export function bakeArea(key) {
  const a = AREAS[key], th = THEME[key], seed = a.seed, cave = key === 'cave';
  return bakeScene({
    seed, view: [VIEW_W, VIEW_H], size: [a.W, H], layers: LAYERS, data: {},
    stages: [
      { name: 'sky', paint: (c) => { paintSky(c.layers.sky, th.sky, seed); if (key === 'camp') { const S = c.layers.sky; for (let i = 0; i < 90; i++) { const x = (hash2(i, 3, seed) * S.w) | 0, y = (hash2(i, 4, seed) * S.h * 0.5) | 0; S.put(x, y, i % 5 === 0 ? 0xfffce0 : 0xc8a840); } } } },
      { name: 'far', paint: (c) => paintFar(c.layers.far, th, seed) },
      { name: 'mid', paint: (c) => paintMid(c.layers.mid, th, seed, cave) },
      { name: 'near', paint: (c) => paintNear(c.layers.near, th, seed, cave) },
      { name: 'play', paint: (c) => paintPlay(c, a, th, seed) },
      { name: 'front', paint: (c) => paintFront(c, a, th, seed) },
    ],
  });
}

export { THEME, FIRE, LIGHT, CRYSTAL, WATER, POISON, SHRINE };
