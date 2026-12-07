// src/game/levels/level1.js — 第一关「城堡回廊迷宫」：潜行穿过王后城堡的回廊，躲过巡逻的卫兵，从东侧小门逃进森林。
// 做法沿用参考骨架：ASCII 地图 → parseGrid（8 px 瓦片）→ bakeScene（地板 / 3/4 墙体 / 摆设 / 烘焙光）→ createStage。
import {
  bakeScene, parseGrid, TILE, Z, rampAt, buildPalette, registerPalette, hexToLinear, hash2,
  createMasonry, blockNormal, BLOCK_N, textureStep, emisGIOcc, shapeNormals, bakeOcclusion,
  createLife, createLamp,
} from '../../../engine/pixelcore.js';
import { createGrid, createStage, createMover, createMinimap, drawGuideArrow } from '../kit/topdown.js';
import { createSnow, createGuard } from '../chars/index.js';
import { GOLD, STEEL, TABARD_RED, IVORY } from '../chars/palette.js';
import {
  buildRows, SOLID_CHARS, GUARDS, HIDES, CLUES, ITEMS, CARPETS, TORCHES, WINDOWS, TAPESTRIES, SHIELDS, LEVER, GATE,
  FLOOR, WALL, ROOF, WOOD, CARPET, CLOTH, DRAPE, GLASS, FIRE, TORCH, MOON, NIGHT, paletteSpec,
} from './level1-data.js';

const T = 8, WH = 10;                       // 瓦片 8 px，墙高 10 px
const SPEED = 58, PATROL = 26, CHASE = 46, FRENZY = 54;
const VIEW_HALF = 0.6, VIEW_RANGE = 72, CATCH = 9, SUSPECT_TIME = 0.7;
const PEEK_SHIFT = 56, BREATH_TIME = 3, BREATH_BACK = 1.5;
const CHASE_TIME = 7;
const HERO_OBJ = '穿过回廊，找到东北角密室的拉杆，放下闸门';
const GATE_OBJ = '闸门开了——穿过门楼，从东侧的小门逃出去';
const CHASE_OBJ = '被发现了！冲进东侧的小门！';
const TOUCH = { buttons: [{ label: 'E', action: 'interact' }, { label: 'Q', action: 'peek', hold: true }, { label: '地图', action: 'map' }] };

const ENV = {
  ambient: { near: [0.05, 0.06, 0.09], far: [0.05, 0.06, 0.09], form: 0.5 },
  sun: { dir: [0.3, 0.95], color: [0.55, 0.65, 1], intensity: 0.3, wrap: 0.6, cast: { floor: 0.3, floorFar: 0.6 } },
  gi: { sky: [0.02, 0.03, 0.05], emissiveGain: 2.5 },
  dark: 0.5, darkFar: 0.5, darkAmbient: 0.7,
  lights: { wobble: 0.15, dither: 0.02, normal: 0.5, soak: 40, shadow: 6, shadowMin: 0.3, penumbra: 0.2, budget: 16 },
  bloom: { threshold: 0.9, intensity: 1.4, radius: 7, halo: 0, emissive: 0.3, glow: { gain: 1.6, radius: 7 } },
  toe: [0.006, 0.0065, 0.009, 5], toeAlbedo: [0.3, 0.014, 0], actorLight: [0.13, 0.14, 0.19],
  litClamp: 0.55, emissiveGain: 0.6, grade: { dither: 0, ditherFar: 0 },
};

let paletteReady = false;
let minimap = null;                          // 小地图（DOM 画布）：离开关卡时销毁
function setupPalette(extra) {
  if (paletteReady) return;
  registerPalette('castle', buildPalette(paletteSpec(extra)));
  paletteReady = true;
}

// ── 小工具 ──────────────────────────────────────────────────────────────────────────────
const fill = (P, x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) P.put(i, j, c); };
const GLYPH_Q = ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'];
const GLYPH_E = ['###', '.#.', '.#.', '.#.', '.#.', '...', '.#.'];
const STYLE = { z: Z.PROP, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' };

export function createLevel1(app, ctx) {
  const ROWS = buildRows();
  const grid = createGrid(ROWS, T, { solidChars: SOLID_CHARS });
  const parsed = parseGrid(ROWS, {
    o: [TILE.SOLID, 2], c: [TILE.SOLID, 3], A: [TILE.SOLID, 4], b: [TILE.SOLID, 5],
    p: [TILE.SOLID, 2], B: [TILE.SOLID, 3], W: [TILE.SOLID, 4],
  });
  const marks = {};
  for (const [ch, list] of parsed.marks) marks[ch] = list;
  const start = marks.S?.[0] ?? { x: 84, y: 232 }, exit = marks.E?.[0] ?? { x: 788, y: 360 };
  const DOOR = { x: 100 * T, y: 44 * T, y0: 42 * T, y1: 46 * T };   // 东侧小门的门槛：踏过它就算逃出了城堡
  const tileAt = (tx, ty) => (ty < 0 || ty >= ROWS.length || tx < 0 || tx >= ROWS[0].length ? '#' : ROWS[ty][tx]);
  const KEEP = { x0: 37, y0: 17, x1: 72, y1: 38 };          // 中央主楼：屋顶是画面里最大的一块面
  const inKeep = (x, y) => x >= KEEP.x0 * T && x <= KEEP.x1 * T + 7 && y >= KEEP.y0 * T && y <= KEEP.y1 * T + 7;

  // ── 灯光：火把是会跳动的灯（createLamp），彩窗是静态的冷光 ──────────────────────────────
  // 关卡很小、视野几乎覆盖全图，所以把 life 的灯光余量收得很紧：只有光斑真的碰到画面的火把才点灯，
  // 窗光也改成「在画面里才提交」，这样每帧真正参与光照的灯数量才守得住引擎的 12–16 盏预算。
  const life = createLife({ view: [app.width, app.height], seed: 11, lightMargin: 24, maxLights: 8 });
  const lamps = TORCHES.map(([tx, ty], i) => life.add(createLamp({
    x: tx * T + 4, y: ty * T + 2, color: 0xffb36b, radius: 64, intensity: 1.35, model: 'flame',
    fixture: 'bracket', flame: true, colors: [FIRE[0], FIRE[1], FIRE[2]], name: 'torch' + i,
  })));
  setupPalette(lamps.flatMap((l) => l.tones));
  const windowLights = WINDOWS.map(([tx, ty]) => ({
    x: tx * T + 10, y: ty * T + 23, color: MOON, intensity: 0.55, radius: 44, kind: 'point', soft: true, aspect: 0.5, gi: 0.25,
  }));
  const lights = [
    ...TORCHES.map(([tx, ty]) => ({ x: tx * T + 4, y: ty * T + 2 })),
    ...WINDOWS.map(([tx, ty]) => ({ x: tx * T + 4, y: (ty + 1) * T + 10 })),
  ];
  const nearestLight = (x, y) => {
    let best = lights[0], bd = 1e9;
    for (const l of lights) { const d = (l.x - x) ** 2 + (l.y - y) ** 2; if (d < bd) { bd = d; best = l; } }
    return best;
  };

  // ── 角色 ──────────────────────────────────────────────────────────────────────────────
  const hero = createSnow();
  const heroEntry = { on: true };
  const guards = GUARDS.map((def, i) => {
    const route = def.route.map(([tx, ty]) => ({ x: tx * T + 4, y: (ty + 1) * T }));
    return {
      id: def.id, actor: createGuard(), route, wp: 1, dir: 1,
      x: route[0].x, y: route[0].y, vx: 0, vy: 0, ang: Math.PI / 2,
      state: 'patrol', susp: 0, lostT: 0, lookT: 0, frenzy: false, sawHide: null, popT: 0,
      tx: route[0].x, ty: route[0].y, seed: i * 1.7,
    };
  });

  // ── 状态 ──────────────────────────────────────────────────────────────────────────────
  const hides = HIDES.map((h) => ({ ...h, x: h.tx * T + 4, y: (h.ty + 1) * T }));
  const clues = CLUES.map((c) => ({ ...c, x: c.tx * T + 4, y: (c.ty + 1) * T, taken: false }));
  const items = ITEMS.map((it) => ({ ...it, x: it.tx * T + 4, y: (it.ty + 1) * T, taken: false }));
  const lever = { x: LEVER[0] * T + 4, y: (LEVER[1] + 1) * T, pulled: false };
  const gate = { x0: GATE.x0, y0: GATE.y0, x1: GATE.x1, y1: GATE.y1, open: false, k: 0, x: GATE.x0 * T, y: (GATE.y1 + 1) * T, w: (GATE.x1 - GATE.x0 + 1) * T };
  let t = 0, hidden = null, peek = 0, peekLock = false, breath = 1, peekOx = 0, peekOy = 0;
  let chase = 0, chaseTick = 0, beatT = 0, dead = false, won = false;
  let dbgFreeze = false;                       // TEMP-DEBUG: 冻结守卫 AI（通关脚本用，交付前删）
  const said = {};

  // ── 寻路（守卫巡逻 / 追击 / 回岗）：骨架里的 A*，卡住会自动重新规划 ─────────────────────
  function walkTo(g, tx, ty, speed, dt) {
    if (!g.mover) g.mover = createMover(grid, g.x, g.y);
    g.mover.x = g.x; g.mover.y = g.y;
    const arrived = g.mover.go(dt, tx, ty, speed, 4);
    g.x = g.mover.x; g.y = g.mover.y; g.vx = g.mover.vx; g.vy = g.mover.vy;
    return arrived;
  }
  function turnTo(g, target, rate, dt) {
    let d = target - g.ang;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const m = rate * dt;
    g.ang += Math.abs(d) < m ? d : Math.sign(d) * m;
  }
  function alertAll(x, y, r) {
    for (const g of guards) if (Math.hypot(g.x - x, g.y - y) < r && g.state !== 'alert') { g.state = 'alert'; g.lostT = 0; g.frenzy = true; alertFx(g); }
  }

  // ── 特效：被发现 / 被抓 / 拉杆的像素爆发 ────────────────────────────────────────────────
  // 配色走「白芯 → 主色 → 暗边」三段，冲击的前一两帧最大；不做平滑淡出，只按档位掉色、变细、断开。
  const FX = { parts: [], rings: [], flash: 0, flashCol: 0xff4030 };
  const DARK = { 0xff4030: 0x7a1418, 0xffd040: 0x8a5a10, 0x7ae0a0: 0x1e6a48, 0xffe08a: 0x8a6a20, 0xbfc8ff: 0x4a5290 };
  function fxRing(x, y, r0, r1, life, col, w = 2, squash = 1) {
    if (FX.rings.length < 24) FX.rings.push({ x, y, r0, r1, life, t: 0, col, w, squash });
  }
  function fxSpark(x, y, n, col, speed, life, dir = 0, spread = Math.PI * 2) {
    const seed = FX.parts.length + n * 13 + Math.round(x);
    for (let i = 0; i < n && FX.parts.length < 160; i++) {
      const an = dir + (hash2(i, seed, 3) - 0.5) * spread, sp = speed * (0.35 + 0.85 * hash2(i, seed, 5));
      FX.parts.push({
        x, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, t: 0,
        life: life * (0.55 + 0.7 * hash2(i, seed, 7)), col, size: hash2(i, seed, 11) < 0.3 ? 2 : 1,
      });
    }
  }
  function fxFlash(col, a) { if (a > FX.flash) { FX.flash = a; FX.flashCol = col; } }
  /** 卫兵按下警报：双层冲击环 + 放射火花 + 全屏红闪 + 镜头震 + 「！」弹跳 */
  function alertFx(g) {
    g.popT = 0.36;
    fxRing(g.x, g.y - 10, 2, 30, 0.34, 0xff4030, 3, 0.72);
    fxRing(g.x, g.y - 10, 2, 18, 0.22, 0xff4030, 2, 0.72);
    fxSpark(g.x, g.y - 10, 18, 0xff4030, 190, 0.42);
    fxSpark(g.x, g.y - 10, 8, 0xffd040, 120, 0.3);
    fxFlash(0xff4030, 0.6);
  }
  function fxUpdate(dt) {
    FX.flash = Math.max(0, FX.flash - dt * 3.4);
    for (let i = FX.parts.length - 1; i >= 0; i--) {
      const p = FX.parts[i];
      p.t += dt;
      if (p.t >= p.life) { FX.parts.splice(i, 1); continue; }
      const drag = Math.exp(-5.5 * dt);
      p.vx *= drag; p.vy *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (let i = FX.rings.length - 1; i >= 0; i--) {
      const g = FX.rings[i];
      g.t += dt;
      if (g.t >= g.life) FX.rings.splice(i, 1);
    }
    for (const g of guards) if (g.popT > 0) g.popT = Math.max(0, g.popT - dt);
  }
  function fxDraw(r, cam) {
    for (const g of FX.rings) {
      const k = g.t / g.life, e = 1 - (1 - k) * (1 - k) * (1 - k), rad = g.r0 + (g.r1 - g.r0) * e;
      const w = k < 0.22 ? g.w + 1 : k < 0.6 ? g.w : Math.max(1, g.w - 1);
      const col = k < 0.16 ? 0xffffff : k < 0.6 ? g.col : DARK[g.col] ?? g.col;
      r.fx.ring(g.x, g.y, rad, w, col, k < 0.6 ? 1 : k < 0.85 ? 0.6 : 0.3, g.squash);
    }
    for (const p of FX.parts) {
      const k = p.t / p.life, s = k < 0.3 ? p.size : 1;
      const col = k < 0.14 ? 0xffffff : k < 0.55 ? p.col : DARK[p.col] ?? p.col;
      r.fx.rect(Math.round(p.x), Math.round(p.y), s, s, col, k < 0.6 ? 1 : k < 0.85 ? 0.6 : 0.3);
    }
    if (FX.flash > 0.01) r.fx.rect(Math.floor(cam.x), Math.floor(cam.y), app.width, app.height, FX.flashCol, Math.min(0.42, FX.flash * 0.42));
  }

  const stage = createStage(app, ctx, {
    grid, hero, palette: 'castle', speed: SPEED, start: { x: start.x, y: start.y },
    hud: { breath: true, objective: HERO_OBJ, touch: TOUCH },
    env: ENV,
    bake(a) {
      return bakeScene({
        seed: 11, view: [app.width, app.height], grid: parsed,
        layers: [{ name: 'play', z: Z.SURFACE, parallax: 1, finish: true }],
        stages: [
          // ── 地板：冷色石板 + 红地毯 ────────────────────────────────────────────────────
          { name: 'floor', paint(c) {
            const Sf = c.surface, P = c.layers.play, seed = c.seed;
            const flag = createMasonry({ courses: [8, 7, 9], joint: 18, seed });
            const zb = Math.round(Z.SURFACE * 255);
            for (let y = 0; y < Sf.h; y++) for (let x = 0; x < Sf.w; x++) {
              const i = y * Sf.w + x;
              if (Sf.solid[i]) continue;
              const b = flag.at(x, y);
              blockNormal(b, seed, { tilt: 0.4 });
              P.brush({ z: Z.SURFACE, occ: 0, nx: BLOCK_N.nx, ny: -0.72 });
              P.zb = zb + (b.joint ? 3 : 0);
              P.put(x, y, b.joint ? rampAt(FLOOR, 2) : rampAt(FLOOR, 4 + textureStep(x, y, seed, { block: b, mid: 0, small: 0.02 })));
            }
            for (const k of CARPETS) {
              const x0 = k.x0 * T, y0 = k.y0 * T, x1 = k.x1 * T + 7, y1 = k.y1 * T + 7;
              for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
                if (Sf.solid[y * Sf.w + x]) continue;
                const u = x - x0, v = y - y0, w = x1 - x0, h = y1 - y0;
                const hem = u === 0 || u === w || v === 0 || v === h;
                const gold = u === 1 || u === w - 1 || v === 1 || v === h - 1;
                const dia = Math.abs((u % 8) - 4) + Math.abs((v % 8) - 4);
                P.brush({ z: Z.SURFACE - 0.004, occ: 0, nx: 0, ny: -0.72 });
                P.zb = zb - 1;
                P.put(x, y, hem ? rampAt(CARPET, 1) : gold ? rampAt(GOLD, 2)
                  : dia === 4 ? rampAt(GOLD, 1) : dia === 3 || dia === 5 ? rampAt(CARPET, 2)
                    : rampAt(CARPET, 3 + textureStep(x, y, seed + 7, { mid: 0, small: 0.02 })));
              }
            }
            // 小门外：月光下的林间小径（地图上的 'e' 格）——冷色草地 + 一条石板路，门槛处最亮，远处是林子的暗影
            for (let y = DOOR.y0; y < DOOR.y1; y++) for (let x = DOOR.x; x < grid.W; x++) {
              const u = x - DOOR.x, v = y - DOOR.y0;
              const sill = u < 2;                                            // 门槛石
              const stone = v >= 5 && v <= 12 && ((u + (v >> 2) * 3) % 7) !== 0 && !sill;
              const tuft = !stone && ((x * 7 + y * 13) % 11) === 0;
              const far = u >= 6 * T;                                       // 远处：林子
              P.brush({ z: Z.SURFACE, occ: 0, nx: 0, ny: -0.72 });
              P.zb = zb - (sill ? 1 : 0);
              P.put(x, y, sill ? rampAt(WALL, 6)
                : far ? rampAt(NIGHT, tuft ? 2 : 1)
                  : stone ? rampAt(WALL, 4 + textureStep(x, y, seed + 19, { mid: 0, small: 0.03 }))
                    : rampAt(NIGHT, (tuft ? 4 : 2) + textureStep(x, y, seed + 23, { mid: 0, small: 0.05 })));
            }
            // 密室门口：一道金色的门槛，让那个门洞从回廊里一眼可见
            for (let y = 12 * T; y < 14 * T; y++) for (let x = 78 * T; x < 80 * T; x++) {
              const edge = x === 78 * T || x === 80 * T - 1 || y === 12 * T || y === 14 * T - 1;
              P.brush({ z: Z.SURFACE, occ: 0, nx: 0, ny: -0.72 });
              P.zb = zb + 1;
              P.put(x, y, rampAt(GOLD, edge ? 1 : 2 + textureStep(x, y, seed + 31, { mid: 0, small: 0.03 })));
            }
            // 墙脚的青苔、地面的裂纹、散落的纸页：大块石板不该那么干净
            const hsh = (x, y, s) => { let n = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; n = ((n ^ (n >>> 13)) * 1274126177) | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
            const onCarpet = (x, y) => CARPETS.some((k) => x >= k.x0 * T && x <= k.x1 * T + 7 && y >= k.y0 * T && y <= k.y1 * T + 7);
            const outside = (x, y) => tileAt(x >> 3, y >> 3) === 'e';
            const doorway = (x, y) => x >= 78 * T && x < 80 * T && y >= 12 * T && y < 14 * T;
            const dOut = Sf.distOut;
            if (dOut) {
              for (let y = 0; y < Sf.h; y++) for (let x = 0; x < Sf.w; x++) {
                const i = y * Sf.w + x, d = dOut[i];
                if (Sf.solid[i] || d === 0 || d > 3 || onCarpet(x, y) || outside(x, y) || doorway(x, y)) continue;
                if (hsh(x >> 1, y >> 1, 3) > 0.6) {
                  P.brush({ z: Z.SURFACE, occ: 0, nx: 0, ny: -0.72 });
                  P.zb = zb + 1;
                  P.put(x, y, rampAt(NIGHT, d === 1 ? 2 : 3));
                }
              }
            }
            for (let k = 0; k < 30; k++) {
              // 裂纹：一条折线，从一个随机地板格出发
              let cx = Math.floor(hsh(k, 1, 9) * Sf.w), cy = Math.floor(hsh(k, 2, 9) * Sf.h), dir = hsh(k, 3, 9) > 0.5 ? 1 : -1;
              for (let s = 0; s < 12; s++) {
                if (cx < 1 || cy < 1 || cx >= Sf.w - 1 || cy >= Sf.h - 1 || Sf.solid[cy * Sf.w + cx] || onCarpet(cx, cy) || outside(cx, cy) || doorway(cx, cy)) break;
                P.brush({ z: Z.SURFACE, occ: 0, nx: 0, ny: -0.72 });
                P.zb = zb + 2;
                P.put(cx, cy, rampAt(FLOOR, 1));
                cx += dir; cy += hsh(k, s, 11) > 0.45 ? 1 : 0;
                if (hsh(k, s, 13) > 0.8) dir = -dir;
              }
            }
            for (let k = 0; k < 16; k++) {
              // 纸页：被风吹散的手令
              const px = Math.floor(hsh(k, 5, 21) * (Sf.w - 6)) + 3, py = Math.floor(hsh(k, 6, 21) * (Sf.h - 6)) + 3;
              if (Sf.solid[py * Sf.w + px] || Sf.solid[py * Sf.w + px + 2] || onCarpet(px, py) || outside(px, py) || doorway(px, py)) continue;
              P.brush({ z: Z.SURFACE - 0.002, occ: 0, nx: 0, ny: -0.72 });
              P.zb = zb - 1;
              fill(P, px, py, 3, 2, rampAt(IVORY, 3));
              P.put(px + 1, py, rampAt(IVORY, 1));
            }
            P.brush({ nx: 0, ny: 0, z: Z.SURFACE, occ: 255 });
          } },

          // ── 墙：3/4 凸起盒（顶面 + 南立面）+ 主楼屋顶 + 石柱 / 木箱 / 雕像 / 床 ─────────────
          { name: 'walls', paint(c) {
            const Sf = c.surface, P = c.layers.play, seed = c.seed + 1;
            const zb = Math.round(Z.SURFACE * 255);
            const stone = createMasonry({ courses: [9, 7, 10], joint: 22, jitter: 6, tall: 0.25, seed });
            const RIDGE = (KEEP.y0 * T + KEEP.y1 * T + 7) / 2 - WH;

            const pillar = (tx, ty) => {
              const x = tx * T, y = ty * T, top = y + T - 1 - 22;
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: 0 }); P.zb = zb - 14;
              for (let j = 0; j < 19; j++) for (let i = 0; i < 8; i++) P.put(x + i, top + 3 + j, rampAt(WALL, (i & 1) ? 3 : 4));
              shapeNormals(P, x, top + 3, 8, 19, 'cylinder', { tilt: [0.35, 0.1, 0.6] });
              P.zb = zb - 15;
              for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) P.put(x + i, y + 6 + j, rampAt(WALL, j ? 2 : 5));
              P.zb = zb - 16;
              for (let j = 0; j < 3; j++) for (let i = 0; i < 8; i++) P.put(x + i, top + j, rampAt(WALL, j === 0 ? 6 : 5));
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: -0.72 }); P.zb = zb - 17;
              for (let j = 0; j < 2; j++) for (let i = 1; i < 7; i++) P.put(x + i, top - 2 + j, rampAt(WALL, 5));
            };
            const crate = (tx, ty) => {
              const x = tx * T, y = ty * T, w = 16, h = 12;
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: 0 }); P.zb = zb - 8;
              for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
                const frame = i === 0 || i === w - 1 || j === 0 || j === h - 1;
                const board = ((i - 1) % 5) === 4;
                const brace = !frame && Math.abs((i - 1) - (j - 1) * 1.15) < 1.3;
                P.put(x + i, y + 4 + j, rampAt(WOOD, frame ? 2 : brace ? 5 : board ? 2 : 4));
              }
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: -0.72 }); P.zb = zb - 14;
              for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
                const frame = i === 0 || i === w - 1 || j === 0 || j === w - 1;
                P.put(x + i, y - h + j, rampAt(WOOD, frame ? 5 : ((j - 1) % 5) === 4 ? 3 : 6));
              }
              shapeNormals(P, x, y - h, w, w, 'box', { bevel: 2 });
            };
            const statue = (tx, ty) => {
              const x = tx * T, y = ty * T + 7;
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: 0 }); P.zb = zb - 14;
              fill(P, x, y - 2, 8, 3, rampAt(WALL, 4));
              fill(P, x + 1, y - 3, 6, 1, rampAt(WALL, 5));
              fill(P, x + 2, y - 8, 4, 5, rampAt(STEEL, 2));
              fill(P, x + 1, y - 14, 6, 6, rampAt(STEEL, 3));
              fill(P, x, y - 13, 1, 5, rampAt(STEEL, 2));
              fill(P, x + 7, y - 13, 1, 5, rampAt(STEEL, 2));
              fill(P, x + 2, y - 19, 4, 5, rampAt(STEEL, 4));
              fill(P, x + 3, y - 21, 2, 2, rampAt(TABARD_RED, 2));
              fill(P, x + 7, y - 22, 1, 19, rampAt(WOOD, 2));
              fill(P, x + 6, y - 24, 3, 2, rampAt(STEEL, 4));
              shapeNormals(P, x + 1, y - 14, 6, 6, 'cylinder');
              shapeNormals(P, x + 2, y - 19, 4, 5, 'dome');
            };
            const bed = (tx, ty) => {
              const x = tx * T, y = ty * T, w = 24, h = 8;
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: 0 }); P.zb = zb - 8;
              for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
                const leg = (i < 2 || i >= w - 2) && j >= 2;
                P.put(x + i, y + 16 + j, rampAt(WOOD, j < 2 ? 3 : leg ? 2 : 4));
              }
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: -0.72 }); P.zb = zb - 14;
              for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
                const frame = i < 2 || i >= w - 2 || j < 2 || j >= w - 2;
                P.put(x + i, y - h + j, frame ? rampAt(WOOD, j < 2 ? 5 : 4)
                  : j < 8 ? rampAt(IVORY, j === 7 ? 3 : 4) : rampAt(TABARD_RED, ((i + j) % 6) === 0 ? 2 : 3));
              }
            };
            // 礼拜堂的长椅：靠背 + 座面 + 前挡板，三格宽
            const pew = (tx, ty, n) => {
              const x = tx * T, y = ty * T, w = n * T;
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: -0.5 }); P.zb = zb - 13;
              for (let j = 0; j < 6; j++) for (let i = 0; i < w; i++) {
                const post = i < 2 || i >= w - 2, groove = ((i + 1) % 6) === 0;
                P.put(x + i, y - 11 + j, rampAt(WOOD, j === 0 ? 6 : post ? 3 : groove ? 2 : 4));
              }
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: -0.72 }); P.zb = zb - 11;
              for (let j = 0; j < 5; j++) for (let i = 0; i < w; i++) P.put(x + i, y - 5 + j, rampAt(WOOD, j === 0 ? 6 : j === 4 ? 3 : 5));
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: 0 }); P.zb = zb - 9;
              for (let j = 0; j < 3; j++) for (let i = 0; i < w; i++) P.put(x + i, y + j, rampAt(WOOD, j === 0 ? 3 : 2));
              for (const i of [1, w - 3]) for (let j = 3; j < 6; j++) P.put(x + i, y + j, rampAt(WOOD, 1));
              shapeNormals(P, x, y - 11, w, 14, 'box', { bevel: 1 });
            };
            // 储藏室的木桶：箍着两道铁箍
            const barrel = (tx, ty) => {
              const x = tx * T, y = ty * T;
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: 0 }); P.zb = zb - 8;
              for (let j = 0; j < 11; j++) for (let i = 0; i < 8; i++) {
                const hoop = j === 2 || j === 8, taper = (j === 0 || j === 10) && (i === 0 || i === 7);
                if (taper) continue;
                P.put(x + i, y - 3 + j, rampAt(hoop ? STEEL : WOOD, hoop ? (i === 0 ? 1 : 3) : i === 0 ? 2 : i === 7 ? 5 : 4));
              }
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: -0.72 }); P.zb = zb - 12;
              for (let j = 0; j < 5; j++) for (let i = 1; i < 7; i++) P.put(x + i, y - 8 + j, rampAt(WOOD, j === 0 || j === 4 ? 3 : 6));
              shapeNormals(P, x, y - 3, 8, 11, 'cylinder', { tilt: [0.3, 0.1, 0.6] });
            };
            // 卧室的衣柜：两格高，正面两扇门、金把手
            const wardrobe = (tx, ty) => {
              const x = tx * T, y = ty * T, w = 8, h = 20;
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: 0 }); P.zb = zb - 14;
              for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
                const frame = i === 0 || i === w - 1 || j === 0 || j === h - 1 || j === 9 || i === 4;
                const knob = (i === 3 || i === 5) && (j === 10 || j === 11);
                P.put(x + i, y - 4 + j, rampAt(knob ? GOLD : WOOD, knob ? 2 : frame ? 3 : 5));
              }
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: -0.72 }); P.zb = zb - 16;
              for (let j = 0; j < 5; j++) for (let i = 0; i < w; i++) P.put(x + i, y - 9 + j, rampAt(WOOD, j === 0 ? 6 : 5));
              shapeNormals(P, x, y - 4, w, h, 'box', { bevel: 1 });
            };
            // 物件按瓦片画一遍（每件只画一次）
            for (let ty = 0; ty < ROWS.length; ty++) for (let tx = 0; tx < ROWS[ty].length; tx++) {
              const ch = ROWS[ty][tx];
              if (ch === 'o') pillar(tx, ty);
              else if (ch === 'c' && tileAt(tx - 1, ty) !== 'c' && tileAt(tx, ty - 1) !== 'c') crate(tx, ty);
              else if (ch === 'A') statue(tx, ty);
              else if (ch === 'b' && tileAt(tx - 1, ty) !== 'b' && tileAt(tx, ty - 1) !== 'b') bed(tx, ty);
              else if (ch === 'p' && tileAt(tx - 1, ty) !== 'p') { let n = 1; while (tileAt(tx + n, ty) === 'p') n++; pew(tx, ty, n); }
              else if (ch === 'B') barrel(tx, ty);
              else if (ch === 'W' && tileAt(tx, ty - 1) !== 'W') wardrobe(tx, ty);
            }
            // 墙
            for (let y = 0; y < Sf.h; y++) for (let x = 0; x < Sf.w; x++) {
              const i = y * Sf.w + x;
              if (Sf.solid[i] !== 1) continue;
              const b = stone.at(x, y - WH);
              if (Sf.dn[i] === 1) {
                const pil = (x % 48) < 3;                       // 壁柱：每 6 格一根
                P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: 0 });
                P.zb = zb - (pil ? 7 : 6);
                for (let k = 0; k < WH; k++) {
                  let step = 2 + textureStep(x, y - k, seed, { block: b, mid: 0, small: 0.02 });
                  if (k >= WH - 2) step -= 1;                    // 墙脚
                  if (k === 0) step += 2;                        // 檐口
                  if (pil) step += 1;
                  P.put(x, y - k, rampAt(WALL, step));
                }
              }
              const py = y - WH, keep = inKeep(x, y);
              if (keep) {
                const north = py < RIDGE, row = Math.floor((py - (KEEP.y0 * T - WH)) / 4);
                const seam = ((py - (KEEP.y0 * T - WH)) % 4) === 3 || ((x + (row & 1) * 4) % 8) === 7;
                const ridge = Math.abs(py - RIDGE) <= 1;
                P.brush({ z: Z.PROP, occ: 255, nx: ridge ? 0 : north ? 0.14 : -0.14, ny: ridge ? -0.72 : north ? -0.88 : -0.56 });
                P.zb = zb - 12 + (seam && !ridge ? 2 : 0);
                P.put(x, py, ridge ? rampAt(ROOF, 6) : seam ? rampAt(ROOF, 1)
                  : rampAt(ROOF, (north ? 5 : 4) + textureStep(x, py, seed + 3, { mid: 0, small: 0.02 })));
              } else {
                const edge = Math.min(x, Sf.w - 1 - x, py, Sf.h - 1 - py);
                P.brush({ z: Z.PROP, occ: 255, nx: 0, ny: -0.72 });
                P.zb = zb - 12 + (b.joint ? 2 : 0);
                P.put(x, py, edge < 5 ? rampAt(WALL, 3) : edge === 5 ? rampAt(WALL, 6)
                  : b.joint ? rampAt(WALL, 1) : rampAt(WALL, 5 + textureStep(x, py, seed, { block: b, mid: 0, small: 0.02 })));
              }
            }
            // 屋顶上的烟囱
            for (const [cx, cy] of [[336, 168], [452, 244], [528, 176]]) {
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: 0 }); P.zb = zb - 15;
              fill(P, cx, cy - WH + 6, 8, 10, rampAt(WALL, 3));
              fill(P, cx, cy - WH + 6, 8, 1, rampAt(WALL, 5));
              P.brush({ z: Z.PROP, occ: 0, nx: 0, ny: -0.72 }); P.zb = zb - 17;
              fill(P, cx, cy - WH - 4, 8, 10, rampAt(WALL, 5));
              fill(P, cx + 2, cy - WH - 2, 4, 6, rampAt(WALL, 1));
            }
            P.brush({ nx: 0, ny: 0, z: Z.SURFACE, occ: 255 });
          } },

          // ── 墙上的东西：彩窗（发光玻璃 + 窗下的月光）与挂毯 ────────────────────────────────
          { name: 'dress', paint(c) {
            const P = c.layers.play, zb = Math.round(Z.SURFACE * 255);
            for (const [tx, ty] of WINDOWS) {
              const x = tx * T + 4, y = ty * T + 7;               // y = 立面最下面一行
              for (let j = 0; j < 8; j++) for (let i = -3; i <= 3; i++) {
                if (j === 0 && (i === -3 || i === 3)) continue;  // 拱顶
                const lead = i === 0 || j === 3;
                P.brush({ z: Z.PROP, occ: lead ? 0 : emisGIOcc(150), emis: lead ? 0 : 170, nx: 0, ny: 0 });
                P.zb = zb - (lead ? 7 : 8);
                P.put(x + i, y - 8 + j, lead ? rampAt(WALL, 1) : rampAt(GLASS, 1 + ((i + 3) * 3 + j * 5) % 4));
              }
              P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zb - 7;
              fill(P, x - 4, y, 9, 1, rampAt(WALL, 5));           // 窗台
            }
            for (const [tx, ty] of TAPESTRIES) {
              const x = tx * T + 4, y = ty * T + 7;
              P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zb - 7;
              for (let j = -8; j <= -1; j++) for (let i = -6; i < 6; i++) {
                if (j === -1 && ((i + 6) % 4) >= 2) continue;    // 锯齿下摆
                const edge = i === -6 || i === 5;
                const dia = Math.abs(i + 0.5) + Math.abs(j + 4.5);
                P.put(x + i, y + j, edge ? rampAt(GOLD, 2) : dia < 2.5 ? rampAt(GOLD, 3)
                  : dia < 4 ? rampAt(CLOTH, 4) : rampAt(CLOTH, ((i + j) & 3) === 0 ? 3 : 2));
              }
              fill(P, x - 8, y - 9, 16, 1, rampAt(GOLD, 1));     // 挂杆
            }
            // 盾徽：铁边红面的圆盾，钉在回廊的墙上
            for (const [tx, ty] of SHIELDS) {
              const x = tx * T + 4, y = ty * T + 7;
              P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zb - 7;
              for (let j = 0; j < 7; j++) for (let i = -3; i <= 3; i++) {
                if (Math.abs(i) === 3 && (j === 0 || j === 6)) continue;
                const rim = Math.abs(i) === 3 || j === 0 || j === 6;
                P.put(x + i, y - 8 + j, rim ? rampAt(GOLD, 2) : ((i + j) & 1 ? rampAt(TABARD_RED, 3) : rampAt(TABARD_RED, 2)));
              }
              fill(P, x - 1, y - 5, 3, 3, rampAt(STEEL, 4));
            }
            P.brush({ nx: 0, ny: 0, z: Z.SURFACE, occ: 255 });
          } },

          // ── 最后：墙脚与道具脚下的接触阴影 ──────────────────────────────────────────────
          { name: 'contact', paint(c) { bakeOcclusion(c.layers.play, { reach: 3 }); } },
        ],
      });
    },

    onEnter(a, st) {
      heroEntry.e = st.add(hero);
      for (const g of guards) st.add(g.actor);
      for (const h of hides) if (h.kind === 'curtain') st.addDrawable({ y: h.ay * T + 8, draw: (r) => drawCurtain(r, h) });
      st.addDrawable({ y: lever.y, draw: (r) => drawLever(r) });
      const gateEntry = st.addDrawable({ y: gate.y, draw: (r) => drawGate(r) });
      gate.entry = gateEntry;
      ctx.music('l1');
      ctx.ambience('wind', 0.3);
      ctx.objective(HERO_OBJ);
      if (minimap) minimap.dispose();
      minimap = createMinimap(grid, { share: 0.58 });
    },

    onUpdate(dt, a, st) {
      t += dt;
      fxUpdate(dt);
      life.update(dt, st.cam);
      const pressed = a.input.pressed('interact') && !ctx.blocked;
      const peekHeld = (a.input.down('peek') || a.input.down('slide')) && !ctx.blocked;
      const chased = guards.some((g) => g.state === 'alert');

      // ── 探头：镜头朝面向方向前移，屏息 3 秒耗尽 ────────────────────────────────────────
      if (!peekHeld) peekLock = false;
      const peeking = peekHeld && !peekLock && breath > 0.02 && !chased && !hidden && chase <= 0;
      if (peeking) {
        breath = Math.max(0, breath - dt / BREATH_TIME);
        if (breath <= 0.02) { peekLock = true; ctx.ui('ui_back', 0.5); ctx.toast('屏息耗尽'); }
      } else breath = Math.min(1, breath + dt / BREATH_BACK);
      peek += ((peeking ? 1 : 0) - peek) * Math.min(1, dt * 9);
      const face = hero.s.dir * (Math.PI / 4);
      const ox = Math.cos(face) * peek * PEEK_SHIFT, oy = Math.sin(face) * peek * PEEK_SHIFT;
      st.cam.x = st.cam.clampX(st.cam.x + ox - peekOx); st.cam.y = st.cam.clampY(st.cam.y + oy - peekOy);
      st.cam.prevX += ox - peekOx; st.cam.prevY += oy - peekOy;
      peekOx = ox; peekOy = oy;
      ctx.hud.vignette(peek * 0.85);
      ctx.hud.set({ breath: Math.round(breath * 100) / 100 });
      st.canMove = !hidden && !peeking;

      // ── 互动：藏身处 / 拉杆 ─────────────────────────────────────────────────────────────
      let prompt = null;
      const hide = hidden ?? st.nearest(hides, 15);
      if (hidden) prompt = '出来';
      else if (hide) prompt = hide.kind === 'crate' ? '躲进木箱' : hide.kind === 'curtain' ? '躲到帘子后' : '躲进柱影';
      else if (!lever.pulled && Math.hypot(lever.x - st.heroX, lever.y - st.heroY) < 16) prompt = '拉下拉杆';
      ctx.prompt(prompt, 'E');
      if (pressed) {
        if (hidden) { hidden = null; heroEntry.e.on = true; ctx.sfx('door'); fxSpark(hide.x, hide.y - 6, 8, 0xbfc8ff, 70, 0.3); }
        else if (hide) {
          hidden = hide; heroEntry.e.on = false; st.heroVx = 0; st.heroVy = 0; ctx.sfx('door');
          fxRing(hide.x, hide.y - 6, 2, 16, 0.26, 0xbfc8ff, 2, 0.6);
          fxSpark(hide.x, hide.y - 6, 10, 0xbfc8ff, 80, 0.32);
          for (const g of guards) {
            if (g.state === 'alert' && Math.hypot(g.x - st.heroX, g.y - st.heroY) < 70 && grid.los(g.x, g.y - 10, hide.x, hide.y)) g.sawHide = hide;
          }
          if (!said.hide) { said.hide = true; ctx.hint('躲好了。守卫走过不会发现你；再按 <b>E</b> 出来', 5); }
        } else if (!lever.pulled && Math.hypot(lever.x - st.heroX, lever.y - st.heroY) < 16) {
          lever.pulled = true; gate.open = true; ctx.sfx('door'); ctx.sfx('hit', { gain: 0.6 });
          fxRing(lever.x, lever.y - 6, 2, 26, 0.32, 0xffe08a, 3, 0.7);
          fxSpark(lever.x, lever.y - 6, 20, 0xffe08a, 170, 0.45);
          fxSpark(lever.x, lever.y - 6, 10, 0xff4030, 110, 0.35);
          fxFlash(0xffe08a, 0.35); st.cam.shake(0.5);
          ctx.objective(GATE_OBJ);
          ctx.hint('闸门开了——铁门的声音会引来守卫，先躲好等他们走开', 6);
          for (let cy = gate.y0; cy <= gate.y1; cy++) for (let cx = gate.x0; cx <= gate.x1; cx++) grid.set(cx, cy, 0);
          for (const g of guards) if (Math.hypot(g.x - gate.x, g.y - gate.y) < 260 && g.state !== 'alert') { g.state = 'investigate'; g.tx = gate.x + 8; g.ty = gate.y - 12; g.lookT = 0; }
        }
      }
      if (gate.open && gate.k < 1) {
        gate.k = Math.min(1, gate.k + dt / 0.8);
        if (gate.k >= 1) gate.entry.on = false;
      }

      // ── 线索与道具 ──────────────────────────────────────────────────────────────────────
      for (const c of clues) if (!c.taken && Math.hypot(c.x - st.heroX, c.y - st.heroY) < 13) {
        c.taken = true;
        ctx.clue({ id: c.id, who: c.who, text: c.text, source: c.source });
      }
      for (const it of items) if (!it.taken && Math.hypot(it.x - st.heroX, it.y - st.heroY) < 13) {
        it.taken = true; breath = 1; for (const g of guards) g.susp = 0;
        ctx.sfx('pickup'); ctx.audio.chime('good');
        fxRing(it.x, it.y - 5, 2, 22, 0.3, 0x7ae0a0, 2, 0.7);
        fxSpark(it.x, it.y - 5, 16, 0x7ae0a0, 150, 0.42);
        ctx.toast(`${it.name}：屏息回满，守卫的怀疑也散了`);
      }

      // ── 教学提示 ────────────────────────────────────────────────────────────────────────
      if (!said.move && t > 0.5) { said.move = true; ctx.hint('方向键 / WASD 移动 · <b>E</b> 互动', 6); }
      if (!said.map && t > 8) { said.map = true; ctx.hint('找不到路？按 <b>M</b> 看地图——屏幕边上的箭头永远指着下一步该去的地方', 8); }
      if (!said.peek && st.heroX > 200 && st.heroX < 260) { said.peek = true; ctx.hint('按住 <b>Q</b> 探头，看清下一个拐角（消耗屏息）', 7); }
      if (!said.spot && guards.some((g) => g.susp > 0.3)) { said.spot = true; ctx.hint('守卫头顶出现「？」——快躲开视线；「！」就是被发现了', 6); }

      // ── 小地图（M）：墙是暗的、地板是亮的；金色是你，青色是下一步该去的地方，红点是守卫 ────────
      const target = lever.pulled ? DOOR : lever;
      if (a.input.pressed('map') && !ctx.blocked) { minimap.toggle(); ctx.ui('ui_open', 0.5); }
      if (minimap.open) {
        minimap.update([
          { x: st.heroX, y: st.heroY, color: '#ffe08a', size: 3 },
          { x: target.x, y: target.y, color: (t % 0.8) < 0.4 ? '#8ef4ff' : '#ffffff', size: 3 },
          ...guards.map((g) => ({ x: g.x, y: g.y, color: g.state === 'alert' ? '#ff4030' : '#c8604c', size: 2 })),
        ]);
      }

      // ── 卫兵 ────────────────────────────────────────────────────────────────────────────
      const hx = st.heroX, hy = st.heroY;
      for (const g of guards) {
        if (dbgFreeze) { g.actor.step(dt, g.x, g.y, 0, 0); g.actor.s.aim = nearestLight(g.x, g.y); continue; }   // TEMP-DEBUG
        const ex = g.x, ey = g.y - 10, was = g.state;
        const sees = !hidden && (grid.sees(ex, ey, g.ang, VIEW_HALF, VIEW_RANGE, hx, hy - 8) || grid.sees(ex, ey, g.ang, 1.5, 18, hx, hy - 8));
        if (g.state !== 'alert') g.susp = Math.max(0, Math.min(1, g.susp + (sees ? dt / SUSPECT_TIME : -dt * 0.8)));
        let moving = false;
        if (g.state === 'patrol') {
          if (g.susp > 0.3) { g.state = 'suspect'; g.vx = 0; g.vy = 0; }
          else {
            const p = g.route[g.wp];
            // 走不到这个巡逻点（被家具 / 门挡住，压根没有路）：别顶着墙蹭，1 秒后换下一个点
            g.noPathT = g.mover && g.mover.noPath ? (g.noPathT || 0) + dt : 0;
            if (walkTo(g, p.x, p.y, PATROL, dt) || g.noPathT > 1) {
              g.noPathT = 0;
              if (g.wp + g.dir < 0 || g.wp + g.dir >= g.route.length) g.dir = -g.dir;
              g.wp += g.dir;
            } else moving = true;
          }
        } else if (g.state === 'suspect') {
          turnTo(g, Math.atan2(hy - 8 - ey, hx - ex), 5, dt);
          if (g.susp >= 1) { g.state = 'alert'; g.lostT = 0; g.tx = hx; g.ty = hy; ctx.sfx('alarm'); }
          else if (g.susp <= 0.05) g.state = 'patrol';
        } else if (g.state === 'alert') {
          const speed = g.frenzy ? FRENZY : CHASE;
          if (sees || g.frenzy) { g.tx = hx; g.ty = hy; g.lostT = 0; } else g.lostT += dt;
          if (g.sawHide) { g.tx = g.sawHide.x; g.ty = g.sawHide.y; }
          walkTo(g, g.tx, g.ty, speed, dt); moving = true;
          // 追不到（被门 / 家具挡住，压根没有路）：别顶着墙站桩，原地搜一圈再回去巡逻
          g.noPathT = g.mover && g.mover.noPath && g.mover.stuckT > 0.3 ? (g.noPathT || 0) + dt : 0;
          if (g.noPathT > 1.2 && !g.sawHide) { g.noPathT = 0; g.state = 'search'; g.lookT = 0; g.frenzy = false; g.tx = g.x; g.ty = g.y; }
          if (g.sawHide && Math.hypot(g.sawHide.x - g.x, g.sawHide.y - g.y) < 12) { fail(hx, hy); return; }
          if (!hidden && Math.hypot(hx - g.x, hy - g.y) < CATCH) { fail(hx, hy); return; }
          if (g.lostT > 5 && !g.sawHide) { g.state = 'search'; g.lookT = 0; g.frenzy = false; }
        } else if (g.state === 'search' || g.state === 'investigate') {
          if (g.susp >= 1) { g.state = 'alert'; g.lostT = 0; ctx.sfx('alarm'); }
          else if (walkTo(g, g.tx, g.ty, PATROL * 1.3, dt)) {
            moving = false; g.vx = 0; g.vy = 0;
            g.lookT += dt;
            g.ang += dt * 1.6;
            if (g.lookT > (g.state === 'investigate' ? 3.5 : 2.5)) g.state = 'return';
          } else moving = true;
        } else if (g.state === 'return') {
          if (g.susp > 0.3) { g.state = 'suspect'; g.vx = 0; g.vy = 0; }
          else {
            g.noPathT = g.mover && g.mover.noPath ? (g.noPathT || 0) + dt : 0;
            if (walkTo(g, g.route[g.wp].x, g.route[g.wp].y, PATROL, dt) || g.noPathT > 1.5) { g.noPathT = 0; g.state = 'patrol'; }
            else moving = true;
          }
        }
        if (moving) turnTo(g, Math.atan2(g.vy, g.vx), 7, dt);
        g.actor.step(dt, g.x, g.y, g.vx, g.vy);
        if (!moving) g.actor.faceToward(g.x + Math.cos(g.ang) * 12, g.y + Math.sin(g.ang) * 12);
        g.actor.s.aim = nearestLight(g.x, g.y);
        // 状态切换的反馈：「？」冒出来时一圈黄环，「！」按下警报时整套爆发
        if (g.state !== was) {
          if (g.state === 'suspect') { g.popT = 0.26; fxRing(g.x, g.y - 10, 2, 15, 0.28, 0xffd040, 2, 0.72); }
          else if (g.state === 'alert') { alertFx(g); st.cam.shake(0.55); }
        }
      }
      hero.s.aim = nearestLight(hx, hy);

      // ── 出口附近的追逐 ──────────────────────────────────────────────────────────────────
      const gap = Math.min(...guards.map((g) => Math.hypot(g.x - hx, g.y - hy)));
      if (chase <= 0 && chased && Math.hypot(exit.x - hx, exit.y - hy) < 200 && !won) {
        chase = CHASE_TIME;
        ctx.music('l1chase'); ctx.big('被发现了！'); ctx.objective(CHASE_OBJ);
        ctx.hud.begin({ breath: true, chase: true, objective: CHASE_OBJ, touch: TOUCH });
        alertAll(hx, hy, 320);
        fxRing(hx, hy - 6, 2, 40, 0.4, 0xff4030, 3, 0.7);
        fxSpark(hx, hy - 6, 14, 0xff4030, 150, 0.4);
      }
      if (chase > 0) {
        chase -= dt; chaseTick += dt;
        ctx.hud.set({ chase: Math.max(0, Math.min(1, (gap - 12) / 140)) });
        if (chaseTick > 0.3) { chaseTick = 0; st.cam.shake(0.22); }
        if (chase <= 0) {
          ctx.music('l1'); ctx.objective(GATE_OBJ);
          ctx.hud.begin({ breath: true, objective: GATE_OBJ, touch: TOUCH });
          for (const g of guards) g.frenzy = false;
        }
      }
      // 心跳
      beatT -= dt;
      if (beatT <= 0 && (chased || guards.some((g) => g.susp > 0.3))) { ctx.audio.beat(chased ? 1.5 : 1.1, chased ? 0.5 : 0.28); beatT = chased ? 0.55 : 0.9; }

      // ── 过关：踏过东侧小门的门槛 ────────────────────────────────────────────────────────
      if (!won && hx > DOOR.x + 1 && hy > DOOR.y0 - 6 && hy < DOOR.y1 + 6) {
        won = true; minimap.toggle(false); ctx.sfx('door'); ctx.complete({ escaped: true });
      }
    },

    onRender(r, st) {
      const cam = st.cam;
      life.draw(r.batch, 0, cam);
      life.draw(r.batch, 1, cam);
      life.lights(r);

      // 窗光：冷月光从窗口斜射进来，在窗下的地板上投出蓝紫光斑（软光 + 一束很淡的光柱）
      for (const l of windowLights) {
        if (l.x < cam.x - 60 || l.x > cam.x + app.width + 60 || l.y < cam.y - 60 || l.y > cam.y + app.height + 60) continue;
        r.addLight(l);
      }
      r.fx.style({ z: Z.SURFACE - 0.012, lit: false, blend: 'add', gain: 1 });
      for (const [tx, ty] of WINDOWS) {
        const x = tx * T + 4, y = ty * T + 7;
        if (x < cam.x - 60 || x > cam.x + app.width + 60 || y < cam.y - 60 || y > cam.y + app.height + 60) continue;
        r.fx.quad(x - 3, y - 1, x + 3, y - 1, x + 14, y + 22, x - 2, y + 22, 0x5a5cff, 0.05);
        // 尘埃：在光柱里缓缓飘动
        for (let k = 0; k < 5; k++) {
          const ph = t * 0.35 + k * 1.7 + tx;
          const mx = x + 2 + ((k * 7 + tx * 3) % 14) + Math.sin(ph) * 2.5, my = y + 2 + ((ph * 9) % 20);
          r.fx.rect(Math.round(mx), Math.round(my), 1, 1, 0xbfc8ff, 0.22 + 0.2 * Math.sin(ph * 2));
        }
      }

      // 守卫的视野锥：半透明暖红，怀疑时变亮；被墙挡住的部分不画
      for (const g of guards) {
        if (g.x < cam.x - 90 || g.x > cam.x + app.width + 90 || g.y < cam.y - 90 || g.y > cam.y + app.height + 90) continue;
        const ex = g.x, ey = g.y - 10, hot = g.state === 'alert' ? 1 : g.susp;
        r.fx.style({ z: Z.SURFACE - 0.012, lit: false, blend: 'alpha' });
        const N = 10;
        pts[0] = ex; pts[1] = ey;
        for (let k = 0; k <= N; k++) {
          const an = g.ang - VIEW_HALF + (2 * VIEW_HALF * k) / N, cx = Math.cos(an), cy = Math.sin(an);
          let d = 0;
          while (d < VIEW_RANGE && !grid.solidAt(ex + cx * (d + 4), ey + cy * (d + 4))) d += 4;
          pts[2 + k * 2] = ex + cx * d; pts[3 + k * 2] = ey + cy * d;
          RAY[k * 2] = cx; RAY[k * 2 + 1] = cy; RAYD[k] = d;
        }
        r.fx.poly(pts, 0xff5040, 0.1 + hot * 0.2, N + 2);
        // 预警线：锥的两条边是亮线，怀疑越深越亮；被发现的瞬间整圈转白
        r.fx.style({ z: Z.SURFACE - 0.012, lit: false, blend: 'add', gain: 1.25 });
        const edge = g.popT > 0.2 ? 0xffffff : hot >= 1 ? 0xff8a70 : 0xff5040, edgeA = 0.22 + hot * 0.5;
        r.fx.line(ex, ey, pts[2], pts[3], 1, edge, edgeA);
        r.fx.line(ex, ey, pts[2 + N * 2], pts[3 + N * 2], 1, edge, edgeA);
        // 往外扫的流动虚线：只在起疑 / 警报时出现，越接近被发现扫得越快
        if (hot > 0.05) {
          const sp = 22 + hot * 54, len = hot >= 1 ? 5 : 3;
          for (let k = 1; k < N; k++) {
            const cx = RAY[k * 2], cy = RAY[k * 2 + 1], max = RAYD[k];
            for (let j = 0; j < 3; j++) {
              const d = (t * sp + k * 11 + j * 24) % 72;
              if (d + len > max) continue;
              r.fx.line(ex + cx * d, ey + cy * d, ex + cx * (d + len), ey + cy * (d + len), 1, edge, 0.18 + hot * 0.42);
            }
          }
        }
        // a small glow at the guard's head so he reads in the dark, brighter when he is suspicious
        r.addLight({ x: Math.round(ex), y: Math.round(ey), color: hexToLinear(0xff6a50), intensity: 0.22 + hot * 0.5, radius: 14 + hot * 10, kind: 'point' });
      }

      // 线索与道具：一点冷光
      r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.3 });
      for (const c of clues) if (!c.taken) {
        const bob = Math.round(Math.sin(t * 3 + c.x) * 1);
        r.fx.rect(c.x - 2, c.y - 5 + bob, 5, 6, 0xd8d0ff, 0.9);
        r.fx.rect(c.x - 1, c.y - 4 + bob, 3, 1, 0x6a5ce0, 0.9);
      }
      for (const it of items) if (!it.taken) {
        const bob = Math.round(Math.sin(t * 2.4 + it.x) * 1);
        r.fx.rect(it.x - 2, it.y - 5 + bob, 4, 4, 0x7ae0a0, 0.9);
        r.fx.rect(it.x - 1, it.y - 6 + bob, 2, 1, 0xc8ffd8, 0.9);
      }

      // 头顶的「？」与「！」：弹出来的那一下是白芯、位置往上跳
      for (const g of guards) {
        const mark = g.state === 'alert' ? GLYPH_E : g.susp > 0.25 ? GLYPH_Q : null;
        if (mark) {
          const pop = g.popT > 0, jump = pop ? Math.round(g.popT * 22) : 0;
          const gx = Math.round(g.x) - (mark[0].length >> 1), gy = Math.round(g.y) - 40 - jump;
          r.fx.style({ z: 0, lit: false, blend: 'alpha' });
          for (let j = 0; j < mark.length; j++) for (let i = 0; i < mark[j].length; i++) if (mark[j][i] === '#') r.fx.rect(gx + i + 1, gy + j + 1, 1, 1, 0x000000, 0.7);
          const ink = pop && g.popT > 0.2 ? 0xffffff : g.state === 'alert' ? 0xff4030 : 0xffd040;
          for (let j = 0; j < mark.length; j++) for (let i = 0; i < mark[j].length; i++) if (mark[j][i] === '#') r.fx.rect(gx + i, gy + j, 1, 1, ink, 1);
        }
        // 怀疑读条：一格一格往上填，填满就是「！」；最后一格是白芯，越接近填满闪得越快
        if (g.state !== 'alert' && g.susp > 0.02) {
          const n = 7, lit = Math.min(n, Math.ceil(g.susp * n)), bx = Math.round(g.x) - n, by = Math.round(g.y) - 31;
          r.fx.style({ z: 0, lit: false, blend: 'alpha' });
          r.fx.rect(bx - 1, by - 1, n * 2 + 1, 4, 0x000000, 0.7);
          const blink = g.susp > 0.55 && Math.sin(t * (9 + g.susp * 34)) > 0;
          for (let i = 0; i < n; i++) {
            if (i >= lit) { r.fx.rect(bx + i * 2, by, 1, 2, 0x3a3040, 1); continue; }
            r.fx.rect(bx + i * 2, by, 1, 2, i === lit - 1 && blink ? 0xffffff : g.susp > 0.7 ? 0xff4030 : 0xffd040, 1);
          }
        }
      }

      // 躲起来时：木箱缝里 / 帘子后 / 柱影里露出的两点眼睛
      if (hidden) {
        const hx = Math.round(hidden.x), hy = Math.round(hidden.y);
        const blink = (t % 2.6) < 0.12 ? 0 : 1;
        r.fx.style({ z: 0, lit: false, blend: 'alpha' });
        r.fx.rect(hx - 2, hy - 9, 1, blink, 0xe8f0ff, 1);
        r.fx.rect(hx + 1, hy - 9, 1, blink, 0xe8f0ff, 1);
      }

      // 探头：屏幕压暗成一个窄椭圆
      if (peek > 0.02) {
        const cx = st.heroX + Math.cos(hero.s.dir * (Math.PI / 4)) * 34, cy = st.heroY - 12 + Math.sin(hero.s.dir * (Math.PI / 4)) * 34;
        r.fx.style({ z: 0, lit: false, blend: 'alpha' });
        const x0 = Math.floor(cam.x), y0 = Math.floor(cam.y), W = app.width, H = app.height, a = 0.93 * peek;
        for (let j = 0; j < H; j++) {
          const dy = (y0 + j - cy) / 62, inside = dy * dy < 1;
          const half = inside ? 168 * Math.sqrt(1 - dy * dy) : 0;
          const l = Math.max(0, Math.floor(cx - half) - x0), rr = Math.min(W, Math.ceil(cx + half) - x0);
          if (l > 0) r.fx.rect(x0, y0 + j, l, 1, 0x000000, a);
          if (rr < W) r.fx.rect(x0 + rr, y0 + j, W - rr, 1, 0x000000, a);
        }
      }

      // 出口：门外是月光——一盏冷光灯 + 门槛上的光斑，远处也能看见「那边有光」
      if (DOOR.x > cam.x - 150 && DOOR.x < cam.x + app.width + 60 && DOOR.y > cam.y - 130 && DOOR.y < cam.y + app.height + 70) {
        const k = 0.5 + 0.5 * Math.sin(t * 1.7);
        r.addLight({ x: DOOR.x + 16, y: DOOR.y0 + 12, color: hexToLinear(0x9fb4ff), intensity: 0.95, radius: 84, kind: 'point', important: true });
        r.fx.style({ z: Z.SURFACE - 0.012, lit: false, blend: 'add', gain: 1.2 });
        r.fx.quad(DOOR.x - 30, DOOR.y0 + 6, DOOR.x + 2, DOOR.y0 + 4, DOOR.x + 2, DOOR.y0 + 16, DOOR.x - 30, DOOR.y0 + 14, 0x8fa8ff, 0.06 + 0.03 * k);
        r.fx.rect(DOOR.x, DOOR.y0, 40, 24, 0x6f8cff, 0.03 + 0.02 * k);
      }

      // 指引箭头：永远指向下一步（先拉杆，拉完去小门）
      const tg = lever.pulled ? DOOR : lever;
      drawGuideArrow(r, cam, st.W, st.H, tg.x, tg.y, t, lever.pulled ? 0x9fe8ff : 0xffd870);

      // 密室门口的一盏灯：让那个门洞从回廊里一眼可见
      const sdx = 79 * T, sdy = 13 * T;
      if (sdx > cam.x - 90 && sdx < cam.x + app.width + 90 && sdy > cam.y - 90 && sdy < cam.y + app.height + 90) {
        r.addLight({ x: sdx, y: sdy, color: hexToLinear(0xffc878), intensity: 0.85, radius: 44, kind: 'point' });
      }

      // 拉杆本身在发光：远远就能看见「那里有个能拉的东西」
      if (!lever.pulled) {
        const lx = lever.x, ly = lever.y - 6;
        if (lx > cam.x - 70 && lx < cam.x + app.width + 70 && ly > cam.y - 70 && ly < cam.y + app.height + 70) {
          const k = 0.5 + 0.5 * Math.sin(t * 4);
          r.addLight({ x: lx, y: ly, color: hexToLinear(0xffd070), intensity: 0.75, radius: 32, kind: 'point' });
          r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.4 });
          r.fx.star(lx, ly - 1, 3 + k * 2, 0xffe08a, 0.5 + 0.4 * k);
        }
      }

      // 爆发特效：冲击环 → 火花 → 全屏闪
      r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.3 });
      fxDraw(r, cam);
    },
  });

  // ── 画在角色之间的物件 ────────────────────────────────────────────────────────────────
  function drawCurtain(r, h) {
    const x = h.ax * T + 4, y = h.ay * T + 7, me = hidden === h;
    const sway = me ? Math.round(Math.sin(t * 4) * 1) : 0;
    r.batch.style(STYLE);
    r.batch.rect(x - 8, y - 9, 16, 1, GOLD[1]);
    for (let i = 0; i < 14; i++) {
      const bulge = me && i >= 4 && i <= 9 ? 1 : 0;
      r.batch.rect(x - 7 + i + (i > 6 ? sway : 0), y - 8, 1, 8 + bulge + (i & 1), (i % 4) < 2 ? DRAPE[2] : DRAPE[1]);
    }
  }
  function drawLever(r) {
    const x = lever.x, y = lever.y - 1;
    r.batch.style(STYLE);
    r.batch.rect(x - 3, y - 4, 6, 4, WALL[4]);
    r.batch.rect(x - 2, y - 3, 4, 2, WALL[1]);
    const tilt = lever.pulled ? 3 : -3;
    r.batch.rect(x - 1, y - 3, 1, 1, STEEL[3]);
    r.batch.rect(x + (tilt > 0 ? 0 : -1), y - 5, 1, 2, STEEL[3]);
    r.batch.rect(x + tilt - (tilt > 0 ? 0 : 1), y - 7, 2, 2, lever.pulled ? TABARD_RED[3] : GOLD[3]);
  }
  function drawGate(r) {
    if (gate.k >= 1) return;
    const lift = Math.round(gate.k * 20);
    r.batch.style(STYLE);
    for (let i = 0; i < gate.w; i += 4) {
      r.batch.rect(gate.x + i, gate.y - 18 - lift, 2, 18, STEEL[2]);
      r.batch.rect(gate.x + i, gate.y - 18 - lift, 1, 18, STEEL[3]);
    }
    r.batch.rect(gate.x, gate.y - 18 - lift, gate.w, 2, STEEL[1]);
    r.batch.rect(gate.x, gate.y - 10 - lift, gate.w, 2, STEEL[1]);
    r.batch.rect(gate.x, gate.y - 3 - lift, gate.w, 3, STEEL[1]);
  }

  function fail(x, y) {
    if (dead || won) return;
    dead = true;
    // 被抓：脚下两圈收紧的红环 + 迸开的火花 + 全屏红闪
    fxRing(x, y - 6, 26, 4, 0.22, 0xff4030, 3, 0.7);
    fxRing(x, y - 6, 2, 34, 0.4, 0xff4030, 3, 0.7);
    fxSpark(x, y - 6, 26, 0xff4030, 200, 0.5);
    fxFlash(0xff4030, 1);
    ctx.fail('被卫兵抓住了');
  }

  const pts = new Float32Array(2 + 2 * 11);
  const RAY = new Float32Array(2 * 11), RAYD = new Float32Array(11);
  const scene = stage.scene, inspect = scene.inspect;
  scene.exit = () => { if (minimap) { minimap.dispose(); minimap = null; } };
  scene.inspect = () => ({
    ...inspect(),
    start: [start.x, start.y], exit: [exit.x, exit.y], guards: guards.length,
    states: guards.map((g) => `${g.id}:${g.state}:${g.susp.toFixed(2)}`),
    hidden: hidden ? hidden.kind : null, peek: +peek.toFixed(2), breath: +breath.toFixed(2),
    lever: lever.pulled, gate: gate.open, chase: +Math.max(0, chase).toFixed(1),
    hides: hides.length, torches: lamps.length, clues: clues.filter((c) => c.taken).length,
  });
  // TEMP-DEBUG: 自动化通关脚本用的句柄（交付前删）
  scene.__dbg = {
    stage, grid, guards, lever, gate, hides, clues, items, rows: ROWS,
    fx: { ring: fxRing, spark: fxSpark, flash: fxFlash, alert: alertFx },
    freeze(v) { dbgFreeze = !!v; if (v) for (const g of guards) { g.state = 'patrol'; g.susp = 0; g.frenzy = false; g.sawHide = null; } },
  };
  return scene;
}
