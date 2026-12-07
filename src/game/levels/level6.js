// src/game/levels/level6.js — 第六关「魔镜与恶龙」（横版重建）：
// ① 城堡回廊：王子打退暗影仆从，点亮两盏鬼火灯 → 黑焰封门熄灭 → 从楼梯上塔顶
// ② 塔顶：王子与女巫（王后）对话 → 女巫施法开战（第一形态：黑焰咒 / 暗影弹 / 闪现 / 暗月斩）
//    → 打败第一形态 → 她变身恶龙 → 恶龙三阶段（吐息 / 爪扫；王后施法用圣光打断；站进光柱把光照向龙首）
// 倒下后直接从塔顶重来（resumeAtRoof）。完成：ctx.complete({ hero, boss: true })
import { createMoverWorld, createTilemap, Z, hexToLinear, buildPalette, registerPalette } from '../../../engine/pixelcore.js';
import { DWARF_SPECS } from '../chars/index.js';
import { createSideStage } from '../kit/sidefight.js';
import { sideRamps, createSideWitch } from '../kit/sidecast.js';
import { drawSigil, hexBurstFx, foeStrikeFx, VIOLET } from '../kit/sidefight-foes.js';
import { MAZE, ROOF_A, ENV, GY, H, bakeArea, buildGrid } from './level6-world.js';
import { mazePaletteSpec, roofPaletteSpec, princeRampsOf, CLUES, GREEN_AT } from './level6-data.js';
import { createDragon } from './level6-dragon.js';
import { BOSS_PHASE } from '../kit/sidefight-moves.js';

const HEARTS = 3, HOLY_CD = 2.4, WITCH_HP = 26, BOSS_HP = 40;
const WHITE_L = hexToLinear(0xfffce0), GREEN_L = hexToLinear(0x7affa0), DARK_L = hexToLinear(0x8a50ff), MOON_L = hexToLinear(0x9aa8ff);
const WITCH_X = 340, BLINKS = [200, 250, 300, 340];
let resumeAtRoof = false;

export function createLevel6(app, ctx) {
  const heroId = DWARF_SPECS[ctx.save.flags.hero] ? ctx.save.flags.hero : 'doc';
  registerPalette('l6maze', buildPalette(mazePaletteSpec([...princeRampsOf(heroId), ...sideRamps()])));
  registerPalette('l6roof', buildPalette(roofPaletteSpec([...princeRampsOf(heroId), ...sideRamps()])));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const dragon = createDragon();
  const witch = createSideWitch({ ground: () => GY });
  let cur = null, area = 'maze', busy = false, t = 0, holyCd = 0, cool = 0, boss = 'none', dark = 0;
  const baked = {}, stages = {};
  const S = { wave: -1, on: false, gate: null, lit: [false, false], door: false };
  /** 女巫（第一形态） */
  const W = { hp: WITCH_HP, max: WITCH_HP, state: 'idle', st: 0, cd: 1.4, x: WITCH_X, facing: -1, flash: 0, hexX: 0, spit: 0, n: 3, hit: false, target: null, gone: false, k: 0 };
  /** 恶龙（第二形态） */
  const B = { hp: BOSS_HP, max: BOSS_HP, phase: 1, state: 'idle', st: 0, atkT: 2.2, sweepCd: 2, castCd: 6, castX: 0, flash: 0, dead: false, deadT: 0, beam: 0, beamX: 0, beamY: 0, done: false, roar: 0 };

  function stageFor(key) {
    if (stages[key]) return stages[key];
    const a = key === 'maze' ? MAZE : ROOF_A;
    const world = createMoverWorld(createTilemap(buildGrid(a)));
    for (const l of a.ledges) world.addSolid(l.x, l.y, l.w, 5, { oneWay: true, material: 2 });
    const st = createSideStage(app, ctx, { world, hearts: HEARTS, ground: () => GY, heroKind: 'prince', hero: { id: heroId, x: key === 'maze' ? 60 : 90, y: GY } });
    st.area = a; st.world = world;
    if (key === 'maze') st.doorSolid = world.addSolid(MAZE.door - 4, GY - 76, 8, 76, { oneWay: false });
    if (key === 'roof') {
      st.wall = world.addSolid(ROOF_A.dragon - 105, GY - 130, 10, 130, { oneWay: false });   // 龙身挡路（女巫阶段先挪开）
      st.wall.moveTo(-9999, -9999);
      st.bossTarget = st.addTarget({ x: ROOF_A.dragon - 45, y: GY, w: 120, h: 110, alive: true, kind: 'dragon', onHit(h, dir) { hurtBoss(h.dmg, dir); } });
      st.bossTarget.alive = false;
      st.witchTarget = st.addTarget({ x: W.x, y: GY, w: 18, h: 44, alive: false, kind: 'witch', onHit(h, dir) { hurtWitch(h.dmg, dir); } });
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
      ctx.hud.begin({ hearts: cur.H.hp, boss: '女巫', skill: true, skillLabel: '圣光', objective: '与女巫对峙',
        touch: { buttons: [{ label: '光刃', action: 'attack' }, { label: '圣光', action: 'skill' }, { label: '冲刺', action: 'special' }] } });
      ctx.music('boss');
    } else {
      ctx.hud.begin({ hearts: cur.H.hp, skill: true, skillLabel: '圣光', objective: '点亮两盏鬼火灯，熄灭黑焰封门',
        touch: { buttons: [{ label: 'E', action: 'interact' }, { label: '光刃', action: 'attack' }, { label: '圣光', action: 'skill' }, { label: '冲刺', action: 'special' }] } });
      ctx.music('l6');
    }
  }

  // ── 塔顶的开场：王子与女巫的对话，然后她先动手 ─────────────────────────────────────────
  async function roofIntro() {
    if (busy) return;
    busy = true; boss = 'intro';
    resetWitch();
    await wait(500);
    await ctx.say([
      { who: 'prince', text: '王后。把她还回来。' },
      { who: 'queen', text: '……一个矮子，握着剑，站在我的塔上。' },
      { who: 'queen', text: '魔镜说过，这世上没有人比我美。' },
      { who: 'prince', text: '镜子已经碎了。你也是。' },
      { who: 'queen', text: '那就让我看看——你手里的光，到底有多硬。' },
    ]);
    ctx.big('女巫出手了');
    ctx.objective('用光刃与圣光击退女巫');
    ctx.hint('<b>J</b> 光刃（三段连招，长按蓄力）· <b>K</b> 圣光 · <b>L</b> 冲刺 · 看见地上的法阵就躲开', 8);
    boss = 'witch';
    cur.witchTarget.alive = true;
    W.cd = 1.0;
    busy = false;
  }
  function resetWitch() {
    W.hp = W.max; W.state = 'idle'; W.st = 0; W.cd = 1.4; W.x = WITCH_X; W.facing = -1; W.flash = 0; W.gone = false;
    witch.reset(W.x, GY, -1);
    if (cur?.witchTarget) { cur.witchTarget.alive = false; cur.witchTarget.x = W.x; }
  }

  // ── 圣光（K）：回廊里是身前的一道光；塔顶是照向 BOSS 的一束 ─────────────────────────────
  function holy() {
    if (holyCd > 0 || !cur.hero || boss === 'none' || boss === 'intro') return;
    holyCd = HOLY_CD;
    const hx = cur.ctl.body.x + 4, hy = cur.ctl.body.y + cur.ctl.body.h - 13, dir = cur.H.dir;
    ctx.sfx('pickup');
    if (area === 'maze') {
      cur.areaHit(hx + dir * 34, hy, 34, 2, [130, -70]);
      cur.vfx.rings.add(hx + dir * 26, hy, 4, 30, 0.24, 0xfffce0, 3, 0.7, 5);
      B.beam = 0.18; B.beamX = hx + dir * 8; B.beamY = hy; B.beamDir = dir; B.beamLen = 70;
      return;
    }
    // 塔顶：站进光柱里（恶龙第三阶段）威力翻倍
    const inPillar = boss === 'dragon' && B.phase === 3 && ROOF_A.pillars.some((px) => Math.abs(hx - px) < 16);
    B.beam = 0.22; B.beamX = hx + dir * 8; B.beamY = hy; B.beamDir = dir; B.beamLen = Math.max(40, ROOF_A.dragon - 40 - hx);
    cur.vfx.rings.add(hx, hy, 4, 22, 0.22, 0xfffce0, 2, 0.8, 4);
    if (boss === 'witch') hurtWitch(inPillar ? 6 : 3, dir, true);
    else hurtBoss(inPillar ? 6 : 3, dir, true);
    if (inPillar) ctx.toast('光柱把圣光聚了起来！');
  }

  // ── 女巫（第一形态）────────────────────────────────────────────────────────────────────
  function hurtWitch(dmg, dir, holy = false) {
    if (W.gone || boss !== 'witch') return;
    W.hp = Math.max(0, W.hp - dmg);
    W.flash = 0.12;
    if (W.state === 'hex' && holy) { W.state = 'recover'; W.st = 0; W.cd = 1.2; ctx.big('咒语被打断了'); ctx.audio.chime('good'); }
    ctx.hud.set({ boss: W.hp / W.max });
    if (W.hp <= 0) void transform();
  }
  function witchTick(dt) {
    const hx = cur.ctl.body.x + 4, hy = cur.ctl.body.y + cur.ctl.body.h;
    W.st += dt;
    if (W.flash > 0) W.flash -= dt;
    W.facing = hx >= W.x ? 1 : -1;
    if (cur.witchTarget) cur.witchTarget.x = W.x;
    witch.update(dt, { x: W.x, y: GY, vx: 0, vy: 0, facing: W.facing, grounded: true });
    if (W.state === 'idle') {
      W.cd -= dt;
      if (W.cd <= 0) {
        const near = Math.abs(hx - W.x) < 46;
        const roll = (W.k++ % 4);
        if (near) { W.state = 'slash'; W.st = 0; W.hit = false; witch.act('windup', 0.5); ctx.sfx('blip'); }
        else if (roll === 0 || roll === 2) { W.state = 'hex'; W.st = 0; W.hexX = hx; witch.act('windup', 1.1); ctx.sfx('blip'); ctx.toast('黑焰咒——离开法阵！'); }
        else if (roll === 1) { W.state = 'bolts'; W.st = 0; W.spit = 0; W.n = W.hp < W.max / 2 ? 5 : 3; witch.act('windup', 0.5); ctx.sfx('growl'); }
        else { W.state = 'blink'; W.st = 0; witch.act('windup', 0.3); ctx.sfx('whoosh'); }
      }
    } else if (W.state === 'hex') {
      if (W.st > 1.1) {
        hexBurstFx(cur.vfx, W.hexX, GY, VIOLET[3], 1);
        if (Math.abs(hx - W.hexX) < 22) cur.hurt(2, hx >= W.hexX ? -1 : 1);
        ctx.sfx('hit'); cur.cam.addTrauma(0.35);
        W.state = 'recover'; W.st = 0; W.cd = 1.3;
      }
    } else if (W.state === 'bolts') {
      if (W.st > 0.5 && W.spit < W.n && W.st > 0.5 + W.spit * 0.14) {
        W.spit++;
        const tip = witch.tip, dx = hx - tip[0], dy = hy - 12 - tip[1], d = Math.hypot(dx, dy) || 1, sp = 170;
        const spread = (W.spit - (W.n + 1) / 2) * 0.16, c = Math.cos(spread), s = Math.sin(spread);
        cur.addBolt({ x: tip[0], y: tip[1], vx: ((dx / d) * c - (dy / d) * s) * sp, vy: ((dx / d) * s + (dy / d) * c) * sp, life: 3, r: 4, dmg: 1, team: 'foe', col: [0xffffff, 0xd8c8ff, 0x9a50ff] });
        ctx.sfx('whoosh');
      }
      if (W.st > 0.5 + W.n * 0.14 + 0.3) { W.state = 'recover'; W.st = 0; W.cd = 1.1; }
    } else if (W.state === 'slash') {
      if (W.st > 0.5 && !W.hit) {
        W.hit = true; witch.act('strike', 0.26);
        foeStrikeFx(cur.vfx, { x: W.x, y: GY, h: 44 }, W.facing);
        if (Math.abs(hx - (W.x + W.facing * 26)) < 30 && hy > GY - 50) cur.hurt(1, W.facing);
        ctx.sfx('whoosh');
      }
      if (W.st > 0.85) { W.state = 'recover'; W.st = 0; W.cd = 0.9; }
    } else if (W.state === 'blink') {
      if (W.st > 0.3 && !W.blinked) {
        W.blinked = true;
        for (let i = 0; i < 4; i++) cur.vfx.flames.add(W.x + (i - 1.5) * 8, GY, 5, 16 + i * 5, 0x140a1a, VIOLET[3], 0.5, { delay: i * 0.03, rise: 10 });
        const opts = BLINKS.filter((x) => Math.abs(x - W.x) > 40 && Math.abs(x - hx) > 70);
        W.x = opts[(Math.random() * opts.length) | 0] ?? WITCH_X;
        witch.reset(W.x, GY, W.facing);
        for (let i = 0; i < 4; i++) cur.vfx.flames.add(W.x + (i - 1.5) * 8, GY, 5, 16 + i * 5, 0x140a1a, VIOLET[3], 0.5, { delay: i * 0.03, rise: 10 });
        cur.vfx.rings.add(W.x, GY - 22, 4, 30, 0.3, VIOLET[3], 2, 0.6, 0, true);
        ctx.sfx('dash');
      }
      if (W.st > 0.6) { W.state = 'idle'; W.st = 0; W.cd = 0.7; W.blinked = false; }
    } else if (W.state === 'recover') {
      if (W.st > 0.5) { W.state = 'idle'; W.st = 0; }
    }
  }

  /** 女巫被打败 → 变身恶龙 */
  async function transform() {
    if (busy) return;
    busy = true; boss = 'transform'; W.gone = true;
    if (cur.witchTarget) cur.witchTarget.alive = false;
    cur.T.stop = 24; cur.cam.addTrauma(0.7); ctx.hud.flash(); ctx.sfx('death');
    cur.vfx.rings.add(W.x, GY - 24, 4, 80, 0.6, VIOLET[3], 4, 0.7, 0, true);
    cur.vfx.imp.speedLines(W.x, GY - 24, 20, 12, 90, 0xffffff, 0.4);
    await ctx.say([{ who: 'queen', text: '……这副皮囊，本来也该换了。' }]);
    ctx.big('恶龙现形');
    ctx.music('boss');
    // 黑焰吞掉她：环境压暗，火焰一簇簇长出来
    for (let i = 0; i < 14; i++) {
      const x = W.x + (Math.random() * 120 - 60), h = 20 + Math.random() * 40;
      cur.vfx.flames.add(x, GY, 7 + Math.random() * 5, h, 0x0a0610, i % 3 ? VIOLET[3] : 0x8cf07c, 1.0 + Math.random() * 0.5, { delay: i * 0.05, rise: 16 });
      if (i % 3 === 0) { cur.cam.addTrauma(0.25); ctx.sfx('growl'); }
      dark = Math.min(0.6, dark + 0.05);
      await wait(90);
    }
    await wait(300);
    // 龙从黑焰里站起来
    boss = 'dragon';
    B.hp = B.max; B.phase = 1; B.state = 'roar'; B.st = 0; B.dead = false; B.done = false; B.atkT = 1.6; B.sweepCd = 2; B.castCd = 6;
    dragon.s.jaw = 1; dragon.s.open = 0.2;
    cur.bossTarget.alive = true;
    cur.wall.moveTo(ROOF_A.dragon - 105, GY - 130);
    if (cur.ctl.body.x > ROOF_A.dragon - 175) cur.ctl.place(ROOF_A.dragon - 185, GY - 34);   // 别让龙身把王子卡住
    if (ctx.hud.bossName) ctx.hud.bossName('腐化恶龙');
    cur.vfx.rings.add(ROOF_A.dragon - 40, GY - 70, 6, 170, 0.7, 0x8cf07c, 5, 0.7, 0, true);
    cur.vfx.imp.speedLines(ROOF_A.dragon - 40, GY - 70, 26, 16, 150, 0xe0ffd0, 0.5);
    cur.vfx.smoke.puff(ROOF_A.dragon - 40, GY - 50, 8, 0x141018, { size: 16, rise: 26, life: 1.2, spread: 120 });
    cur.vfx.imp.peb(ROOF_A.dragon - 60, GY - 30, 14, [0x4a4250, 0x6a6270, 0x8a8288], 160, 360, 0.9, GY);
    cur.cam.addTrauma(1); ctx.hud.flash(); ctx.sfx('hit');
    ctx.hud.set({ boss: 1 });
    ctx.objective('用光刃与圣光击退恶龙');
    for (let i = 0; i < 8; i++) { dark = Math.max(0, dark - 0.08); await wait(60); }
    busy = false;
  }

  // ── 恶龙 ──────────────────────────────────────────────────────────────────────────────
  function hurtBoss(dmg, dir, holy = false) {
    if (B.dead || B.done || boss !== 'dragon') return;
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
    dragon.s.jaw += ((B.state === 'breath' && B.st > 0.25 ? 1 : B.state === 'roar' ? 1 : 0) - dragon.s.jaw) * Math.min(1, dt * 12);
    dragon.s.face += ((B.phase >= 2 && B.state === 'cast' ? 1 : B.phase >= 2 ? 0.6 : 0) - dragon.s.face) * Math.min(1, dt * 6);
    dragon.s.tailLift = B.state === 'sweep' ? Math.min(1, B.st / 0.45) : 0;
    dragon.s.open += ((B.state === 'roar' ? 1 : 0.85) - dragon.s.open) * Math.min(1, dt * 3);
    dragon.step(dt, ROOF_A.dragon, GY, 0, 0);
    dragon.R.build();
    const mouth = dragon.mouth();
    // 背上的黑焰：龙身一直在往外冒黑火（压迫感 + 让黑鳞在夜空里有动静）
    B.auraT = (B.auraT ?? 0) - dt;
    if (B.auraT <= 0 && !B.dead) {
      B.auraT = 0.2;
      cur.vfx.flames.add(ROOF_A.dragon - 10 + Math.random() * 80, GY - 40 - Math.random() * 110, 3 + Math.random() * 4, 10 + Math.random() * 14, 0x0c3a1c, 0x8cf07c, 0.6, { rise: 18 });
    }
    if (B.dead) {
      B.deadT += dt;
      if (Math.floor(B.deadT * 12) % 2 === 0) cur.vfx.sparks.burst(ROOF_A.dragon - 20 + (Math.random() * 60 - 30), GY - 20 - Math.random() * 30, 0, -1, 4, [0xffffff, 0xd8c8ff, 0x9a50ff], 120, 3.14, 60, 0.4);
      if (B.deadT > 2.4 && !B.done) { B.done = true; resumeAtRoof = false; ctx.complete({ hero: heroId, boss: true }); }
      return;
    }
    if (st.H.dead) return;
    if (B.state === 'roar') {
      if (Math.floor(B.st * 5) !== Math.floor((B.st - dt) * 5)) {      // 咆哮：一声一声的冲击环 + 震屏
        cur.vfx.rings.add(ROOF_A.dragon - 86, GY - 72, 8, 160, 0.5, 0x8cf07c, 3, 0.6, 0, true);
        cur.cam.addTrauma(0.28);
      }
      if (B.st > 1.2) { B.state = 'idle'; B.st = 0; }
      return;
    }
    if (B.state === 'idle') {
      B.atkT -= dt; B.sweepCd -= dt;
      if (B.phase >= 2) B.castCd -= dt;
      const near = hx > ROOF_A.dragon - 130;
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
        // 吐息：一串绿焰从嘴里喷出来
        for (let i = 0; i < 3; i++) cur.vfx.parts.spawn({ kind: 'flame', x: mouth[0], y: mouth[1], vx: ((dx / d) * c - (dy / d) * s) * (90 + i * 40), vy: ((dx / d) * s + (dy / d) * c) * (90 + i * 40), size: 5 - i, life: 0.28, col: 0x8cf07c, col2: 0x3cb04c, drag: 3, rot: i });
        ctx.sfx('whoosh');
      }
      if (B.st > 0.5 + n * every + 0.3) { B.state = 'idle'; B.st = 0; B.atkT = [0, 2.2, 1.8, 1.4][B.phase]; }
    } else if (B.state === 'sweep') {
      if (B.st > 0.45 && !B.sweepHit) {
        B.sweepHit = true;
        foeStrikeFx(cur.vfx, { x: ROOF_A.dragon - 62, y: GY, h: 84 }, -1);
        if (hx > ROOF_A.dragon - 116 && hy > GY - 70) st.hurt(1, -1);
      }
      if (B.st > 0.8) { B.state = 'idle'; B.st = 0; B.sweepCd = 3; }
    } else if (B.state === 'cast') {
      if (B.st > 1.1) {                                         // 咒语落下：黑焰光柱
        hexBurstFx(cur.vfx, B.castX, GY, VIOLET[3], 1.2);
        if (Math.abs(hx - B.castX) < 24) st.hurt(2, hx >= B.castX ? -1 : 1);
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
    ctx.toast('塔顶——女巫在等');
    void roofIntro();
  }

  const scene = {
    camera: null,
    enter(a) {
      setup(resumeAtRoof ? 'roof' : 'maze', a);
      ctx.ambience('hum', 0.4);
      if (!resumeAtRoof) ctx.hint('<b>J</b> 光刃（三段连招，长按蓄力）· <b>K</b> 圣光 · <b>L</b> 冲刺 · 灯按 <b>E</b> 点亮', 8);
      else void roofIntro();
      window.__l6 = { get stage() { return cur; }, get area() { return area; }, get boss() { return boss; }, B, W, S, witch, dragon, hurtBoss, hurtWitch, transform, go: (k) => setup(k, app),
        /** 调试：跳过开场对话，直接开打 */
        skip() { boss = 'witch'; resetWitch(); if (cur.witchTarget) cur.witchTarget.alive = true; W.cd = 0.6; }, intro: () => roofIntro() };
    },
    update(dt, a) {
      if (!cur || busy) return;
      t += dt;
      if (holyCd > 0) holyCd -= dt;
      if (cool > 0) cool -= dt;
      if (a.input.pressed('skill')) holy();
      if (area === 'maze') mazeTick(dt, a);
      else if (boss === 'witch') witchTick(dt);
      else if (boss === 'dragon') bossTick(dt);
      cur.step(dt);
      if (cur.H.hp <= 0 && !B.done) { resumeAtRoof = true; ctx.fail(boss === 'witch' ? '被黑焰吞没了' : '被恶龙吞没了'); }
      ctx.hud.set({ hearts: Math.max(0, cur.H.hp), skill: 1 - Math.max(0, holyCd) / HOLY_CD, boss: boss === 'witch' ? W.hp / W.max : B.hp / B.max });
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
        // 女巫（第一形态）
        if (!W.gone) {
          witch.draw(r);
          witch.glow(r, W.state === 'hex' || W.state === 'bolts' ? Math.min(1, W.st / 0.6) : 0.25);
          if (W.flash > 0) { r.fx.style({ z: 0, lit: false, blend: 'alpha', gain: 1 }); r.fx.ellipse(W.x, GY - 22, 9, 22, 0xffffff, 0.5 * Math.min(1, W.flash * 10)); }
          // 黑焰咒：地上的法阵（外框回弹 + 符文转动 + 进度环）
          if (W.state === 'hex') drawSigil(r, W.hexX, GY - 2, 24, Math.min(1, W.st / 1.1), VIOLET[3], t, 0.35);
          // 暗影弹 / 暗月斩的预警：女巫身前的一小段红带
          if (W.state === 'slash') {
            const k = Math.min(1, W.st / 0.5), x0 = W.x + W.facing * 8, x1 = W.x + W.facing * (8 + 46 * k);
            r.fx.style({ z: Z.SURFACE - 0.015, lit: false, blend: 'add', gain: 1.1 });
            r.fx.rect(Math.round(Math.min(x0, x1)), GY - 4, Math.round(Math.abs(x1 - x0)), 3, 0xff303e, 0.55);
            r.fx.rect(Math.round(x1) - 1, GY - 6, 2, 5, 0xffc49a, 0.95);
          }
          if (W.state === 'bolts' && W.st < 0.5) { r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.3 }); r.fx.star(witch.tip[0], witch.tip[1], 3 + 6 * (W.st / 0.5), 0xd8c8ff, 1, 2); }
        }
        // 恶龙
        if (boss === 'dragon' || boss === 'transform') {
          dragon.s.flash = B.flash > 0 ? 1 : 0;
          dragon.draw(r, Z.ACTOR);
          const m = dragon.mouth(), hd = dragon.headAt();
          // 口中绿焰只照亮头与平台前缘：龙身要保持黑，绿光只从口与眼里透出来
          r.addLight({ x: m[0] - 6, y: m[1] + 6, color: GREEN_L, intensity: 1.0 + dragon.s.jaw * 0.5, radius: 96, kind: 'point', important: true, name: 'dragonMouth' });
          // 身后一盏冷月：给黑鳞与蝠翼勾一道边
          r.addLight({ x: ROOF_A.dragon + 46, y: GY - 96, color: MOON_L, intensity: 0.9, radius: 120, kind: 'point', name: 'dragonRim' });
          // 压迫感：四周压暗，把视线挤到龙身上
          const vx = r.camera.x, vy = r.camera.y;
          r.fx.style({ z: 0, lit: false, blend: 'alpha', gain: 1 });
          for (let i = 0; i < 4; i++) {
            const a = 0.16 - i * 0.035;
            r.fx.rect(vx - 8, vy - 8, 496, 14 + i * 12, 0x05040a, a);
            r.fx.rect(vx - 8 + i * 10, vy - 8, 10, 286, 0x05040a, a);
            r.fx.rect(vx + 480 - i * 10, vy - 8, 10 + i * 2, 286, 0x05040a, a);
          }
          void hd;
        }
        // 王后的咒语：地上的法阵
        if (boss === 'dragon' && B.state === 'cast') drawSigil(r, B.castX, GY - 2, 26, Math.min(1, B.st / 1.1), VIOLET[3], t, 0.35);
        // 第三阶段：光柱
        if (boss === 'dragon' && B.phase === 3) {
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
        if (boss === 'dragon' && B.flash > 0) { r.fx.style({ z: 0, lit: false, blend: 'alpha', gain: 1 }); r.fx.ellipse(ROOF_A.dragon - 20, GY - 60, 70, 44, 0xffffff, 0.35 * Math.min(1, B.flash * 10)); }
        // 变身时环境压暗
        if (dark > 0.01) { r.fx.style({ z: 0, lit: false, blend: 'alpha', gain: 1 }); r.fx.rect(r.camera.x - 8, r.camera.y - 8, 496, 286, 0x05040a, dark); }
      }
      cur.draw(r);
    },
    inspect() { return cur ? { area, boss, ...cur.inspect(), witch: { hp: W.hp, state: W.state, x: Math.round(W.x) }, dragon: { hp: B.hp, phase: B.phase, state: B.state }, lit: S.lit, door: S.door } : { area }; },
    boxes() { return cur ? cur.boxes() : []; },
  };
  return scene;
}
