// src/game/kit/sidefight.js — 横版战斗的舞台：时间（顿帧 / 慢动作）、主角连招状态机、命中结算、敌人 AI、弹幕、镜头。
// 节奏模型（参考 patch-gg/pixelfx 的 acting）：蓄力 → 出手 → 命中定格（顿帧）→ 收招；
// 命中反馈 = 顿帧 + 震屏 + 方向性冲击 + 闪白 + 火花 + 伤害数字，击杀最后一只是慢动作。
// 位移不改物理：冲刺 / 突进用虚拟输入（vin）+ 改 ctl.feel 实现。
import { createPlatformer, createCamera, createAfterimages, PLATFORMER_FEEL, Z, hexToLinear } from '../../../engine/pixelcore.js';
import { HERO_MOVES, FOE_HIT, FOE_DEATH, SPARKS } from './sidefight-moves.js';
import { createVfx, drawFlash, drawGhosts, hash } from './sidefight-vfx.js';
import { heroTrail, heroSpark, heroSwingFx, heroHitFx, heroChargeFx } from './sidefight-heroes.js';
import { drawTelegraph, foeStrikeFx, foeDeathFx, foeSpawnFx, foeAuraFx } from './sidefight-foes.js';
import { createSideDwarf, createSidePrince, createSideFoe } from './sidecast.js';

/** 敌人：hp / 身体尺寸 / 速度 / 感知 / 预警时长 / 出手时长 / 收招 / 硬直 / 伤害 / 突进速度 / 攻击框 [ox, oy, w, h] / 击退系数 */
const FOE = {
  shade: { hp: 3, bw: 13, bh: 28, speed: 64, aggro: 150, range: 36, reach: 32, windup: 0.42, strike: 0.26, recover: 0.5, stun: 0.3, dmg: 1, lunge: 170, box: [0, -28, 23, 28], kb: 1, sfx: 'growl' },
  servant: { hp: 8, bw: 10, bh: 32, speed: 46, aggro: 160, range: 38, reach: 34, windup: 0.5, strike: 0.24, recover: 0.6, stun: 0.25, dmg: 2, lunge: 130, box: [2, -32, 24, 32], kb: 0.6, sfx: 'whoosh' },
  thorn: { hp: 6, bw: 32, bh: 26, speed: 42, aggro: 170, range: 70, reach: 28, windup: 0.6, strike: 0.55, recover: 0.7, stun: 0.35, dmg: 1, lunge: 200, box: [4, -26, 32, 26], kb: 0.6, sfx: 'growl' },
  fly: { hp: 2, bw: 14, bh: 13, speed: 60, aggro: 170, range: 64, reach: 70, windup: 0.45, strike: 0.45, recover: 0.8, stun: 0.35, dmg: 1, lunge: 150, box: [0, -13, 15, 13], kb: 1.4, sfx: 'whoosh', fly: true },
};
const GHOST_RAMP = [0xffffff, 0xbfe0ff, 0x7fb0ff, 0x4a78d0];
const HERO_LIGHT = hexToLinear(0xffe2b0), HIT_LIGHT = hexToLinear(0xfff0c0);

/**
 * @param {any} app @param {any} ctx   关卡的 app / ctx
 * @param {{
 *   world: any, view?: [number, number], size: [number, number],
 *   hero?: { id?: string, x?: number, y?: number }, hearts?: number, moves?: typeof HERO_MOVES, feel?: any,
 *   ground?: (x: number, y: number) => number, on?: { kill?: (f: any) => void, hurt?: () => void, dead?: () => void },
 * }} o
 */
export function createSideStage(app, ctx, o) {
  const view = o.view ?? [480, 270];
  const world = o.world;
  const moves = o.moves ?? HERO_MOVES;
  const input = app.input;
  const vfx = createVfx();
  const T = { stop: 0, scale: 1, slow: 0, frame: 0, frameKind: 0 };
  const log = [];
  const foes = [], bolts = [], targets = [];
  let fix = 0, hitLight = { x: 0, y: 0, t: 0 }, passive = !!o.passive;
  /** 主角是谁（决定刀光与命中特效）：选人之前用默认的万事通 */
  let heroId = o.hero?.id ?? 'doc';

  const cam = createCamera({
    viewW: view[0], viewH: view[1],
    tuning: { FOCUS_OFFSET_Y: 0, LOOKAHEAD_X: 40, DEADZONE_X: 6, K_X: 22, K_Y: 5, AIR_BAND_Y: 400, FRAME_BOTTOM: 4, FRAME_TOP: 4, FRAME_SIDE: 4 },
  });
  const camT = { x: 0, y: 0, w: 8, h: 16, vx: 0, vy: 0, onGround: true, camHoldLook: false };

  const HERO_KIND = o.heroKind === 'prince' ? 'prince' : 'dwarf';
  const FEEL = {
    ...PLATFORMER_FEEL, BODY_W: HERO_KIND === 'prince' ? 12 : 10, BODY_H: HERO_KIND === 'prince' ? 33 : 23, RUN_MAX: 118, RUN_ACCEL: 1500, RUN_DECEL: 1800, RUN_TURN: 2400,
    GRAVITY: 1500, JUMP_SPEED: 345, MAX_FALL: 420, COYOTE_TIME: 0.1, INPUT_BUFFER: 0.12, ...(o.feel ?? {}),
  };
  const BASE = { RUN_MAX: FEEL.RUN_MAX, RUN_ACCEL: FEEL.RUN_ACCEL, RUN_DECEL: FEEL.RUN_DECEL, GRAVITY: FEEL.GRAVITY, MAX_FALL: FEEL.MAX_FALL };
  /** 主角（选人之前是 null：关卡自己画一团光，舞台只管走位）。kind = 'dwarf'（小矮人）| 'prince'（变身之后） */
  const heroKind = HERO_KIND;
  const makeHero = (id) => (heroKind === 'prince' ? createSidePrince(id, { ground: o.ground }) : createSideDwarf(id, { ground: o.ground }));
  let hero = o.hero === null ? null : makeHero(o.hero?.id ?? 'doc');
  const ctl = createPlatformer(world, (o.hero?.x ?? 40) - 4, (o.hero?.y ?? 200) - FEEL.BODY_H, {
    feel: FEEL,
    onEvent(type, e) {
      if (type === 'jump') ctx.sfx('jump');
      else if (type === 'land') { ctx.sfx('land'); vfx.dust.puff(e.x, e.y, e.hard ? 6 : 3); if (e.hard) cam.kick(0, 2); }
    },
  });
  if (hero) hero.reset(ctl.anim.x, ctl.anim.y, 1);

  /** 主角的战斗状态（hp / 无敌帧 / 招式 / 缓冲 / 残影） */
  const H = {
    hp: o.hearts ?? 5, maxHp: o.hearts ?? 5, inv: 0, flash: 0, state: 'free', name: '', move: null, t: 0, dir: 1,
    hit: new Set(), dashCd: 0, buf: 0, dashBuf: 0, holdT: 0, ghostT: 0, dead: false, deadT: 0, strike: 0,
    trailCol: heroTrail(heroId), trailLife: HERO_MOVES.atk1.trail.life,
    ghosts: createAfterimages({ slots: 5, life: 12 }),
  };

  const vin = {
    down: (a) => (a === 'jump' ? input.down('jump') || input.down('up') : input.down(a)),
    pressed: (a) => (a === 'jump' ? input.pressed('jump') || input.pressed('up') : input.pressed(a)),
    buffered: (a, s) => (a === 'jump' ? input.buffered('jump', s) || input.buffered('up', s) : input.buffered(a, s)),
    consume: (a) => { if (a === 'jump') { input.consume('jump'); input.consume('up'); } else input.consume(a); },
    axisX: () => vin.ix,
    axisY: () => (input.down('down') ? 1 : 0),
    ix: 0,
  };
  const fvin = { down: () => false, pressed: () => false, buffered: () => false, consume: () => {}, axisX: () => fix, axisY: () => 0 };

  // ── 主角 ────────────────────────────────────────────────────────────────────────────────
  function startMove(name) {
    const m = moves[name];
    H.state = 'attack'; H.move = m; H.name = name; H.t = 0; H.hit.clear();
    ctl.facing = H.dir;
    if (m.trail) { H.trailCol = heroTrail(heroId); H.trailLife = m.trail.life; }
    hero.act(m.pose ?? name, m.dur / 60);
    if (m.sfx) ctx.sfx(m.sfx);
    // 起手：每位小矮人 / 王子的武器特效（残影、火舌、冰晶、花瓣……）
    const r0 = hero.root, t0 = hero.tip;
    heroSwingFx(vfx, heroId, name, ctl.body.x + ctl.body.w / 2 + H.dir * 6, ctl.body.y + ctl.body.h - 14, H.dir, Math.atan2(t0[1] - r0[1], t0[0] - r0[0]));
  }
  function startDash(ax) {
    const m = moves.dash;
    H.dashBuf = 0;
    H.dir = ax !== 0 ? ax : H.dir;
    ctl.facing = H.dir;
    H.state = 'dash'; H.move = m; H.name = 'dash'; H.t = 0; H.hit.clear(); H.strike = 0;
    H.dashCd = m.cd / 60; H.inv = Math.max(H.inv, m.iframes / 60); H.ghostT = 0;
    ctl.vy = 0;
    hero.act('dash', m.dur / 60);
    ctx.sfx(m.sfx);
    vfx.dust.puff(ctl.body.x + 4, ctl.body.y + ctl.body.h, 4);
  }

  function heroTick(dt) {
    const f = ctl.feel;
    f.RUN_MAX = BASE.RUN_MAX; f.RUN_ACCEL = BASE.RUN_ACCEL; f.RUN_DECEL = BASE.RUN_DECEL; f.GRAVITY = BASE.GRAVITY; f.MAX_FALL = BASE.MAX_FALL;
    if (H.inv > 0) H.inv -= dt;
    if (H.flash > 0) H.flash -= dt;
    if (H.dashCd > 0) H.dashCd -= dt;
    if (H.buf > 0) H.buf -= dt;
    if (H.dashBuf > 0) H.dashBuf -= dt;
    H.holdT = input.down('attack') ? H.holdT + dt : 0;
    if (input.pressed('attack')) H.buf = 0.2;
    if (input.pressed('special') || input.pressed('slide')) H.dashBuf = 0.16;
    const ax = input.axisX();
    let ix = ax;
    if (!hero || passive) {                             // 选人之前：只能走位，不出招
      vin.ix = ix;
      ctl.update(dt, vin);
      if (hero) hero.update(dt, ctl.anim);
      return;
    }

    if (H.dead) { ix = 0; H.deadT += dt; f.RUN_DECEL = 600; }
    else if (H.state === 'hurt') { ix = 0; H.t += dt * 60; if (H.t >= 19) H.state = 'free'; }
    else if (H.state === 'dash') {
      const m = H.move;
      H.t += dt * 60;
      ix = H.dir;
      f.RUN_MAX = m.vx; f.RUN_ACCEL = 9000; f.GRAVITY = 0; f.MAX_FALL = 0;
      H.ghostT -= dt * 60;
      if (H.ghostT <= 0) { H.ghostT = m.ghosts; H.ghosts.capture(hero.list, Math.round(hero.x), Math.round(hero.y)); }
      if (H.strike > 0) {                               // 冲刺带伤害（开心果的本事）：撞到谁算谁
        const cx = ctl.body.x + ctl.body.w / 2, feet = ctl.body.y + ctl.body.h;
        for (const f of foes) {
          if (!f.alive || H.hit.has(f) || Math.abs(f.x - cx) > 12 + f.w / 2 || feet < f.y - f.h || feet - 20 > f.y) continue;
          H.hit.add(f); landHit(f, { dmg: H.strike, kb: [140, -60], stop: 3, trauma: 0.2, kick: 3, spark: 'light' });
        }
      }
      if (H.t >= m.dur) { H.state = 'free'; H.move = null; H.strike = 0; }
    } else if (H.state === 'attack') {
      const m = H.move;
      H.t += dt * 60;
      ix = 0; f.RUN_DECEL = 2400;
      if (m.lunge && H.t >= m.lunge.t0 && H.t < m.lunge.t1) { ctl.vx = H.dir * m.lunge.vx; f.RUN_DECEL = 0; f.RUN_MAX = 9999; }
      if (m.cancel && H.t >= m.cancel.from) {
        if (H.dashBuf > 0 && H.dashCd <= 0 && m.cancel.into.includes('dash')) startDash(ax);
        else if (H.buf > 0) { const nx = m.cancel.into.find((n) => n !== 'dash'); if (nx) { H.buf = 0; if (ax !== 0) H.dir = ax; startMove(nx); } }
        else if (H.holdT >= 0.3) { if (ax !== 0) H.dir = ax; startMove('charge'); }
      }
      if (H.state === 'attack' && H.t >= H.move.dur) { H.state = 'free'; H.move = null; }
    } else {
      if (H.dashBuf > 0 && H.dashCd <= 0) { startDash(ax); ix = H.dir; }
      else if (H.buf > 0) { H.buf = 0; if (ax !== 0) H.dir = ax; startMove('atk1'); ix = 0; }
      else if (H.holdT >= 0.3) { if (ax !== 0) H.dir = ax; startMove('charge'); ix = 0; }
    }
    vin.ix = ix;
    ctl.update(dt, vin);
    if (H.state === 'free' && !H.dead) H.dir = ctl.facing;
    hero.update(dt, ctl.anim);

    const m = H.move;
    if (m && m.trail && H.t >= m.trail.t0 && H.t < m.trail.t1) {
      // 刀光从刀身 30% 处起、一直画到刀尖之外 12 px：出手再快也是一道有宽度的月牙，而不是一条细线
      const r0 = hero.root, t0 = hero.tip, k = 0.3, dx = t0[0] - r0[0], dy = t0[1] - r0[1];
      vfx.trail.push(r0[0] + dx * k, r0[1] + dy * k, Math.atan2(dy, dx), Math.hypot(dx, dy) * (1 - k) + 12);
    }
    if (m && m.hits && H.state === 'attack') heroHits();
  }

  function heroHits() {
    const m = H.move, cx = ctl.body.x + ctl.body.w / 2, feet = ctl.body.y + ctl.body.h;
    for (const h of m.hits) {
      if (H.t < h.t0 || H.t >= h.t1) continue;
      const x0 = H.dir > 0 ? cx + h.box[0] : cx - h.box[0] - h.box[2], y0 = feet + h.box[1];
      for (const f of foes) {
        if (!f.alive || H.hit.has(f)) continue;
        if (x0 < f.x + f.w / 2 && x0 + h.box[2] > f.x - f.w / 2 && y0 < f.y && y0 + h.box[3] > f.y - f.h) { H.hit.add(f); landHit(f, h); }
      }
      for (const f of targets) {                              // 关卡自己管的目标（Boss）
        if (!f.alive || H.hit.has(f)) continue;
        if (x0 < f.x + f.w / 2 && x0 + h.box[2] > f.x - f.w / 2 && y0 < f.y && y0 + h.box[3] > f.y - f.h) { H.hit.add(f); landHit(f, h); }
      }
    }
  }

  function landHit(f, h) {
    const dir = H.dir, hx = f.x, hy = f.y - f.h * 0.55, sp = SPARKS[h.spark] ?? SPARKS.light;
    const heavy = h.spark !== 'light', blast = h.spark === 'blast';
    const r0 = hero.root, t0 = hero.tip, ang = Math.atan2(t0[1] - r0[1], t0[0] - r0[0]);
    T.stop = Math.max(T.stop, h.stop);
    cam.addTrauma(h.trauma);
    cam.kick(dir * h.kick, h.kick * 0.25);
    // 火花按主角配色；冲击环带第二道慢环
    vfx.sparks.burst(hx, hy, dir, -0.35, sp.n, heroSpark(heroId), h.spark === 'light' ? 150 : 210, 1.0);
    if (sp.ring) vfx.rings.add(hx, hy, 3, sp.ring, 0.26, heroSpark(heroId)[1], 2, 0.62, 0, true);
    vfx.dust.puff(f.x, f.y, heavy ? 5 : 2, true);
    // 每位主角自己的爆点（符文 / 烬火 / 残影 / 冰霜 / 花瓣 / 疾风 / 星光）
    heroHitFx(vfx, heroId, hx, hy, dir, heavy, ang, f.y);
    if (heavy) {                                             // 重击：集中线 + 尘柱 + 碎石 + 月牙碎片
      vfx.imp.speedLines(hx, hy, blast ? 18 : 12, 9, blast ? 58 : 42, 0xffffff, 0.2);
      vfx.imp.jet(hx, f.y - 2, blast ? 12 : 8, heroSpark(heroId)[1], blast ? 20 : 14, 0.42);
      vfx.imp.peb(hx, hy, blast ? 10 : 6, [0x4a4250, 0x6a6270, 0x8a8288], 140, 340, 0.8, f.y);
      vfx.imp.sliver(hx, hy, dir > 0 ? -0.4 : Math.PI + 0.4, blast ? 6 : 4, heroSpark(heroId)[1], 230, 0.4);
    }
    if (blast) { T.frame = 6; T.frameKind = 1; }             // 蓄力重击：两拍黑白冲击格
    else if (h.dmg >= 3) { T.frame = 3; T.frameKind = 1; }
    vfx.numbers.add(hx, hy - 6, h.dmg, h.dmg >= 3);
    hitLight.x = hx; hitLight.y = hy; hitLight.t = 0.07;
    ctx.sfx('hit', { gain: h.dmg >= 3 ? 1 : 0.8 });
    if (blast) ctx.hud.flash();
    log.push({ ev: 'hit', move: H.name, dmg: h.dmg, stop: h.stop, trauma: h.trauma, kick: h.kick, sparks: sp.n, ring: sp.ring });
    if (f.onHit) f.onHit(h, dir); else damageFoe(f, h.dmg, dir, h.kb);
  }

  /** 范围伤害（主角的本事）：r 半径内每个敌人挨 dmg，kb = 击退，stun = 额外硬直（秒），kind = 只打这一种 */
  function areaHit(x, y, r, dmg, kb, stun = 0, kind = null) {
    for (const f of foes) {
      if (!f.alive || (kind && f.kind !== kind) || Math.hypot(f.x - x, f.y - f.h / 2 - y) > r + f.w / 2) continue;
      const dir = f.x >= x ? 1 : -1;
      vfx.sparks.burst(f.x, f.y - f.h * 0.5, dir, -0.4, 6, SPARKS.light.col, 150, 1.1);
      damageFoe(f, dmg, dir, kb);
      if (stun > 0 && f.alive) { f.state = 'stun'; f.t = 0; f.cd = Math.max(f.cd, stun); }
    }
  }
  /** 冲刺带伤害 */
  function dashStrike(dmg) { startDash(input.axisX()); H.strike = dmg; }
  /** 换一位小矮人（营地选人） */
  function setHero(id) {
    heroId = id;
    hero = makeHero(id);
    hero.reset(ctl.anim.x, ctl.anim.y, ctl.facing);
    H.state = 'free'; H.move = null; H.dead = false; H.strike = 0;
    H.trailCol = heroTrail(id);
    return hero;
  }

  function hurtHero(dmg, dir) {
    if (H.dead || H.inv > 0 || !hero) return false;
    H.hp -= dmg; H.inv = FOE_HIT.inv; H.flash = 0.1;
    H.state = 'hurt'; H.move = null; H.t = 0;
    hero.act('hurt', 0.32);
    ctl.vx = -dir * 110; ctl.vy = Math.min(ctl.vy, -90);
    T.stop = Math.max(T.stop, FOE_HIT.stop);
    cam.addTrauma(FOE_HIT.trauma); cam.kick(-dir * FOE_HIT.kick, 0);
    ctx.hud.flash(); ctx.sfx('hurt');
    vfx.sparks.burst(hero.x, hero.y - 12, -dir, -0.3, 6, [0xff5040, 0xffb0a0, 0xffffff], 140, 1.2);
    log.push({ ev: 'hurt', dmg, stop: FOE_HIT.stop, trauma: FOE_HIT.trauma, kick: FOE_HIT.kick });
    if (H.hp <= 0) { H.hp = 0; H.dead = true; H.state = 'dead'; H.deadT = 0; hero.act('dead', 0.5); ctx.sfx('death'); if (o.on?.dead) o.on.dead(); }
    else if (o.on?.hurt) o.on.hurt();
    return true;
  }

  // ── 敌人 ────────────────────────────────────────────────────────────────────────────────
  function spawnFoe(kind, x, y, q = {}) {
    const K = FOE[kind];
    if (!K) throw new Error(`spawnFoe: unknown kind ${kind}`);
    const cast = createSideFoe(kind, { ground: o.ground });
    const f = {
      kind, K, body: cast.body, w: cast.w, h: cast.h, fly: !!K.fly,
      x, y, vx: 0, vy: 0, facing: q.facing ?? -1, grounded: true,
      hp: K.hp + (q.hp ?? 0), maxHp: K.hp + (q.hp ?? 0), alive: true, gone: false,
      state: 'idle', t: 0, cd: q.cd ?? 0.3 + (foes.length % 3) * 0.15, flash: 0, hitDone: false, deadT: 0,
      ctl: null, seed: foes.length * 1.7 + 0.4, home: x, boss: !!q.boss, tag: q.tag ?? null,
      aura: 0.1, auraN: 0,
    };
    if (!f.fly) {
      f.ctl = createPlatformer(world, x - K.bw / 2, y - K.bh, {
        feel: { ...PLATFORMER_FEEL, BODY_W: K.bw, BODY_H: K.bh, RUN_MAX: K.speed, RUN_ACCEL: 900, RUN_DECEL: 1400, GRAVITY: 1500, JUMP_SPEED: 300, MAX_FALL: 420 },
      });
    }
    f.body.reset(x, y, f.facing);
    foes.push(f);
    if (!q.silent) foeSpawnFx(vfx, x, y, f.h, f.fly);
    return f;
  }

  function damageFoe(f, dmg, dir, kb) {
    if (!f.alive) return;
    f.hp -= dmg; f.flash = 0.05;
    const k = f.K.kb;
    if (f.ctl) { f.ctl.vx = dir * kb[0] * k; f.ctl.vy = kb[1] * k; } else { f.vx = dir * kb[0] * k; f.vy = kb[1] * k; }
    if (f.hp <= 0) killFoe(f, dir);
    else { f.state = 'stun'; f.t = 0; f.body.act('hurt', f.K.stun); }
  }

  function killFoe(f, dir) {
    f.alive = false; f.state = 'dead'; f.deadT = 0; f.body.act('dead', 0.4);
    T.stop = Math.max(T.stop, FOE_DEATH.stop);
    cam.addTrauma(FOE_DEATH.trauma);
    // 死亡：黑焰包住身体 → 烧尽；黑烟上升；紫红冲击环；地面焦痕
    foeDeathFx(vfx, f.x, f.y, f.h);
    vfx.sparks.burst(f.x, f.y - f.h * 0.5, dir, -0.4, 14, SPARKS.dark.col, 170, 1.4, 200, 0.4);
    ctx.sfx('death', { gain: 0.8 });
    log.push({ ev: 'kill', kind: f.kind, stop: FOE_DEATH.stop, trauma: FOE_DEATH.trauma });
    if (!foes.some((q) => q.alive)) { T.scale = 0.25; T.slow = 20; }       // 最后一只：慢动作收尾
    if (o.on?.kill) o.on.kill(f);
  }

  function foeTouches(f) {
    const bx = f.K.box, hb = ctl.body;
    const x0 = f.facing > 0 ? f.x + bx[0] : f.x - bx[0] - bx[2], y0 = f.y + bx[1];
    return x0 < hb.x + hb.w && x0 + bx[2] > hb.x && y0 < hb.y + hb.h && y0 + bx[3] > hb.y;
  }

  function stepFoe(f, dt) {
    const K = f.K;
    if (f.flash > 0) f.flash -= dt;
    if (!f.alive) {
      f.deadT += dt;
      if (f.ctl) {
        f.ctl.feel.RUN_DECEL = 500; fix = 0;
        f.ctl.update(dt, fvin);
        f.x = f.ctl.body.x + f.ctl.body.w / 2; f.y = f.ctl.body.y + f.ctl.body.h; f.vx = f.ctl.vx; f.vy = f.ctl.vy;
      }
      f.body.update(dt, { x: f.x, y: f.y, vx: f.vx, vy: f.vy, facing: f.facing, grounded: f.grounded });
      if (f.deadT > 0.45) f.gone = true;
      return;
    }
    const hx = ctl.body.x + ctl.body.w / 2, hy = ctl.body.y + ctl.body.h;
    const dx = hx - f.x, adx = Math.abs(dx), ady = Math.abs(hy - f.y);
    f.t += dt;
    if (f.cd > 0) f.cd -= dt;
    f.aura -= dt;                                              // 身上一直冒着黑焰余烬
    if (f.aura <= 0) { f.aura = 0.09 + hash(f.seed + f.auraN, 41) * 0.12; foeAuraFx(vfx, f, f.auraN++); }
    let want = 0;
    switch (f.state) {
      case 'idle':
        if (adx < K.aggro && ady < 70) { f.state = 'chase'; f.t = 0; }
        break;
      case 'chase':
        f.facing = dx >= 0 ? 1 : -1;
        if (adx > K.range * 0.85) want = f.facing;
        if (adx < K.range && ady < K.reach && f.cd <= 0 && !H.dead) { f.state = 'windup'; f.t = 0; f.body.act('windup', K.windup); ctx.sfx('blip', { gain: 0.7 }); }
        else if (adx > K.aggro * 1.7) { f.state = 'idle'; f.t = 0; }
        break;
      case 'windup':
        if (f.t >= K.windup) { f.state = 'strike'; f.t = 0; f.hitDone = false; f.body.act('strike', K.strike); ctx.sfx(K.sfx); foeStrikeFx(vfx, f, f.facing); }
        break;
      case 'strike':
        if (!f.hitDone && foeTouches(f)) { f.hitDone = true; hurtHero(K.dmg, f.facing); }
        if (f.t >= K.strike) { f.state = 'recover'; f.t = 0; f.cd = K.recover; }
        break;
      case 'recover':
        if (f.t >= K.recover) { f.state = 'chase'; f.t = 0; }
        break;
      case 'stun':
        if (f.t >= K.stun) { f.state = 'chase'; f.t = 0; f.cd = Math.max(f.cd, 0.25); }
        break;
    }
    if (f.ctl) {
      const ff = f.ctl.feel;
      ff.RUN_MAX = K.speed; ff.RUN_ACCEL = 900; ff.RUN_DECEL = 1400;
      if (f.state === 'strike') { ff.RUN_DECEL = 0; ff.RUN_MAX = 9999; f.ctl.vx = f.facing * K.lunge * (1 - 0.55 * Math.min(1, f.t / K.strike)); }
      else if (f.state === 'stun') ff.RUN_DECEL = 260;
      else if (f.state === 'windup' || f.state === 'recover') ff.RUN_DECEL = 3000;
      fix = want;
      f.ctl.update(dt, fvin);
      f.x = f.ctl.body.x + f.ctl.body.w / 2; f.y = f.ctl.body.y + f.ctl.body.h;
      f.vx = f.ctl.vx; f.vy = f.ctl.vy; f.grounded = f.ctl.grounded;
    } else {
      // 飞行：悬在主角斜上方，strike 时俯冲下来
      if (f.state === 'strike') {
        f.vx = f.facing * K.lunge * (1 - 0.5 * Math.min(1, f.t / K.strike));
        f.vy = (hy - 8 - f.y) * 5;
      } else {
        const tx = hx - f.facing * K.range * 0.6, ty = hy - 46 + Math.sin(f.t * 3 + f.seed) * 6, k = Math.min(1, dt * 5);
        f.vx += ((tx - f.x) * 2.4 - f.vx) * k; f.vy += ((ty - f.y) * 2.4 - f.vy) * k;
      }
      f.x += f.vx * dt; f.y += f.vy * dt;
    }
    f.body.update(dt, { x: f.x, y: f.y, vx: f.vx, vy: f.vy, facing: f.facing, grounded: f.grounded });
  }

  // ── 弹幕 ────────────────────────────────────────────────────────────────────────────────
  function addBolt(b) {
    bolts.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, life: b.life ?? 3, r: b.r ?? 3, dmg: b.dmg ?? 1, team: b.team ?? 'foe',
      col: b.col ?? [0xffffff, 0xd8c8ff, 0x9a50ff], grav: b.grav ?? 0, t: 0 });
  }
  function stepBolts(dt) {
    const hb = ctl.body, hx = hb.x + hb.w / 2, hy = hb.y + hb.h / 2;
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.t += dt; b.vy += b.grav * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      let dead = b.t >= b.life;
      if (!dead && b.team === 'foe') {
        if (Math.abs(b.x - hx) < b.r + 4 && Math.abs(b.y - hy) < b.r + 9 && hurtHero(b.dmg, b.vx >= 0 ? 1 : -1)) dead = true;
      } else if (!dead) {
        for (const f of foes) {
          if (!f.alive || Math.abs(b.x - f.x) > b.r + f.w / 2 || b.y < f.y - f.h - b.r || b.y > f.y + b.r) continue;
          damageFoe(f, b.dmg, b.vx >= 0 ? 1 : -1, [60, -40]); dead = true; break;
        }
      }
      if (dead) { vfx.sparks.burst(b.x, b.y, 0, -1, 5, b.col, 90, 3.14, 120, 0.2); bolts.splice(i, 1); }
    }
  }

  // ── 每 tick ─────────────────────────────────────────────────────────────────────────────
  function step(dt) {
    if (T.frame > 0) T.frame--;
    if (T.stop > 0) {                                   // 顿帧：世界不动，镜头照常抖，粒子慢放
      T.stop--;
      cam.shake(dt);
      vfx.stepFx(dt * 0.2);
      for (const f of foes) if (f.flash > 0) f.flash -= dt;      // 受击闪白照常褪去（否则整个顿帧都是一团白）
      app.renderer.setScreenShake(cam.shakeX, cam.shakeY);
      return;
    }
    if (T.slow > 0) { T.slow--; if (T.slow <= 0) T.scale = 1; }
    const sdt = dt * T.scale;                            // 世界与角色用缩放 dt；相机始终用真实 dt
    world.update(sdt);
    heroTick(sdt);
    for (const f of foes) stepFoe(f, sdt);
    for (let i = foes.length - 1; i >= 0; i--) if (foes[i].gone) foes.splice(i, 1);
    stepBolts(sdt);
    vfx.step(sdt);
    H.ghosts.step();
    if (hitLight.t > 0) hitLight.t -= dt;
    const b = ctl.body;
    camT.x = b.x; camT.y = b.y; camT.w = b.w; camT.h = b.h; camT.vx = ctl.vx; camT.vy = ctl.vy; camT.onGround = ctl.grounded;
    camT.camHoldLook = H.state === 'hurt' || H.state === 'dash';
    cam.update(dt, camT);
    app.renderer.setScreenShake(cam.shakeX, cam.shakeY);
    ctx.hud.set({ hearts: Math.max(0, H.hp) });
  }

  // ── 绘制 ────────────────────────────────────────────────────────────────────────────────
  function draw(r) {
    const t = r.time;
    const cx = ctl.body.x + ctl.body.w / 2, cy = ctl.body.y + ctl.body.h - 13;
    // 蓄力：环境压暗 + 光点汇聚到刀上（codex 的 grade + Charge）
    if (H.state === 'attack' && H.name === 'charge' && H.t < 12) {
      const k = H.t / 12;
      heroChargeFx(vfx, heroId, cx, cy, k, t);
      r.fx.style({ z: 0, lit: false, blend: 'alpha', gain: 1 });
      r.fx.rect(cam.x - 8, cam.y - 8, view[0] + 16, view[1] + 16, 0x05040a, 0.3 * k);
    }
    // 预警：地面上的攻击带（外框回弹 + 底纹流动 + 进度填充）+ 头顶弹出的感叹号
    for (const f of foes) if (f.alive && f.state === 'windup') drawTelegraph(r, f, f.K, t);
    for (const f of foes) f.body.draw(r, f.flash > 0 ? 1 : 0);
    for (const f of foes) if (f.alive && f.body.glow) f.body.glow(r);
    // 弹幕
    for (const b of bolts) {
      const x = Math.round(b.x), y = Math.round(b.y), sp = Math.hypot(b.vx, b.vy) || 1;
      r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.3 });
      r.fx.line(b.x, b.y, b.x - (b.vx / sp) * 9, b.y - (b.vy / sp) * 9, b.r * 0.9, b.col[2], 0.7);
      r.fx.rect(x - b.r + 1, y - b.r + 1, b.r * 2 - 2, b.r * 2 - 2, b.col[1], 0.95);
      r.fx.rect(x - 1, y - 1, 2, 2, b.col[0], 1);
      r.fx.glow(b.x, b.y, b.r * 3, b.col[2], 0.3);
    }
    // 蓄力：环形光收拢 → 贯穿一击
    if (H.state === 'attack' && H.name === 'charge') {
      const tc = heroTrail(heroId);
      if (H.t < 12) {
        const k = H.t / 12, rad = 28 * (1 - k) + 5;
        r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.25 });
        r.fx.ring(cx, cy, rad, 1, tc[1], 0.3 + 0.6 * k, 0.8);
        r.fx.ring(cx, cy, rad * 0.62, 1, tc[2], 0.25 + 0.4 * k, 0.8);
        for (let i = 0; i < 6; i++) { const a = i * 1.047 + t * 6; r.fx.rect(Math.round(cx + Math.cos(a) * rad), Math.round(cy + Math.sin(a) * rad * 0.8), 1, 1, 0xffffff, 0.9); }
      } else if (H.t < 17) {
        const k = (H.t - 12) / 5, x1 = cx + H.dir * (24 + 60 * Math.min(1, k * 2));
        r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.4 });
        r.fx.band(cx + H.dir * 8, cy, x1, cy, 5 * (1 - k), 1, tc[1], 0.9 * (1 - k));
        r.fx.band(cx + H.dir * 8, cy, x1, cy, 2 * (1 - k), 0.5, tc[2], 0.7 * (1 - k));
        r.fx.line(cx + H.dir * 8, cy, x1, cy, 1, 0xffffff, 1 - k);
      }
    }
    drawGhosts(r, H.ghosts, GHOST_RAMP, 0.42);
    if (hero) {
      hero.draw(r);
      if (H.flash > 0) drawFlash(r, hero.list, Math.round(hero.x), Math.round(hero.y), Math.min(1, H.flash * 12));
    }
    for (const f of foes) if (f.flash > 0 && f.body.list) drawFlash(r, f.body.list, Math.round(f.x), Math.round(f.y), Math.min(0.9, f.flash * 20));
    vfx.trail.draw(r, H.trailCol, H.trailLife);
    vfx.draw(r);
    // 冲击格（impact frame）：整屏二值化成墨 / 纸两色，剪影反色，两拍交替；集中线 + 命中点四角星
    if (T.frame > 0) {
      const inv = (T.frame & 1) === 0, ink = 0x140a12, paper = 0xf6f2ea;
      const vx = r.camera ? r.camera.x : cam.x, vy = r.camera ? r.camera.y : cam.y;
      r.fx.style({ z: 0, lit: false, blend: 'alpha', gain: 1 });
      r.fx.rect(vx - 8, vy - 8, view[0] + 16, view[1] + 16, inv ? paper : ink, 0.9);
      for (const f of foes) if (f.body.list) drawFlash(r, f.body.list, Math.round(f.x), Math.round(f.y), 1, inv ? ink : paper);
      if (hero) drawFlash(r, hero.list, Math.round(hero.x), Math.round(hero.y), 1, inv ? ink : paper);
      r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.2 });
      const hx = hitLight.x, hy = hitLight.y;
      for (let k = 0; k < 22; k++) {                              // 集中线：每拍换一组
        const a = hash(k, T.frame) * Math.PI * 2, r0 = 26 + hash(k, T.frame + 3) * 30, r1 = 120 + hash(k, T.frame + 5) * 90;
        r.fx.band(hx + Math.cos(a) * r0, hy + Math.sin(a) * r0, hx + Math.cos(a) * r1, hy + Math.sin(a) * r1, 0.5, 2.2, inv ? ink : paper, 0.9);
      }
      r.fx.star(hx, hy, 9, 0xffffff, 1, 2);
    }
    // 光：主角一盏暖光 + 命中时的一闪
    r.addLight({ x: cx, y: cy, color: HERO_LIGHT, intensity: 0.9, radius: 60, kind: 'point', soft: true, gi: 0.25, name: 'hero' });
    if (hitLight.t > 0) r.addLight({ x: hitLight.x, y: hitLight.y, color: HIT_LIGHT, intensity: 1.2, radius: 34, kind: 'point', important: true, name: 'hit' });
  }

  const stage = {
    T, H, cam, ctl, foes, bolts, targets, vfx, log, FOE,
    /** 关卡自己管的目标（Boss）：{ x, y, w, h, alive, onHit(h, dir) } */
    addTarget(t) { targets.push(t); return t; },
    removeTarget(t) { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
    get hero() { return hero; },
    /** 当前主角（决定刀光与命中特效） */
    get heroId() { return heroId; },
    /** 选人之前：只走位、不出招、不画主角（关卡自己画一团光） */
    get passive() { return passive; }, set passive(v) { passive = !!v; },
    step, draw, spawnFoe, addBolt, areaHit, dashStrike, setHero, hurt: hurtHero,
    /** 清场：敌人 / 弹幕 / 特效全清（血量不动：关卡自己管） */
    reset(x, y) {
      foes.length = 0; bolts.length = 0; vfx.clear(); H.ghosts.clear();
      T.stop = 0; T.scale = 1; T.slow = 0; T.frame = 0;
      H.inv = 0; H.dead = false; H.state = 'free'; H.move = null; H.buf = 0; H.dashBuf = 0;
      if (x !== undefined) { ctl.place(x - 4, y - FEEL.BODY_H); if (hero) hero.reset(ctl.anim.x, ctl.anim.y, 1); camT.x = ctl.body.x; camT.y = ctl.body.y; cam.snap(camT); }
    },
    get alive() { return foes.filter((f) => f.alive).length; },
    inspect() {
      const b = ctl.body;
      return {
        hero: { x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h), vx: Math.round(ctl.vx), vy: Math.round(ctl.vy), facing: ctl.facing,
          state: H.state, move: H.name, t: +H.t.toFixed(2), hp: H.hp, inv: +Math.max(0, H.inv).toFixed(2), grounded: ctl.grounded },
        T: { stop: T.stop, scale: T.scale, slow: T.slow },
        foes: foes.map((f) => ({ kind: f.kind, state: f.state, x: Math.round(f.x), y: Math.round(f.y), hp: f.hp, alive: f.alive })),
        bolts: bolts.length, cam: [Math.round(cam.x), Math.round(cam.y)], sparks: vfx.sparks.n, log: log.slice(-8),
      };
    },
    boxes() {
      const out = [], b = ctl.body;
      out.push({ name: 'hero', role: 'hero', state: H.state, x: b.x, y: b.y, w: b.w, h: b.h, vx: ctl.vx, vy: ctl.vy });
      for (const f of foes) out.push({ name: f.kind, role: 'foe', state: f.state, x: Math.round(f.x - f.w / 2), y: Math.round(f.y - f.h), w: f.w, h: f.h });
      return out;
    },
  };
  return stage;
}
