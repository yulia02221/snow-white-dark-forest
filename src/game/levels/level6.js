// src/game/levels/level6.js — 第六关「魔镜与恶龙」（横版重建）：
// ① 城堡回廊：打退暗影仆从，点亮两盏鬼火灯 → 黑焰封门熄灭 → 从楼梯上塔顶
// ② 塔顶：侧视恶龙三阶段 BOSS —— 一阶段吐息 / 爪扫；二阶段王后施法（用光打断）；三阶段站进光柱把光照向龙首
// 倒下后直接从塔顶重来（resumeAtRoof）。完成：ctx.complete({ hero, boss: true })
import { createMoverWorld, createTilemap, Z, hexToLinear, buildPalette, registerPalette } from '../../../engine/pixelcore.js';
import { DWARF_SPECS } from '../chars/index.js';
import { createSideStage } from '../kit/sidefight.js';
import { sideRamps } from '../kit/sidecast.js';
import { MAZE, ROOF_A, ENV, GY, H, bakeArea, buildGrid } from './level6-world.js';
import { mazePaletteSpec, roofPaletteSpec, heroRampsOf, CLUES, GREEN_AT } from './level6-data.js';
import { createDragon } from './level6-dragon.js';
import { BOSS_PHASE } from '../kit/sidefight-moves.js';

const HEARTS = 3, HOLY_CD = 2.4, BOSS_HP = 40;
const WHITE_L = hexToLinear(0xfffce0), GREEN_L = hexToLinear(0x7affa0), DARK_L = hexToLinear(0x8a50ff);
let resumeAtRoof = false;

export function createLevel6(app, ctx) {
  const heroId = DWARF_SPECS[ctx.save.flags.hero] ? ctx.save.flags.hero : 'doc';
  const spec = DWARF_SPECS[heroId], hr = heroRampsOf(spec);
  registerPalette('l6maze', buildPalette(mazePaletteSpec([...hr, ...sideRamps()])));
  registerPalette('l6roof', buildPalette(roofPaletteSpec([...hr, ...sideRamps()])));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const dragon = createDragon();
  let cur = null, area = 'maze', busy = false, t = 0, holyCd = 0, cool = 0;
  const baked = {}, stages = {};
  const S = { wave: -1, on: false, gate: null, lit: [false, false], door: false };
  const B = { hp: BOSS_HP, max: BOSS_HP, phase: 1, state: 'idle', st: 0, atkT: 2.2, sweepCd: 2, castCd: 6, castX: 0, flash: 0, jaw: 0, face: 0, dead: false, deadT: 0, beam: 0, beamX: 0, beamY: 0, done: false };

  function stageFor(key) {
    if (stages[key]) return stages[key];
    const a = key === 'maze' ? MAZE : ROOF_A;
    const world = createMoverWorld(createTilemap(buildGrid(a)));
    for (const l of a.ledges) world.addSolid(l.x, l.y, l.w, 5, { oneWay: true, material: 2 });
    const st = createSideStage(app, ctx, { world, hearts: HEARTS, ground: () => GY, hero: { id: heroId, x: key === 'maze' ? 60 : 90, y: GY } });
    st.area = a; st.world = world;
    if (key === 'maze') st.doorSolid = world.addSolid(MAZE.door - 4, GY - 76, 8, 76, { oneWay: false });
    if (key === 'roof') {
      st.wall = world.addSolid(ROOF_A.dragon - 62, GY - 80, 10, 80, { oneWay: false });   // 龙身挡路
      st.bossTarget = st.addTarget({ x: ROOF_A.dragon - 6, y: GY, w: 112, h: 64, alive: true, kind: 'dragon', onHit(h, dir) { hurtBoss(h.dmg, dir); } });
    }
    return (stages[key] = st);
  }

  function setup(key, a) {
    if (!baked[key]) baked[key] = bakeArea(key);
    const prev = cur;
    cur = stageFor(key);
    if (prev) cur.H.hp = Math.max(1, prev.H.hp);
    cur.reset(key === 'maze' ? 60 : 90, GY);
    a.renderer.setEnvironment(ENV[key]);
    a.renderer.preloadPalette(key === 'maze' ? 'l6maze' : 'l6roof');
    a.setLayers(baked[key].layers);
    cur.cam.setBounds(0, 0, (key === 'maze' ? MAZE : ROOF_A).W, H);
    const b = cur.ctl.body;
    cur.cam.snap({ x: b.x, y: b.y, w: b.w, h: b.h, vx: 0, vy: 0, onGround: true });
    scene.camera = cur.cam;
    area = key;
    if (key === 'roof') {
      dragon.face('left');                                // 正侧面，朝左对着主角
      cur.cam.setLock(0, ROOF_A.W);                       // 竞技场：镜头锁在塔顶
      ctx.hud.begin({ hearts: cur.H.hp, boss: '腐化恶龙', skill: true, skillLabel: '圣光', objective: '用光刃与圣光击退恶龙',
        touch: { buttons: [{ label: '光刃', action: 'attack' }, { label: '圣光', action: 'skill' }, { label: '冲刺', action: 'special' }] } });
      ctx.music('boss');
    } else {
      ctx.hud.begin({ hearts: cur.H.hp, skill: true, skillLabel: '圣光', objective: '点亮两盏鬼火灯，熄灭黑焰封门',
        touch: { buttons: [{ label: 'E', action: 'interact' }, { label: '光刃', action: 'attack' }, { label: '圣光', action: 'skill' }, { label: '冲刺', action: 'special' }] } });
      ctx.music('l6');
    }
  }

  // ── 圣光（K）：回廊里是身前的一道光；塔顶是照向恶龙的一束 ─────────────────────────────
  function holy() {
    if (holyCd > 0 || !cur.hero) return;
    holyCd = HOLY_CD;
    const hx = cur.ctl.body.x + 4, hy = cur.ctl.body.y + cur.ctl.body.h - 13, dir = cur.H.dir;
    ctx.sfx('pickup');
    if (area === 'maze') {
      cur.areaHit(hx + dir * 34, hy, 34, 2, [130, -70]);
      cur.vfx.rings.add(hx + dir * 26, hy, 4, 30, 0.24, 0xfffce0, 3, 0.7, 5);
      B.beam = 0.18; B.beamX = hx + dir * 8; B.beamY = hy; B.beamDir = dir; B.beamLen = 70;
      return;
    }
    // 塔顶：站进光柱里（第三阶段）威力翻倍
    const inPillar = B.phase === 3 && ROOF_A.pillars.some((px) => Math.abs(hx - px) < 16);
    B.beam = 0.22; B.beamX = hx + dir * 8; B.beamY = hy; B.beamDir = dir; B.beamLen = Math.max(40, ROOF_A.dragon - 40 - hx);
    cur.vfx.rings.add(hx, hy, 4, 22, 0.22, 0xfffce0, 2, 0.8, 4);
    hurtBoss(inPillar ? 6 : 3, dir, true);
    if (inPillar) ctx.toast('光柱把圣光聚了起来！');
  }

  // ── BOSS ──────────────────────────────────────────────────────────────────────────────
  function hurtBoss(dmg, dir, holy = false) {
    if (B.dead || B.done) return;
    B.hp = Math.max(0, B.hp - dmg);
    B.flash = 0.12;
    if (B.state === 'cast' && (holy || dmg >= 2)) { B.state = 'idle'; B.st = 0; B.castCd = 6; ctx.big('咒语被打断了'); ctx.audio.chime('good'); }
    const ph = B.hp <= B.max / 3 ? 3 : B.hp <= (B.max * 2) / 3 ? 2 : 1;
    if (ph > B.phase) {
      B.phase = ph;
      cur.T.stop = BOSS_PHASE.stop; cur.cam.addTrauma(BOSS_PHASE.trauma);
      cur.vfx.rings.add(ROOF_A.dragon - 20, GY - 30, 6, 90, 0.5, 0xffffff, 4, 0.8, 0);
      cur.vfx.sparks.burst(ROOF_A.dragon - 20, GY - 30, -1, -0.3, 24, [0xffffff, 0xd8c8ff, 0x9a50ff], 240, 3.14, 120, 0.5);
      ctx.hud.flash(); ctx.sfx('hit');
      ctx.big(ph === 2 ? '王后现形' : '光柱落下');
      ctx.objective(ph === 2 ? '王后在施法——用圣光打断她' : '站进光柱，把圣光照向龙首');
    }
    if (B.hp <= 0) {
      B.dead = true; B.deadT = 0;
      if (cur.bossTarget) { cur.bossTarget.alive = false; cur.removeTarget(cur.bossTarget); }
      ctx.clue(CLUES[1]);
      cur.T.stop = 20; cur.cam.addTrauma(0.9); ctx.hud.flash(); ctx.sfx('death');
      ctx.objective('魔镜碎了');
    }
    ctx.hud.set({ boss: B.hp / B.max });
  }

  function bossTick(dt) {
    const st = cur, hx = st.ctl.body.x + 4, hy = st.ctl.body.y + st.ctl.body.h;
    B.st += dt;
    if (B.flash > 0) B.flash -= dt;
    if (B.beam > 0) B.beam -= dt;
    dragon.s.jaw += ((B.state === 'breath' && B.st > 0.25 ? 1 : 0) - dragon.s.jaw) * Math.min(1, dt * 12);
    dragon.s.face += ((B.phase >= 2 && B.state === 'cast' ? 1 : B.phase >= 2 ? 0.6 : 0) - dragon.s.face) * Math.min(1, dt * 6);
    dragon.s.tailLift = B.state === 'sweep' ? Math.min(1, B.st / 0.45) : 0;
    dragon.step(dt, ROOF_A.dragon, GY, 0, 0);
    dragon.R.build();
    const mouth = dragon.mouth();
    if (B.dead) {
      B.deadT += dt;
      if (Math.floor(B.deadT * 12) % 2 === 0) cur.vfx.sparks.burst(ROOF_A.dragon - 20 + (Math.random() * 60 - 30), GY - 20 - Math.random() * 30, 0, -1, 4, [0xffffff, 0xd8c8ff, 0x9a50ff], 120, 3.14, 60, 0.4);
      if (B.deadT > 2.4 && !B.done) { B.done = true; resumeAtRoof = false; ctx.complete({ hero: heroId, boss: true }); }
      return;
    }
    if (st.H.dead) return;
    if (B.state === 'idle') {
      B.atkT -= dt; B.sweepCd -= dt;
      if (B.phase >= 2) B.castCd -= dt;
      const near = hx > ROOF_A.dragon - 120;
      if (near && B.sweepCd <= 0) { B.state = 'sweep'; B.st = 0; B.sweepHit = false; ctx.sfx('blip'); }
      else if (B.phase >= 2 && B.castCd <= 0) { B.state = 'cast'; B.st = 0; B.castX = hx; ctx.sfx('blip'); ctx.toast('王后在施法——用圣光打断她！'); }
      else if (B.atkT <= 0) { B.state = 'breath'; B.st = 0; B.spit = 0; ctx.sfx('growl'); }
    } else if (B.state === 'breath') {
      const n = B.phase === 3 ? 5 : 3, every = 0.16;
      if (B.st > 0.5 && B.spit < n && B.st > 0.5 + B.spit * every) {
        B.spit++;
        const dx = hx - mouth[0], dy = hy - 12 - mouth[1], d = Math.hypot(dx, dy) || 1, sp = 150 + B.phase * 20;
        const spread = (B.spit - (n + 1) / 2) * 0.14, c = Math.cos(spread), s = Math.sin(spread);
        st.addBolt({ x: mouth[0], y: mouth[1], vx: ((dx / d) * c - (dy / d) * s) * sp, vy: ((dx / d) * s + (dy / d) * c) * sp, life: 3, r: 4, dmg: 1, team: 'foe', col: [0xffffff, 0x8cf07c, 0x3cb04c] });
        ctx.sfx('whoosh');
      }
      if (B.st > 0.5 + n * every + 0.3) { B.state = 'idle'; B.st = 0; B.atkT = [0, 2.2, 1.8, 1.4][B.phase]; }
    } else if (B.state === 'sweep') {
      if (B.st > 0.45 && !B.sweepHit) {
        B.sweepHit = true;
        if (hx > ROOF_A.dragon - 100 && hy > GY - 60) st.hurt(1, -1);
      }
      if (B.st > 0.8) { B.state = 'idle'; B.st = 0; B.sweepCd = 3; }
    } else if (B.state === 'cast') {
      if (B.st > 1.1) {                                         // 咒语落下：黑焰光柱
        st.vfx.rings.add(B.castX, GY - 20, 4, 40, 0.3, 0x9a50ff, 4, 0.5, 0);
        st.vfx.sparks.burst(B.castX, GY - 10, 0, -1, 16, [0xffffff, 0xd8c8ff, 0x9a50ff], 200, 3.14, 100, 0.4);
        if (Math.abs(hx - B.castX) < 22) st.hurt(2, hx >= B.castX ? -1 : 1);
        ctx.sfx('hit'); st.cam.addTrauma(0.3);
        B.state = 'idle'; B.st = 0; B.castCd = 6;
      }
    }
  }

  // ── 回廊 ──────────────────────────────────────────────────────────────────────────────
  function mazeTick(dt, a) {
    const hx = cur.ctl.body.x + 4;
    let prompt = null;
    if (!S.on && S.wave + 1 < MAZE.waves.length && hx > MAZE.waves[S.wave + 1].x) {
      S.wave++;
      const w = MAZE.waves[S.wave];
      w.foes.forEach((k, i) => cur.spawnFoe(k, Math.min(MAZE.W - 40, w.x + 150 + i * 28), GY, { facing: -1, cd: 0.5 + i * 0.3 }));
      S.on = true;
      S.gate = cur.world.addSolid(w.x + 260, GY - 70, 8, 70, { oneWay: false });
      ctx.toast('暗影仆从！');
    } else if (S.on && cur.alive === 0) {
      S.on = false;
      if (S.gate) { S.gate.moveTo(-9999, -9999); S.gate = null; }
      ctx.toast('路通了');
    }
    const i = MAZE.braziers.findIndex((bx) => Math.abs(hx - bx) < 16);
    if (i >= 0 && !S.lit[i]) {
      prompt = '点亮鬼火灯';
      if (cool <= 0 && a.input.pressed('interact')) {
        cool = 0.3; S.lit[i] = true;
        ctx.sfx('pickup'); ctx.audio.chime('good');
        if (S.lit.every(Boolean)) {
          S.door = true;
          if (cur.doorSolid) { cur.doorSolid.moveTo(-9999, -9999); cur.doorSolid = null; }
          ctx.big('黑焰熄了'); ctx.sfx('door');
          ctx.clue(CLUES[0]);
          ctx.objective('从楼梯上塔顶');
        } else ctx.toast('还有一盏灯');
      }
    }
    if (S.door && hx > MAZE.stairs - 6) { void toRoof(a); return; }
    ctx.prompt(prompt, prompt ? 'E' : null);
  }
  async function toRoof(a) {
    if (busy) return;
    busy = true;
    ctx.hud.black(true);
    await wait(400);
    setup('roof', a);
    ctx.hud.black(false);
    busy = false;
    ctx.toast('塔顶——恶龙在等');
  }

  const scene = {
    camera: null,
    enter(a) {
      setup(resumeAtRoof ? 'roof' : 'maze', a);
      ctx.ambience('hum', 0.4);
      if (!resumeAtRoof) ctx.hint('<b>J</b> 光刃（三段连招，长按蓄力）· <b>K</b> 圣光 · <b>L</b> 冲刺 · 灯按 <b>E</b> 点亮', 8);
      window.__l6 = { get stage() { return cur; }, get area() { return area; }, B, S, hurtBoss, go: (k) => setup(k, app) };
    },
    update(dt, a) {
      if (!cur || busy) return;
      t += dt;
      if (holyCd > 0) holyCd -= dt;
      if (cool > 0) cool -= dt;
      if (a.input.pressed('skill')) holy();
      if (area === 'maze') mazeTick(dt, a); else bossTick(dt);
      cur.step(dt);
      if (cur.H.hp <= 0 && !B.done) { resumeAtRoof = true; ctx.fail('被恶龙吞没了'); }
      ctx.hud.set({ hearts: Math.max(0, cur.H.hp), skill: 1 - Math.max(0, holyCd) / HOLY_CD, boss: B.hp / B.max });
    },
    render(r) {
      if (!cur) return;
      const camX = r.camera.x;
      if (area === 'maze') {
        MAZE.braziers.forEach((bx, i) => {
          if (!S.lit[i]) return;
          r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.4 });
          for (let k = 0; k < 4; k++) { const ph = (t * 2.4 + k * 0.25) % 1; r.fx.rect(bx - 3 + k * 2 + Math.round(Math.sin(t * 9 + k)), GY - 13 - Math.round(ph * 8), 2, 3, ph < 0.5 ? 0xe0ffd0 : 0x3cb04c, 1 - ph); }
          r.addLight({ x: bx, y: GY - 14, color: GREEN_L, intensity: 1.3, radius: 78, kind: 'point', important: true, name: 'ghost' + i });
        });
        if (!S.door) {                                       // 黑焰封门
          r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.2 });
          for (let y = GY - 74; y < GY; y += 2) { const w = 5 + Math.round(2 * Math.sin(t * 7 + y * 0.2)); r.fx.rect(MAZE.door - w, y, w * 2, 2, y % 4 < 2 ? 0x64508c : 0x3e2e58, 0.75); }
          r.addLight({ x: MAZE.door, y: GY - 40, color: DARK_L, intensity: 1.1, radius: 60, kind: 'point', name: 'door' });
        }
        if (S.on && S.gate) {
          const gx = Math.round(S.gate.x);
          r.batch.style({ z: Z.PROP, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
          for (let y = GY - 70; y < GY; y++) for (let k = 0; k < 8; k++) r.batch.rect(gx + k, y, 1, 1, (k + y) % 5 < 2 ? 0x261e34 : 0x08060c);
          r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.2 });
          for (let y = GY - 66; y < GY; y += 9) r.fx.rect(gx + 2, y, 4, 1, 0x8a50ff, 0.5 + 0.3 * Math.sin(t * 6 + y));
        }
      } else {
        // 恶龙
        dragon.s.flash = B.flash > 0 ? 1 : 0;
        dragon.draw(r, Z.ACTOR);
        // 王后的咒语：地上的紫圈
        if (B.state === 'cast') {
          const k = Math.min(1, B.st / 1.1);
          r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.3 });
          r.fx.ring(B.castX, GY - 2, 22 * (1 - 0.3 * k), 2, 0x9a50ff, 0.5 + 0.5 * k, 0.35);
          r.fx.rect(B.castX - 20, GY - 3, 40, 1, 0xd8c8ff, 0.4 + 0.5 * k);
        }
        // 第三阶段：光柱
        if (B.phase === 3) {
          const hx = cur.ctl.body.x + 4;
          ROOF_A.pillars.forEach((px, i) => {
            const on = Math.abs(hx - px) < 16;
            r.fx.style({ z: 0, lit: false, blend: 'add', gain: on ? 1.5 : 1.0 });
            r.fx.band(px, GY - 130, px, GY - 2, 10, 13, 0xfffce0, on ? 0.26 : 0.1);
            r.fx.line(px, GY - 130, px, GY - 2, 1, 0xffffff, on ? 0.8 : 0.3);
            r.fx.rect(px - 12, GY - 3, 24, 1, 0xfffce0, on ? 0.9 : 0.4);
            if (on) r.addLight({ x: px, y: GY - 30, color: WHITE_L, intensity: 1.4, radius: 70, kind: 'point', important: true, name: 'pillar' + i });
          });
        }
        // 圣光束
        if (B.beam > 0) {
          const k = B.beam / 0.22, x1 = B.beamX + B.beamDir * B.beamLen;
          r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.5 });
          r.fx.band(B.beamX, B.beamY, x1, B.beamY, 7 * k, 2, 0xfffce0, 0.9 * k);
          r.fx.line(B.beamX, B.beamY, x1, B.beamY, 1, 0xffffff, k);
        }
        if (B.flash > 0) { r.fx.style({ z: 0, lit: false, blend: 'alpha', gain: 1 }); r.fx.ellipse(ROOF_A.dragon - 10, GY - 30, 46, 26, 0xffffff, 0.45 * Math.min(1, B.flash * 10)); }
      }
      cur.draw(r);
    },
    inspect() { return cur ? { area, ...cur.inspect(), boss: { hp: B.hp, phase: B.phase, state: B.state }, lit: S.lit, door: S.door } : { area }; },
    boxes() { return cur ? cur.boxes() : []; },
  };
  return scene;
}
