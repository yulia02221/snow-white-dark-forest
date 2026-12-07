// src/game/levels/level5.js — 第五关「森林试炼」（横版重建）：
// 营地（hub：七位小矮人围火选人、三个路标、光之祭坛的三问、树洞的蜂蜜酒）+ 三段横版试炼
//   ① 腐化林地：影崽成群 + 荆棘兽；提灯的光会灼烧暗影      → 尽头一块光之碎片
//   ② 水晶洞：按顺序点亮三块水晶 → 石门开                    → 碎片（敌人：腐蝇 + 影崽）
//   ③ 迷雾沼泽：按一、二、三的顺序踩亮石板，踩错掉一格血并回到起点 → 碎片（敌人：荆棘兽 + 腐蝇）
// 集齐三块 → 回营地 → ctx.complete({ hero, shards: 3 })。祭坛 / 树洞给的是「祝福」（提灯更亮、出手更重）。
import { createMoverWorld, createTilemap, Z, hexToLinear, makeStyle } from '../../../engine/pixelcore.js';
import { DWARF_IDS, DWARF_SPECS } from '../chars/index.js';
import { createSideStage } from '../kit/sidefight.js';
import { createSideDwarf } from '../kit/sidecast.js';
import { AREAS, ENV, GY, H, bakeArea, buildGrid } from './level5-world.js';
import { setupLevel5Palette } from './level5-palette.js';

const POWER = {
  doc: '能看懂符文——祭坛的谜题会给你提示',
  grumpy: '能撞碎荆棘与木箱——挡路的都拆得开',
  happy: '跑得最快——谁也追不上你',
  sleepy: '提灯更亮更远——暗处藏不住秘密',
  bashful: '敌人发现得更慢——可以悄悄绕过去',
  sneezy: '按 K 打一个喷嚏——把暗影吹飞',
  dopey: '能挤过窄缝——别人走不通的捷径',
};
const PICK_LINE = {
  doc: '我、我去。符文和机关，我还算看得懂。',
  grumpy: '哼，我去就我去。总得有人把那些挡路的玩意儿砸开。',
  happy: '哈哈，交给我！我跑得比谁都快！',
  sleepy: '……呼……好吧。我提着灯，灯不会累。',
  bashful: '我、我吗？……那、那我会尽量不被人看见。',
  sneezy: '阿——嚏！……我、我去！一个喷嚏就能把它们吹跑。',
  dopey: '（糊涂蛋用力点了点头。）',
};
const TALK = {
  doc: { text: '爱生气那家伙，嘴上最凶……可最甜的浆果，总是留给我。', clue: 'l5-clue-grumpy' },
  grumpy: { text: '哼。别跟我提瞌睡虫——他那睡帽上的绒球，一碰他就醒。', clue: 'l5-clue-sleepy' },
  happy: { text: '喷嚏精呀，一闻到花粉就"阿——嚏"！手帕都湿透啦！', clue: 'l5-clue-sneezy' },
  sleepy: { text: '……呼……万事通……他说话结巴，可他从不出错……' },
  bashful: { text: '我、我……我只想悄悄走……' },
  sneezy: { text: '阿——嚏！这、这林子里的花粉……' },
  dopey: { text: '（糊涂蛋只是咧嘴笑了笑。）' },
};
const CLUES = {
  'l5-clue-sleepy': { id: 'l5-clue-sleepy', who: 'sleepy', text: '瞌睡虫的睡帽上挂着一颗绒球；谁吵他睡觉，他就不理谁。', source: '第五关 · 营地与祭坛符文' },
  'l5-clue-grumpy': { id: 'l5-clue-grumpy', who: 'grumpy', text: '爱生气嘴上最凶，却总把最甜的浆果留给同伴。', source: '第五关 · 营地与祭坛符文' },
  'l5-clue-sneezy': { id: 'l5-clue-sneezy', who: 'sneezy', text: '喷嚏精一闻到花粉就打喷嚏，蓝手帕从不离手。', source: '第五关 · 营地与祭坛符文' },
};
const QUIZ = [
  { q: '第一问：谁的睡帽上挂着一颗绒球？', a: 'sleepy', opts: ['sleepy', 'doc', 'bashful'], hint: '符文写的是：睡帽、绒球、怕吵。' },
  { q: '第二问：谁嘴上最凶，却把最甜的浆果留给同伴？', a: 'grumpy', opts: ['happy', 'grumpy', 'sneezy'], hint: '符文写的是：嘴硬、浆果、留给同伴。' },
  { q: '第三问：谁一闻到花粉就打喷嚏？', a: 'sneezy', opts: ['dopey', 'sneezy', 'happy'], hint: '符文写的是：花粉、喷嚏、蓝手帕。' },
];
const SKILL_CD = 3.2;
const WARM = hexToLinear(0xffb36b), GOLD_L = hexToLinear(0xfff0a0), CRYSTAL_L = hexToLinear(0x7ad6e6);
const S_PROP = makeStyle({ z: Z.PROP, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });

export function createLevel5(app, ctx) {
  setupLevel5Palette();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const saved = String(ctx.save.flags.l5shards ?? '00000');
  const got = [0, 1, 2, 3, 4].map((i) => saved[i] === '1');
  let shards = got.slice(0, 3).filter(Boolean).length;
  let bonus = (got[3] ? 1 : 0) + (got[4] ? 1 : 0);
  let heroId = DWARF_SPECS[ctx.save.flags.hero] ? ctx.save.flags.hero : null;
  let cur = null, area = 'camp', busy = false, t = 0, skillCd = 0, burnT = 0, cool = 0;
  const baked = {}, stages = {}, st8 = {};
  const SHARD_OF = { rot: 0, cave: 1, swamp: 2 };

  const stateOf = (k) => (st8[k] ??= { wave: -1, on: false, gate: null, crystals: [false, false, false], slabs: [false, false, false], slabNext: got[2] && k === 'swamp' ? 3 : 0, door: got[1] && k === 'cave', done: got[SHARD_OF[k]] });

  function stageFor(key) {
    if (stages[key]) return stages[key];
    const a = AREAS[key];
    const world = createMoverWorld(createTilemap(buildGrid(a)));
    for (const l of a.ledges) world.addSolid(l.x, l.y, l.w, 5, { oneWay: true, material: 2 });
    const st = createSideStage(app, ctx, {
      world, hearts: 5, ground: () => GY,
      hero: key === 'camp' && !heroId ? null : { id: heroId ?? 'doc', x: key === 'camp' ? 200 : 60, y: GY },
      passive: key === 'camp' && !heroId,
    });
    st.area = a; st.world = world;
    if (a.door && !stateOf(key).door) st.doorSolid = world.addSolid(a.door - 5, GY - 60, 10, 60, { oneWay: false });
    return (stages[key] = st);
  }

  function objective() {
    if (!heroId) ctx.objective('营地：走到一位小矮人身边，按 E 请他同行');
    else if (shards >= 3) ctx.objective('回到营地，把三块碎片带回光里');
    else ctx.objective(`集齐三块光之碎片（${shards}/3）· 路标通往三段试炼`);
  }

  /** 切到某个场景（同步）：烘焙、换层、换环境、镜头就位 */
  function setup(key, a, x) {
    const prev = cur;
    if (!baked[key]) baked[key] = bakeArea(key);
    cur = stageFor(key);
    if (heroId && !cur.hero) { cur.setHero(heroId); cur.passive = false; }
    if (prev) cur.H.hp = Math.max(1, prev.H.hp);
    cur.reset(x ?? (key === 'camp' ? 200 : 60), GY);
    a.renderer.setEnvironment(ENV[key]);
    a.renderer.preloadPalette('l5');
    a.setLayers(baked[key].layers);
    cur.cam.setBounds(0, 0, AREAS[key].W, H);
    const b = cur.ctl.body;
    cur.cam.snap({ x: b.x, y: b.y, w: b.w, h: b.h, vx: 0, vy: 0, onGround: true });
    scene.camera = cur.cam;
    area = key;
    objective();
  }
  async function go(key, a, x) {
    if (busy) return;
    busy = true;
    ctx.hud.black(true);
    await wait(360);
    setup(key, a, x);
    if (key !== 'camp') ctx.toast(AREAS[key].name);
    ctx.hud.black(false);
    busy = false;
  }

  // ── 营地 ────────────────────────────────────────────────────────────────────────────────
  const dwarfs = DWARF_IDS.map((id, i) => {
    const x = AREAS.camp.seats[i];
    const d = createSideDwarf(id, { ground: () => GY });
    d.reset(x, GY, x < AREAS.camp.fire ? 1 : -1);
    return { id, name: DWARF_SPECS[id].name, x, body: d };
  });

  async function askJoin(id) {
    const d = dwarfs.find((q) => q.id === id);
    const pick = await ctx.say([
      { who: id, text: PICK_LINE[id] },
      { who: id, text: `我的本事：${POWER[id]}。` },
      { text: `要让${d.name}与你同行吗？` },
    ], { choices: [{ label: '一起走', value: id }, { label: '再想想', value: null }] });
    if (pick !== id) return;
    heroId = id;
    ctx.setHero(id);
    cur.setHero(id); cur.passive = false;
    ctx.sfx('pickup'); ctx.audio.chime('good'); ctx.big(`${d.name}与你同行`);
    ctx.hint('<b>J</b> 三段连招（长按 = 蓄力重击）· <b>L</b> / <b>Shift</b> 冲刺 · <b>K</b> 本事 · 路标按 <b>E</b> 出发', 9);
    objective();
  }
  async function talk(id) {
    const d = TALK[id];
    await ctx.say([{ who: id, text: d.text }]);
    if (d.clue) ctx.clue(CLUES[d.clue]);
  }
  async function quiz() {
    for (const q of QUIZ) {
      for (;;) {
        const lines = [{ text: q.q }];
        if (heroId === 'doc') lines.push({ who: 'doc', text: q.hint });
        const pick = await ctx.say(lines, { choices: q.opts.map((o) => ({ label: DWARF_SPECS[o].name, value: o })) });
        if (pick === null) return;
        if (pick === q.a) { ctx.audio.chime('good'); break; }
        ctx.audio.chime('bad');
        await ctx.say([{ text: '不对。再想想。' }]);
      }
    }
    got[3] = true; bonus++;
    ctx.flag('l5shards', got.map((v) => (v ? '1' : '0')).join(''));
    ctx.audio.chime('good'); ctx.big('祭坛的祝福');
    ctx.toast('提灯更亮了一级 · 出手也更重了');
    await ctx.say([{ text: '祭坛亮了起来。' }]);
    objective();
  }
  async function hollow() {
    if (got[4]) { await ctx.say([{ text: '树洞里的蜂蜜酒已经喝过了。' }]); return; }
    if (shards < 3) { await ctx.say([{ text: '树洞里很黑。集齐三块碎片、灯光再亮一点，也许能照出里面的路。' }]); return; }
    got[4] = true; bonus++;
    ctx.flag('l5shards', got.map((v) => (v ? '1' : '0')).join(''));
    ctx.sfx('pickup'); ctx.audio.chime('good'); ctx.big('树洞的蜂蜜酒');
    ctx.toast('心口暖了起来 · 提灯更亮了一级');
  }

  // ── 本事（K / X）：每位小矮人不一样 ─────────────────────────────────────────────────────
  function skill() {
    if (!heroId || skillCd > 0 || !cur.hero) return;
    skillCd = SKILL_CD;
    const hx = cur.ctl.body.x + 4, hy = cur.ctl.body.y + cur.ctl.body.h - 12, dir = cur.H.dir;
    const cx = hx + dir * 26;
    if (heroId === 'doc') { cur.addBolt({ x: cx, y: hy, vx: dir * 230, life: 1.1, r: 4, dmg: 2, team: 'hero', col: [0xffffff, 0xfff0c0, 0xffc060] }); ctx.sfx('whoosh'); }
    else if (heroId === 'dopey') {
      cur.addBolt({ x: cx, y: hy - 4, vx: dir * 210, vy: -30, life: 1.0, r: 3, dmg: 1, team: 'hero', col: [0xffffff, 0xe0f0ff, 0x90c0ff] });
      cur.addBolt({ x: cx, y: hy + 4, vx: dir * 190, vy: 30, life: 1.0, r: 3, dmg: 1, team: 'hero', col: [0xffffff, 0xe0f0ff, 0x90c0ff] });
      ctx.sfx('whoosh');
    } else if (heroId === 'grumpy') {                    // 震地：前方地面的一排冲击
      cur.areaHit(hx + dir * 34, hy + 10, 34, 2, [150, -150]);
      cur.vfx.rings.add(hx + dir * 20, hy + 12, 4, 30, 0.25, 0xfff0c0, 2, 0.4, 0);
      cur.vfx.dust.puff(hx + dir * 24, hy + 12, 8);
      cur.cam.addTrauma(0.35); cur.cam.kick(0, 3); ctx.sfx('hit');
    } else if (heroId === 'sleepy') {                    // 提灯爆闪：身边一圈
      cur.areaHit(hx, hy, 64 + bonus * 8, 1, [90, -50], 0.9);
      cur.vfx.rings.add(hx, hy, 6, 64 + bonus * 8, 0.3, 0xfffce0, 3, 0.9, 0);
      ctx.hud.flash(); ctx.sfx('pickup');
    } else if (heroId === 'happy') { cur.dashStrike(2); ctx.sfx('dash'); }        // 冲刺突进（带伤害）
    else if (heroId === 'bashful') {                     // 影袭：短突刺 + 无敌
      cur.H.inv = Math.max(cur.H.inv, 0.6);
      cur.areaHit(hx + dir * 30, hy, 26, 2, [120, -60]);
      cur.ctl.vx = dir * 280; cur.vfx.dust.puff(hx, hy + 12, 5);
      ctx.sfx('dash');
    } else if (heroId === 'sneezy') {                    // 喷嚏：把暗影吹飞
      cur.areaHit(hx + dir * 36, hy, 44, 1, [240, -130]);
      cur.vfx.sparks.burst(cx, hy, dir, -0.2, 12, [0xffffff, 0xe0f0ff, 0x90c0ff], 220, 0.7, 60, 0.3);
      ctx.sfx('whoosh');
    }
  }

  // ── 试炼：波次 / 水晶 / 石板 / 碎片 ─────────────────────────────────────────────────────
  function waveCheck(st, a) {
    const S = stateOf(area);
    if (!a.waves) return;
    if (!S.on && S.wave + 1 < a.waves.length && cur.ctl.body.x > a.waves[S.wave + 1].x) {
      S.wave++;
      const w = a.waves[S.wave];
      w.foes.forEach((k, i) => cur.spawnFoe(k, Math.min(a.W - 40, w.x + 150 + i * 26), GY, { facing: -1, cd: 0.5 + i * 0.25 }));
      S.on = true;
      S.gate = cur.world.addSolid(w.x + 250, GY - 70, 8, 70, { oneWay: false });
      ctx.toast('暗影来了！');
    } else if (S.on && cur.alive === 0) {
      S.on = false;
      if (S.gate) { S.gate.moveTo(-9999, -9999); S.gate = null; }
      ctx.toast('路通了');
    }
  }
  function takeShard(i) {
    got[i] = true; shards++;
    stateOf(area).done = true;
    ctx.flag('l5shards', got.map((v) => (v ? '1' : '0')).join(''));
    ctx.sfx('pickup'); ctx.audio.chime('shard'); ctx.big('光之碎片');
    ctx.toast(shards >= 3 ? '三块都齐了——回营地去' : `还差 ${3 - shards} 块`);
    ctx.hint('碎片到手——走到最左边按 <b>E</b> 回营地', 7);
    objective();
  }

  function trial(dt, a) {
    const A = cur.area, S = stateOf(area), hx = cur.ctl.body.x + 4;
    let prompt = null, key = 'E';
    waveCheck(cur, A);
    // 尽头：碎片
    if (!S.done && A.shard && Math.abs(hx - A.shard) < 12) takeShard(SHARD_OF[area]);
    // 水晶：按顺序点亮
    if (A.crystals) {
      const i = A.crystals.findIndex((cx) => Math.abs(hx - cx) < 14);
      if (i >= 0) {
        prompt = S.crystals[i] ? '水晶已经亮了' : `点亮水晶（${i + 1} / 3）`;
        if (S.crystals[i]) key = null;
        else if (cool <= 0 && a.input.pressed('interact')) {
          cool = 0.3;
          if (i === S.crystals.filter(Boolean).length) {
            S.crystals[i] = true; ctx.sfx('pickup'); ctx.audio.chime('good');
            if (S.crystals.every(Boolean)) { S.door = true; if (cur.doorSolid) { cur.doorSolid.moveTo(-9999, -9999); cur.doorSolid = null; } ctx.big('石门开了'); ctx.sfx('door'); }
          } else { ctx.sfx('blip'); ctx.toast('顺序不对——先点靠近洞口的那一块'); }
        }
      }
    }
    // 石板：踩上去就算数，顺序错了掉一格血并回到起点
    if (A.slabs) {
      const i = A.slabs.findIndex((sx) => Math.abs(hx - sx) < 9);
      if (i >= 0 && !S.slabs[i] && cur.ctl.grounded) {
        if (i === S.slabNext) { S.slabs[i] = true; S.slabNext++; ctx.sfx('pickup'); ctx.audio.chime('good'); if (S.slabNext >= 3) ctx.toast('三块石板都亮了'); }
        else if (S.slabNext < 3) {
          S.slabs.fill(false); S.slabNext = 0;
          cur.H.hp = Math.max(1, cur.H.hp - 1); cur.H.inv = 1.2;
          ctx.hud.flash(); ctx.sfx('hurt'); ctx.toast('踩错了——石板全灭了，回到起点');
          cur.ctl.place(56, GY - 18);
        }
      }
    }
    // 提灯的光灼烧暗影（腐化林地）
    if (area === 'rot') {
      burnT += dt;
      if (burnT > 1) { burnT = 0; cur.areaHit(hx, GY - 12, 40 + bonus * 12, 1, [40, -30], 0, 'shade'); }
    }
    // 左边：回营地
    if (hx < 34) { prompt = '回到营地'; if (cool <= 0 && a.input.pressed('interact')) { cool = 0.3; void go('camp', a, 200); } }
    ctx.prompt(prompt, prompt ? key : null);
  }

  function camp(dt, a) {
    const A = AREAS.camp, hx = cur.ctl.body.x + 4;
    let best = null, bd = 16;
    for (const d of dwarfs) { const k = Math.abs(hx - d.x); if (k < bd) { bd = k; best = { kind: 'dwarf', d }; } }
    for (const s of A.signs) { const k = Math.abs(hx - s.x); if (k < bd) { bd = k; best = { kind: 'sign', s }; } }
    if (Math.abs(hx - A.altar) < 22 && 22 < bd) best = { kind: 'altar' };
    if (Math.abs(hx - A.hollow) < 16 && 16 < bd) best = { kind: 'hollow' };
    if (Math.abs(hx - A.fire) < 18 && shards >= 3 && !best) best = { kind: 'fire' };
    if (!best) { ctx.prompt(null); return; }
    const press = cool <= 0 && a.input.pressed('interact');      // 对话刚关的那一下 E 不算（否则会立刻再开一段）
    if (press) cool = 0.3;
    if (best.kind === 'dwarf') {
      ctx.prompt(heroId ? `和${best.d.name}说话` : `请${best.d.name}同行`, 'E');
      if (press) { if (heroId) void talk(best.d.id); else void askJoin(best.d.id); }
    } else if (best.kind === 'sign') {
      ctx.prompt(`${best.s.name}${got[SHARD_OF[best.s.to]] ? '（已取回碎片）' : ''}`, 'E');
      if (press) { if (!heroId) ctx.toast('先请一位小矮人同行'); else void go(best.s.to, a); }
    } else if (best.kind === 'altar') {
      ctx.prompt(got[3] ? '祭坛已经亮了' : '回答三个关于同伴的问题', 'E');
      if (press) { if (!heroId) ctx.toast('先请一位小矮人同行'); else if (got[3]) ctx.toast('祭坛的祝福已经在身上了'); else void quiz(); }
    } else if (best.kind === 'hollow') {
      ctx.prompt('看树洞', 'E');
      if (press) void hollow();
    } else if (best.kind === 'fire') {
      ctx.prompt('把三块碎片带回光里', 'E');
      if (press) ctx.complete({ hero: heroId, shards: 3 });
    }
  }

  const scene = {
    camera: null,
    enter(a) {
      ctx.hud.begin({
        hearts: 5, shards: 3, skill: true, skillLabel: '本事',
        objective: '', touch: { buttons: [{ label: '攻击', action: 'attack' }, { label: '冲刺', action: 'special' }, { label: '本事', action: 'skill' }, { label: 'E', action: 'interact' }] },
      });
      setup('camp', a, 200);
      ctx.music('l5'); ctx.ambience('wind', 0.5);
      window.__l5 = { get stage() { return cur; }, get area() { return area; }, go: (k) => go(k, app, undefined), dwarfs, st8 };
    },
    update(dt, a) {
      if (!cur || busy) return;
      t += dt;
      if (skillCd > 0) skillCd -= dt;
      if (cool > 0) cool -= dt;
      if (a.input.pressed('skill')) skill();
      for (const d of dwarfs) d.body.update(dt, { x: d.x, y: GY, vx: 0, vy: 0, facing: d.x < AREAS.camp.fire ? 1 : -1, grounded: true });
      if (area === 'camp') camp(dt, a); else trial(dt, a);
      cur.step(dt);
      ctx.hud.set({ hearts: Math.max(0, cur.H.hp), shards, skill: 1 - Math.max(0, skillCd) / SKILL_CD });
    },
    render(r) {
      if (!cur) return;
      const A = cur.area, S = stateOf(area), camX = r.camera.x;
      if (area === 'camp') {
        for (const d of dwarfs) if (d.x > camX - 40 && d.x < camX + 520) d.body.draw(r);
        // 篝火
        const fx = A.fire;
        r.fx.style({ z: Z.PROP - 0.01, lit: false, blend: 'add', gain: 1.4 });
        for (let i = 0; i < 5; i++) {
          const ph = (t * 2.2 + i * 0.2) % 1;
          r.fx.rect(fx - 5 + i * 2 + Math.round(Math.sin(t * 9 + i) * 1), GY - 6 - Math.round(ph * 9), 2, 3, ph < 0.5 ? 0xfff0c0 : 0xf0a040, 1 - ph);
        }
        r.addLight({ x: fx, y: GY - 10, color: WARM, intensity: 1.5 + 0.15 * Math.sin(t * 11), radius: 96, kind: 'point', important: true, name: 'fire' });
        if (got[3]) { r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.3 }); r.fx.glow(A.altar, GY - 16, 18, 0xfffce0, 0.5); r.addLight({ x: A.altar, y: GY - 16, color: GOLD_L, intensity: 1.3, radius: 60, kind: 'point', name: 'altar' }); }
        if (!heroId) {                                     // 选人之前：一团光
          const wx = Math.round(cur.ctl.body.x + 4), wy = Math.round(cur.ctl.body.y + 4) + Math.round(Math.sin(t * 3) * 1.5);
          r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.5 });
          r.fx.rect(wx - 2, wy - 2, 4, 4, 0xfffce0, 1); r.fx.glow(wx, wy, 11, 0xf8e080, 0.55);
        }
      }
      // 波次的荆棘墙
      if (S.on && S.gate) {
        const gx = Math.round(S.gate.x);
        r.batch.style(S_PROP);
        for (let y = GY - 70; y < GY; y++) for (let i = 0; i < 8; i++) r.batch.rect(gx + i, y, 1, 1, (i + y) % 5 < 2 ? 0x1c3226 : 0x0e0c10);
        r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.2 });
        for (let y = GY - 66; y < GY; y += 9) r.fx.rect(gx + 2, y, 4, 1, 0x8cf07c, 0.5 + 0.3 * Math.sin(t * 6 + y));
      }
      // 水晶 / 石板 / 石门 / 碎片
      if (A.crystals) A.crystals.forEach((cx, i) => {
        if (!S.crystals[i]) return;
        r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.3 });
        r.fx.glow(cx, GY - 12, 14, 0x7ad6e6, 0.55); r.fx.rect(cx - 1, GY - 16, 2, 10, 0xcff7fb, 0.8);
        r.addLight({ x: cx, y: GY - 12, color: CRYSTAL_L, intensity: 1.3, radius: 58, kind: 'point', name: 'crystal' + i });
      });
      if (A.slabs) A.slabs.forEach((sx, i) => {
        if (!S.slabs[i]) return;
        r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.3 });
        r.fx.rect(sx - 9, GY - 3, 18, 2, 0xfffce0, 0.9); r.fx.glow(sx, GY - 3, 12, 0xf8e080, 0.4);
      });
      if (A.door && !S.door) {
        r.batch.style(S_PROP);
        for (let y = GY - 60; y < GY; y++) for (let i = -5; i < 5; i++) r.batch.rect(A.door + i, y, 1, 1, (y % 8 < 1 || i === -5 || i === 4) ? 0x17212d : 0x293949);
      }
      if (A.shard && !S.done) {
        const sy = GY - 24 + Math.sin(t * 2.4) * 2;
        r.fx.style({ z: 0, lit: false, blend: 'add', gain: 1.4 });
        r.fx.star(A.shard, sy, 5, 0xfffce0, 1, 2); r.fx.glow(A.shard, sy, 16, 0xf8e080, 0.5);
        r.addLight({ x: A.shard, y: sy, color: GOLD_L, intensity: 1.6, radius: 70, kind: 'point', important: true, name: 'shard' });
      }
      cur.draw(r);
    },
    inspect() { return cur ? { area, ...cur.inspect(), shards, heroId, bonus } : { area }; },
    boxes() { return cur ? cur.boxes() : []; },
  };
  return scene;
}
