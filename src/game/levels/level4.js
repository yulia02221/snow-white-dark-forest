// src/game/levels/level4.js — 第四关「三访木屋」：白雪独自守着玄关，三位访客依次敲门。
// 推理玩法：隔着门问话（她会说三句话）→ 用「屋里查到的事实 / 门缝里看到的 / 隔门试探出来的」去对证 →
// 指出一处矛盾她就是女巫。观察与试探的结果和身份无关（真婆婆也可能影子长角）——可疑 ≠ 有罪。
// 单屏顶视角：木屋玄关 + 南墙外的夜林。访客顺序、谁是女巫、哪一句是谎话每局随机。
import {
  bakeScene, parseGrid, gridBuilder, Z, rampFrom, rampAt, buildPalette, registerPalette, getPalette, hexToLinear, mixRamps,
  createPlanks, blockNormal, BLOCK_N, textureStep, bakeOcclusion, shapeNormals, pick01,
  createLife, createLamp, makeStyle, materialId, makeRng,
} from '../../../engine/pixelcore.js';
import { createGrid, createStage } from '../kit/topdown.js';
import { createSnow, createGranny, charRamps } from '../chars/index.js';
import { PATIENCE, COST, FACTS, LOOKS, TESTS, STMT, judge, rollVisit, claimsFor } from './level4-data.js';

// ── world geometry (px) ────────────────────────────────────────────────────────────────────
const WH = 30;                                   // wall height: a wall's south face is drawn WH rows above its south edge
const IN_X0 = 40, IN_X1 = 440;                   // the room's floor
const IN_Y0 = 32, IN_Y1 = 208;                   // … its last 30 rows lie under the south wall's top and face
const DOOR = { x: 228, y: 186, w: 24, h: 30 };   // on the south wall's outer face
const WIN = { x: 162, y: 191, w: 24, h: 15 };    // the small window beside the door
const DOOR_SPOT = { x: 240, y: 170 };            // where the hero stands to answer the door
const LAMP = { x: 76, y: 120 };                  // the oil lamp on the table
const TABLE = { x: 44, y: 124, w: 44, topH: 14, frontH: 3 };
const BENCH = { x: 394, y: 128, w: 42, topH: 10, frontH: 3 };
const PEEK = { max: 3, cool: 1.5, zoom: 2, vx: 240, vy: 232, slit: { x: 214, y: 28, w: 52, h: 224 } };

// ── palette ────────────────────────────────────────────────────────────────────────────────
const FLOOR = rampFrom([0x120c0a, 0x3a2618, 0x6a4a2c, 0x9c7648, 0xc8a070], 9);   // the room's planks
const WALL = rampFrom([0x0e0a0a, 0x2e1e14, 0x54382a, 0x7c5a40, 0xa88460], 9);    // the log walls
const ROOF = rampFrom([0x07080c, 0x14161e, 0x242632, 0x3a3c4c], 6);             // the wall tops at night
const GROUND = rampFrom([0x05070a, 0x0e1614, 0x18261e, 0x26382a, 0x364a34], 8); // the forest floor
const BARK = rampFrom([0x060608, 0x141210, 0x241c18, 0x382c24], 5);
const LEAF = rampFrom([0x060a08, 0x10201a, 0x1c3428, 0x2c4a38], 5);
const DOORW = rampFrom([0x140c0a, 0x40261a, 0x6e4428, 0x9a6a3c], 7);            // the door and the frames
const GLASS = rampFrom([0x0c1424, 0x1c2c4c, 0x3c5c8c, 0x7c9ccc], 5);            // moonlit glass
const COAT = rampFrom([0x0c1a12, 0x1c3c24, 0x2c5c34, 0x4c8048], 5);             // the huntsman's old coat
const FUR = rampFrom([0x1c140e, 0x4c3a26, 0x84684a, 0xb89c78], 4);
const IRON = rampFrom([0x101216, 0x343a44, 0x646c7c, 0x9ca4b4], 5);
const JUG = rampFrom([0x1a1218, 0x4a3440, 0x80606a, 0xb898a0], 5);
const RUG = rampFrom([0x2a0c10, 0x6a1c20, 0x9c3030, 0xc05848], 5);
const STRAW = rampFrom([0x2a200e, 0x6c5420, 0xa88c38, 0xd8bc60], 5);
const NIGHT = rampFrom([0x04050a, 0x0a0e1c, 0x141c34, 0x243050, 0x3c4c70], 6);  // what the door crack shows
const FIRE = rampFrom([0x8a4a1a, 0xf0a040, 0xfff0c0], 4);
const WATER = rampFrom([0x0c1a2c, 0x1c3c5c, 0x3c6c94], 4);

const LAMP_C = hexToLinear(0xffb86b);            // the oil lamp
const MOON_C = hexToLinear(0x7f9fe0);            // the moon
const GLOW = { apple: 0x9a1a22, silk: 0x7a58c8, granny: 0xf0b848 };   // the light under the door, per visitor
const GLOW_LIN = { apple: hexToLinear(0x9a1a22), silk: hexToLinear(0x7a58c8), granny: hexToLinear(0xf0b848) };
const FILL = [0.03, 0.035, 0.05];

let ready = false;
function setup() {
  if (ready) return;
  registerPalette('l4', buildPalette({
    ramps: [FLOOR, WALL, ROOF, GROUND, BARK, LEAF, DOORW, GLASS, COAT, FUR, IRON, JUG, RUG, STRAW, NIGHT, FIRE, WATER,
      ...charRamps('snow', 'grannies'),
      ...mixRamps([FLOOR.slice(2, 8), WALL.slice(2, 8)], [[0.6, 1.4].map((k) => LAMP_C.map((c) => c * k))], { fill: FILL, steps: 8, from: 0, to: 1 }),
      ...mixRamps([FLOOR.slice(2, 8), WALL.slice(2, 8)], [MOON_C.map((c) => c * 1.3)], { fill: FILL, steps: 7, from: 0, to: 1 }),
      ...mixRamps([FLOOR.slice(3, 7)], [GLOW_LIN.apple, GLOW_LIN.silk, GLOW_LIN.granny], { fill: FILL, steps: 5, from: 0, to: 1 }),
      ...mixRamps([GROUND.slice(1, 6), ROOF.slice(1, 5)], [MOON_C.map((c) => c * 1.2)], { fill: FILL, steps: 6, from: 0, to: 1 }),
    ],
    colors: [0x000000, 0xbfd0ff, GLOW.apple, GLOW.silk, GLOW.granny],
  }));
  ready = true;
}

// ── the map: 60 × 34 tiles of 8 px = 480 × 272 ──────────────────────────────────────────────
const g = gridBuilder(60, 34, '.');
g.rect('#', 3, 0, 56, 3)                          // the north wall (its south face is the room's back wall)
  .rect('#', 3, 0, 4, 26).rect('#', 55, 0, 56, 26)   // the side walls
  .rect('#', 3, 26, 56, 26)                       // the south wall, with the door in it
  .put('S', 30, 14);
const ROWS = g.rows();
// what the hero can walk on: the south wall's top and face hide 30 rows of floor, so the walkable floor ends above them
const gc = gridBuilder(60, 34, '.');
gc.rect('#', 3, 0, 56, 3).rect('#', 3, 0, 4, 26).rect('#', 55, 0, 56, 26).rect('#', 3, 22, 56, 26)
  .rect('t', 5, 15, 10, 18)                      // the table
  .rect('b', 32, 19, 32, 21)                     // the broom
  .rect('c', 49, 16, 54, 18);                    // the bench
const COLL = gc.rows();

// ── per-frame styles and lights (hoisted: nothing is allocated per tick) ────────────────────
const UNLIT = makeStyle({ z: 0.37, occ: 0, emis: 0, outline: null, shade: 'flat', mat: materialId({ unlit: true }) });
const TELL = makeStyle({ z: 0.355, occ: 0, emis: 0, outline: null, shade: 'flat', mat: materialId({ unlit: true }) });
const FX_FLOOR = { z: Z.SURFACE - 0.004, lit: false, blend: 'alpha', gain: 1, air: false, on: null, absorb: 1 };
const FX_AIR = { z: 0.34, lit: false, blend: 'alpha', gain: 1, air: true, on: null, absorb: 1 };
const L_WEDGE = { x: 0, y: 0, color: GLOW_LIN.apple, intensity: 0, radius: 46, kind: 'point', soft: true, aspect: 0.5, gi: 0.25, name: 'wedge' };
const L_CRACK = { x: 0, y: 0, color: GLOW_LIN.apple, intensity: 0, radius: 30, kind: 'point', gi: 0.4, name: 'crack' };
const L_HERO = { x: 0, y: 0, color: [1, 0.78, 0.5], intensity: 0.4, radius: 42, kind: 'point', soft: true, gi: 0.2, name: 'hero' };
const L_PEEK = { x: 0, y: 0, color: MOON_C, intensity: 1.25, radius: 78, kind: 'point', important: true, name: 'peekmoon' };
const SHADOW = new Float32Array([236, 178, 246, 178, 248, 160, 244, 152, 237, 152, 233, 160]);

export function createLevel4(app, ctx) {
  setup();
  const grid = createGrid(COLL, 8, { solidChars: '#tbc' });
  const parsed = parseGrid(ROWS);
  const start = parsed.marks.get('S')?.[0] ?? { x: 240, y: 120 };

  const hero = createSnow();
  const cast = { apple: createGranny('apple'), silk: createGranny('silk'), granny: createGranny('granny') };
  for (const k in cast) { cast[k].step(0, PEEK.vx, PEEK.vy, 0, 0); cast[k].face('down'); }

  // 每局随机：出场顺序、谁是女巫（浆果婆婆永远是真人）、每位访客的观察/试探结果、哪一句是谎话
  // （开发用：?flags=l4seed:123 固定这一局）
  const seed = Number(ctx.save.flags.l4seed);
  const ROLL = rollVisit(seed ? makeRng(seed) : undefined);
  const ORDER = ROLL.order, WITCHES = ROLL.witches;

  let t = 0, phase = 'intro', timer = 1.8, vi = -1;
  const accepted = [false, false, false];
  const exposed = [];                                   // 被指认出来的女巫
  const facts = new Map();                              // 已掌握的事实（屋里查到的 / 门缝看到的 / 试探出来的）
  let hunger = 3, poisoned = false, cough = 0, beatT = 0, peek = 0, peekCool = 0, fire = null;
  let patience = PATIENCE, asked = false, looked = false, tested = false, claims = null;

  const life = createLife({ view: [app.width, app.height], seed: 7 });
  const lamp = life.add(createLamp({
    x: LAMP.x, y: LAMP.y, color: 0xffb86b, radius: 96, intensity: 1.3, model: 'flame', important: true,
    fixture: 'lantern', z: 0.37, name: 'oillamp', palette: getPalette('l4'),
  }));
  void lamp;

  const stage = createStage(app, ctx, {
    grid, hero, palette: 'l4', speed: 56, start: { x: start.x, y: start.y }, focusY: 0.56,
    hud: {
      hunger: 3, breath: true, patience: PATIENCE, objective: '屋里只有你一个人',
      touch: { buttons: [{ label: '探头', action: 'peek', hold: true }, { label: '问话', action: 'interact' }, { label: '试探', action: 'probe' }, { label: '指认', action: 'special' }] },
    },
    env: {
      ambient: { near: [0.04, 0.045, 0.07], far: [0.05, 0.05, 0.08], form: 0.5 },
      sun: { dir: [0.25, 0.97], color: [0.5, 0.62, 1], intensity: 0.3, wrap: 0.6, cast: { floor: 0.3, floorFar: 0.6 } },
      gi: { sky: [0.03, 0.04, 0.07], emissiveGain: 2.2 },
      dark: 0.8, darkFar: 0.5, darkAmbient: 0.7,
      lights: { wobble: 0.18, dither: 0.02, normal: 0.5, soak: 40, shadow: 2, shadowMin: 0.3, penumbra: 0.2 },
      bloom: { threshold: 0.9, intensity: 1.4, radius: 8, halo: 0, emissive: 0.3, glow: { gain: 1.6, radius: 7 } },
      toe: [0.005, 0.006, 0.009, 5], toeAlbedo: [0.3, 0.014, 0], actorLight: [0.1, 0.11, 0.16],
      litClamp: 0.62, emissiveGain: 0.5, grade: { dither: 0, ditherFar: 0, saturation: 1.05 },
    },
    bake(a) {
      return bakeScene({
        seed: 41, view: [a.width, a.height], grid: parsed,
        layers: [{ name: 'play', z: Z.SURFACE, parallax: 1, finish: true }],
        stages: [
          { name: 'floor', paint(c) {
            const Sf = c.surface, P = c.layers.play, seed = c.seed;
            const zb = Math.round(Z.SURFACE * 255);
            const planks = createPlanks({ width: 9, length: 68, jitter: 0.45, seed: seed + 3 });
            for (let y = 0; y < Sf.h; y++) for (let x = 0; x < Sf.w; x++) {
              const i = y * Sf.w + x;
              if (Sf.solid[i]) continue;
              if (x >= IN_X0 && x < IN_X1 && y >= IN_Y0 && y < IN_Y1) {
                const b = planks.at(x, y);
                blockNormal(b, seed + 1, { tilt: 0.35 });
                P.brush({ z: Z.SURFACE, occ: 0, emis: 0, nx: BLOCK_N.nx, ny: -0.72 });
                P.zb = zb + (b.joint ? 3 : 0);
                P.put(x, y, b.joint ? rampAt(FLOOR, 2) : rampAt(FLOOR, 4 + textureStep(x, y, seed, { block: b, mid: 0, small: 0.02 })));
              } else {
                // the forest floor: dark, moonlit, with a trodden path that widens away from the door
                const path = y >= 216 && Math.abs(x - 240) < 9 + (y - 216) * 0.32;
                const step = textureStep(x, y, seed + 9, { align: 'none', mid: 1, small: 0.03 });
                P.brush({ z: Z.SURFACE, occ: 0, emis: 0, nx: (pick01(x >> 3, y >> 3, seed) - 0.5) * 0.3, ny: -0.72 });
                P.zb = zb + (path ? -1 : 0);
                P.put(x, y, rampAt(GROUND, (path ? 5 : 3) + step));
              }
            }
            P.brush({ nx: 0, ny: 0, z: Z.SURFACE, occ: 255, emis: 0 });
          } },
          { name: 'walls', paint(c) {
            const Sf = c.surface, P = c.layers.play, seed = c.seed + 1;
            const zb = Math.round(Z.SURFACE * 255);
            const logs = createPlanks({ width: 8, length: 240, jitter: 0.12, gap: 1, nails: false, seed: seed + 7 });
            for (let y = 0; y < Sf.h; y++) for (let x = 0; x < Sf.w; x++) {
              const i = y * Sf.w + x;
              if (!Sf.solid[i]) continue;
              if (Sf.dn[i] === 1) {
                // the south face: horizontal logs, each with the round normal of its own cross-section
                for (let k = 0; k < WH; k++) {
                  const yy = y - k;
                  if (yy < 0) continue;
                  const b = logs.at(x, yy);
                  const ny = b.joint ? 0 : ((b.ly - (b.h - 1) / 2) / ((b.h - 1) / 2)) * 0.62;
                  P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: (pick01(b.row, 3, seed) - 0.5) * 0.24, ny });
                  P.zb = zb - 6 + (b.joint ? 3 : 0);
                  P.put(x, yy, b.joint ? rampAt(WALL, 1) : rampAt(WALL, 4 + textureStep(x, yy, seed, { block: b, mid: 0, small: 0.02 })));
                }
              }
              const ty = y - WH;
              if (ty >= 0) {
                P.brush({ z: Z.PROP, occ: 255, emis: 0, nx: 0, ny: -0.72 });
                P.zb = zb - 12;
                P.put(x, ty, rampAt(ROOF, 2 + textureStep(x, ty, seed + 5, { align: 'none', mid: 0, small: 0.03 })));
              }
            }
            P.brush({ nx: 0, ny: 0, z: Z.SURFACE, occ: 255, emis: 0 });
          } },
          { name: 'props', paint(c) {
            const P = c.layers.play, seed = c.seed + 2;
            const zb = Math.round(Z.SURFACE * 255);
            const zFace = zb - 7, zProp = zb - 8, zTop = zb - 10;

            // the door: a frame, vertical planks, iron hinges, a ring handle
            P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zFace;
            P.rect(DOOR.x - 3, DOOR.y - 3, DOOR.w + 6, DOOR.h + 3, rampAt(DOORW, 5));
            P.rect(DOOR.x, DOOR.y, DOOR.w, DOOR.h, rampAt(DOORW, 3));
            for (let px = DOOR.x + 6; px < DOOR.x + DOOR.w; px += 6) P.vline(px, DOOR.y, DOOR.y + DOOR.h - 1, rampAt(DOORW, 1));
            P.hline(DOOR.x, DOOR.x + DOOR.w - 1, DOOR.y, rampAt(DOORW, 5));
            P.hline(DOOR.x, DOOR.x + DOOR.w - 1, DOOR.y + DOOR.h - 1, rampAt(DOORW, 0));
            P.rect(DOOR.x - 1, DOOR.y + 5, 5, 2, rampAt(IRON, 2));
            P.rect(DOOR.x - 1, DOOR.y + 21, 5, 2, rampAt(IRON, 2));
            P.rect(DOOR.x + DOOR.w - 6, DOOR.y + 13, 3, 3, rampAt(IRON, 3));
            P.put(DOOR.x + DOOR.w - 5, DOOR.y + 14, rampAt(IRON, 0));
            shapeNormals(P, DOOR.x, DOOR.y, DOOR.w, DOOR.h, 'box', { bevel: 2 });

            // the small window beside it: a frame, a cross of mullions, cold moonlit glass
            P.zb = zFace;
            P.rect(WIN.x - 2, WIN.y - 2, WIN.w + 4, WIN.h + 4, rampAt(DOORW, 5));
            P.brush({ z: Z.PROP, occ: 0, emis: 70, nx: 0, ny: 0 });
            P.rect(WIN.x, WIN.y, WIN.w, WIN.h, rampAt(GLASS, 2));
            P.rect(WIN.x + 1, WIN.y + 1, 5, 4, rampAt(GLASS, 3));
            P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 });
            P.vline(WIN.x + (WIN.w >> 1), WIN.y, WIN.y + WIN.h - 1, rampAt(DOORW, 4));
            P.hline(WIN.x, WIN.x + WIN.w - 1, WIN.y + (WIN.h >> 1), rampAt(DOORW, 4));
            P.rect(WIN.x - 3, WIN.y + WIN.h + 2, WIN.w + 6, 2, rampAt(DOORW, 4));

            // the table against the left wall, with the water jug on it
            P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: -0.72 }); P.zb = zTop;
            P.rect(TABLE.x, TABLE.y, TABLE.w, TABLE.topH, rampAt(WALL, 6));
            for (let px = TABLE.x + 11; px < TABLE.x + TABLE.w; px += 11) P.vline(px, TABLE.y, TABLE.y + TABLE.topH - 1, rampAt(WALL, 4));
            shapeNormals(P, TABLE.x, TABLE.y, TABLE.w, TABLE.topH, 'box', { bevel: 1 });
            P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zProp;
            P.rect(TABLE.x, TABLE.y + TABLE.topH, TABLE.w, TABLE.frontH, rampAt(WALL, 3));
            P.rect(TABLE.x + 2, TABLE.y + TABLE.topH + TABLE.frontH, 4, 9, rampAt(WALL, 3));
            P.rect(TABLE.x + TABLE.w - 6, TABLE.y + TABLE.topH + TABLE.frontH, 4, 9, rampAt(WALL, 3));
            P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zTop - 2;
            P.rect(52, 109, 12, 17, rampAt(JUG, 3));
            shapeNormals(P, 52, 109, 12, 17, 'cylinder', { tilt: [0.3, 0.6, 0.85] });
            P.rect(55, 105, 6, 4, rampAt(JUG, 3));
            P.hline(54, 60, 105, rampAt(JUG, 5));
            P.rect(56, 106, 4, 2, rampAt(WATER, 2));
            P.hline(53, 62, 118, rampAt(JUG, 1));

            // the huntsman's old coat on a peg of the back wall
            const Cx = 298, Cy = 5;
            P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zFace;
            P.rect(Cx + 14, Cy - 3, 2, 3, rampAt(IRON, 2));
            P.rect(Cx + 6, Cy, 18, 6, rampAt(COAT, 3));
            P.rect(Cx + 8, Cy + 6, 14, 17, rampAt(COAT, 2));
            P.rect(Cx + 2, Cy + 3, 5, 16, rampAt(COAT, 2));
            P.rect(Cx + 23, Cy + 3, 5, 16, rampAt(COAT, 2));
            P.rect(Cx + 9, Cy, 12, 4, rampAt(FUR, 2));
            P.rect(Cx + 10, Cy + 1, 10, 2, rampAt(FUR, 3));
            P.rect(Cx + 8, Cy + 14, 14, 2, rampAt(FUR, 1));
            P.hline(Cx + 8, Cx + 21, Cy + 22, rampAt(COAT, 1));
            P.vline(Cx + 15, Cy + 6, Cy + 21, rampAt(COAT, 1));
            shapeNormals(P, Cx, Cy, 30, 24, 'cylinder', { tilt: [0.4, 0.65, 0.85] });

            // a shelf on the back wall with two jars and a tin
            P.zb = zFace;
            P.rect(108, 15, 46, 2, rampAt(WALL, 5));
            P.rect(112, 9, 6, 6, rampAt(JUG, 3));
            P.hline(112, 117, 9, rampAt(JUG, 5));
            P.rect(122, 11, 5, 4, rampAt(JUG, 4));
            P.rect(138, 7, 9, 8, rampAt(IRON, 2));
            P.hline(138, 146, 7, rampAt(IRON, 3));

            // seven lamp hooks on the back wall: six empty, one still holds a spare miner's lamp
            P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zFace;
            for (let k = 0; k < 7; k++) {
              const hx = 344 + k * 9;
              P.rect(hx, 9, 2, 2, rampAt(IRON, 3));
              P.put(hx, 11, rampAt(IRON, 1));
            }
            P.rect(362, 12, 5, 7, rampAt(IRON, 2));
            P.rect(363, 14, 3, 3, rampAt(FIRE, 2));
            P.put(364, 15, rampAt(FIRE, 3));
            P.hline(362, 366, 12, rampAt(IRON, 4));

            // the broom standing behind the door
            P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zProp;
            P.rect(258, 150, 2, 20, rampAt(WALL, 4));
            P.rect(256, 170, 6, 8, rampAt(STRAW, 3));
            P.hline(256, 261, 170, rampAt(STRAW, 1));
            P.vline(258, 171, 177, rampAt(STRAW, 2));
            P.vline(260, 171, 177, rampAt(STRAW, 2));

            // the bench by the right wall, with a pair of small boots on it
            P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: -0.72 }); P.zb = zTop;
            P.rect(BENCH.x, BENCH.y, BENCH.w, BENCH.topH, rampAt(WALL, 5));
            shapeNormals(P, BENCH.x, BENCH.y, BENCH.w, BENCH.topH, 'box', { bevel: 1 });
            P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zProp;
            P.rect(BENCH.x, BENCH.y + BENCH.topH, BENCH.w, BENCH.frontH, rampAt(WALL, 3));
            P.rect(BENCH.x + 3, BENCH.y + BENCH.topH + BENCH.frontH, 4, 8, rampAt(WALL, 2));
            P.rect(BENCH.x + BENCH.w - 7, BENCH.y + BENCH.topH + BENCH.frontH, 4, 8, rampAt(WALL, 2));
            P.rect(BENCH.x + 10, BENCH.y - 6, 5, 9, rampAt(FUR, 1));
            P.rect(BENCH.x + 10, BENCH.y + 1, 7, 3, rampAt(FUR, 2));
            P.rect(BENCH.x + 19, BENCH.y - 5, 5, 8, rampAt(FUR, 1));
            P.rect(BENCH.x + 19, BENCH.y + 1, 7, 3, rampAt(FUR, 2));

            // the rug in front of the door
            const Rx = 212, Ry = 128, Rw = 56, Rh = 30;
            P.brush({ z: Z.SURFACE, occ: 0, emis: 0, nx: 0, ny: -0.72 }); P.zb = zb - 1;
            P.rect(Rx, Ry, Rw, Rh, rampAt(RUG, 3));
            P.rect(Rx + 2, Ry + 2, Rw - 4, Rh - 4, rampAt(RUG, 4));
            P.rect(Rx + 4, Ry + 4, Rw - 8, Rh - 8, rampAt(RUG, 2));
            for (let k = 0; k < 5; k++) { P.rect(Rx + 12 + k * 7, Ry + 12, 3, 3, rampAt(RUG, 4)); P.rect(Rx + 15 + k * 7, Ry + 15, 3, 3, rampAt(RUG, 4)); }
            P.hline(Rx, Rx + Rw - 1, Ry, rampAt(RUG, 1));
            P.hline(Rx, Rx + Rw - 1, Ry + Rh - 1, rampAt(RUG, 1));

            // the forest outside: trunks framing the house, bushes in the corners
            const trunk = (x, w, y0, y1) => {
              P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zProp;
              P.rect(x, y0, w, y1 - y0, rampAt(BARK, 3));
              shapeNormals(P, x, y0, w, y1 - y0, 'cylinder', { tilt: [0.3, 0.6, 0.85] });
              for (let yy = y0 + 5; yy < y1; yy += 11) P.hline(x + 1, x + w - 2, yy, rampAt(BARK, 1));
            };
            trunk(4, 12, 0, 272); trunk(464, 12, 0, 272); trunk(28, 9, 216, 272); trunk(444, 9, 216, 272);
            const bush = (cx, cy, rx, ry) => {
              P.brush({ z: Z.PROP, occ: 0, emis: 0, nx: 0, ny: 0 }); P.zb = zProp - 1;
              P.ellipse(cx, cy, rx, ry, rampAt(LEAF, 3));
              P.ellipse(cx - rx * 0.3, cy - ry * 0.3, rx * 0.5, ry * 0.5, rampAt(LEAF, 4));
              shapeNormals(P, cx - rx, cy - ry, rx * 2, ry * 2, 'sphere');
            };
            bush(16, 250, 18, 13); bush(462, 254, 20, 14); bush(120, 262, 16, 9); bush(352, 264, 18, 9); bush(300, 232, 9, 6);

            P.brush({ nx: 0, ny: 0, z: Z.SURFACE, occ: 255, emis: 0 });
          } },
          { name: 'lights', paint(c) {
            // the moonlight that falls through the window onto the floor
            c.addLight({ x: WIN.x + (WIN.w >> 1), y: 158, color: MOON_C, intensity: 0.8, radius: 44, kind: 'point', soft: true, aspect: 0.55, gi: 0.2, name: 'window' });
          } },
          { name: 'contact', paint(c) { bakeOcclusion(c.layers.play, { reach: 3 }); } },
        ],
      });
    },
    onEnter(a, st) {
      const heroEntry = st.add(hero);
      st.addDrawable({ y: TABLE.y + TABLE.topH + 12, draw: (r) => life.draw(r.batch, 0, r.camera) });
      // the darkness map: the room is lit by its lamp alone, the yard by the moon
      const dark = new Uint8Array(60 * 34);
      for (let cy = 0; cy < 34; cy++) for (let cx = 0; cx < 60; cx++) {
        const x = cx * 8 + 4, y = cy * 8 + 4;
        const inRoom = x >= IN_X0 && x < IN_X1 && y >= 2 && y < IN_Y1;
        dark[cy * 60 + cx] = inRoom ? 255 : (x >= 24 && x < 456 && y < 216 ? 150 : 70);
      }
      a.renderer.setDarkMap(60, 34, dark, { x: 0, y: 0, tile: 8 });
      ctx.music('l4');
      ctx.ambience('wind', 0.35);
      fire = ctx.app.audio.loop('fire', { gain: 0.25 });
      ctx.hud.set({ hunger, breath: 1, patience });
      ctx.hud.vignette(0.22);
      ctx.hint('方向键移动 · <b>E</b> 查看屋里的东西 · 有人敲门后：<b>Q</b> 门缝看 · <b>E</b> 问话 · <b>F</b> 试探 · <b>L</b> 指认', 12);
      stage.heroEntry = heroEntry;
    },
    onUpdate(dt, a, st) {
      t += dt;
      life.update(dt, st.cam);
      ctx.hud.set({ hunger, breath: peek > 0 ? Math.max(0, peek / PEEK.max) : 1, patience });
      if (cough > 0) {
        cough -= dt;
        const k = cough > 0 ? Math.abs(Math.sin(cough * 14)) : 0;
        hero.s.fixed.bow = 0.26 * k; hero.s.fixed.nod = 0.3 * k;
        if (cough <= 0) { hero.s.fixed.bow = 0; hero.s.fixed.nod = 0; }
      }
      // the heart: quicker while someone stands at the door, quicker still at the crack
      const rate = phase === 'knock' ? (peek > 0 ? 1.55 : 1.25) : 1.05;
      beatT -= dt * rate;
      if (beatT <= 0) { beatT = 1.05; if (phase === 'knock' || poisoned) ctx.audio.beat(rate, phase === 'knock' ? 0.55 : 0.35); }

      // 屋里的调查点：什么时候都能查（问话之前最好先查完）
      let prompt = null;
      for (const f of FACTS) {
        if (facts.has(f.id)) continue;
        if (Math.hypot(st.heroX - f.at[0], st.heroY - f.at[1]) < 18) {
          prompt = `查看 · ${f.title}`;
          if (a.input.pressed('interact')) { investigate(f); return; }
        }
      }

      if (phase === 'intro' || phase === 'gap') {
        timer -= dt;
        if (timer <= 0) { vi++; phase = 'knock'; knock(); }
      } else if (phase === 'knock' || phase === 'press') {
        const near = Math.hypot(st.heroX - DOOR_SPOT.x, st.heroY - DOOR_SPOT.y) < 30;
        const want = a.input.down('peek') || a.input.down('slide');
        if (peek > 0) {
          peek -= dt;
          if (!want || peek <= 0) endPeek();
        } else if (peekCool > 0) peekCool -= dt;
        else if (near && want) startPeek();
        st.canMove = peek <= 0;
        if (near && peek <= 0) {
          prompt = asked ? `开门 · L 指认${tested ? '' : ' · F 试探'}` : '隔着门问话';
          if (a.input.pressed('interact')) { if (asked) open(); else ask(); return; }
          if (asked && a.input.pressed('special')) { present(); return; }
          if (!tested && a.input.pressed('probe')) { test(); return; }
        }
      }
      ctx.prompt(prompt, 'E');
    },
    onRender(r, st) {
      const kind = vi >= 0 ? ORDER[vi] : null;
      // the lamp's light, the dust in the moonlight, and the hero's own faint light
      life.lights(r);
      L_HERO.x = Math.round(st.heroX); L_HERO.y = Math.round(st.heroY - 9);
      r.addLight(L_HERO);
      if (kind && phase !== 'intro' && phase !== 'gap' && peek <= 0) {
        // the light under the door, in the visitor's colour, and the wedge it throws on the floor
        const g = GLOW_LIN[kind], breathe = 0.92 + 0.08 * Math.sin(t * 2.3);
        L_WEDGE.x = DOOR.x + (DOOR.w >> 1); L_WEDGE.y = 160; L_WEDGE.color = g; L_WEDGE.intensity = 0.95 * breathe;
        L_CRACK.x = DOOR.x + (DOOR.w >> 1); L_CRACK.y = 222; L_CRACK.color = g; L_CRACK.intensity = 0.85 * breathe;
        r.addLight(L_WEDGE); r.addLight(L_CRACK);
        r.fx.style(FX_FLOOR);
        r.fx.poly(SHADOW, 0x000000, 0.34);
        r.fx.circle(240 + Math.sin(t * 1.3) * 0.6, 149, 4.5, 0x000000, 0.34);
        r.fx.circle(249, 166, 3, 0x000000, 0.3);
        r.fx.rect(DOOR.x + 1, DOOR.y + DOOR.h - 1, DOOR.w - 2, 1, GLOW[kind], 0.9);
        r.fx.rect(DOOR.x - 1, DOOR.y + DOOR.h, DOOR.w + 2, 1, GLOW[kind], 0.45);
      }
      if (peek > 0) { r.setZoom(PEEK.zoom, 240 - st.cam.x, 205 - st.cam.y); drawCrack(r, kind); } else r.setZoom(1);
      // motes in the moonlight by the window
      r.fx.style(FX_AIR);
      for (let k = 0; k < 7; k++) {
        const ph = t * 0.35 + k * 1.7;
        r.fx.pixel(WIN.x + 4 + ((k * 37) % 18) + Math.sin(ph) * 3, 140 + ((k * 53) % 34) + Math.cos(ph * 0.8) * 3, 0xbfd0ff, 0.3 + 0.2 * Math.sin(ph * 2));
      }
    },
  });

  // ── the knock ─────────────────────────────────────────────────────────────────────────────
  function knock() {
    for (let i = 0; i < 3; i++) ctx.sfx('hit', { gain: 0.42, pitch: 0.72 + i * 0.05, delay: i * 0.22 });
    patience = PATIENCE; asked = false; looked = false; tested = false; claims = null;
    ctx.objective('有人敲门：先在屋里查一遍（E），再到门前按 Q 从门缝看、按 E 问话');
    ctx.hint('有人敲门……先在屋里看清楚（<b>E</b> 查看），再到门前：<b>Q</b> 门缝看 · <b>E</b> 问话 · <b>F</b> 试探 · <b>L</b> 指认', 11);
  }

  // ── the crack: what the door lets you see ────────────────────────────────────────────────
  function startPeek() {
    peek = PEEK.max; stage.heroEntry.on = false;
    ctx.sfx('ui_select', 0.3);
    if (!looked) {                                       // 第一次看：记下这次观察到的事实（与身份无关）
      looked = true;
      const kind = ORDER[vi], T = LOOKS[kind], r = T[ROLL.visit[kind].look];
      facts.set(`l4-look-${kind}`, { id: `l4-look-${kind}`, src: 'look', topic: T.topic, value: r.value, title: '门缝里看到的', short: r.short, text: r.text });
      ctx.clue({ id: `l4-look-${kind}`, who: kind, text: r.text, source: '第四关 · 门缝' });
      ctx.toast(r.text);
    }
  }
  function endPeek() {
    if (peek <= 0) return;
    peek = 0; peekCool = PEEK.cool; stage.heroEntry.on = true;
  }
  /** the night behind the door, the visitor, and the one detail that gives her away */
  function drawCrack(r, kind) {
    const x0 = PEEK.slit.x - 10, vx = PEEK.vx, vy = PEEK.vy;
    r.batch.style(UNLIT);
    r.batch.rect(x0, 140, 72, 130, NIGHT[1]);
    r.batch.rect(x0, 140, 72, 46, NIGHT[2]);
    r.batch.rect(x0, 140, 72, 16, NIGHT[3]);
    r.batch.rect(x0, 148, 6, 100, NIGHT[0]);
    r.batch.rect(x0 + 60, 156, 8, 92, NIGHT[0]);
    r.batch.rect(x0 + 22, 150, 3, 92, NIGHT[0]);
    r.batch.rect(x0, vy - 2, 72, 40, GROUND[2]);
    r.batch.rect(x0, vy - 2, 72, 3, GROUND[3]);
    r.batch.circle(vx - 9, 166, 5, NIGHT[4]);
    r.batch.circle(vx - 9, 166, 3, 0xbfd0ff);
    const v = cast[kind];
    if (!v) return;
    v.s.aim = { x: vx - 14, y: vy - 40 };
    v.step(1 / 60, vx, vy, 0, 0);
    v.draw(r, 0.36);
    // 这次观察到的东西（与身份无关：真婆婆也可能影子长角）
    r.batch.style(TELL);
    const look = ROLL.visit[kind].look;
    if (kind === 'apple') {
      if (look === 'ok') {                                    // 脚边的雪踩实了一小片
        r.batch.rect(vx - 8, vy - 2, 16, 3, 0x8a94a8);
        r.batch.rect(vx - 5, vy - 3, 10, 1, 0xc8d0e0);
      } else {                                                // 脚下干干净净
        r.batch.rect(vx - 11, vy - 1, 22, 1, 0xdfe8ff);
      }
    } else if (kind === 'silk') {
      if (look === 'ok') {                                    // 呼出一小团白气
        r.batch.circle(vx + 8, vy - 26, 3, 0xbfd0ff);
        r.batch.circle(vx + 11, vy - 29, 2, 0xdfe8ff);
      }
    } else {
      if (look === 'ok') {                                    // 影子和人一样高
        r.batch.rect(vx + 13, vy - 22, 4, 22, 0x050508);
        r.batch.rect(vx + 12, vy - 24, 6, 3, 0x050508);
      } else {                                                // 影子更高，头上多出两只角
        r.batch.rect(vx + 13, vy - 30, 5, 30, 0x050508);
        r.batch.rect(vx + 11, vy - 34, 9, 6, 0x050508);
        r.batch.rect(vx + 10, vy - 41, 2, 8, 0x050508);
        r.batch.rect(vx + 19, vy - 41, 2, 8, 0x050508);
      }
    }
  }

  // ── 屋里的调查 ───────────────────────────────────────────────────────────────────────────
  async function investigate(f) {
    ctx.sfx('ui_select', 0.3);
    facts.set(f.id, f);
    await ctx.say([{ text: f.text }]);
    ctx.clue({ id: f.id, who: 'snow', text: `${f.title}：${f.text}`, source: '第四关 · 屋里' });
  }

  // ── 隔门试探（每位访客一次）──────────────────────────────────────────────────────────────
  async function test() {
    const kind = ORDER[vi], T = TESTS[kind], r = T[ROLL.visit[kind].test];
    tested = true;
    ctx.sfx('ui_select', 0.3);
    facts.set(`l4-test-${kind}`, { id: `l4-test-${kind}`, src: 'test', topic: T.topic, value: r.value, title: '隔门试探', short: r.short, text: r.text });
    await ctx.say([{ text: `你隔着门说：「${T.ask}。」` }, { text: r.text }]);
    ctx.clue({ id: `l4-test-${kind}`, who: kind, text: r.text, source: '第四关 · 隔门试探' });
  }

  // ── 隔着门问话：她说三句话（其中可能有一句是假的）+ 一句赠礼 ─────────────────────────────
  async function ask() {
    const kind = ORDER[vi];
    asked = true; phase = 'press';
    claims = claimsFor(kind, ROLL.visit[kind]);
    endPeek();
    ctx.sfx('creak', { gain: 0.3 });
    const off = STMT[kind].offer;
    await ctx.say([...claims.map((c) => ({ who: kind, text: c.text })), { who: kind, text: off.text, extra: off.extra }]);
    for (const c of claims) ctx.clue({ id: `l4-s-${kind}-${c.topic}`, who: kind, text: c.text, source: '第四关 · 隔门问话' });
    ctx.objective('她的话里可能有一句是假的：按 L 指认，或按 E 开门（收下 / 拒绝）');
    ctx.hint('<b>Q</b> 门缝看 · <b>F</b> 试探（各一次）· 回屋按 <b>E</b> 查东西 · <b>L</b> 指认矛盾 · <b>E</b> 开门', 11);
  }

  // ── 指认：选一句证词 → 选一条事实 → 判定 ─────────────────────────────────────────────────
  async function present() {
    const kind = ORDER[vi];
    if (!claims) return;
    const sPick = await ctx.say([{ text: '（她的话里，哪一句不对劲？）' }], { choices: [...claims.map((c, i) => ({ label: c.label, value: i })), { label: '算了', value: -1 }] });
    if (sPick === null || sPick < 0) return;
    const claim = claims[sPick];
    const room = [...facts.values()].filter((f) => f.src === 'room');
    const look = facts.get(`l4-look-${kind}`), test = facts.get(`l4-test-${kind}`);   // 只对当前这位访客
    const srcPick = await ctx.say([{ text: `${claim.label}——用什么去对？` }], { choices: [
      ...(room.length ? [{ label: `屋里查到的（${room.length}）`, value: 'room' }] : []),
      ...(look ? [{ label: '门缝里看到的', value: 'look' }] : []),
      ...(test ? [{ label: '隔门试探出来的', value: 'test' }] : []),
      { label: '算了', value: null },
    ] });
    if (!srcPick) return;
    const pool = srcPick === 'room' ? room : srcPick === 'look' ? [look] : [test];
    const fPick = await ctx.say([{ text: '出示哪一条？' }], { choices: [...pool.map((f) => ({ label: f.src === 'room' ? f.title : f.short, value: f.id })), { label: '算了', value: null }] });
    if (!fPick) return;
    const r = judge(facts.get(fPick), claim);
    if (r === 'break') {
      ctx.audio.chime('good');
      await ctx.say([{ who: kind, text: claim.brk }, { text: '门缝里的光猛地一抖。' }, { text: '门外的人影散了，只留下一片发烫的黑鳞。' }]);
      exposed.push(kind);
      ctx.clue({ id: `l4-scale-${kind}`, who: 'queen', text: '黑鳞落地的地方还留着余温。森林深处有一处古老的试炼，光之碎片就藏在那里。', source: '第四关 · 木屋门口' });
      ctx.toast('她是女巫！');
      endVisit();
      return;
    }
    patience -= r === 'same' ? COST.same : COST.off;
    ctx.hud.set({ patience });
    if (r === 'same') { ctx.audio.chime('bad'); await ctx.say([{ who: kind, text: '……是啊，那又怎样？' }]); }
    else { ctx.audio.chime('bad'); await ctx.say([{ who: kind, text: '这、这和我说的话有什么关系？' }]); }
    if (patience <= 0) {
      await ctx.say([{ text: '她不耐烦地转身走了。' }]);
      endVisit();
    }
  }

  // ── 开门：收下 / 拒绝 / 再等等 ───────────────────────────────────────────────────────────
  async function open() {
    const kind = ORDER[vi];
    phase = 'talk';
    endPeek();
    ctx.prompt(null);
    ctx.sfx('creak', { gain: 0.35 });
    const pick = await ctx.say([{ text: '（门开了。）' }], { choices: [{ label: '收下礼物', value: 'accept' }, { label: '拒绝', value: 'refuse' }, { label: '再等等', value: 'wait' }] });
    if (pick === null || pick === 'wait') { phase = 'press'; return; }
    const accept = pick === 'accept';
    accepted[vi] = accept;
    if (accept) {
      hunger = Math.max(0, hunger - 1);
      if (kind === 'granny') {
        ctx.audio.chime('good');
        ctx.clue({ id: 'l4-berries', who: 'granny', text: '浆果婆婆的篮子里是新采的野浆果，篮沿沾着紫色的汁。她叫得出每个小矮人的名字和爱好，放下篮子就想走。', source: '第四关 · 木屋门口' });
        if (hunger <= 0) { ctx.fail('饥饿耗尽'); return; }
        await ctx.say([{ who: 'snow', text: '……是酸的。可是很干净。' }]);
      } else {
        poisoned = true;
        ctx.hud.tint('#3f8a2a', 0.26);
        ctx.audio.chime('bad');
        cough = 1.3;
        ctx.sfx('hurt', { gain: 0.4 });
        if (hunger <= 0) { ctx.fail('饥饿耗尽'); return; }
        await ctx.say([{ who: 'snow', text: '……味道有点怪。喉咙……好烫。' }]);
      }
    } else {
      ctx.sfx('door', { gain: 0.5 });
      await ctx.say([{ text: kind === 'granny'
        ? '门关上了。门外安静了一会儿，一只篮子轻轻放在门口，脚步声慢慢走远。'
        : '门关上了。门缝里的光抖了一下，化作一缕黑雾散去。' }]);
    }
    endVisit();
  }

  function endVisit() {
    if (vi >= 2) { finish(); return; }
    phase = 'gap'; timer = 2.8;
    ctx.objective('……又安静了。');
  }

  function finish() {
    phase = 'done';
    let visitor = 'granny';
    for (let i = 2; i >= 0; i--) if (accepted[i]) { visitor = ORDER[i]; break; }
    const ateReal = accepted.some((v, i) => v && !WITCHES.includes(ORDER[i]));
    const perfect = exposed.length === WITCHES.length && ateReal && !poisoned;
    ctx.complete({ accepted: accepted.slice(), order: ORDER.slice(), visitor, witches: WITCHES.slice(), exposed: exposed.slice(), perfect });
  }

  const scene = stage.scene, inspect = scene.inspect;
  scene.inspect = () => ({
    ...inspect(), visitor: vi, order: ORDER.slice(), witches: WITCHES.slice(), phase, hunger, accepted: accepted.slice(),
    patience, asked, looked, tested, exposed: exposed.slice(), facts: [...facts.keys()],
    claims: claims ? claims.map((c) => ({ topic: c.topic, value: c.value, truth: c.truth })) : null,
    peek: peek > 0, poisoned, door: [DOOR_SPOT.x, DOOR_SPOT.y],
  });
  /* TEMP-DEBUG-BEGIN */
  if (typeof window !== 'undefined') window.__l4 = { ROLL, ORDER, WITCHES, FACTS, LOOKS, TESTS, STMT, judge, claimsFor, facts, stage, get vi() { return vi; }, get claims() { return claims; }, get patience() { return patience; }, get phase() { return phase; }, get exposed() { return exposed.slice(); }, get accepted() { return accepted.slice(); } };
  /* TEMP-DEBUG-END */
  /** the black of the door around the crack (screen space, after the palette snap) */
  scene.drawUi = (ui) => {
    if (peek <= 0) return;
    const s = PEEK.slit, W = app.width, H = app.height;
    ui.rect(0, 0, W, s.y, 0x000000);
    ui.rect(0, s.y + s.h, W, H - s.y - s.h, 0x000000);
    ui.rect(0, s.y, s.x, s.h, 0x000000);
    ui.rect(s.x + s.w, s.y, W - s.x - s.w, s.h, 0x000000);
    ui.rect(s.x - 3, s.y, 3, s.h, 0x140c0a);
    ui.rect(s.x + s.w, s.y, 3, s.h, 0x140c0a);
  };
  scene.exit = (a) => {
    if (fire) { fire.stop(0.3); fire = null; }
    if (a && a.renderer) { a.renderer.setZoom(1); a.renderer.clearDarkMap(); }
    ctx.hud.tint(null, 0);
  };
  return scene;
}
