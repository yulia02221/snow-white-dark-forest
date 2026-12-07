// src/game/levels/level2.js — 第二关「黑森林奔逃」：全游戏唯一的横版关卡。
// 白雪向右逃跑（自动奔跑），玩家只管跳（空格 / ↑）和滑铲（↓）；身后的杀手随失误逼近，狼从侧面扑出，杀手偶尔放冷箭。
// 三段地形：枯木林（倒木、树根、坑）→ 荆棘谷（低矮荆棘滑铲、悬垂藤蔓跳）→ 溪流断桥（缺口、移动的浮木），
// 终点是林间空地上的小木屋。追逐距离用 HUD 的 chase 条表示（0 = 被抓，1 = 安全）。
import {
  createPlatformer, createMoverWorld, createTilemap, createCamera, PLATFORMER_FEEL, Z, hexToLinear, makeRng, hash1,
} from '../../../engine/pixelcore.js';
import {
  bakeWorld, buildGrid, L, W, H, GY, GY2, WATER_Y, START_X, GOAL_X, FOE_STOP_X, SEGS, CLEARING, BASE_SPEED,
  multAt, walkY, safeX, segAt, inBreath, ENV, VIEW_W, VIEW_H,
} from './level2-world.js';
import { createSnowRunner, createAssassinRunner, createWolfRunner } from './level2-cast.js';

const FEEL = {
  ...PLATFORMER_FEEL, BODY_W: 8, BODY_H: 18,
  RUN_MAX: BASE_SPEED, RUN_ACCEL: 1500, RUN_DECEL: 1500, RUN_TURN: 1800, RUN_REDUCE: 500, AIR_MULT: 1,
  GRAVITY: 1500, JUMP_SPEED: 345, MAX_FALL: 420, FAST_FALL_MAX: 460, HALF_GRAV_THRESHOLD: 40, JUMP_CUT_MULT: 0.5,
  COYOTE_TIME: 0.1, INPUT_BUFFER: 0.12,
};
const HIT_PENALTY = 0.22, PIT_PENALTY = 0.24, FLY_BONUS = 0.08, CLEAN_BONUS = 0.015, NEAR_BONUS = 0.035;
const GLIDE_MAX = 1.0, GLIDE_FALL = 40;        // 滑翔：空中按住跳键，下落变慢（一次最多 1 秒）
const LAMP_GAIN = 0.14, LAMP_TIME = 3.6;       // 提灯：集满萤火后点亮，几秒内无伤 + 萤火自动飞过来
const MOONL = [0.7, 0.82, 1], WARML = hexToLinear(0xffb36b), FLYL = hexToLinear(0xe8d060), DANGER = hexToLinear(0xff5040);
const MISTC = 0x3a5c68;

export function createLevel2(app, ctx) {
  const world = createMoverWorld(createTilemap(buildGrid()));
  const rng = makeRng(4242);
  for (const lg of L.logs) lg.solid = world.addSolid(lg.cx - lg.w / 2, GY, lg.w, 5, { oneWay: true, material: 2 });

  const S = {
    t: 0, chase: 0.6, slideT: 0, slideBuf: 0, slideHeld: 0, stumbleT: 0, invT: 0, done: false, doneT: 0, failed: false,
    arrowT: -1, arrowX: 0, arrowY: 0, arrowHigh: false, arrowLive: false, nextArrow: 13, lastStep: 0, seg: 0, breath: false,
    hintWolf: false, hintArrow: false, hintBranch: false, hintThorn: false, hintLog: false,
    glideT: GLIDE_MAX, gliding: false, lamp: 0, lampT: 0, near: 0, hintGlide: false, hintLamp: false,
  };
  const foe = { x: -80, y: GY, vy: 0, grounded: true, aim: 0, vx: 0 };
  const DUST = [];
  const AMB = [];                                   // 装饰用的萤火虫（不拾取）
  for (let i = 0; i < 90; i++) {
    const x = 40 + rng.range(0, W - 80), gy = walkY(x);
    AMB.push({ x, y: (gy === gy ? gy : GY) - 8 - rng.range(0, 78), ph: rng.range(0, 6.28), sp: 0.6 + rng() });
  }

  const ctl = createPlatformer(world, START_X - 4, GY - FEEL.BODY_H, {
    feel: FEEL,
    onEvent(type, e) {
      if (type === 'jump') ctx.sfx('jump');
      else if (type === 'land') { ctx.sfx('land'); puff(e.x, e.y, e.hard ? 6 : 3); if (e.hard) cam.kick(0, 2); }
      else if (type === 'water' && e.on) { puff(e.x, WATER_Y, 7); ctx.sfx('splash'); }
    },
  });
  const b = ctl.body;
  const snow = createSnowRunner((x) => walkY(x));
  const killer = createAssassinRunner();
  const wolf = createWolfRunner();
  snow.reset(ctl.anim.x, ctl.anim.y);

  const cam = createCamera({
    viewW: VIEW_W, viewH: VIEW_H,
    tuning: { FOCUS_OFFSET_Y: 0, LOOKAHEAD_X: 74, DEADZONE_X: 6, K_X: 22, K_Y: 5, AIR_BAND_Y: 400, FRAME_BOTTOM: 4, FRAME_TOP: 4, FRAME_SIDE: 4 },
  });
  const camT = { x: 0, y: 0, w: 8, h: 16, vx: 0, vy: 0, onGround: true };
  let lantern = { x: GOAL_X, y: GY - 18 }, chimney = null, baked = null;

  // ── 输入：一直向右跑；跳 = 空格 / ↑；滑铲 = ↓ / Shift
  const input = app.input;
  const vin = {
    down: (a) => (a === 'right' ? !S.done || ctl.anim.x < GOAL_X : a === 'jump' ? input.down('jump') || input.down('up') : false),
    pressed: (a) => (a === 'jump' ? input.pressed('jump') || input.pressed('up') : false),
    buffered: (a, s) => (a === 'jump' ? input.buffered('jump', s) || input.buffered('up', s) : false),
    consume: (a) => { if (a === 'jump') { input.consume('jump'); input.consume('up'); } },
    axisX: () => (!S.done || ctl.anim.x < GOAL_X ? 1 : 0),
    axisY: () => 0,
  };
  const slideDown = () => input.down('down') || input.down('slide');
  const slidePressed = () => input.pressed('down') || input.pressed('slide');

  function puff(x, y, n) {
    for (let k = 0; k < n; k++) DUST.push({ x: x + rng.range(-4, 4), y: y - rng.range(0, 2), vx: rng.range(-30, 10), vy: -rng.range(8, 30), life: 0.28 + rng() * 0.2, t: 0 });
  }
  /** 撞到东西：踉跄减速，杀手逼近一段 */
  function hit(why) {
    if (S.invT > 0 || S.done || S.failed) return;
    S.chase = Math.max(0, S.chase - HIT_PENALTY);
    S.stumbleT = 0.5; S.invT = 0.9; S.near = 0;
    ctx.sfx('hit'); ctx.hud.flash(); cam.addTrauma(0.4); cam.kick(-3, 0);
    puff(ctl.anim.x, ctl.anim.y, 6);
    if (S.chase <= 0) fail();
  }
  /** 擦边：贴着障碍过去没撞到——奖励一点距离，连着擦边还有加成 */
  function nearMiss() {
    S.near++;
    S.chase = Math.min(1, S.chase + NEAR_BONUS * Math.min(2, 1 + (S.near - 1) * 0.25));
    ctx.sfx('pickup', { gain: 0.55 });
    ctx.toast(S.near > 1 ? `险！连擦 ${S.near} 个` : '险！擦边而过');
    for (let k = 0; k < 4; k++) DUST.push({ x: ctl.anim.x + rng.range(-3, 3), y: ctl.anim.y - rng.range(6, 16), vx: rng.range(-20, 30), vy: -rng.range(20, 50), life: 0.4, t: 0, warm: true });
  }
  function fail() {
    if (S.failed) return;
    S.failed = true;
    ctx.fail('被追上了');
  }
  /** 掉坑 / 落水：杀手逼近一大段，落脚到前面能站的地方 */
  function fell() {
    if (S.failed) return;
    S.chase = Math.max(0, S.chase - PIT_PENALTY);
    ctx.sfx('hit'); ctx.hud.flash(); cam.addTrauma(0.5);
    if (S.chase <= 0) { fail(); return; }
    const sx = safeX(ctl.anim.x + 6), sy = walkY(sx);
    ctl.place(sx - 4, sy - FEEL.BODY_H);
    ctl.vx = BASE_SPEED * 0.4; S.stumbleT = 0.5; S.invT = 1.0; S.slideT = 0;
    snow.reset(ctl.anim.x, ctl.anim.y);
    puff(sx, sy, 6);
    // 掉下去的那个坑算已经过去（不然会被重复判定）
    for (const e of L.obs) if (!e.passed && (e.x1 ?? e.hx1) < sx + 4) e.passed = true;
  }

  const scene = {
    camera: cam,
    enter(a) {
      baked = bakeWorld(20261206);
      lantern = baked.ctx.data.lantern ?? lantern;
      chimney = baked.ctx.data.chimney ?? null;
      a.renderer.setEnvironment(ENV);
      a.renderer.preloadPalette('forest');
      a.setLayers(baked.layers);
      cam.setBounds(0, 0, W, H);
      camT.x = b.x; camT.y = 169 - 8; cam.snap(camT);
      ctx.hud.begin({
        chase: true, lamp: true,
        objective: '逃向小矮人的木屋 —— 别让杀手追上',
        touch: { stick: false, buttons: [{ label: '跳', action: 'jump' }, { label: '滑', action: 'slide', hold: true }, { label: '灯', action: 'skill' }], swipe: { up: 'jump', down: 'slide' } },
      });
      ctx.music('l2');
      ctx.ambience('wind', 0.7);
      ctx.toast('杀手来了——跑！');
      ctx.hint('空格 / <b>↑</b> 跳 · <b>↓</b> 滑铲 · 杀手就在身后', 6);
      // 开发用：脚本截图时可以把人挪到指定位置
      window.__l2 = {
        scene, ctl, S, L, cam, foe, killer,
        place(x) {
          const y = walkY(x);
          ctl.place(x - 4, (y === y ? y : GY) - FEEL.BODY_H);
          ctl.vx = BASE_SPEED * multAt(x);
          snow.reset(ctl.anim.x, ctl.anim.y);
          foe.x = ctl.anim.x - (24 + S.chase * 108); foe.y = walkY(foe.x) || GY; foe.vy = 0; foe.grounded = true;
          camT.x = b.x; cam.snap(camT);
        },
      };
    },

    update(dt, a) {
      S.t += dt;
      let cx = b.x + b.w / 2, feet = b.y + b.h;
      const seg = segAt(cx), breath = inBreath(cx);
      if (seg !== S.seg) {
        S.seg = seg;
        if (seg >= 1 && seg <= 3) {
          ctx.toast(SEGS[seg - 1].name);
          if (seg === 2) ctx.hint('荆棘谷：头顶的荆棘 <b>滑铲</b> 钻过去 · 地上的藤蔓 <b>跳</b> 过去', 5);
          if (seg === 3) ctx.hint('溪流断桥：踩着浮木过溪，掉下去会被追上', 5);
        }
      }
      S.breath = breath;
      // 速度：全程 1.0 → 1.35，喘息段略降，踉跄时减半；提灯亮着时略快
      let mult = multAt(cx) * (breath ? 0.86 : 1) * (S.stumbleT > 0 ? 0.45 : 1) * (S.lampT > 0 ? 1.1 : 1);
      if (S.done) mult = 0.5;
      ctl.feel.RUN_MAX = BASE_SPEED * mult;

      // 滑翔：空中按住跳键，下落变慢——披风兜住风（落地回满）
      const holdJump = input.down('jump') || input.down('up');
      S.gliding = !ctl.grounded && S.glideT > 0 && holdJump && ctl.anim.vy > 0;
      ctl.feel.GRAVITY = S.gliding ? FEEL.GRAVITY * 0.28 : FEEL.GRAVITY;
      ctl.feel.MAX_FALL = S.gliding ? GLIDE_FALL : FEEL.MAX_FALL;
      ctl.feel.FAST_FALL_MAX = S.gliding ? GLIDE_FALL : FEEL.FAST_FALL_MAX;

      // 提灯：萤火集满后按 X / E 点亮
      if (S.lampT > 0) S.lampT -= dt;
      else if (S.lamp >= 1 && (input.pressed('skill') || input.pressed('interact')) && !S.done) {
        S.lampT = LAMP_TIME; S.lamp = 0; S.invT = Math.max(S.invT, LAMP_TIME);
        S.chase = Math.min(1, S.chase + 0.22);
        ctx.sfx('pickup'); if (ctx.audio && ctx.audio.chime) ctx.audio.chime('good');
        ctx.big('提灯亮了！');
        for (let k = 0; k < 12; k++) DUST.push({ x: ctl.anim.x + rng.range(-8, 8), y: ctl.anim.y - rng.range(0, 22), vx: rng.range(-50, 50), vy: -rng.range(10, 60), life: 0.5, t: 0, warm: true });
      }

      // 浮木：左右漂、上下轻轻起伏
      for (const lg of L.logs) {
        const nx = lg.cx + Math.sin(S.t * 1.4 + lg.phase) * lg.amp, ny = GY + Math.round(Math.sin(S.t * 2.1 + lg.phase * 2) * 1);
        lg.solid.moveTo(nx - lg.w / 2, ny);
        lg.x = lg.solid.x; lg.y = lg.solid.y; lg.vx = lg.solid.vx;
      }
      world.update(dt);
      ctl.update(dt, vin);
      cx = b.x + b.w / 2; feet = b.y + b.h;
      if (ctl.grounded) S.glideT = GLIDE_MAX; else if (S.gliding) S.glideT -= dt;

      // 滑铲：点一下或按住都算；空中按下会缓冲到落地
      if (slidePressed()) S.slideBuf = 0.16;
      else if (S.slideBuf > 0) S.slideBuf -= dt;
      if (S.slideT > 0) { S.slideT -= dt; if (!ctl.grounded) S.slideT = 0; }
      else if (ctl.grounded && S.slideBuf > 0) { S.slideT = 0.55; S.slideBuf = 0; ctx.sfx('whoosh'); }
      S.slideHeld = slideDown() ? S.slideHeld + dt : 0;
      if (S.stumbleT > 0) S.stumbleT -= dt;
      if (S.invT > 0) S.invT -= dt;
      const sliding = S.slideT > 0;
      ctl.anim.state = sliding ? 'slide' : ctl.anim.state;
      snow.step(dt, ctl.anim);

      // 脚步声：跑动时每半个步态周期一次
      const ph = snow.hero.states.phase;
      if (ctl.grounded && !sliding && Math.floor(ph * 2) !== S.lastStep) { S.lastStep = Math.floor(ph * 2); ctx.sfx('step', { gain: 0.5 }); }

      // 障碍判定
      const top = feet - (sliding ? 9 : 22), bx0 = cx - 4, bx1 = cx + 4;
      for (let i = 0; i < L.obs.length; i++) {
        const e = L.obs[i];
        if (e.passed) continue;
        if (e.x < cx - 120) continue;
        if (e.x > cx + 120) break;
        if (e.kind === 'pit' || e.kind === 'gap' || e.kind === 'loggap') {
          if (cx > e.x1 + 6) { e.passed = true; if (S.invT <= 0) S.chase = Math.min(1, S.chase + CLEAN_BONUS); }
          continue;
        }
        if (bx1 > e.hx0 && bx0 < e.hx1 && feet > e.hy0 && top < e.hy1) { e.hit = true; e.passed = true; hit(e.kind); }
        else {
          // 擦边：贴着障碍过去（间隙不到 6 px）没撞到
          if (bx1 > e.hx0 && bx0 < e.hx1) {
            const gap = feet <= e.hy0 ? e.hy0 - feet : top >= e.hy1 ? top - e.hy1 : -1;
            if (gap >= 0 && gap < 6 && e.kind !== 'branch' && e.kind !== 'thorn') e.near = true;
          }
          if (cx > e.hx1 + 8) {
            e.passed = true;
            if (S.invT <= 0) S.chase = Math.min(1, S.chase + CLEAN_BONUS);
            if (e.near && !e.hit && S.invT <= 0) nearMiss();
          }
        }
      }
      // 掉坑 / 落水
      if (!S.done && feet > GY2 + 14) fell();
      // 教学提示
      if (!S.hintBranch && cx > 640) { S.hintBranch = true; ctx.hint('低垂的树枝：按 <b>↓</b> 滑铲钻过去', 4); }
      if (!S.hintGlide && cx > 6560) { S.hintGlide = true; ctx.hint('溪流断桥：掉下去会被追上 · 空中<b>按住跳键</b>可以滑翔，落到浮木上也没问题', 6); }

      // 萤火
      let flies = 0;
      for (const f of L.flies) {
        if (f.taken) { flies++; continue; }
        // 提灯亮着的时候，附近的萤火会自己飞过来
        if (S.lampT > 0 && Math.abs(f.x - cx) < 80 && Math.abs(f.y - (feet - 12)) < 60) {
          f.x += (cx - f.x) * Math.min(1, dt * 7); f.y += (feet - 12 - f.y) * Math.min(1, dt * 7);
        }
        if (Math.abs(f.x - cx) < 9 && f.y > top - 7 && f.y < feet + 7) {
          f.taken = true; flies++;
          S.chase = Math.min(1, S.chase + FLY_BONUS);
          if (S.lampT <= 0) S.lamp = Math.min(1, S.lamp + LAMP_GAIN);
          ctx.sfx('pickup');
          for (let k = 0; k < 5; k++) DUST.push({ x: f.x, y: f.y, vx: rng.range(-40, 40), vy: rng.range(-40, 10), life: 0.35, t: 0, warm: true });
        }
      }
      if (!S.hintLamp && S.lamp >= 1) { S.hintLamp = true; ctx.hint('提灯集满了：按 <b>X</b> 点亮它——几秒内不会受伤，萤火会自己飞过来', 6); }

      // 狼：从林子里扑出来，迎面冲过来——要跳
      for (const w of L.wolves) {
        if (w.done) continue;
        if (!w.on) {
          if (cx < w.at - 240) continue;
          w.on = true; w.t = 0; w.x = cx + 250; w.y = walkY(w.x) || GY; w.vy = 0; w.grounded = true; w.phase = 0; w.landed = false;
          ctx.sfx('growl');
          if (!S.hintWolf) { S.hintWolf = true; ctx.hint('狼从林子里扑出来了——<b>跳</b>过去', 3); }
        }
        w.t += dt;
        const pounce = w.t < 0.38;
        if (pounce) {
          const k = w.t / 0.38;
          w.x = cx + 250 - 46 * k;
          w.y = (walkY(w.x) || GY) - Math.sin(Math.PI * k) * 20;
        } else {
          if (!w.landed) { w.landed = true; puff(w.x, w.y, 6); ctx.sfx('land', { gain: 0.7 }); }
          w.x -= 76 * dt;
          hop(w, w.x, dt);
          w.phase = (w.phase + dt * 3.4) % 1;
        }
        if (Math.abs(w.x - cx) < 12 && feet > w.y - 12 && top < w.y && !pounce) { w.done = true; hit('wolf'); }
        if (w.x < cx - 140) w.done = true;
      }

      // 杀手：距离 = chase；偶尔放冷箭（先出预警线）
      const wantX = S.done ? Math.min(foe.x, FOE_STOP_X) : cx - (24 + S.chase * 108);
      const fdx = wantX - foe.x;
      foe.vx = Math.max(-60, Math.min(BASE_SPEED * multAt(cx) * 1.2, fdx * 4));
      if (S.done && foe.x >= FOE_STOP_X) foe.vx = 0;
      foe.x += foe.vx * dt;
      if (foe.x > cx - 12) foe.x = cx - 12;
      hop(foe, foe.x, dt);
      if (foe.y > GY2 + 20) { const sx = safeX(foe.x + 6); foe.x = sx; foe.y = walkY(sx); foe.vy = 0; foe.grounded = true; }
      const aiming = S.arrowT >= 0 && S.arrowT < 0.75;
      foe.aim += ((aiming ? 1 : 0) - foe.aim) * Math.min(1, dt * 12);
      killer.step(dt, { x: foe.x, y: foe.y, vx: foe.vx, vy: foe.vy, facing: 1, grounded: foe.grounded, state: foe.vx === 0 ? 'idle' : 'run' }, foe.aim);

      if (S.arrowT < 0 && S.t > S.nextArrow && !S.done && S.chase > 0.12 && cx > 700) {
        S.arrowT = 0; S.arrowLive = false; S.arrowHigh = rng.chance(0.5);
        S.arrowY = (walkY(cx) || GY) - (S.arrowHigh ? 19 : 7);
        S.nextArrow = S.t + 9 + rng.range(0, 4);
        ctx.sfx('blip');
        if (!S.hintArrow) { S.hintArrow = true; ctx.hint('冷箭！看红线的位置：<b>高的滑铲</b>、<b>低的跳</b>', 4); }
      }
      if (S.arrowT >= 0) {
        S.arrowT += dt;
        if (S.arrowT >= 0.75 && !S.arrowLive) { S.arrowLive = true; S.arrowX = foe.x + 10; ctx.sfx('whoosh'); }
        if (S.arrowLive) {
          S.arrowX += 330 * dt;
          if (S.arrowX > cx - 7 && S.arrowX < cx + 7 && S.arrowY > top && S.arrowY < feet) { S.arrowLive = false; S.arrowT = -1; hit('arrow'); }
          else if (S.arrowX > cx + 240) { S.arrowLive = false; S.arrowT = -1; }
        }
      }

      // 尘埃
      for (let i = DUST.length - 1; i >= 0; i--) {
        const d = DUST[i];
        d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 60 * dt;
        if (d.t >= d.life) DUST.splice(i, 1);
      }

      // 终点：跑到木屋门口，杀手停在空地外
      if (!S.done && cx >= GOAL_X - 4) {
        S.done = true; S.doneT = 0;
        ctx.toast('杀手停下了——矮人的地界，他不敢进');
        ctx.sfx('door');
      }
      if (S.done) {
        S.doneT += dt;
        if (S.doneT > 1.7 && !S.failed) { S.failed = true; ctx.complete({ escaped: true }); }
      }
      if (!S.done && S.chase <= 0) fail();

      // 镜头：X 跟随 + 前视；喘息段镜头拉远（人物居中、露出更多夜空）
      const look = breath || S.done ? 26 : 74;
      cam.tuning.LOOKAHEAD_X += (look - cam.tuning.LOOKAHEAD_X) * Math.min(1, dt * 1.6);
      const focusY = breath || S.done ? 150 : cx > CLEARING[0] ? 156 : 169;
      camT.x = b.x; camT.y += (focusY - 8 - camT.y) * Math.min(1, dt * 1.4); camT.vx = ctl.vx;
      cam.update(dt, camT);
      a.renderer.setScreenShake(cam.shakeX, cam.shakeY);

      ctx.hud.set({ chase: Math.round(S.chase * 1000) / 1000, lamp: Math.round((S.lampT > 0 ? S.lampT / LAMP_TIME : S.lamp) * 100) / 100 });
      ctx.hud.vignette(S.chase < 0.3 ? (0.3 - S.chase) * 2.6 : 0);
      if (S.chase < 0.35 && ctx.audio && ctx.audio.beat) ctx.audio.beat(1 + (0.35 - S.chase) * 1.2, 0.5);
    },

    render(r) {
      const t = r.time, camX = r.camera.x, camY = r.camera.y;
      const cx = b.x + b.w / 2, feet = b.y + b.h;

      // 地面上的雾：在角色后面
      r.fx.style({ z: Z.WALL - 0.01, lit: false, blend: 'mix', air: true, gain: 1 });
      const m0 = Math.floor((camX - 120) / 96);
      for (let k = m0; k < m0 + 9; k++) {
        const mx = k * 96 + hash1(k, 91) * 70, gy = walkY(mx);
        r.fx.veil(mx + Math.sin(t * 0.25 + k) * 8, (gy === gy ? gy : GY) - 4 - hash1(k, 92) * 6, 46 + hash1(k, 93) * 34, 8 + hash1(k, 94) * 6,
          MISTC, 0.42, t * 5 + k * 13, k * 7);
      }

      // 角色
      killer.draw(r);
      for (const w of L.wolves) {
        if (!w.on || w.done) continue;
        if (w.x < camX - 40 || w.x > camX + VIEW_W + 40) continue;
        wolf.draw(r, w.x, w.y, w.phase, w.t < 0.38, w.t < 0.38 ? Z.WALL - 0.01 : Z.ACTOR);
      }
      snow.draw(r);

      // 杀手的冷眼
      const E = killer.eye(EYE);
      r.fx.style({ z: Z.ACTOR - 0.004, lit: false, blend: 'add', gain: 1.2 });
      r.fx.rect(E[0], E[1], 2, 1, 0x9ce8ff, 0.9);
      r.fx.rect(E[0] + 1, E[1] - 1, 1, 1, 0xd8f8ff, 0.6);
      r.fx.glow(E[0] + 1, E[1], 7, 0x6ac8ff, 0.22);
      // 狼：琥珀色的凶光 + 扑击时身后的速度线
      for (const w of L.wolves) {
        if (!w.on || w.done || w.x < camX - 40 || w.x > camX + VIEW_W + 40) continue;
        const air = w.t < 0.38, we = wolf.eye(w.x, w.y, WEYE);
        r.fx.style({ z: Z.ACTOR - 0.004, lit: false, blend: 'add', gain: 1.3 });
        r.fx.rect(we[0] - 1, we[1] - 1, 2, 2, 0xffe070, 1);
        r.fx.glow(we[0], we[1], 5, 0xffa020, 0.24);
        if (air) {
          const k = w.t / 0.38;
          for (let i = 0; i < 5; i++) {
            const ly = we[1] - 6 + i * 4, len = 10 + ((i * 7) % 5) * 4;
            r.fx.rect(Math.round(w.x) + 16 + ((i * 5) % 7), ly, Math.round(len * (1 - k * 0.5)), 1, 0xfff0c0, 0.5 * (1 - k * 0.6));
          }
        }
      }

      // 萤火：装饰（不拾取）+ 拾取物
      r.fx.style({ z: Z.PROP - 0.01, lit: false, blend: 'add', gain: 1.15 });
      for (const f of AMB) {
        if (f.x < camX - 8 || f.x > camX + VIEW_W + 8) continue;
        const k = 0.5 + 0.5 * Math.sin(t * f.sp * 2.2 + f.ph);
        if (k < 0.25) continue;
        const fx = f.x + Math.sin(t * 0.7 + f.ph) * 5, fy = f.y + Math.cos(t * 0.9 + f.ph * 2) * 3;
        r.fx.rect(Math.round(fx), Math.round(fy), 1, 1, 0xe8d060, 0.35 + 0.5 * k);
        if (k > 0.75) r.fx.rect(Math.round(fx) + 1, Math.round(fy), 1, 1, 0xfff8c0, 0.5);
      }
      for (const f of L.flies) {
        if (f.taken || f.x < camX - 12 || f.x > camX + VIEW_W + 12) continue;
        const bob = Math.round(Math.sin(t * 3 + f.seed) * 1.5);
        r.fx.rect(f.x - 1, f.y - 1 + bob, 2, 2, 0xfff8c0, 1);
        r.fx.rect(f.x - 2, f.y - 2 + bob, 4, 4, 0xe8d060, 0.28);
        r.fx.rect(f.x - 3, f.y - 3 + bob, 6, 6, 0x9a8a2a, 0.1);
      }

      // 冷箭与预警线
      if (S.arrowT >= 0) {
        const y = Math.round(S.arrowY);
        if (!S.arrowLive) {
          // 预警：上下两道外框越闪越急 + 朝箭的方向越流越快的虚线 + 一道从弩口推到尽头的亮弧
          const k = Math.min(1, S.arrowT / 0.75), x0 = Math.round(foe.x) + 12, x1 = Math.round(cx) + 70;
          const blink = (Math.floor(S.arrowT * (8 + 14 * k)) & 1) ? 1 : 0.45;
          r.fx.style({ z: Z.HERO - 0.01, lit: false, blend: 'add', gain: 1.2 });
          r.fx.rect(x0, y - 2, x1 - x0, 1, 0xff303e, 0.35 * blink);
          r.fx.rect(x0, y + 2, x1 - x0, 1, 0xff303e, 0.35 * blink);
          for (let x = x0; x < x1; x += 7) {
            const u = ((x - x0) / 7 + S.arrowT * (6 + 20 * k)) % 1;
            r.fx.rect(x, y, 4, 1, u < 0.5 ? 0xff7a5a : 0xff303e, 0.9 * blink);
          }
          r.fx.rect(Math.round(x0 + (x1 - x0) * k) - 1, y - 3, 2, 7, 0xfff0e0, 0.95);
          r.fx.glow(foe.x + 12, y, 10, 0xff5040, 0.35 + 0.3 * k);
        } else {
          const x = Math.round(S.arrowX);
          r.fx.style({ z: Z.HERO - 0.01, lit: false, blend: 'add', gain: 1.3 });
          for (let i = 1; i <= 4; i++) r.fx.rect(x - 6 - i * 7, y, 6, 1, 0xffc49a, 0.55 / i);     // 拖尾
          r.fx.glow(x, y, 9, 0xffb080, 0.35);
          r.fx.style({ z: Z.HERO - 0.01, lit: false, blend: 'alpha', gain: 1 });
          r.fx.rect(x - 13, y, 13, 1, 0xd8dce8, 1);                                             // 箭杆
          r.fx.rect(x - 15, y - 1, 3, 3, 0xc8282c, 1);                                           // 箭羽
          r.fx.rect(x - 2, y - 1, 3, 3, 0xf0f4ff, 1);                                            // 箭镞
          r.fx.rect(x, y, 1, 1, 0xffffff, 1);
        }
      }

      // 尘埃 / 萤火迸散
      for (const d of DUST) {
        const k = 1 - d.t / d.life;
        r.fx.style({ z: Z.HERO - 0.01, lit: false, blend: d.warm ? 'add' : 'alpha', gain: 1 });
        r.fx.rect(Math.round(d.x), Math.round(d.y), 2, 2, d.warm ? 0xfff8c0 : 0x8a9aa8, d.warm ? k : 0.4 * k);
      }

      // 光：跟着白雪的一盏冷光（她是画面里最亮的东西）、门口的灯、最近的几点萤火
      r.addLight({ x: cx, y: feet - 14, color: MOONL, intensity: 0.9, radius: 46, kind: 'point', soft: true, gi: 0.3, name: 'snow' });
      if (S.lampT > 0) {
        // 提灯亮着：一团暖光罩住白雪
        const k = Math.min(1, S.lampT / 0.5);
        r.addLight({ x: cx, y: feet - 14, color: WARML, intensity: 1.5 * k, radius: 100, kind: 'point', important: true, name: 'lamp' });
        r.fx.style({ z: Z.HERO - 0.01, lit: false, blend: 'add', gain: 1.2 });
        r.fx.glow(cx, feet - 12, 30 + 5 * Math.sin(t * 9), 0xffd070, 0.22 * k);
      } else if (S.gliding) {
        // 滑翔：披风兜住风的一点冷光
        r.fx.style({ z: Z.HERO - 0.01, lit: false, blend: 'add', gain: 1.1 });
        r.fx.glow(cx - 3, feet - 18, 17, 0xbfd8ff, 0.2);
      }
      if (lantern.x > camX - 120 && lantern.x < camX + VIEW_W + 120) {
        const fl = 1 + 0.04 * Math.round(2 * Math.sin(t * 7.3) + Math.sin(t * 12.1 + 1));
        r.addLight({ x: lantern.x, y: lantern.y, color: WARML, intensity: 1.35 * fl, radius: 92, kind: 'point', important: true, name: 'lantern' });
      }
      // 烟囱里飘出来的烟：一串慢慢变大、变淡、往左上飘的灰团
      if (chimney && chimney.x > camX - 80 && chimney.x < camX + VIEW_W + 80) {
        r.fx.style({ z: Z.WALL - 0.02, lit: false, blend: 'alpha' });
        for (let k = 0; k < 6; k++) {
          const ph = (t * 0.32 + k / 6) % 1;
          const sx = chimney.x - ph * 22 + Math.sin(ph * 5 + k) * 3, sy = chimney.y - ph * 34;
          r.fx.ellipse(sx, sy, 2.5 + ph * 6, 2 + ph * 4.5, 0x9fb0c0, 0.34 * (1 - ph));
        }
      }
      let lit = 0;
      for (const f of L.flies) {
        if (f.taken || lit >= 3) continue;
        if (f.x < camX - 20 || f.x > camX + VIEW_W + 20) continue;
        r.addLight({ x: f.x, y: f.y, color: FLYL, intensity: 0.42, radius: 26, kind: 'point', soft: true, gi: 0.2, name: 'fly' + lit });
        lit++;
      }
      if (S.arrowT >= 0 && !S.arrowLive) r.addLight({ x: cx, y: S.arrowY, color: DANGER, intensity: 0.25, radius: 30, kind: 'point', soft: true, gi: 0, name: 'warn' });
    },

    inspect() {
      return {
        hero: [Math.round(ctl.anim.x), Math.round(ctl.anim.y)], vx: Math.round(ctl.vx), state: ctl.anim.state,
        cam: [Math.round(cam.x), Math.round(cam.y)], chase: Math.round(S.chase * 1000) / 1000, seg: segAt(ctl.anim.x),
        breath: S.breath, t: Math.round(S.t * 10) / 10, flies: L.flies.filter((f) => f.taken).length, foe: [Math.round(foe.x), Math.round(foe.y)],
        lamp: +S.lamp.toFixed(2), lampT: +Math.max(0, S.lampT).toFixed(2), gliding: S.gliding, near: S.near, glideT: +S.glideT.toFixed(2),
        obs: L.obs.length, ms: baked ? Math.round(baked.stats.ms) : 0, msPerScreen: baked ? Math.round(baked.stats.msPerScreen) : 0,
        hidden: baked ? baked.stats.hidden : null, warnings: baked ? baked.stats.warnings : null,
      };
    },
    boxes() {
      return [{ name: 'snow', role: 'hero', state: ctl.anim.state, x: b.x, y: b.y, w: b.w, h: b.h, vx: ctl.vx, vy: ctl.vy }];
    },
  };

  /** 让一个"跑者"（杀手 / 狼）在地形上跟着地面走，遇到缺口自己跳过去 */
  function hop(s, x, dt) {
    const ahead = walkY(x + 6), gy = walkY(x);
    if (s.grounded) {
      if (ahead !== ahead) { s.vy = -235; s.grounded = false; }
      else if (gy === gy) s.y = gy;
    }
    if (!s.grounded) {
      s.vy += 950 * dt; s.y += s.vy * dt;
      if (gy === gy && s.vy > 0 && s.y >= gy) { s.y = gy; s.vy = 0; s.grounded = true; }
    }
  }
  return scene;
}
const EYE = [0, 0], WEYE = [0, 0];
